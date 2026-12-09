import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORLD_HITS_SEED } from './world-hits-seed.mjs';
import { TURKISH_HITS_SEED } from './turkish-hits-seed.mjs';
import { TURKISH_RAP_OLDSCHOOL_SEED } from './turkish-rap-oldschool-seed.mjs';
import { TURKISH_RAP_NEWSCHOOL_SEED } from './turkish-rap-newschool-seed.mjs';
import { ROCK_METAL_SEED } from './rock-metal-seed.mjs';
import { CINEMA_TV_SEED } from './cinema-tv-seed.mjs';
import { ELECTRONIC_CLUB_SEED } from './electronic-club-seed.mjs';
import { TURKISH_ARABESK_SEED } from './turkish-arabesk-seed.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function parsePackArg() {
  const eqArg = process.argv.find((a) => a.startsWith('--pack='));
  if (eqArg) return eqArg.split('=')[1];
  const idx = process.argv.indexOf('--pack');
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  return 'world-hits';
}

const PACK_ID = parsePackArg();

const PACK_CONFIGS = {
  'world-hits': {
    seeds: WORLD_HITS_SEED,
    outPath: path.join(root, 'shared', 'catalog', 'world-hits.json'),
    country: 'US',
    minTarget: 420,
    meetsTarget: (list) => {
      const dec = {};
      for (const s of list) dec[s.decade] = (dec[s.decade] || 0) + 1;
      return (
        list.length >= 420 &&
        (dec['1990s'] || 0) >= 35 &&
        (dec['2000s'] || 0) >= 45 &&
        (dec['2010s'] || 0) >= 55 &&
        (dec['2020s'] || 0) >= 45
      );
    },
  },
  'turkish-hits': {
    seeds: TURKISH_HITS_SEED,
    outPath: path.join(root, 'shared', 'catalog', 'turkish-hits.json'),
    country: 'TR',
    minTarget: 170,
    meetsTarget: (list) => list.length >= 170,
  },
  'turkish-rap-oldschool': {
    seeds: TURKISH_RAP_OLDSCHOOL_SEED,
    outPath: path.join(root, 'shared', 'catalog', 'turkish-rap-oldschool.json'),
    country: 'TR',
    minTarget: 145,
    meetsTarget: (list) => list.length >= 145,
  },
  'turkish-rap-newschool': {
    seeds: TURKISH_RAP_NEWSCHOOL_SEED,
    outPath: path.join(root, 'shared', 'catalog', 'turkish-rap-newschool.json'),
    country: 'TR',
    minTarget: 100,
    meetsTarget: (list) => list.length >= 100,
  },
  'rock-metal': {
    seeds: ROCK_METAL_SEED,
    outPath: path.join(root, 'shared', 'catalog', 'rock-metal.json'),
    country: 'US',
    minTarget: 85,
    meetsTarget: (list) => list.length >= 85,
  },
  'cinema-tv': {
    seeds: CINEMA_TV_SEED,
    outPath: path.join(root, 'shared', 'catalog', 'cinema-tv.json'),
    country: 'US',
    minTarget: 55,
    meetsTarget: (list) => list.length >= 55,
  },
  'electronic-club': {
    seeds: ELECTRONIC_CLUB_SEED,
    outPath: path.join(root, 'shared', 'catalog', 'electronic-club.json'),
    country: 'US',
    minTarget: 75,
    meetsTarget: (list) => list.length >= 75,
  },
  'turkish-arabesk': {
    seeds: TURKISH_ARABESK_SEED,
    outPath: path.join(root, 'shared', 'catalog', 'turkish-arabesk.json'),
    country: 'TR',
    minTarget: 70,
    meetsTarget: (list) => list.length >= 70,
  },
};

const activeCfg = PACK_CONFIGS[PACK_ID];
if (!activeCfg) {
  console.error(`Unknown pack "${PACK_ID}". Expected one of: ${Object.keys(PACK_CONFIGS).join(', ')}`);
  process.exit(1);
}

const SEEDS = activeCfg.seeds;
const outPath = activeCfg.outPath;
const COUNTRY = activeCfg.country;

const BASE_DELAY_MS = 3800;
const RUN_ALL = process.argv.includes('--all');

