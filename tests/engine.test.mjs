import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPlayerMidMatch,
  advanceTurn,
  awardHonorBonus,
  buildDailyDeck,
  buyCardWithTokens,
  collectMatchSongIds,
  createMatchState,
  filterCatalogByGenre,
  forceSkipTurn,
  getSongGenreBucket,
  isSlotValidForYear,
  passChallenge,
  placeCard,
  removePlayerMidMatch,
  revealTurn,
  sanitizeStateForClient,
  skipCurrentSong,
  spreadByArtist,
  submitChallenge,
} from '../shared/engine.js';
import { evaluateArtistTitleGuess, isCloseMatch } from '../shared/fuzzy.js';

function makeSong(id, title, artist, year, aliases = []) {
  return {
    id,
    title,
    artist,
    year,
    decade: `${Math.floor(year / 10) * 10}s`,
    genre: 'Pop',
    aliases,
    itunesId: Number(String(year) + id.replace(/\D/g, '').padEnd(3, '1').slice(0, 3)),
    previewUrl: `https://example.com/${id}.m4a`,
    artworkUrl: `https://example.com/${id}.jpg`,
    appleMusicUrl: `https://music.apple.com/${id}`,
    spotifySearchUrl: `https://open.spotify.com/search/${id}`,
  };
}

const SAMPLE_CATALOG = [
  makeSong('s1', 'Johnny B. Goode', 'Chuck Berry', 1958),
  makeSong('s2', 'Yesterday', 'The Beatles', 1965, ['Beatles']),
  makeSong('s3', 'Bohemian Rhapsody', 'Queen', 1975),
  makeSong('s4', 'Dancing Queen', 'ABBA', 1976),
  makeSong('s5', 'Billie Jean', 'Michael Jackson', 1983),
  makeSong('s6', 'Like a Virgin', 'Madonna', 1984),
  makeSong('s7', 'Smells Like Teen Spirit', 'Nirvana', 1991),
  makeSong('s8', 'Wonderwall', 'Oasis', 1995),
  makeSong('s9', 'Crazy in Love', 'Beyoncé', 2003, ['Beyonce']),
  makeSong('s10', 'Rolling in the Deep', 'Adele', 2010),
  makeSong('s11', 'Uptown Funk', 'Mark Ronson', 2014, ['Bruno Mars']),
  makeSong('s12', 'Blinding Lights', 'The Weeknd', 2019, ['Weeknd']),
  makeSong('s13', 'As It Was', 'Harry Styles', 2022),
  makeSong('s14', 'Espresso', 'Sabrina Carpenter', 2024),
  makeSong('s15', 'We Will Rock You', 'Queen', 1977),
];

test('isSlotValidForYear handles boundaries and equal years', () => {
  const timeline = [{ year: 1975 }, { year: 1991 }, { year: 2010 }];
  assert.equal(isSlotValidForYear(timeline, 0, 1965), true);
  assert.equal(isSlotValidForYear(timeline, 0, 1975), true);
  assert.equal(isSlotValidForYear(timeline, 1, 1975), true);
  assert.equal(isSlotValidForYear(timeline, 1, 1983), true);
  assert.equal(isSlotValidForYear(timeline, 1, 1991), true);
  assert.equal(isSlotValidForYear(timeline, 1, 1992), false);
  assert.equal(isSlotValidForYear(timeline, 3, 2010), true);
  assert.equal(isSlotValidForYear(timeline, 3, 2024), true);
  assert.equal(isSlotValidForYear(timeline, 3, 2009), false);
});

test('fuzzy matcher normalizes accents, prefixes, typos, and aliases', () => {
  assert.equal(isCloseMatch('beyonce', 'Beyoncé'), true);
  assert.equal(isCloseMatch('beatles', 'The Beatles'), true);
  assert.equal(isCloseMatch('Bohemian Rapsody', 'Bohemian Rhapsody'), true);
  const res = evaluateArtistTitleGuess('Beyonce', 'crazy in luv', SAMPLE_CATALOG[8]);
  assert.equal(res.artistMatched, true);
  assert.equal(res.titleMatched, true);
  assert.equal(res.bothMatched, true);
});

