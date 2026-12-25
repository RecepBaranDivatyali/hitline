import test from 'node:test';
import assert from 'node:assert/strict';
import { createHitLineServer } from '../server/index.js';

function makeSong(idx, year) {
  return {
    id: `song-${idx}`,
    title: `Track ${idx}`,
    artist: `Artist ${idx}`,
    year,
    decade: `${Math.floor(year / 10) * 10}s`,
    genre: 'Pop',
    aliases: [],
    itunesId: 10000 + idx,
    previewUrl: `https://example.com/${idx}.m4a`,
    artworkUrl: `https://example.com/${idx}.jpg`,
    appleMusicUrl: `https://music.apple.com/${idx}`,
    spotifySearchUrl: `https://open.spotify.com/search/${idx}`,
  };
}

const TEST_CATALOG = Array.from({ length: 30 }, (_, i) => makeSong(i + 1, 1960 + i * 2));

async function reqJson(baseUrl, path, method = 'GET', body = null) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('multiplayer room lifecycle, SSE anti-cheat, and turn resolution', async () => {
  const { server } = createHitLineServer({ catalogOverride: TEST_CATALOG });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const abortCtrl = new AbortController();

  try {
    const ping = await reqJson(baseUrl, '/api/ping');
    assert.equal(ping.status, 200);
    assert.equal(ping.data.ok, true);
    assert.equal(ping.data.songs, 30);

    // Create room
    const created = await reqJson(baseUrl, '/api/rooms', 'POST', { name: 'HostA', color: '#fbbf24' });
    assert.equal(created.status, 201);
    const { code, playerId: hostId, token: hostToken } = created.data;
    assert.equal(code.length, 4);

    // Join player 2
    const joined = await reqJson(baseUrl, `/api/rooms/${code}/join`, 'POST', {
      name: 'GuestB',
      color: '#ec4899',
    });
    assert.equal(joined.status, 200);
    const { playerId: guestId, token: guestToken } = joined.data;

    // Update settings
    const updated = await reqJson(baseUrl, `/api/rooms/${code}/settings`, 'POST', {
      playerId: hostId,
      token: hostToken,
      settings: { targetCards: 7, ruleset: 'classic', challengeSeconds: 0, audioMode: 'host-only' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.state.settings.targetCards, 7);

    // Start match
    const started = await reqJson(baseUrl, `/api/rooms/${code}/start`, 'POST', {
      playerId: hostId,
      token: hostToken,
    });
    assert.equal(started.status, 200);
    assert.equal(started.data.state.status, 'playing');

    // Connect SSE as guest & read initial state event
    const sseRes = await fetch(
      `${baseUrl}/api/rooms/${code}/events?playerId=${guestId}&token=${guestToken}`,
      { signal: abortCtrl.signal }
    );
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (!buffer.includes('\n\n')) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
    }
    const dataLine = buffer.split('\n').find((l) => l.startsWith('data: '));
    assert.ok(dataLine, 'SSE must push initial state event');
    const sseState = JSON.parse(dataLine.slice(6));
    assert.equal(sseState.game.phase, 'listening');
    assert.equal(sseState.game.currentCard.hidden, true);
    assert.equal(sseState.game.currentCard.title, undefined);
    assert.equal(sseState.game.currentCard.year, undefined);

    // Host places card -> enters challenging phase
    const placed = await reqJson(baseUrl, `/api/rooms/${code}/action`, 'POST', {
      playerId: hostId,
      token: hostToken,
      type: 'place',
      slotIndex: 0,
    });
    assert.equal(placed.status, 200);
    assert.equal(placed.data.state.game.phase, 'challenging');

    // Guest passes -> auto-reveals
    const passed = await reqJson(baseUrl, `/api/rooms/${code}/action`, 'POST', {
      playerId: guestId,
      token: guestToken,
      type: 'pass-challenge',
    });
    assert.equal(passed.status, 200);
    assert.equal(passed.data.state.game.phase, 'revealed');
    assert.ok(passed.data.state.game.currentCard.year);

    // Guest cannot call host-only actions (next-turn, swap-broken, audio-sync)
    const guestNextAttempt = await reqJson(baseUrl, `/api/rooms/${code}/action`, 'POST', {
      playerId: guestId,
      token: guestToken,
      type: 'next-turn',
    });
    assert.equal(guestNextAttempt.status, 400);
    assert.equal(guestNextAttempt.data.error, 'HOST_ONLY');

    // Host advances to next turn -> refreshes audioSync + serverNow
    const next = await reqJson(baseUrl, `/api/rooms/${code}/action`, 'POST', {
      playerId: hostId,
      token: hostToken,
      type: 'next-turn',
    });
    assert.equal(next.status, 200);
    assert.equal(next.data.state.game.phase, 'listening');
    assert.equal(next.data.state.game.turnNumber, 2);
    assert.ok(Number.isFinite(next.data.state.serverNow));
    assert.equal(next.data.state.audioSync?.playing, true);

    // Host can pause/replay synchronized audio; guest cannot
    const guestAudioAttempt = await reqJson(baseUrl, `/api/rooms/${code}/action`, 'POST', {
      playerId: guestId,
      token: guestToken,
      type: 'audio-sync',
      cmd: 'pause',
      offsetSec: 5,
    });
    assert.equal(guestAudioAttempt.status, 400);
    assert.equal(guestAudioAttempt.data.error, 'HOST_ONLY');

    const hostPause = await reqJson(baseUrl, `/api/rooms/${code}/action`, 'POST', {
      playerId: hostId,
      token: hostToken,
      type: 'audio-sync',
      cmd: 'pause',
      offsetSec: 7.5,
    });
    assert.equal(hostPause.status, 200);
    assert.equal(hostPause.data.state.audioSync?.playing, false);
    assert.equal(hostPause.data.state.audioSync?.offsetSec, 7.5);

    // Reconnect with same playerId + token
    const reconn = await reqJson(baseUrl, `/api/rooms/${code}/join`, 'POST', {
      playerId: guestId,
      token: guestToken,
    });
    assert.equal(reconn.status, 200);
    assert.equal(reconn.data.playerId, guestId);

    // Malformed percent-encoding returns 400 rather than crashing
    const badUri = await fetch(`${baseUrl}/%E0%A4%A`);
    assert.equal(badUri.status, 400);

    // Creating a fresh room and passing device recentSongIds avoids repeating those songs
    const room2 = await reqJson(baseUrl, '/api/rooms', 'POST', { name: 'Host2' });
    const join2 = await reqJson(baseUrl, `/api/rooms/${room2.data.code}/join`, 'POST', { name: 'Guest2' });
    const blockedIds = TEST_CATALOG.slice(0, 8).map((s) => s.id);
    const start2 = await reqJson(baseUrl, `/api/rooms/${room2.data.code}/start`, 'POST', {
      playerId: room2.data.playerId,
      token: room2.data.token,
      recentSongIds: blockedIds,
    });
    assert.equal(start2.status, 200);
    const dealtInRoom2 = [
      ...start2.data.state.game.players.flatMap((p) => p.timeline.map((c) => c.id)),
      start2.data.state.game.currentCard?.id,
    ].filter(Boolean);
    for (const id of dealtInRoom2) {
      assert.ok(!blockedIds.includes(id), `Expected fresh song in new room, got recent ${id}`);
    }
    assert.ok(join2.data.playerId);

    // Lobby leave removes player, transfers host, and deletes room when empty
    const room3 = await reqJson(baseUrl, '/api/rooms', 'POST', { name: 'LeaveHost' });
    const join3 = await reqJson(baseUrl, `/api/rooms/${room3.data.code}/join`, 'POST', { name: 'LeaveGuest' });
    const hostLeave = await reqJson(baseUrl, `/api/rooms/${room3.data.code}/action`, 'POST', {
      playerId: room3.data.playerId,
      token: room3.data.token,
      type: 'leave',
    });
    assert.equal(hostLeave.status, 200);
    const guestRejoin = await reqJson(baseUrl, `/api/rooms/${room3.data.code}/join`, 'POST', {
      playerId: join3.data.playerId,
      token: join3.data.token,
    });
    assert.equal(guestRejoin.data.state.hostId, join3.data.playerId);
    assert.equal(guestRejoin.data.state.lobbyPlayers.length, 1);

    const guestLeave = await reqJson(baseUrl, `/api/rooms/${room3.data.code}/action`, 'POST', {
      playerId: join3.data.playerId,
      token: join3.data.token,
      type: 'leave',
    });
    assert.equal(guestLeave.status, 200);
    const afterEmpty = await reqJson(baseUrl, `/api/rooms/${room3.data.code}/join`, 'POST', { name: 'Late' });
    assert.equal(afterEmpty.status, 404);

    // Kicking a connected guest sends SSE `event: kicked` before closing their stream
    const room4 = await reqJson(baseUrl, '/api/rooms', 'POST', { name: 'KickHost' });
    const join4 = await reqJson(baseUrl, `/api/rooms/${room4.data.code}/join`, 'POST', { name: 'KickTarget' });
    const sseKickRes = await fetch(
      `${baseUrl}/api/rooms/${room4.data.code}/events?playerId=${join4.data.playerId}&token=${join4.data.token}`,
      { signal: abortCtrl.signal }
    );
    assert.equal(sseKickRes.status, 200);
    const kickReader = sseKickRes.body.getReader();
    const kickDecoder = new TextDecoder();
    await kickReader.read(); // initial state event

    const kickRes = await reqJson(baseUrl, `/api/rooms/${room4.data.code}/action`, 'POST', {
      playerId: room4.data.playerId,
      token: room4.data.token,
      type: 'kick',
      targetId: join4.data.playerId,
    });
    assert.equal(kickRes.status, 200);
    let kickedChunk = '';
    for (let i = 0; i < 4; i += 1) {
      const { value, done } = await kickReader.read();
      if (value) kickedChunk += kickDecoder.decode(value, { stream: true });
      if (kickedChunk.includes('event: kicked') || done) break;
    }
    assert.ok(kickedChunk.includes('event: kicked'), `Expected SSE kicked event, got: ${kickedChunk}`);

    // Mid-match disconnect reclaim, late-join with lowest card count, host-skip-turn, and mid-match kick
    const room5 = await reqJson(baseUrl, '/api/rooms', 'POST', { name: 'HostFive' });
    const h5 = room5.data;
    const g5a = (await reqJson(baseUrl, `/api/rooms/${h5.code}/join`, 'POST', { name: 'DroppedAli' })).data;

    // Connect HostFive SSE so HostFive is marked connected=true, while DroppedAli stays connected=false
    const host5Sse = await fetch(
      `${baseUrl}/api/rooms/${h5.code}/events?playerId=${h5.playerId}&token=${h5.token}`,
      { signal: abortCtrl.signal }
    );
    assert.equal(host5Sse.status, 200);
    await host5Sse.body.getReader().read();

    await reqJson(baseUrl, `/api/rooms/${h5.code}/start`, 'POST', {
      playerId: h5.playerId,
      token: h5.token,
    });

    // Host buys a card isn't possible with 2 tokens, so win/advance or check room info
    // Let's have Host buy/win 1 card so Host has 2 cards and DroppedAli has 1 card, OR let Host skip/place:
    // Give Host a turn: Host skips turn via host-skip-turn -> now it's DroppedAli's turn!
    const guestSkipDenied = await reqJson(baseUrl, `/api/rooms/${h5.code}/action`, 'POST', {
      playerId: g5a.playerId,
      token: g5a.token,
      type: 'host-skip-turn',
    });
    assert.equal(guestSkipDenied.status, 400);
    assert.equal(guestSkipDenied.data.error, 'HOST_ONLY');

    const hostSkipped = await reqJson(baseUrl, `/api/rooms/${h5.code}/action`, 'POST', {
      playerId: h5.playerId,
      token: h5.token,
      type: 'host-skip-turn',
    });
    assert.equal(hostSkipped.status, 200);
    assert.equal(hostSkipped.data.state.game.activePlayerIndex, 1); // DroppedAli's turn

    // Check /info lists DroppedAli as disconnected
    const info5 = await reqJson(baseUrl, `/api/rooms/${h5.code}/info`, 'GET');
    assert.equal(info5.status, 200);
    assert.equal(info5.data.status, 'playing');
    assert.ok(info5.data.disconnectedPlayers.some((p) => p.name === 'DroppedAli'));

    // Rejoining without token using disconnected player's nickname reclaims exact seat!
    const reclaimed = await reqJson(baseUrl, `/api/rooms/${h5.code}/join`, 'POST', {
      name: 'droppedali',
    });
    assert.equal(reclaimed.status, 200);
    assert.equal(reclaimed.data.rejoined, true);
    assert.equal(reclaimed.data.playerId, g5a.playerId);

    // Trying to join using CONNECTED HostFive's nickname must NOT hijack HostFive — creates late-joiner "HostFive 2"
    const noHijack = await reqJson(baseUrl, `/api/rooms/${h5.code}/join`, 'POST', {
      name: 'HostFive',
    });
    assert.equal(noHijack.status, 200);
    assert.equal(noHijack.data.lateJoined, true);
    assert.notEqual(noHijack.data.playerId, h5.playerId);
    assert.equal(
      noHijack.data.state.game.players.find((p) => p.id === noHijack.data.playerId)?.name,
      'HostFive 2'
    );

    // Late-joining a brand new friend starts with minCards
    const lateFriend = await reqJson(baseUrl, `/api/rooms/${h5.code}/join`, 'POST', {
      name: 'NewFriend',
    });
    assert.equal(lateFriend.status, 200);
    assert.equal(lateFriend.data.lateJoined, true);
    const latePlayerObj = lateFriend.data.state.game.players.find((p) => p.id === lateFriend.data.playerId);
    assert.equal(latePlayerObj.timeline.length, info5.data.minCards);

    // Host kicks active player (DroppedAli) mid-match -> turn advances cleanly to next player
    const midKick = await reqJson(baseUrl, `/api/rooms/${h5.code}/action`, 'POST', {
      playerId: h5.playerId,
      token: h5.token,
      type: 'kick',
      targetId: g5a.playerId,
    });
    assert.equal(midKick.status, 200);
    assert.ok(!midKick.data.state.game.players.some((p) => p.id === g5a.playerId));
    assert.equal(midKick.data.state.game.phase, 'listening');

    // Unlimited room capacity: 12+ players can join a room and late-join mid-match without an 8-player cap
    const bigRoom = await reqJson(baseUrl, '/api/rooms', 'POST', { name: 'BigHost' });
    for (let i = 2; i <= 11; i += 1) {
      const jr = await reqJson(baseUrl, `/api/rooms/${bigRoom.data.code}/join`, 'POST', {
        name: `PartyGuest${i}`,
      });
      assert.equal(jr.status, 200);
    }
    const bigStart = await reqJson(baseUrl, `/api/rooms/${bigRoom.data.code}/start`, 'POST', {
      playerId: bigRoom.data.playerId,
      token: bigRoom.data.token,
    });
    assert.equal(bigStart.status, 200);
    assert.equal(bigStart.data.state.game.players.length, 11);

    const guest12 = await reqJson(baseUrl, `/api/rooms/${bigRoom.data.code}/join`, 'POST', {
      name: 'PartyGuest12',
    });
    assert.equal(guest12.status, 200);
    assert.equal(guest12.data.lateJoined, true);
    assert.equal(guest12.data.state.game.players.length, 12);
  } finally {
    abortCtrl.abort();
    await new Promise((resolve) => server.close(resolve));
  }
});