const BANNED_KEYWORDS = [
  'karaoke',
  'tribute',
  'lullaby',
  'ringtone',
  '8-bit',
  'midi',
  'kidz bop',
  'originally performed',
  'performed by',
  'made famous',
  'piano version',
  'music box',
  'soundalike',
  'backing track',
  'instrumental version',
  'cover band',
];

function clean(str) {
  return String(str || '')
    .replace(/[ıİ]/g, 'i')
    .replace(/[şŞ]/g, 's')
    .replace(/[ğĞ]/g, 'g')
    .replace(/[çÇ]/g, 'c')
    .replace(/[öÖ]/g, 'o')
    .replace(/[üÜ]/g, 'u')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function makeSlug(artist, title) {
  return clean(`${artist}-${title}`).replace(/\s+/g, '-').slice(0, 64);
}

function getDecade(year) {
  return `${Math.floor(year / 10) * 10}s`;
}

function scoreCandidate(seed, candidate) {
  if (!candidate?.previewUrl || !candidate?.trackId) return -1000;
  const trackLow = String(candidate.trackName || '').toLowerCase();
  const artistLow = String(candidate.artistName || '').toLowerCase();
  const albumLow = String(candidate.collectionName || '').toLowerCase();

  for (const bad of BANNED_KEYWORDS) {
    if (trackLow.includes(bad) || artistLow.includes(bad) || albumLow.includes(bad)) {
      return -1000;
    }
  }

  const wantedTitle = clean(seed.searchTitle || seed.title);
  const candTitle = clean(candidate.trackName);
  const wantedArtist = clean(seed.artist.split('&')[0]);
  const candArtist = clean(candidate.artistName);

  if (!candTitle || !candArtist) return -500;

  let score = 0;

  if (candTitle === wantedTitle) score += 60;
  else return -200; // strict: no partial title matches (avoids "Kukla" vs "Kuklalar", "Hiç" vs "Hiç Işık Yok")

  if (/\b(remix|dub|live|acoustic|akustik|instrumental|enstrumantal|karaoke|parodi|groovypedia|itunes originals|piano & a microphone|on vacation|radio edit|radio mix|extended|version|versiyon|bubbling mix|club mix|demo|canli|sped up|slowed)\b/i.test(trackLow) &&
      !/\b(remix|dub|live|acoustic|akustik|instrumental|radio edit|version|versiyon|mix|demo)\b/i.test(String(seed.title).toLowerCase())) {
    return -300;
  }

  const artistWords = wantedArtist.split(' ').filter((w) => w.length > 2);
  if (candArtist === clean(seed.artist) || candArtist === wantedArtist) {
    score += 50;
  } else if (candArtist.includes(wantedArtist) || wantedArtist.includes(candArtist)) {
    score += 35;
  } else if (artistWords.length && artistWords.every((w) => candArtist.includes(w))) {
    score += 25;
  } else {
    return -200;
  }

  if (!wantedTitle.includes('live') && trackLow.includes('live')) score -= 18;
  if (!wantedTitle.includes('remix') && trackLow.includes('remix')) score -= 14;
  if (!wantedTitle.includes('acoustic') && trackLow.includes('acoustic')) score -= 15;
  if (trackLow.includes('sped up') || trackLow.includes('slowed')) score -= 25;

  return score;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchItunes(term, limit = 25, attempt = 1) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}&country=${COUNTRY}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'HitLineCatalogBuilder/1.0' },
  });
  if ((res.status === 403 || res.status === 429) && attempt === 1) {
    console.warn(`Rate limited (${res.status}) for "${term}". Waiting 12000ms (single retry)...`);
    await sleep(12000);
    return fetchItunes(term, limit, 2);
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${term}`);
  }
  const data = await res.json();
  return Array.isArray(data.results) ? data.results : [];
}

function buildEntry(seed, best) {
  const title = seed.displayTitle || seed.title;
  const artwork = best.artworkUrl100
    ? best.artworkUrl100.replace('100x100bb', '600x600bb')
    : '';
  return {
    id: makeSlug(seed.artist, title),
    title,
    artist: seed.artist,
    year: seed.year,
    decade: getDecade(seed.year),
    genre: seed.genre,
    aliases: seed.aliases || [],
    itunesId: best.trackId,
    previewUrl: best.previewUrl,
    artworkUrl: artwork,
    appleMusicUrl: best.trackViewUrl || `https://music.apple.com/us/song/${best.trackId}`,
    spotifySearchUrl: `https://open.spotify.com/search/${encodeURIComponent(`${seed.artist} ${title}`)}`,
  };
}