test('classic mode challenge steal & active correct resolution', () => {
  // Deterministic catalog order:
  // P1 anchor: s1 (1958), P2 anchor: s2 (1965), first card: s3 (1975)
  const state = createMatchState({
    mode: 'party',
    catalog: SAMPLE_CATALOG,
    players: [
      { id: 'p1', name: 'Alice' },
      { id: 'p2', name: 'Bob' },
    ],
    ruleset: 'classic',
    targetCards: 5,
    startingTokens: 2,
    rng: () => 0.999, // keeps reversed deterministic order or predictable
  });

  // Override timelines & currentCard explicitly for crisp test assertions
  state.players[0].timeline = [SAMPLE_CATALOG[2]]; // 1975
  state.players[1].timeline = [SAMPLE_CATALOG[6]]; // 1991
  state.currentCard = SAMPLE_CATALOG[4]; // Billie Jean 1983

  // Alice places BEFORE 1975 (slot 0) -> wrong (1983 > 1975)
  placeCard(state, 'p1', 0);
  assert.equal(state.phase, 'challenging');

  // Bob cannot challenge slot 0 (Alice's slot)
  assert.throws(() => submitChallenge(state, 'p2', 0), { code: 'SLOT_TAKEN' });

  // Bob challenges slot 1 (After 1975) -> right! Auto-reveals since all opponents acted
  submitChallenge(state, 'p2', 1);
  assert.equal(state.phase, 'revealed');
  assert.equal(state.lastResolution.outcome, 'stolen');
  assert.equal(state.lastResolution.stolenBy, 'p2');
  assert.equal(state.players[1].timeline.length, 2);
  assert.equal(state.players[1].tokens, 1); // spent 1 token
  assert.equal(state.players[0].timeline.length, 1);
});

test('classic mode tokens: bonus cap at 5, skip (-1), buy card (-3)', () => {
  const state = createMatchState({
    mode: 'party',
    catalog: SAMPLE_CATALOG,
    players: [
      { id: 'p1', name: 'Alice' },
      { id: 'p2', name: 'Bob' },
    ],
    ruleset: 'classic',
    targetCards: 10,
    startingTokens: 4,
  });

  const firstId = state.currentCard.id;
  skipCurrentSong(state, 'p1');
  assert.equal(state.players[0].tokens, 3);
  assert.notEqual(state.currentCard.id, firstId);

  buyCardWithTokens(state, 'p1');
  assert.equal(state.players[0].tokens, 0);
  assert.equal(state.players[0].timeline.length, 2);

  // Verify token cap at 5 via honor bonus
  state.players[0].tokens = 5;
  state.currentCard = SAMPLE_CATALOG[13]; // 2024
  state.players[0].timeline = [SAMPLE_CATALOG[0]]; // 1958
  placeCard(state, 'p1', 1);
  passChallenge(state, 'p2');
  assert.equal(state.phase, 'revealed');
  awardHonorBonus(state, true);
  assert.equal(state.players[0].tokens, 5);
});

test('simple mode disables tokens and skips challenge phase', () => {
  const state = createMatchState({
    mode: 'party',
    catalog: SAMPLE_CATALOG,
    players: [
      { id: 'p1', name: 'Alice' },
      { id: 'p2', name: 'Bob' },
    ],
    ruleset: 'simple',
  });
  assert.throws(() => skipCurrentSong(state, 'p1'), { code: 'TOKENS_DISABLED' });
  placeCard(state, 'p1', 0);
  assert.equal(state.phase, 'revealed');
  advanceTurn(state);
  assert.equal(state.phase, 'listening');
  assert.equal(state.activePlayerIndex, 1);
});

test('daily challenge deck is deterministic per date', () => {
  const deckA = buildDailyDeck(SAMPLE_CATALOG, '2026-12-03');
  const deckB = buildDailyDeck(SAMPLE_CATALOG, '2026-12-03');
  const deckC = buildDailyDeck(SAMPLE_CATALOG, '2026-12-04');
  assert.deepEqual(
    deckA.map((s) => s.id),
    deckB.map((s) => s.id)
  );
  assert.equal(deckA.length, Math.min(18, SAMPLE_CATALOG.length));
  assert.notDeepEqual(
    deckA.map((s) => s.id),
    deckC.map((s) => s.id)
  );
});

