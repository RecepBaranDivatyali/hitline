import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSongGenreBucket } from '../shared/engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const PACK_SPECS = [
  {
    id: 'world-hits',
    file: 'world-hits.json',
    minSongs: 380,
    requiredDecades: ['1950s', '1960s', '1970s', '1980s', '1990s', '2000s', '2010s', '2020s'],
  },
  {
    id: 'turkish-hits',
    file: 'turkish-hits.json',
    minSongs: 150,
    requiredDecades: ['1970s', '1980s', '1990s', '2000s', '2010s', '2020s'],
  },
  {
    id: 'turkish-rap-oldschool',
    file: 'turkish-rap-oldschool.json',
    minSongs: 120,
    requiredDecades: ['1990s', '2000s', '2010s'],
  },
  {
    id: 'turkish-rap-newschool',
    file: 'turkish-rap-newschool.json',
    minSongs: 80,
    requiredDecades: ['2010s', '2020s'],
  },
  {
    id: 'rock-metal',
    file: 'rock-metal.json',
    minSongs: 90,
    requiredDecades: ['1960s', '1970s', '1980s', '1990s', '2000s', '2010s'],
  },
  {
    id: 'cinema-tv',
    file: 'cinema-tv.json',
    minSongs: 60,
    requiredDecades: ['1960s', '1970s', '1980s', '1990s', '2000s', '2010s', '2020s'],
  },
  {
    id: 'electronic-club',
    file: 'electronic-club.json',
    minSongs: 75,
    requiredDecades: ['1970s', '1980s', '1990s', '2000s', '2010s', '2020s'],
  },
  {
    id: 'turkish-arabesk',
    file: 'turkish-arabesk.json',
    minSongs: 65,
    requiredDecades: ['1970s', '1980s', '1990s', '2000s'],
  },
];

const errors = [];

for (const spec of PACK_SPECS) {
  const catalogPath = path.join(root, 'shared', 'catalog', spec.file);
  if (!fs.existsSync(catalogPath)) {
    errors.push(`[${spec.id}] Catalog missing at ${catalogPath}`);
    continue;
  }

  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const ids = new Set();
  const itunesIds = new Set();
  const decades = new Map();
  const genreBuckets = new Map();

  for (const song of catalog) {
    if (!song.id || !song.title || !song.artist) {
      errors.push(`[${spec.id}] Missing core fields on ${JSON.stringify(song)}`);
    }
    if (!Number.isInteger(song.year) || song.year < 1950 || song.year > 2026) {
      errors.push(`[${spec.id}] Invalid year (${song.year}) on ${song.id}`);
    }
    if (!song.previewUrl || !song.previewUrl.startsWith('https://')) {
      errors.push(`[${spec.id}] Missing or non-HTTPS previewUrl on ${song.id}`);
    }
    if (!song.artworkUrl || !song.artworkUrl.startsWith('https://')) {
      errors.push(`[${spec.id}] Missing or non-HTTPS artworkUrl on ${song.id}`);
    }
    if (!song.spotifySearchUrl || !song.appleMusicUrl) {
      errors.push(`[${spec.id}] Missing music links on ${song.id}`);
    }
    if (ids.has(song.id)) errors.push(`[${spec.id}] Duplicate id: ${song.id}`);
    ids.add(song.id);

    if (itunesIds.has(song.itunesId)) errors.push(`[${spec.id}] Duplicate itunesId: ${song.itunesId} (${song.id})`);
    itunesIds.add(song.itunesId);

    const dec = `${Math.floor(song.year / 10) * 10}s`;
    if (song.decade !== dec) {
      errors.push(`[${spec.id}] Decade mismatch on ${song.id}: got ${song.decade}, expected ${dec}`);
    }
    decades.set(dec, (decades.get(dec) || 0) + 1);

    const bucket = getSongGenreBucket(song);
    genreBuckets.set(bucket, (genreBuckets.get(bucket) || 0) + 1);
  }

  for (const d of spec.requiredDecades) {
    if (!decades.get(d)) errors.push(`[${spec.id}] Missing songs for decade ${d}`);
  }

  if (catalog.length < spec.minSongs) {
    errors.push(`[${spec.id}] Catalog too small: ${catalog.length} songs (expected >= ${spec.minSongs})`);
  }

  console.log(`[${spec.id}] ${catalog.length} songs`);
  console.log('  Decades:', Object.fromEntries([...decades.entries()].sort()));
  console.log('  Genres:', Object.fromEntries([...genreBuckets.entries()].sort()));
}

if (errors.length) {
  console.error('\nVerification failed:\n' + errors.join('\n'));
  process.exit(1);
}

console.log(`\nAll ${PACK_SPECS.length} catalog packs verified PASSED!`);
