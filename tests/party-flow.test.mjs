import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  advanceTurn,
  awardHonorBonus,
  buyCardWithTokens,
  createMatchState,
  passChallenge,
  placeCard,
  skipCurrentSong,
  submitChallenge,
} from '../shared/engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalogPath = path.resolve(__dirname, '..', 'shared', 'catalog', 'world-hits.json');
const REAL_CATALOG = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

test('end-to-end 3-player single-PC party match with honor bonus, steal, skip, buy-card, and win', () => {
  const byYear = (min, max) => REAL_CATALOG.find((s) => s.year >= min && s.year <= max);
  const state = createMatchState({
    mode: 'party',
    catalog: REAL_CATALOG,
    players: [
      { id: 'p1', name: 'Ece', color: '#fbbf24' },
      { id: 'p2', name: 'Mert', color: '#ec4899' },
      { id: 'p3', name: 'Can', color: '#38bdf8' },
    ],
    ruleset: 'classic',
    targetCards: 5,
    startingTokens: 2,
    bonusMode: 'honor',
  });

  // Verify initial anchors and tokens
  assert.equal(state.players.length, 3);
  assert.ok(state.players.every((p) => p.timeline.length === 1 && p.tokens === 2));

  // Turn 1: P1 places accurately, others pass, P1 gets +1 honor token
  state.players[0].timeline = [byYear(1974, 1976)];
  state.currentCard = byYear(1990, 1995);
  placeCard(state, 'p1', 1); // After ~1975 -> correct
  assert.equal(state.phase, 'challenging');
  passChallenge(state, 'p2');
  passChallenge(state, 'p3');
  assert.equal(state.phase, 'revealed');
  assert.equal(state.lastResolution.outcome, 'correct');
  assert.equal(state.players[0].timeline.length, 2);

  awardHonorBonus(state, true);
  assert.equal(state.players[0].tokens, 3);
  advanceTurn(state);
  assert.equal(state.activePlayerIndex, 1);

  // Turn 2: P2 misses, P3 steals with challenge, P2 does NOT get honor bonus on missed placement
  state.players[1].timeline = [byYear(1980, 1984)];
  state.currentCard = byYear(2015, 2022);
  placeCard(state, 'p2', 0); // Before 1980s -> wrong!
  assert.equal(state.phase, 'challenging');
  submitChallenge(state, 'p3', 1); // After 1980s -> steal!
  passChallenge(state, 'p1');
  assert.equal(state.phase, 'revealed');
  assert.equal(state.lastResolution.outcome, 'stolen');
  assert.equal(state.lastResolution.stolenBy, 'p3');
  assert.equal(state.players[2].timeline.length, 2);
  assert.equal(state.players[2].tokens, 1);

  awardHonorBonus(state, true);
  assert.equal(state.lastResolution.honorGranted, false);
  assert.equal(state.players[1].tokens, 2);
  advanceTurn(state);
  assert.equal(state.activePlayerIndex, 2);

  // Turn 3: P3 skips (-1 token) then passes turn to P1
  const skippedId = state.currentCard.id;
  skipCurrentSong(state, 'p3');
  assert.equal(state.players[2].tokens, 0);
  assert.notEqual(state.currentCard.id, skippedId);
  placeCard(state, 'p3', 0);
  passChallenge(state, 'p1');
  passChallenge(state, 'p2');
  advanceTurn(state);
  assert.equal(state.activePlayerIndex, 0);

  // P1 has 2 cards and 3 tokens -> buys 1 card (3 cards), wins via placements up to 5
  buyCardWithTokens(state, 'p1');
  assert.equal(state.players[0].tokens, 0);
  assert.equal(state.players[0].timeline.length, 3);

  state.players[0].timeline = [
    byYear(1960, 1965),
    byYear(1974, 1976),
    byYear(1985, 1989),
    byYear(2000, 2005),
  ];
  state.currentCard = byYear(2018, 2023);
  placeCard(state, 'p1', 4);
  if (state.phase === 'challenging') {
    passChallenge(state, 'p2');
  }
  if (state.phase === 'challenging') {
    passChallenge(state, 'p3');
  }
  assert.equal(state.phase, 'revealed');
  assert.equal(state.winnerId, 'p1');
  advanceTurn(state);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winnerId, 'p1');
});