test('sanitizeStateForClient strips hidden song metadata before reveal', () => {
  const state = createMatchState({
    mode: 'online',
    catalog: SAMPLE_CATALOG,
    players: [
      { id: 'p1', name: 'Alice', isHost: true },
      { id: 'p2', name: 'Bob' },
    ],
    ruleset: 'classic',
  });

  const hiddenView = sanitizeStateForClient(state, 'p2');
  assert.equal(hiddenView.currentCard.hidden, true);
  assert.ok(hiddenView.currentCard.previewUrl);
  assert.equal(hiddenView.currentCard.title, undefined);
  assert.equal(hiddenView.currentCard.artist, undefined);
  assert.equal(hiddenView.currentCard.year, undefined);
  assert.equal(hiddenView.currentCard.artworkUrl, undefined);

  placeCard(state, 'p1', 0);
  passChallenge(state, 'p2');
  assert.equal(state.phase, 'revealed');

  const revealedView = sanitizeStateForClient(state, 'p2');
  assert.equal(revealedView.currentCard.hidden, false);
  assert.ok(revealedView.currentCard.title);
  assert.ok(revealedView.currentCard.year);
});

test('Artist+Title bonus (+1 token) requires correct year placement in both typed and honor modes', () => {
  const state = createMatchState({
    mode: 'party',
    catalog: SAMPLE_CATALOG,
    players: [
      { id: 'p1', name: 'Alice' },
      { id: 'p2', name: 'Bob' },
    ],
    ruleset: 'classic',
    startingTokens: 2,
    bonusMode: 'type',
  });
  state.players[0].timeline = [SAMPLE_CATALOG[2]]; // 1975
  state.currentCard = SAMPLE_CATALOG[4]; // Michael Jackson - Billie Jean (1983)

  // Place BEFORE 1975 (wrong year), even with exact artist + title -> 0 tokens
  placeCard(state, 'p1', 0, { artist: 'Michael Jackson', title: 'Billie Jean' });
  passChallenge(state, 'p2');
  assert.equal(state.phase, 'revealed');
  assert.equal(state.lastResolution.outcome, 'missed');
  assert.equal(state.lastResolution.typedBonus.bothMatched, true);
  assert.equal(state.lastResolution.bonusAwarded, false);
  assert.equal(state.players[0].tokens, 2);

  // Honor bonus also refused when placement missed
  awardHonorBonus(state, true);
  assert.equal(state.lastResolution.honorGranted, false);
  assert.equal(state.players[0].tokens, 2);

  // Subsequent turn with correct placement + exact guess -> +1 token
  advanceTurn(state);
  state.players[1].timeline = [SAMPLE_CATALOG[2]]; // 1975
  state.currentCard = SAMPLE_CATALOG[4]; // 1983
  placeCard(state, 'p2', 1, { artist: 'Michael Jackson', title: 'Billie Jean' });
  passChallenge(state, 'p1');
  assert.equal(state.phase, 'revealed');
  assert.equal(state.lastResolution.outcome, 'correct');
  assert.equal(state.lastResolution.bonusAwarded, true);
  assert.equal(state.players[1].tokens, 3);
});

