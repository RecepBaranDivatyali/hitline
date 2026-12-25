import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  PACKS,
  GENRE_FILTERS,
  EngineError,
  collectMatchSongIds,
  createMatchState,
  placeCard,
  skipCurrentSong,
  buyCardWithTokens,
  swapBrokenSong,
  submitChallenge,
  passChallenge,
  revealTurn,
  advanceTurn,
  forceSkipTurn,
  addPlayerMidMatch,
  removePlayerMidMatch,
  sanitizeStateForClient,
} from '../shared/engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const defaultCatalogPath = path.join(rootDir, 'shared', 'catalog', 'world-hits.json');
const defaultDistDir = path.join(rootDir, 'dist');

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 8;
const ROOM_IDLE_TTL_MS = 2 * 60 * 60 * 1000;
const ITUNES_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

function mergeRecentIds(existing = [], incoming = [], maxKeep = 500) {
  const base = Array.isArray(existing) ? existing.filter((id) => typeof id === 'string' && id) : [];
  const next = Array.isArray(incoming)
    ? incoming.filter((id) => typeof id === 'string' && id.length <= 120).slice(-maxKeep)
    : [];
  if (!next.length) return base.slice(-maxKeep);
  const nextSet = new Set(next);
  return [...base.filter((id) => !nextSet.has(id)), ...Array.from(nextSet)].slice(-maxKeep);
}

function recordRoomSongs(room, maxKeep = 500) {
  if (!room?.game) return;
  const packId = room.game.packId || room.settings?.packId || 'world-hits';
  const seen = collectMatchSongIds(room.game);
  if (!seen.length) return;
  if (!room.seenByPack) room.seenByPack = {};
  room.seenByPack[packId] = mergeRecentIds(room.seenByPack[packId], seen, maxKeep);
  room.seenSongIds = mergeRecentIds(room.seenSongIds, seen, maxKeep);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    ...CORS_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = 65_536) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      raw += chunk;
      if (raw.length > maxBytes) {
        aborted = true;
        reject(new EngineError('PAYLOAD_TOO_LARGE', 'Request body is too large.'));
      }
    });
    req.on('end', () => {
      if (aborted) return;
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new EngineError('INVALID_JSON', 'Invalid JSON body.'));
      }
    });
    req.on('error', reject);
  });
}

function makeRoomCode(rooms) {
  for (;;) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += ROOM_CODE_CHARS[crypto.randomInt(ROOM_CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
}

function makeId(prefix = 'p') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function makeToken() {
  return crypto.randomBytes(16).toString('hex');
}

function getLanIp() {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const list of Object.values(ifaces)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) {
        candidates.push(info.address);
      }
    }
  }
  return (
    candidates.find((ip) => ip.startsWith('192.168.')) ||
    candidates.find((ip) => ip.startsWith('10.')) ||
    candidates[0] ||
    null
  );
}

