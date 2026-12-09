// Audits catalogs against live iTunes lookup; with --fix removes entries whose real track is a
// remix/live/instrumental/etc., or whose real title/artist differs from the curated seed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = process.argv.includes('--fix');
const PACKS = [
  ['world-hits', 'US'],
  ['turkish-hits', 'TR'],
  ['turkish-rap-oldschool', 'TR'],
  ['turkish-rap-newschool', 'TR'],
];
const ERA_LIMITS = { 'turkish-rap-oldschool': [1990, 2019], 'turkish-rap-newschool': [2017, 2030] };

const clean = (s) =>
  String(s || '')
    .replace(/[ıİ]/g, 'i').replace(/[şŞ]/g, 's').replace(/[ğĞ]/g, 'g')
    .replace(/[çÇ]/g, 'c').replace(/[öÖ]/g, 'o').replace(/[üÜ]/g, 'u')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const badRe = /\b(remix|dub|live|acoustic|akustik|karaoke|instrumental|enstrumantal|sped|slowed|parodi|cover|tribute|piano|radio\s+mix|radio\s+edit|extended|itunes\s+originals|club\s+mix|demo|on\s+vacation|bubbling\s+mix|canli|version|versiyon)\b/i;

for (const [pack, country] of PACKS) {
  const file = path.join(root, 'shared', 'catalog', `${pack}.json`);
  const list = JSON.parse(fs.readFileSync(file, 'utf8'));
  const map = new Map();
  for (let i = 0; i < list.length; i += 100) {
    const ids = list.slice(i, i + 100).map((x) => x.itunesId).join(',');
    const res = await fetch(`https://itunes.apple.com/lookup?id=${ids}&country=${country}`).then((r) => r.json());
    for (const it of res.results || []) if (it.trackId) map.set(it.trackId, it);
    await new Promise((r) => setTimeout(r, 900));
  }
  const bad = new Set();
  for (const s of list) {
    const it = map.get(s.itunesId);
    const lim = ERA_LIMITS[pack];
    if (lim && (s.year < lim[0] || s.year > lim[1])) bad.add(s.id);
    if (!it) continue; // lookup gaps in another storefront: keep (HEAD check already passed)
    const realT = it.trackName || '';
    const ct = clean(realT);
    const st = clean(s.title);
    const badVersion = badRe.test(realT) && !badRe.test(s.title);
    const titleMismatch = ct !== st && !(ct.startsWith(st) && ct.length - st.length <= 3);
    const artistMismatch = !clean(it.artistName).includes(clean(s.artist.split('&')[0]).split(' ')[0]);
    if (badVersion || titleMismatch || artistMismatch) {
      bad.add(s.id);
      console.log(`[${pack}] BAD ${s.artist} - ${s.title} => ${it.artistName} - ${realT}`);
    }
  }
  console.log(`[${pack}] ${list.length} songs, flagged ${bad.size}`);
  if (FIX && bad.size) {
    fs.writeFileSync(file, JSON.stringify(list.filter((s) => !bad.has(s.id)), null, 2) + '\n', 'utf8');
  }
}