test('createMatchState prioritizes unseen songs over recentSongIds with FIFO wrap-around', () => {
  const catalog20 = Array.from({ length: 20 }, (_, i) =>
    makeSong(`s${i + 1}`, `Title ${i + 1}`, `Artist ${i + 1}`, 1970 + i)
  );
  const recentIds = catalog20.slice(0, 10).map((s) => s.id); // s1 (oldest) .. s10 (newest)

  const state = createMatchState({
    mode: 'party',
    catalog: catalog20,
    players: [
      { id: 'p1', name: 'P1' },
      { id: 'p2', name: 'P2' },
    ],
    recentSongIds: recentIds,
  });

  // First 10 songs dealt (p1 start, p2 start, currentCard + first 7 deck items) must all be unseen s11..s20
  const dealtIds = collectMatchSongIds(state);
  assert.equal(dealtIds.length, 3);
  for (const id of dealtIds) {
    assert.ok(!recentIds.includes(id), `Expected unseen song, got recent ${id}`);
  }
  const firstTen = [...dealtIds, ...state.deck.slice(0, 7).map((c) => c.id)];
  assert.deepEqual(new Set(firstTen), new Set(catalog20.slice(10).map((s) => s.id)));

  // Recycled tail should serve oldest-played (s1..s5) ahead of newest-played (s6..s10)
  const recycledTail = state.deck.slice(7).map((c) => c.id);
  assert.equal(recycledTail.length, 10);
  const indices = recycledTail.map((id) => recentIds.indexOf(id));
  assert.deepEqual(indices, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('spreadByArtist separates consecutive songs from the same artist', () => {
  const clustered = [
    makeSong('a1', 'Song A1', 'Artist A', 1980),
    makeSong('a2', 'Song A2', 'Artist A', 1981),
    makeSong('a3', 'Song A3', 'Artist A', 1982),
    makeSong('b1', 'Song B1', 'Artist B', 1983),
    makeSong('b2', 'Song B2', 'Artist B', 1984),
    makeSong('b3', 'Song B3', 'Artist B', 1985),
    makeSong('c1', 'Song C1', 'Artist C', 1986),
    makeSong('c2', 'Song C2', 'Artist C', 1987),
    makeSong('c3', 'Song C3', 'Artist C', 1988),
    makeSong('d1', 'Song D1', 'Artist D', 1989),
    makeSong('d2', 'Song D2', 'Artist D', 1990),
    makeSong('d3', 'Song D3', 'Artist D', 1991),
    makeSong('e1', 'Song E1', 'Artist E', 1992),
    makeSong('e2', 'Song E2', 'Artist E', 1993),
    makeSong('e3', 'Song E3', 'Artist E', 1994),
    makeSong('f1', 'Song F1', 'Artist F', 1995),
    makeSong('f2', 'Song F2', 'Artist F', 1996),
    makeSong('f3', 'Song F3', 'Artist F', 1997),
  ];

  const spread = spreadByArtist(clustered, 5);
  assert.equal(spread.length, clustered.length);
  for (let i = 0; i < spread.length; i += 1) {
    for (let j = i + 1; j <= Math.min(spread.length - 1, i + 5); j += 1) {
      assert.notEqual(
        spread[i].artist,
        spread[j].artist,
        `Found same artist "${spread[i].artist}" within gap 5 at indices ${i} and ${j}`
      );
    }
  }
});

test('Turkish fuzzy normalization matches ı/İ/ş/ğ/ç/ö/ü against ASCII equivalents', () => {
  const trSong = makeSong('tr1', 'Bir Pesimistin Gözyaşları', 'Şebnem Ferah', 2004, ['Barış Manço']);
  const matchAscii = evaluateArtistTitleGuess('Sebnem Ferah', 'Bir Pesimistin Gozyaslari', trSong);
  assert.equal(matchAscii.artistMatched, true);
  assert.equal(matchAscii.titleMatched, true);
  assert.equal(matchAscii.bothMatched, true);

  const matchPartial = evaluateArtistTitleGuess('Baris Manco', 'Bir Pesimistin Gozyaslari', trSong);
  assert.equal(matchPartial.bothMatched, true);
});

test('getSongGenreBucket, filterCatalogByGenre, and createMatchState pack/genre filters work cleanly', () => {
  const mixed = [
    { ...makeSong('r1', 'Med Cezir', 'Ceza', 2002), genre: 'Old School Rap' },
    { ...makeSong('r2', 'Neyim Var Ki', 'Ceza', 2004), genre: 'Old School Rap' },
    { ...makeSong('r3', 'Vasiyet', 'Sagopa', 2005), genre: 'Old School Rap' },
    { ...makeSong('r4', 'Baytar', 'Sagopa', 2006), genre: 'Old School Rap' },
    { ...makeSong('k1', 'Cambaz', 'Mor ve Ötesi', 2004), genre: 'Turkish Rock' },
    { ...makeSong('k2', 'Her Şeyi Yak', 'Duman', 2002), genre: 'Anatolian Rock' },
    { ...makeSong('p1', 'Kuzu Kuzu', 'Tarkan', 2001), genre: 'Turkish Pop' },
    { ...makeSong('a1', 'Affet', 'Müslüm Gürses', 2006), genre: 'Arabesk' },
  ];

  assert.equal(getSongGenreBucket(mixed[0]), 'hiphop');
  assert.equal(getSongGenreBucket(mixed[4]), 'rock');
  assert.equal(getSongGenreBucket(mixed[5]), 'anatolian-rock');
  assert.equal(getSongGenreBucket(mixed[6]), 'pop');
  assert.equal(getSongGenreBucket(mixed[7]), 'arabesk-folk');
  assert.equal(getSongGenreBucket({ genre: 'Metal' }), 'metal-punk');
  assert.equal(getSongGenreBucket({ genre: 'Indie Rock' }), 'indie-alt');
  assert.equal(getSongGenreBucket({ genre: 'Disco' }), 'funk-disco');
  assert.equal(getSongGenreBucket({ genre: 'Soundtrack' }), 'soundtrack');
  assert.equal(getSongGenreBucket({ genre: 'K-Pop' }), 'latin-global');
  assert.equal(getSongGenreBucket({ genre: 'Jazz' }), 'jazz-reggae');

  const rapOnly = filterCatalogByGenre(mixed, 'hiphop');
  assert.equal(rapOnly.length, 4);

  const state = createMatchState({
    mode: 'party',
    catalog: mixed,
    packId: 'turkish-hits',
    genre: 'hiphop',
    players: [
      { id: 'p1', name: 'A' },
      { id: 'p2', name: 'B' },
    ],
  });
  assert.equal(state.packId, 'turkish-hits');
  assert.equal(state.genre, 'hiphop');
  const dealt = collectMatchSongIds(state);
  assert.equal(dealt.length, 3);
  for (const id of dealt) {
    assert.ok(id.startsWith('r'), `Expected hiphop song, got ${id}`);
  }
});

test('collectMatchSongIds includes skipped/discarded songs and avoids repeats across consecutive matches', () => {
  const catalog60 = Array.from({ length: 60 }, (_, idx) =>
    makeSong(`m${idx + 1}`, `Track ${idx + 1}`, `Artist ${idx + 1}`, 1965 + idx)
  );
  let deviceHistory = [];
  const seenAcrossMatches = new Set();

  for (let matchIdx = 0; matchIdx < 5; matchIdx += 1) {
    const state = createMatchState({
      mode: 'party',
      catalog: catalog60,
      players: [
        { id: 'p1', name: 'P1' },
        { id: 'p2', name: 'P2' },
      ],
      recentSongIds: deviceHistory,
    });
    // Simulate skipping current song so it lands in discardPile
    const skippedId = state.currentCard.id;
    skipCurrentSong(state, 'p1');
    const matchIds = collectMatchSongIds(state);
    assert.ok(matchIds.includes(skippedId), 'Skipped song in discardPile must be recorded');

    for (const id of matchIds) {
      assert.ok(!seenAcrossMatches.has(id), `Song ${id} repeated within 5 consecutive matches`);
      seenAcrossMatches.add(id);
    }
    deviceHistory = [...deviceHistory, ...matchIds];
  }
  assert.equal(seenAcrossMatches.size, 20);
});

test('forceSkipTurn, addPlayerMidMatch (lowest deck count), and removePlayerMidMatch handle live room changes', () => {
  const catalog30 = Array.from({ length: 30 }, (_, i) =>
    makeSong(`m${i + 1}`, `Title ${i + 1}`, `Artist ${i + 1}`, 1965 + i * 2)
  );
  const state = createMatchState({
    mode: 'online',
    catalog: catalog30,
    players: [
      { id: 'p1', name: 'Host', isHost: true },
      { id: 'p2', name: 'Bob' },
    ],
    ruleset: 'classic',
    startingTokens: 2,
    targetCards: 10,
  });

  // Give p1 4 cards and p2 3 cards -> lowest deck count is 3
  while (state.players[0].timeline.length < 4) {
    state.players[0].timeline.push(state.deck.shift());
  }
  while (state.players[1].timeline.length < 3) {
    state.players[1].timeline.push(state.deck.shift());
  }

  // Late-joining p3 starts with 3 sorted cards and 2 tokens
  addPlayerMidMatch(state, { id: 'p3', name: 'Charlie' }, 2);
  assert.equal(state.players.length, 3);
  const charlie = state.players[2];
  assert.equal(charlie.timeline.length, 3);
  assert.equal(charlie.tokens, 2);
  assert.ok(
    charlie.timeline[0].year <= charlie.timeline[1].year &&
      charlie.timeline[1].year <= charlie.timeline[2].year,
    'Late-joiner initial timeline must be sorted chronologically'
  );

  // forceSkipTurn skips p1 without deducting tokens
  const p1TokensBefore = state.players[0].tokens;
  const firstCardId = state.currentCard.id;
  forceSkipTurn(state);
  assert.equal(state.activePlayerIndex, 1); // Bob's turn
  assert.equal(state.players[0].tokens, p1TokensBefore);
  assert.notEqual(state.currentCard.id, firstCardId);
  assert.equal(state.phase, 'listening');

  // Removing active player (Bob, index 1) mid-turn hands turn directly to Charlie (now index 1)
  const bobCardId = state.currentCard.id;
  removePlayerMidMatch(state, 'p2');
  assert.equal(state.players.length, 2);
  assert.equal(state.players[state.activePlayerIndex].id, 'p3');
  assert.equal(state.phase, 'listening');
  assert.notEqual(state.currentCard.id, bobCardId);

  // Removing down to 1 remaining player finishes multiplayer match cleanly
  removePlayerMidMatch(state, 'p3');
  assert.equal(state.players.length, 1);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winnerId, 'p1');
});