function saveCatalog(byId) {
  const seenItunes = new Set();
  const list = [];
  for (const item of byId.values()) {
    if (seenItunes.has(item.itunesId)) continue;
    seenItunes.add(item.itunesId);
    list.push(item);
  }
  list.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
  fs.writeFileSync(outPath, JSON.stringify(list, null, 2) + '\n', 'utf8');
  return list;
}

function meetsTarget(list) {
  return activeCfg.meetsTarget(list);
}

async function main() {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  let existing = [];
  if (fs.existsSync(outPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    } catch {
      existing = [];
    }
  }
  const byId = new Map(existing.map((e) => [e.id, e]));

  const missingSeeds = SEEDS.filter((s) => {
    const id = makeSlug(s.artist, s.displayTitle || s.title);
    return !byId.has(id);
  });

  // Group all missing seeds by primary artist
  const groupsMap = new Map();
  for (const seed of missingSeeds) {
    const primaryArtist = seed.artist.split('&')[0].trim();
    if (!groupsMap.has(primaryArtist)) groupsMap.set(primaryArtist, []);
    groupsMap.get(primaryArtist).push(seed);
  }

  // Sort groups: multi-hit artists first (newest decade first), then single-hit artists (newest decade first)
  const groups = Array.from(groupsMap.entries()).map(([artist, seeds]) => {
    const maxYear = Math.max(...seeds.map((s) => s.year));
    return { artist, seeds, maxYear };
  });

  groups.sort((a, b) => {
    const aMulti = a.seeds.length >= 2 ? 1 : 0;
    const bMulti = b.seeds.length >= 2 ? 1 : 0;
    if (aMulti !== bMulti) return bMulti - aMulti;
    if (aMulti && a.seeds.length !== b.seeds.length) return b.seeds.length - a.seeds.length;
    return b.maxYear - a.maxYear;
  });

  console.log(
    `[${PACK_ID}] Total seeds: ${SEEDS.length}, cached: ${byId.size}, remaining: ${missingSeeds.length} across ${groups.length} artist groups`
  );

  const failed = [];

  for (let i = 0; i < groups.length; i++) {
    const { artist, seeds } = groups[i];
    const isMulti = seeds.length >= 2;
    const query = isMulti
      ? artist
      : `${artist} ${seeds[0].searchTitle || seeds[0].title}`;
    const limit = isMulti ? 200 : 10;

    let candidates = [];
    try {
      candidates = await fetchItunes(query, limit);
    } catch (err) {
      console.warn(`Lookup failed (${artist}):`, err.message);
      for (const s of seeds) failed.push(`${s.artist} - ${s.title}`);
      await sleep(BASE_DELAY_MS);
      continue;
    }

    let addedHere = 0;
    for (const seed of seeds) {
      const id = makeSlug(seed.artist, seed.displayTitle || seed.title);
      let best = null;
      let bestScore = 0;
      for (const c of candidates) {
        const sc = scoreCandidate(seed, c);
        if (sc > bestScore) {
          bestScore = sc;
          best = c;
        }
      }
      if (best && bestScore >= 40) {
        byId.set(id, buildEntry(seed, best));
        addedHere++;
      } else {
        failed.push(`${seed.artist} - ${seed.title}`);
      }
    }

    if (addedHere > 0) {
      const saved = saveCatalog(byId);
      console.log(
        `[${i + 1}/${groups.length}] ${artist}: +${addedHere}/${seeds.length} -> total ${saved.length}`
      );
      if (!RUN_ALL && meetsTarget(saved)) {
        console.log('Target catalog balance reached! Stopping cleanly.');
        break;
      }
    } else {
      console.log(`[${i + 1}/${groups.length}] ${artist}: +0/${seeds.length}`);
    }

    if (i < groups.length - 1) {
      await sleep(BASE_DELAY_MS);
    }
  }

  const finalCatalog = saveCatalog(byId);
  console.log(`\nHydration complete! Saved ${finalCatalog.length} songs to ${outPath}`);
  if (failed.length) {
    console.log(`Unmatched (${failed.length}):`, failed);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