export function createHitLineServer({
  catalogPath = defaultCatalogPath,
  distDir = defaultDistDir,
  catalogOverride = null,
} = {}) {
  const catalogDir = path.dirname(catalogPath);
  const catalogs = {};
  if (catalogOverride) {
    catalogs['world-hits'] = catalogOverride;
  } else {
    for (const pack of PACKS) {
      const p = pack.id === 'world-hits' ? catalogPath : path.join(catalogDir, `${pack.id}.json`);
      catalogs[pack.id] = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : [];
    }
  }
  const catalog = catalogs['world-hits'] || [];
  const totalSongs = Object.values(catalogs).reduce((sum, list) => sum + list.length, 0);

  const rooms = new Map();
  const itunesCache = new Map();

  function buildRoomView(room, viewerPlayerId) {
    const connMap = new Map(room.lobbyPlayers.map((p) => [p.id, Boolean(p.connected)]));
    const sanitizedGame = room.game ? sanitizeStateForClient(room.game, viewerPlayerId) : null;
    if (sanitizedGame) {
      sanitizedGame.players = sanitizedGame.players.map((p) => ({
        ...p,
        connected: connMap.get(p.id) ?? true,
      }));
    }
    const base = {
      code: room.code,
      status: room.game ? (room.game.phase === 'finished' ? 'finished' : 'playing') : 'lobby',
      hostId: room.hostId,
      serverNow: Date.now(),
      audioSync: room.audioSync ? { ...room.audioSync } : null,
      settings: { ...room.settings },
      lobbyPlayers: room.lobbyPlayers.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        isHost: p.id === room.hostId,
        connected: p.connected,
      })),
      viewerPlayerId,
      game: sanitizedGame,
    };
    return base;
  }

  function broadcastRoom(room) {
    room.lastActivity = Date.now();
    for (const [pid, clientSet] of room.clients.entries()) {
      if (!clientSet.size) continue;
      const payload = `event: state\ndata: ${JSON.stringify(buildRoomView(room, pid))}\n\n`;
      for (const res of clientSet) {
        try {
          res.write(payload);
        } catch {
          clientSet.delete(res);
        }
      }
    }
  }

  function startRoomAudio(room, leadInMs = 900, offsetSec = 0) {
    const trackId = room.game?.currentCard?.itunesId || null;
    room.audioSync = {
      trackId,
      playing: Boolean(trackId),
      startedAt: Date.now() + Math.max(0, leadInMs),
      offsetSec: Math.max(0, Number(offsetSec) || 0),
      seq: (room.audioSync?.seq || 0) + 1,
    };
  }

  function pauseRoomAudio(room, offsetSec = 0) {
    const trackId = room.game?.currentCard?.itunesId || null;
    room.audioSync = {
      trackId,
      playing: false,
      startedAt: Date.now(),
      offsetSec: Math.max(0, Number(offsetSec) || 0),
      seq: (room.audioSync?.seq || 0) + 1,
    };
  }

  function clearChallengeTimer(room) {
    if (room.challengeTimer) {
      clearTimeout(room.challengeTimer);
      room.challengeTimer = null;
    }
  }

  function syncChallengeTimer(room) {
    clearChallengeTimer(room);
    if (!room.game || room.game.phase !== 'challenging' || !room.game.challengeEndsAt) {
      return;
    }
    const ms = Math.max(250, room.game.challengeEndsAt - Date.now());
    room.challengeTimer = setTimeout(() => {
      if (!room.game || room.game.phase !== 'challenging') return;
      try {
        revealTurn(room.game);
        pauseRoomAudio(room, 0);
        broadcastRoom(room);
      } catch {
        // ignore if already transitioned
      }
    }, ms);
  }

  function authenticateMember(room, playerId, token) {
    const member = room.lobbyPlayers.find((p) => p.id === playerId);
    if (!member || member.token !== token) {
      throw new EngineError('UNAUTHORIZED', 'Invalid player credentials.');
    }
    return member;
  }

  function handleSse(req, res, room, url) {
    const playerId = url.searchParams.get('playerId') || '';
    const token = url.searchParams.get('token') || '';
    let member;
    try {
      member = authenticateMember(room, playerId, token);
    } catch {
      sendJson(res, 401, { error: 'UNAUTHORIZED', message: 'Invalid room credentials.' });
      return;
    }

    res.writeHead(200, {
      ...CORS_HEADERS,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });

    member.connected = true;
    room.lastActivity = Date.now();
    if (!room.clients.has(playerId)) room.clients.set(playerId, new Set());
    room.clients.get(playerId).add(res);

    res.write(`event: state\ndata: ${JSON.stringify(buildRoomView(room, playerId))}\n\n`);
    broadcastRoom(room);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 20_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      const set = room.clients.get(playerId);
      if (set) {
        set.delete(res);
        if (set.size === 0) {
          member.connected = false;
          broadcastRoom(room);
        }
      }
    });
  }

  async function handleItunesLookup(res, url) {
    const id = String(url.searchParams.get('id') || '').trim();
    if (!/^\d+$/.test(id)) {
      sendJson(res, 400, { error: 'INVALID_ID', message: 'Numeric iTunes track id required.' });
      return;
    }
    const cached = itunesCache.get(id);
    if (cached && Date.now() - cached.ts < ITUNES_CACHE_TTL_MS) {
      sendJson(res, 200, cached.data);
      return;
    }
    try {
      let item = null;
      for (const country of ['US', 'TR']) {
        const apiRes = await fetch(`https://itunes.apple.com/lookup?id=${id}&entity=song&country=${country}`, {
          headers: { 'User-Agent': 'HitLineServer/1.0' },
          signal: AbortSignal.timeout(6000),
        });
        if (!apiRes.ok) {
          if (country === 'TR') {
            sendJson(res, 502, { error: 'UPSTREAM_ERROR', message: `iTunes returned ${apiRes.status}` });
            return;
          }
          continue;
        }
        const json = await apiRes.json();
        item = Array.isArray(json.results) ? json.results.find((r) => r.previewUrl) || json.results[0] : null;
        if (item?.previewUrl) break;
      }
      if (!item || !item.previewUrl) {
        sendJson(res, 404, { error: 'NOT_FOUND', message: 'Preview not found.' });
        return;
      }
      const payload = {
        itunesId: Number(id),
        previewUrl: item.previewUrl,
        artworkUrl: item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : '',
      };
      itunesCache.set(id, { ts: Date.now(), data: payload });
      sendJson(res, 200, payload);
    } catch (err) {
      sendJson(res, 502, { error: 'LOOKUP_FAILED', message: err.message });
    }
  }

  function serveStatic(req, res, pathname) {
    if (!fs.existsSync(distDir)) {
      res.writeHead(404, { ...CORS_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Frontend not built yet. Run npm run build.');
      return;
    }

    let decodedPath;
    try {
      decodedPath = decodeURIComponent(pathname);
    } catch {
      res.writeHead(400, { ...CORS_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    const safeRel = path.normalize(decodedPath).replace(/^(\.\.[/\\])+/, '');
    const resolvedDist = path.resolve(distDir);
    let target = path.resolve(resolvedDist, safeRel === '/' ? 'index.html' : safeRel.replace(/^[/\\]+/, ''));
    if (!target.startsWith(resolvedDist + path.sep) && target !== resolvedDist) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      target = path.join(resolvedDist, 'index.html');
    }
    const ext = path.extname(target).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    const isAsset = pathname.startsWith('/assets/');
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    fs.createReadStream(target).pipe(res);
  }

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      if (now - room.lastActivity > ROOM_IDLE_TTL_MS) {
        clearChallengeTimer(room);
        rooms.delete(code);
      }
    }
    for (const [id, entry] of itunesCache.entries()) {
      if (now - entry.ts > ITUNES_CACHE_TTL_MS) {
        itunesCache.delete(id);
      }
    }
  }, 10 * 60 * 1000);
  cleanupTimer.unref?.();

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS_HEADERS);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    try {
      if (req.method === 'GET' && pathname === '/api/ping') {
        const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);
        const lanIp = isProd ? null : getLanIp();
        const addrPort = server.address()?.port || Number(process.env.PORT) || 3000;
        const lanUrl = lanIp ? `http://${lanIp}:${addrPort}` : null;
        sendJson(res, 200, {
          ok: true,
          rooms: rooms.size,
          songs: totalSongs,
          version: '1.0.0',
          lanUrl,
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/catalog/packs') {
        sendJson(res, 200, {
          packs: PACKS.map((p) => ({
            ...p,
            count: (catalogs[p.id] || []).length,
          })),
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/itunes-lookup') {
        await handleItunesLookup(res, url);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/rooms') {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim().slice(0, 20) || 'Host';
        const avatar = String(body.avatar || 'vinyl');
        const color = String(body.color || '#f59e0b');
        const code = makeRoomCode(rooms);
        const playerId = makeId('p');
        const token = makeToken();

        const room = {
          code,
          hostId: playerId,
          createdAt: Date.now(),
          lastActivity: Date.now(),
          settings: {
            packId: 'world-hits',
            ruleset: 'classic',
            targetCards: 10,
            genre: 'all',
            era: 'all',
            audioMode: 'host-only',
            challengeSeconds: 20,
            startingTokens: 2,
          },
          lobbyPlayers: [
            { id: playerId, token, name, avatar, color, connected: false },
          ],
          game: null,
          audioSync: null,
          seenSongIds: [],
          seenByPack: {},
          clients: new Map(),
          challengeTimer: null,
        };
        rooms.set(code, room);
        sendJson(res, 201, {
          code,
          playerId,
          token,
          state: buildRoomView(room, playerId),
        });
        return;
      }

      const roomMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9]+)(?:\/([a-z-]+))?$/);
      if (roomMatch) {
        const code = roomMatch[1].toUpperCase();
        const sub = roomMatch[2] || '';
        const room = rooms.get(code);
        if (!room) {
          sendJson(res, 404, { error: 'ROOM_NOT_FOUND', message: 'Room not found.' });
          return;
        }
        room.lastActivity = Date.now();

        if (req.method === 'GET' && sub === 'events') {
          handleSse(req, res, room, url);
          return;
        }

        if (req.method === 'GET' && sub === 'info') {
          const status = room.game ? (room.game.phase === 'finished' ? 'finished' : 'playing') : 'lobby';
          const cardMap = new Map(
            (room.game?.players || []).map((p) => [p.id, p.timeline.length])
          );
          const counts = (room.game?.players || []).map((p) => p.timeline.length).filter((n) => n > 0);
          const minCards = counts.length > 0 ? Math.min(...counts) : 1;
          const disconnectedPlayers = room.lobbyPlayers
            .filter((p) => !p.connected)
            .map((p) => ({
              name: p.name,
              color: p.color,
              cards: cardMap.get(p.id) ?? 1,
            }));
          sendJson(res, 200, {
            code,
            status,
            playerCount: room.lobbyPlayers.length,
            maxPlayers: MAX_PLAYERS,
            minCards,
            disconnectedPlayers,
          });
          return;
        }

        if (req.method === 'POST' && sub === 'join') {
          const body = await readJsonBody(req);
          // 1) Exact token reconnect check
          if (body.playerId && body.token) {
            const existing = room.lobbyPlayers.find(
              (p) => p.id === body.playerId && p.token === body.token
            );
            if (existing) {
              sendJson(res, 200, {
                code,
                playerId: existing.id,
                token: existing.token,
                rejoined: true,
                state: buildRoomView(room, existing.id),
              });
              return;
            }
          }

          // 2) Reclaim a disconnected seat by matching nickname (case-insensitive)
          const requestedName = String(body.name || '').trim().slice(0, 20);
          if (requestedName) {
            const offlineMatch = room.lobbyPlayers.find(
              (p) => !p.connected && p.name.trim().toLowerCase() === requestedName.toLowerCase()
            );
            if (offlineMatch) {
              sendJson(res, 200, {
                code,
                playerId: offlineMatch.id,
                token: offlineMatch.token,
                rejoined: true,
                state: buildRoomView(room, offlineMatch.id),
              });
              return;
            }
          }

          if (room.lobbyPlayers.length >= MAX_PLAYERS) {
            sendJson(res, 409, { error: 'ROOM_FULL', message: 'Room is full (max 8 players).' });
            return;
          }

          let name = requestedName || `Player ${room.lobbyPlayers.length + 1}`;
          const takenLower = new Set(room.lobbyPlayers.map((p) => p.name.trim().toLowerCase()));
          if (takenLower.has(name.toLowerCase())) {
            let suffix = 2;
            const baseName = name.slice(0, 17).trim();
            while (takenLower.has(`${baseName} ${suffix}`.toLowerCase())) {
              suffix += 1;
            }
            name = `${baseName} ${suffix}`;
          }

          const avatar = String(body.avatar || 'vinyl');
          const color = String(body.color || '#ec4899');
          const playerId = makeId('p');
          const token = makeToken();

          // 3) Late-join an active match starting with the lowest timeline card count
          if (room.game && room.game.phase !== 'finished') {
            addPlayerMidMatch(
              room.game,
              { id: playerId, name, avatar, color, isHost: false },
              room.settings.startingTokens
            );
            room.lobbyPlayers.push({ id: playerId, token, name, avatar, color, connected: false });
            recordRoomSongs(room);
            broadcastRoom(room);
            sendJson(res, 200, {
              code,
              playerId,
              token,
              lateJoined: true,
              state: buildRoomView(room, playerId),
            });
            return;
          }

          room.lobbyPlayers.push({ id: playerId, token, name, avatar, color, connected: false });
          broadcastRoom(room);
          sendJson(res, 200, {
            code,
            playerId,
            token,
            state: buildRoomView(room, playerId),
          });
          return;
        }

        if (req.method === 'POST' && sub === 'settings') {
          const body = await readJsonBody(req);
          authenticateMember(room, body.playerId, body.token);
          if (body.playerId !== room.hostId) {
            throw new EngineError('HOST_ONLY', 'Only the host can change room settings.');
          }
          if (room.game && room.game.phase !== 'finished') {
            throw new EngineError('MATCH_IN_PROGRESS', 'Cannot change settings mid-match.');
          }
          const s = body.settings || {};
          if (typeof s.packId === 'string') {
            const foundPack = PACKS.find((p) => p.id === s.packId && p.available);
            if (foundPack && (catalogs[foundPack.id] || []).length > 0) {
              room.settings.packId = foundPack.id;
              if (foundPack.supportsGenres === false) {
                room.settings.genre = 'all';
              }
            }
          }
          if (typeof s.genre === 'string' && GENRE_FILTERS.some((g) => g.id === s.genre)) {
            const currentPack = PACKS.find((p) => p.id === room.settings.packId);
            room.settings.genre = currentPack?.supportsGenres === false ? 'all' : s.genre;
          }
          if (s.ruleset === 'classic' || s.ruleset === 'simple') room.settings.ruleset = s.ruleset;
          if ([7, 10, 12].includes(Number(s.targetCards))) room.settings.targetCards = Number(s.targetCards);
          if (['all', 'classic-50s-80s', '90s-00s', 'modern-10s-20s'].includes(s.era)) {
            room.settings.era = s.era;
          }
          if (s.audioMode === 'host-only' || s.audioMode === 'all-devices') {
            room.settings.audioMode = s.audioMode;
          }
          if ([0, 15, 20, 25].includes(Number(s.challengeSeconds))) {
            room.settings.challengeSeconds = Number(s.challengeSeconds);
          }
          recordRoomSongs(room);
          broadcastRoom(room);
          sendJson(res, 200, { state: buildRoomView(room, body.playerId) });
          return;
        }

        if (req.method === 'POST' && sub === 'start') {
          const body = await readJsonBody(req);
          authenticateMember(room, body.playerId, body.token);
          if (body.playerId !== room.hostId) {
            throw new EngineError('HOST_ONLY', 'Only the host can start the match.');
          }
          if (room.lobbyPlayers.length < 2) {
            throw new EngineError('NEED_MORE_PLAYERS', 'Need at least 2 players to start.');
          }
          clearChallengeTimer(room);
          const packId = room.settings.packId || 'world-hits';
          const packCatalog = catalogs[packId] || catalog;
          const clientRecent = Array.isArray(body.recentSongIds) ? body.recentSongIds : [];
          if (!room.seenByPack) room.seenByPack = {};
          const combinedRecent = mergeRecentIds(
            clientRecent,
            room.seenByPack[packId] || room.seenSongIds || [],
            500
          );
          room.seenByPack[packId] = combinedRecent;
          room.game = createMatchState({
            mode: 'online',
            catalog: packCatalog,
            packId,
            players: room.lobbyPlayers.map((p) => ({
              id: p.id,
              name: p.name,
              avatar: p.avatar,
              color: p.color,
              isHost: p.id === room.hostId,
            })),
            ruleset: room.settings.ruleset,
            targetCards: room.settings.targetCards,
            startingTokens: room.settings.startingTokens,
            genre: room.settings.genre || 'all',
            era: room.settings.era,
            bonusMode: 'type',
            challengeSeconds: room.settings.challengeSeconds,
            recentSongIds: combinedRecent,
          });
          recordRoomSongs(room);
          startRoomAudio(room, 900, 0);
          broadcastRoom(room);
          sendJson(res, 200, { state: buildRoomView(room, body.playerId) });
          return;
        }

        if (req.method === 'POST' && sub === 'action') {
          const body = await readJsonBody(req);
          authenticateMember(room, body.playerId, body.token);
          const type = String(body.type || '');

          if (type === 'leave') {
            if (!room.game || room.game.phase === 'finished') {
              room.lobbyPlayers = room.lobbyPlayers.filter((p) => p.id !== body.playerId);
              const leavingClients = room.clients.get(body.playerId);
              if (leavingClients) {
                for (const c of leavingClients) c.end();
                room.clients.delete(body.playerId);
              }
              if (room.lobbyPlayers.length === 0) {
                clearChallengeTimer(room);
                rooms.delete(code);
              } else {
                if (room.hostId === body.playerId) {
                  room.hostId = room.lobbyPlayers[0].id;
                }
                broadcastRoom(room);
              }
            }
            sendJson(res, 200, { ok: true });
            return;
          }

          if (type === 'kick') {
            if (body.playerId !== room.hostId) {
              throw new EngineError('HOST_ONLY', 'Only the host can kick players.');
            }
            const targetId = String(body.targetId || '');
            if (targetId === room.hostId) {
              throw new EngineError('CANNOT_KICK_HOST', 'Cannot kick the host.');
            }
            room.lobbyPlayers = room.lobbyPlayers.filter((p) => p.id !== targetId);
            const targetClients = room.clients.get(targetId);
            if (targetClients) {
              for (const c of targetClients) {
                try {
                  c.write('event: kicked\ndata: {}\n\n');
                } catch {
                  // ignore
                }
                c.end();
              }
              room.clients.delete(targetId);
            }
            if (room.game && room.game.phase !== 'finished') {
              const prevCardId = room.game.currentCard?.id || null;
              const prevPhase = room.game.phase;
              removePlayerMidMatch(room.game, targetId);
              if (room.game.phase === 'finished' || room.game.phase === 'revealed') {
                clearChallengeTimer(room);
                pauseRoomAudio(room, 0);
              } else if (
                room.game.phase === 'listening' &&
                (room.game.currentCard?.id !== prevCardId || prevPhase !== 'listening')
              ) {
                clearChallengeTimer(room);
                startRoomAudio(room, 900, 0);
              }
              recordRoomSongs(room);
            }
            broadcastRoom(room);
            sendJson(res, 200, { state: buildRoomView(room, body.playerId) });
            return;
          }

          if (type === 'rematch') {
            if (body.playerId !== room.hostId) {
              throw new EngineError('HOST_ONLY', 'Only the host can start a rematch.');
            }
            clearChallengeTimer(room);
            room.game = null;
            room.audioSync = null;
            broadcastRoom(room);
            sendJson(res, 200, { state: buildRoomView(room, body.playerId) });
            return;
          }

          if (!room.game) {
            throw new EngineError('NO_ACTIVE_MATCH', 'Match has not started yet.');
          }

          switch (type) {
            case 'place':
              placeCard(room.game, body.playerId, Number(body.slotIndex), body.bonusGuess || null);
              if (room.game.phase === 'revealed') pauseRoomAudio(room, 0);
              syncChallengeTimer(room);
              break;
            case 'skip':
              skipCurrentSong(room.game, body.playerId);
              startRoomAudio(room, 900, 0);
              break;
            case 'buy-card':
              buyCardWithTokens(room.game, body.playerId);
              break;
            case 'swap-broken':
              if (body.playerId !== room.hostId) {
                throw new EngineError('HOST_ONLY', 'Only the host can swap a broken track.');
              }
              swapBrokenSong(room.game, body.playerId);
              startRoomAudio(room, 900, 0);
              break;
            case 'challenge':
              submitChallenge(room.game, body.playerId, Number(body.slotIndex));
              if (room.game.phase !== 'challenging') {
                clearChallengeTimer(room);
                if (room.game.phase === 'revealed') pauseRoomAudio(room, 0);
              }
              break;
            case 'pass-challenge':
              passChallenge(room.game, body.playerId);
              if (room.game.phase !== 'challenging') {
                clearChallengeTimer(room);
                if (room.game.phase === 'revealed') pauseRoomAudio(room, 0);
              }
              break;
            case 'reveal': {
              if (body.playerId !== room.hostId) {
                throw new EngineError('HOST_ONLY', 'Only the host can reveal early.');
              }
              clearChallengeTimer(room);
              revealTurn(room.game);
              pauseRoomAudio(room, 0);
              break;
            }
            case 'next-turn': {
              if (body.playerId !== room.hostId) {
                throw new EngineError('HOST_ONLY', 'Only the host can advance to the next turn.');
              }
              advanceTurn(room.game);
              if (room.game.phase === 'listening') {
                startRoomAudio(room, 900, 0);
              } else {
                pauseRoomAudio(room, 0);
              }
              break;
            }
            case 'host-skip-turn': {
              if (body.playerId !== room.hostId) {
                throw new EngineError('HOST_ONLY', 'Only the host can skip a player turn.');
              }
              clearChallengeTimer(room);
              forceSkipTurn(room.game);
              if (room.game.phase === 'listening') {
                startRoomAudio(room, 900, 0);
              } else {
                pauseRoomAudio(room, 0);
              }
              break;
            }
            case 'audio-sync': {
              if (body.playerId !== room.hostId) {
                throw new EngineError('HOST_ONLY', 'Only the host can control synchronized audio.');
              }
              const cmd = String(body.cmd || '');
              const sec = Math.max(0, Math.min(30, Number(body.offsetSec) || 0));
              if (cmd === 'pause') {
                pauseRoomAudio(room, sec);
              } else if (cmd === 'replay') {
                startRoomAudio(room, 450, 0);
              } else if (cmd === 'seek') {
                const wasPlaying = room.audioSync?.playing ?? true;
                if (wasPlaying) startRoomAudio(room, 250, sec);
                else pauseRoomAudio(room, sec);
              } else {
                startRoomAudio(room, 350, sec);
              }
              break;
            }
            default:
              throw new EngineError('UNKNOWN_ACTION', `Unknown action: ${type}`);
          }

          recordRoomSongs(room);
          broadcastRoom(room);
          sendJson(res, 200, { state: buildRoomView(room, body.playerId) });
          return;
        }
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'NOT_FOUND', message: 'API endpoint not found.' });
        return;
      }

      serveStatic(req, res, pathname);
    } catch (err) {
      if (err instanceof EngineError) {
        sendJson(res, 400, { error: err.code, message: err.message });
        return;
      }
      console.error('Server error:', err);
      sendJson(res, 500, { error: 'INTERNAL_ERROR', message: 'Internal server error.' });
    }
  });

  server.on('close', () => {
    clearInterval(cleanupTimer);
    for (const room of rooms.values()) {
      clearChallengeTimer(room);
    }
  });

  return { server, rooms, catalog, catalogs, totalSongs };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const port = Number(process.env.PORT) || 3000;
  const { server, catalogs, totalSongs } = createHitLineServer();
  server.listen(port, () => {
    const lanIp = getLanIp();
    console.log(
      `HitLine server listening on http://localhost:${port} (${totalSongs} songs across ${Object.keys(catalogs).length} packs)`
    );
    if (lanIp) {
      console.log(`Same Wi-Fi devices can join via: http://${lanIp}:${port}`);
    }
  });
}
