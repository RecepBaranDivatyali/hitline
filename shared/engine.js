import { evaluateArtistTitleGuess } from './fuzzy.js';

export const MAX_TOKENS = 5;
export const MAX_PLAYERS = 8;

export const PACKS = [
  {
    id: 'world-hits',
    nameEn: 'World Hits',
    nameTr: 'Dünya Hitleri',
    years: '1954–2024',
    trackCount: 646,
    available: true,
    supportsGenres: true,
    accent: '#f59e0b',
  },
  {
    id: 'turkish-hits',
    nameEn: 'Turkish Hits',
    nameTr: 'Türkçe Hit\'ler',
    years: '1968–2025',
    trackCount: 252,
    available: true,
    supportsGenres: true,
    accent: '#ef4444',
  },
  {
    id: 'turkish-rap-oldschool',
    nameEn: 'Turkish Rap: Old School',
    nameTr: 'Türkçe Rap: Old School',
    years: '1995–2019',
    trackCount: 168,
    available: true,
    supportsGenres: false,
    accent: '#a855f7',
  },
  {
    id: 'turkish-rap-newschool',
    nameEn: 'Turkish Rap: New School',
    nameTr: 'Türkçe Rap: New School',
    years: '2017–2025',
    trackCount: 132,
    available: true,
    supportsGenres: false,
    accent: '#38bdf8',
  },
  {
    id: 'rock-metal',
    nameEn: 'Rock & Metal Legends',
    nameTr: 'Rock & Metal Efsaneleri',
    years: '1965–2019',
    trackCount: 112,
    available: true,
    supportsGenres: true,
    accent: '#f97316',
  },
  {
    id: 'cinema-tv',
    nameEn: 'Cinema & TV Soundtracks',
    nameTr: 'Film & Dizi Müzikleri',
    years: '1962–2023',
    trackCount: 73,
    available: true,
    supportsGenres: false,
    accent: '#eab308',
  },
  {
    id: 'electronic-club',
    nameEn: 'Electronic, Disco & Club',
    nameTr: 'Elektronik, Disco & Kulüp',
    years: '1976–2023',
    trackCount: 92,
    available: true,
    supportsGenres: true,
    accent: '#06b6d4',
  },
  {
    id: 'turkish-arabesk',
    nameEn: 'Turkish Arabesk & Nostalgia',
    nameTr: 'Arabesk, Türkü & Yeşilçam',
    years: '1969–2014',
    trackCount: 75,
    available: true,
    supportsGenres: false,
    accent: '#f43f5e',
  },
];

export const ERA_FILTERS = [
  { id: 'all', minYear: 1900, maxYear: 2100 },
  { id: 'classic-50s-80s', minYear: 1950, maxYear: 1989 },
  { id: '90s-00s', minYear: 1990, maxYear: 2009 },
  { id: 'modern-10s-20s', minYear: 2010, maxYear: 2030 },
];

export const GENRE_FILTERS = [
  { id: 'all' },
  { id: 'pop' },
  { id: 'rock' },
  { id: 'indie-alt' },
  { id: 'metal-punk' },
  { id: 'hiphop' },
  { id: 'rnb-soul' },
  { id: 'funk-disco' },
  { id: 'electronic' },
  { id: 'jazz-reggae' },
  { id: 'latin-global' },
  { id: 'soundtrack' },
  { id: 'anatolian-rock' },
  { id: 'arabesk-folk' },
];

function normalizeGenreTag(raw) {
  return String(raw || '')
    .replace(/[ıİ]/g, 'i')
    .replace(/[şŞ]/g, 's')
    .replace(/[ğĞ]/g, 'g')
    .replace(/[çÇ]/g, 'c')
    .replace(/[öÖ]/g, 'o')
    .replace(/[üÜ]/g, 'u')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function getSongGenreBucket(song) {
  const g = normalizeGenreTag(song?.genre);
  if (/(soundtrack|ost|score|cinema|movie|film|tv|series|anime|musical)/.test(g)) return 'soundtrack';
  if (/(anatolian|anadolu)/.test(g)) return 'anatolian-rock';
  if (/(arabesk|halk|turku|ozgun|fantazi|sanat|turkish folk)/.test(g)) return 'arabesk-folk';
  if (/(rap|hip[\s-]?hop|trap|drill|boom[\s-]?bap|old school|new school)/.test(g)) return 'hiphop';
  if (/(metal|punk|hardcore|thrash|emo)/.test(g)) return 'metal-punk';
  if (/(indie|alternative|alt[\s-]?pop|britpop|grunge|shoegaze|post[\s-]?punk)/.test(g)) return 'indie-alt';
  if (/(latin|reggaeton|k[\s-]?pop|afrobeat|salsa|bachata)/.test(g)) return 'latin-global';
  if (/(funk|disco|boogie)/.test(g)) return 'funk-disco';
  if (/(edm|electronic|house|techno|eurodance|trance|synth|dance[\s-]?pop|electropop|new wave|club|dubstep)/.test(g)) {
    return 'electronic';
  }
  if (/(jazz|blues|reggae|dancehall|ska|country|folk)/.test(g)) return 'jazz-reggae';
  if (/(r&b|soul|motown)/.test(g)) return 'rnb-soul';
  if (/(rock)/.test(g)) return 'rock';
  return 'pop';
}

export function filterCatalogByGenre(catalog, genreId = 'all') {
  if (!genreId || genreId === 'all') return catalog;
  return catalog.filter((song) => getSongGenreBucket(song) === genreId);
}

export function filterCatalog(catalog, { era = 'all', genre = 'all' } = {}) {
  return filterCatalogByEra(filterCatalogByGenre(catalog, genre), era);
}

export class EngineError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

export function createSeededRng(seedStr) {
  let h = 2166136261 >>> 0;
  const s = String(seedStr || 'hitline');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleArray(items, rng = Math.random) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getDailyChallengeKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyChallengeNumber(date = new Date()) {
  const epoch = Date.UTC(2026, 0, 1);
  const target = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.max(1, Math.floor((target - epoch) / 86_400_000) + 1);
}

export function filterCatalogByEra(catalog, eraId = 'all') {
  const era = ERA_FILTERS.find((e) => e.id === eraId) || ERA_FILTERS[0];
  return catalog.filter((song) => song.year >= era.minYear && song.year <= era.maxYear);
}

function getPrimaryArtistKey(song) {
  return String(song?.artist || '')
    .split('&')[0]
    .trim()
    .toLowerCase();
}

export function spreadByArtist(songs, minGap = 5) {
  if (!Array.isArray(songs) || songs.length <= 1 || minGap <= 0) {
    return Array.isArray(songs) ? [...songs] : [];
  }
  const remaining = [...songs];
  const result = [];

  while (remaining.length > 0) {
    let chosenIdx = -1;
    for (let gap = minGap; gap >= 1 && chosenIdx === -1; gap -= 1) {
      const recentWindow = result.slice(-gap).map(getPrimaryArtistKey);
      const recentSet = new Set(recentWindow);
      chosenIdx = remaining.findIndex((song) => !recentSet.has(getPrimaryArtistKey(song)));
    }
    if (chosenIdx === -1) {
      chosenIdx = 0;
    }
    result.push(remaining.splice(chosenIdx, 1)[0]);
  }

  return result;
}

export function collectMatchSongIds(state) {
  if (!state) return [];
  const ids = new Set();
  for (const player of state.players || []) {
    for (const card of player.timeline || []) {
      if (card?.id) ids.add(card.id);
    }
  }
  for (const card of state.discardPile || []) {
    if (card?.id) ids.add(card.id);
  }
  if (state.currentCard?.id) ids.add(state.currentCard.id);
  if (state.lastResolution?.card?.id) ids.add(state.lastResolution.card.id);
  return Array.from(ids);
}

export function buildDailyDeck(catalog, dateStr = getDailyChallengeKey()) {
  const rng = createSeededRng(`hitline-daily-${dateStr}`);
  const byDecade = new Map();
  for (const song of catalog) {
    const list = byDecade.get(song.decade) || [];
    list.push(song);
    byDecade.set(song.decade, list);
  }
  const decades = Array.from(byDecade.keys()).sort();
  const picked = [];
  const usedIds = new Set();

  // Pull one from varied decades first to guarantee temporal spread
  for (const dec of shuffleArray(decades, rng)) {
    if (picked.length >= 11) break;
    const pool = shuffleArray(byDecade.get(dec), rng);
    const chosen = pool.find((s) => !usedIds.has(s.id));
    if (chosen) {
      picked.push(chosen);
      usedIds.add(chosen.id);
    }
  }

  // Top up to 18 deterministic cards (1 anchor + 10 daily tracks + 7 reserve tracks for Skip/Buy/Swap)
  const remainder = shuffleArray(
    catalog.filter((s) => !usedIds.has(s.id)),
    rng
  );
  while (picked.length < 18 && remainder.length) {
    picked.push(remainder.shift());
  }

  return shuffleArray(picked, rng);
}

export function isSlotValidForYear(timeline, slotIndex, year) {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > timeline.length) {
    return false;
  }
  const leftYear = slotIndex > 0 ? timeline[slotIndex - 1].year : -Infinity;
  const rightYear = slotIndex < timeline.length ? timeline[slotIndex].year : Infinity;
  return year >= leftYear && year <= rightYear;
}

export function insertCardSorted(timeline, card) {
  const next = [...timeline, card];
  next.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
  return next;
}

export function drawNextCard(state) {
  if (!state.deck.length) {
    if (!state.discardPile.length) return null;
    state.deck = shuffleArray(state.discardPile, state._rng || Math.random);
    state.discardPile = [];
  }
  return state.deck.shift() || null;
}

function getCurrentPlayer(state) {
  return state.players[state.activePlayerIndex] || null;
}

function addTokens(player, delta) {
  player.tokens = Math.max(0, Math.min(MAX_TOKENS, player.tokens + delta));
}

function getEligibleChallengers(state) {
  const active = getCurrentPlayer(state);
  if (!active) return [];
  return state.players.filter((p) => p.id !== active.id && p.tokens >= 1);
}

export function createMatchState({
  mode = 'party',
  players = [],
  catalog = [],
  packId = 'world-hits',
  ruleset = 'classic',
  targetCards = 10,
  startingTokens = 2,
  era = 'all',
  genre = 'all',
  bonusMode = 'honor',
  challengeSeconds = 20,
  dailyDate = getDailyChallengeKey(),
  recentSongIds = [],
  rng = Math.random,
}) {
  const isClassic = ruleset === 'classic';
  let pool;

  if (mode === 'daily') {
    pool = buildDailyDeck(catalog, dailyDate);
  } else {
    const minNeeded = players.length + 2;
    let filtered = filterCatalog(catalog, { era, genre });
    if (filtered.length < minNeeded) {
      filtered = filterCatalogByGenre(catalog, genre);
    }
    if (filtered.length < minNeeded) {
      filtered = filterCatalogByEra(catalog, era);
    }
    if (filtered.length < minNeeded) {
      filtered = catalog;
    }
    const recentList = Array.isArray(recentSongIds) ? recentSongIds : [];
    if (recentList.length > 0) {
      const recencyRank = new Map();
      recentList.forEach((id, idx) => recencyRank.set(id, idx));
      const fresh = shuffleArray(
        filtered.filter((s) => !recencyRank.has(s.id)),
        rng
      );
      const recycled = shuffleArray(
        filtered.filter((s) => recencyRank.has(s.id)),
        rng
      ).sort((a, b) => recencyRank.get(a.id) - recencyRank.get(b.id));
      pool = [...spreadByArtist(fresh, 5), ...recycled];
    } else {
      pool = spreadByArtist(shuffleArray(filtered, rng), 5);
    }
  }

  const normalizedPlayers = players.map((p, idx) => {
    const anchor = pool.shift();
    return {
      id: p.id || `p-${idx + 1}`,
      name: String(p.name || `Player ${idx + 1}`).trim(),
      avatar: p.avatar || 'vinyl',
      color: p.color || '#f59e0b',
      timeline: anchor ? [anchor] : [],
      tokens: isClassic ? Math.min(MAX_TOKENS, Math.max(0, startingTokens)) : 0,
      correctCount: 0,
      stealCount: 0,
      wrongCount: 0,
      bonusCount: 0,
      isHost: Boolean(p.isHost),
    };
  });

  const firstCard = pool.shift() || null;
  const isSolo = mode === 'solo' || mode === 'daily';

  const state = {
    mode,
    ruleset,
    packId,
    era,
    genre,
    bonusMode: mode === 'online' ? 'type' : bonusMode,
    targetCards: mode === 'daily' ? 11 : mode === 'solo' ? 999 : targetCards,
    challengeSeconds: isClassic ? challengeSeconds : 0,
    dailyDate: mode === 'daily' ? dailyDate : null,
    dailyNumber: mode === 'daily' ? getDailyChallengeNumber(new Date(`${dailyDate}T00:00:00Z`)) : null,
    players: normalizedPlayers,
    activePlayerIndex: 0,
    turnNumber: 1,
    phase: firstCard ? 'listening' : 'finished',
    currentCard: firstCard,
    deck: pool,
    discardPile: [],
    activePlacement: null,
    challenges: [],
    passedChallengers: [],
    challengeEndsAt: null,
    lastResolution: null,
    winnerId: null,
    solo: isSolo
      ? {
          lives: mode === 'daily' ? 3 : 3,
          maxLives: 3,
          score: 0,
          streak: 0,
          bestStreak: 0,
          totalPlayed: 0,
          maxTurns: mode === 'daily' ? 10 : null,
          history: [],
        }
      : null,
    _rng: rng,
  };

  return state;
}

export function placeCard(state, playerId, slotIndex, bonusGuess = null) {
  if (state.phase !== 'listening') {
    throw new EngineError('INVALID_PHASE', 'Cannot place a card right now.');
  }
  const active = getCurrentPlayer(state);
  if (!active || active.id !== playerId) {
    throw new EngineError('NOT_ACTIVE_PLAYER', 'It is not your turn.');
  }
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > active.timeline.length) {
    throw new EngineError('INVALID_SLOT', 'Selected timeline slot is out of range.');
  }

  let typedBonus = null;
  if (state.ruleset === 'classic' && bonusGuess && (bonusGuess.artist || bonusGuess.title)) {
    typedBonus = evaluateArtistTitleGuess(bonusGuess.artist, bonusGuess.title, state.currentCard);
  }

  state.activePlacement = {
    playerId,
    slotIndex,
    typedBonus,
  };
  state.challenges = [];
  state.passedChallengers = [];

  const eligible = state.ruleset === 'classic' && state.mode !== 'solo' && state.mode !== 'daily'
    ? getEligibleChallengers(state)
    : [];

  if (eligible.length > 0) {
    state.phase = 'challenging';
    state.challengeEndsAt = state.challengeSeconds > 0 ? Date.now() + state.challengeSeconds * 1000 : null;
    return state;
  }

  return revealTurn(state);
}

export function skipCurrentSong(state, playerId) {
  if (state.phase !== 'listening') {
    throw new EngineError('INVALID_PHASE', 'Can only skip during listening.');
  }
  if (state.ruleset !== 'classic') {
    throw new EngineError('TOKENS_DISABLED', 'Tokens are disabled in Simple mode.');
  }
  const active = getCurrentPlayer(state);
  if (!active || active.id !== playerId) {
    throw new EngineError('NOT_ACTIVE_PLAYER', 'It is not your turn.');
  }
  if (active.tokens < 1) {
    throw new EngineError('NO_TOKENS', 'You need 1 token to skip a song.');
  }

  addTokens(active, -1);
  if (state.currentCard) {
    state.discardPile.push(state.currentCard);
  }
  state.currentCard = drawNextCard(state);
  if (!state.currentCard) {
    finishMatch(state);
  }
  return state;
}

export function buyCardWithTokens(state, playerId) {
  if (state.phase !== 'listening') {
    throw new EngineError('INVALID_PHASE', 'Can only spend 3 tokens during your turn.');
  }
  if (state.ruleset !== 'classic') {
    throw new EngineError('TOKENS_DISABLED', 'Tokens are disabled in Simple mode.');
  }
  const active = getCurrentPlayer(state);
  if (!active || active.id !== playerId) {
    throw new EngineError('NOT_ACTIVE_PLAYER', 'It is not your turn.');
  }
  if (active.tokens < 3) {
    throw new EngineError('NO_TOKENS', 'You need 3 tokens to buy a card.');
  }

  const bonusCard = drawNextCard(state);
  if (!bonusCard) {
    throw new EngineError('EMPTY_DECK', 'No more cards left in the deck.');
  }

  addTokens(active, -3);
  active.timeline = insertCardSorted(active.timeline, bonusCard);

  if (state.solo && state.solo.lives < state.solo.maxLives) {
    state.solo.lives += 1;
  }

  if (state.mode !== 'solo' && state.mode !== 'daily' && active.timeline.length >= state.targetCards) {
    state.winnerId = active.id;
    state.phase = 'finished';
  }

  return state;
}

export function swapBrokenSong(state, playerId) {
  if (state.phase !== 'listening') {
    throw new EngineError('INVALID_PHASE', 'Can only swap track while listening.');
  }
  const active = getCurrentPlayer(state);
  if (!active || (playerId && active.id !== playerId && !state.players.find((p) => p.id === playerId)?.isHost)) {
    throw new EngineError('NOT_AUTHORIZED', 'Only the active player or host can swap a broken track.');
  }
  const next = drawNextCard(state);
  if (!next) {
    throw new EngineError('EMPTY_DECK', 'No replacement track available.');
  }
  if (state.currentCard) {
    state.discardPile.push(state.currentCard);
  }
  state.currentCard = next;
  return state;
}

export function submitChallenge(state, challengerId, slotIndex) {
  if (state.phase !== 'challenging') {
    throw new EngineError('INVALID_PHASE', 'Challenges are only open after placement.');
  }
  if (state.ruleset !== 'classic') {
    throw new EngineError('TOKENS_DISABLED', 'Challenges are disabled in Simple mode.');
  }
  const active = getCurrentPlayer(state);
  if (!active || active.id === challengerId) {
    throw new EngineError('CANNOT_SELF_CHALLENGE', 'Active player cannot challenge.');
  }
  const challenger = state.players.find((p) => p.id === challengerId);
  if (!challenger) {
    throw new EngineError('UNKNOWN_PLAYER', 'Player not found.');
  }
  if (challenger.tokens < 1) {
    throw new EngineError('NO_TOKENS', 'You need at least 1 token to challenge.');
  }
  if (state.challenges.some((c) => c.playerId === challengerId)) {
    throw new EngineError('ALREADY_CHALLENGED', 'You already placed a challenge.');
  }
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > active.timeline.length) {
    throw new EngineError('INVALID_SLOT', 'Invalid challenge slot.');
  }
  if (state.activePlacement && slotIndex === state.activePlacement.slotIndex) {
    throw new EngineError('SLOT_TAKEN', 'Cannot challenge the exact slot chosen by the active player.');
  }
  if (state.challenges.some((c) => c.slotIndex === slotIndex)) {
    throw new EngineError('SLOT_TAKEN', 'Another challenger already claimed this slot.');
  }

  addTokens(challenger, -1);
  state.challenges.push({
    playerId: challengerId,
    slotIndex,
  });
  // Remove from passed list if previously passed
  state.passedChallengers = state.passedChallengers.filter((id) => id !== challengerId);

  if (allChallengersResolved(state)) {
    return revealTurn(state);
  }
  return state;
}

export function passChallenge(state, challengerId) {
  if (state.phase !== 'challenging') {
    throw new EngineError('INVALID_PHASE', 'Not in challenge phase.');
  }
  const active = getCurrentPlayer(state);
  if (!active || active.id === challengerId) {
    throw new EngineError('CANNOT_SELF_PASS', 'Active player does not pass challenge.');
  }
  if (!state.passedChallengers.includes(challengerId)) {
    state.passedChallengers.push(challengerId);
  }
  if (allChallengersResolved(state)) {
    return revealTurn(state);
  }
  return state;
}

function allChallengersResolved(state) {
  const active = getCurrentPlayer(state);
  const opponents = state.players.filter((p) => p.id !== active.id);
  return opponents.every((opp) => {
    const hasChallenged = state.challenges.some((c) => c.playerId === opp.id);
    const hasPassed = state.passedChallengers.includes(opp.id);
    const cannotAfford = opp.tokens < 1 && !hasChallenged;
    return hasChallenged || hasPassed || cannotAfford;
  });
}

function finishMatch(state) {
  state.phase = 'finished';
  state.challengeEndsAt = null;
  const sorted = [...state.players].sort(
    (a, b) => b.timeline.length - a.timeline.length || b.tokens - a.tokens || b.correctCount - a.correctCount
  );
  state.winnerId = sorted[0]?.id || null;
}

export function revealTurn(state) {
  if (state.phase !== 'listening' && state.phase !== 'challenging') {
    throw new EngineError('INVALID_PHASE', 'Nothing to reveal.');
  }
  const active = getCurrentPlayer(state);
  const card = state.currentCard;
  const placement = state.activePlacement;
  if (!active || !card || !placement) {
    throw new EngineError('MISSING_PLACEMENT', 'No placement recorded.');
  }

  state.challengeEndsAt = null;
  const activeCorrect = isSlotValidForYear(active.timeline, placement.slotIndex, card.year);

  let outcome = 'missed';
  let winnerPlayerId = null;
  let stolenBy = null;
  let bonusAwarded = false;

  if (activeCorrect) {
    outcome = 'correct';
    winnerPlayerId = active.id;
    active.timeline = insertCardSorted(active.timeline, card);
    active.correctCount += 1;
  } else {
    active.wrongCount += 1;
    // Check challengers against the active player's timeline
    const winningChallenge = state.challenges.find((ch) =>
      isSlotValidForYear(active.timeline, ch.slotIndex, card.year)
    );
    if (winningChallenge) {
      const thief = state.players.find((p) => p.id === winningChallenge.playerId);
      if (thief) {
        outcome = 'stolen';
        winnerPlayerId = thief.id;
        stolenBy = thief.id;
        thief.timeline = insertCardSorted(thief.timeline, card);
        thief.stealCount += 1;
      }
    } else {
      state.discardPile.push(card);
    }
  }

  // Bonus token (+1) is only awarded when chronological placement is also correct
  if (state.ruleset === 'classic' && activeCorrect && placement.typedBonus?.bothMatched) {
    addTokens(active, 1);
    active.bonusCount += 1;
    bonusAwarded = true;
  }

  // Solo / Daily tracking
  if (state.solo) {
    state.solo.totalPlayed += 1;
    if (activeCorrect) {
      state.solo.streak += 1;
      state.solo.bestStreak = Math.max(state.solo.bestStreak, state.solo.streak);
      const streakMult = 1 + Math.min(3, Math.floor((state.solo.streak - 1) / 3)) * 0.5;
      const bonusPts = bonusAwarded ? 50 : 0;
      state.solo.score += Math.round(100 * streakMult) + bonusPts;
      state.solo.history.push('hit');
    } else {
      state.solo.streak = 0;
      state.solo.lives = Math.max(0, state.solo.lives - 1);
      state.solo.history.push('miss');
    }
  }

  state.lastResolution = {
    turnNumber: state.turnNumber,
    activePlayerId: active.id,
    cardId: card.id,
    year: card.year,
    outcome,
    winnerPlayerId,
    stolenBy,
    activeSlotIndex: placement.slotIndex,
    challenges: [...state.challenges],
    typedBonus: placement.typedBonus,
    bonusAwarded,
    honorDecided: false,
    honorGranted: false,
  };

  // Check win or solo end conditions
  if (state.solo) {
    const dailyComplete = state.solo.maxTurns && state.solo.totalPlayed >= state.solo.maxTurns;
    if (state.solo.lives <= 0 || dailyComplete || !state.deck.length) {
      state.phase = 'revealed';
    } else {
      state.phase = 'revealed';
    }
  } else {
    const cardWinner = state.players.find((p) => p.timeline.length >= state.targetCards);
    if (cardWinner) {
      state.winnerId = cardWinner.id;
      state.phase = 'revealed';
    } else {
      state.phase = 'revealed';
    }
  }

  return state;
}

export function awardHonorBonus(state, granted = true) {
  if (state.phase !== 'revealed' || !state.lastResolution) {
    throw new EngineError('INVALID_PHASE', 'Bonus can only be awarded on revealed cards.');
  }
  if (state.ruleset !== 'classic') {
    throw new EngineError('TOKENS_DISABLED', 'Tokens are disabled in Simple mode.');
  }
  if (state.lastResolution.honorDecided) {
    return state;
  }
  if (state.lastResolution.outcome !== 'correct') {
    state.lastResolution.honorDecided = true;
    state.lastResolution.honorGranted = false;
    return state;
  }

  const active = state.players.find((p) => p.id === state.lastResolution.activePlayerId);
  state.lastResolution.honorDecided = true;
  state.lastResolution.honorGranted = Boolean(granted);

  if (granted && active) {
    addTokens(active, 1);
    active.bonusCount += 1;
    state.lastResolution.bonusAwarded = true;
  }
  return state;
}

export function advanceTurn(state) {
  if (state.phase !== 'revealed') {
    throw new EngineError('INVALID_PHASE', 'Cannot advance before reveal.');
  }

  // Check end-of-match triggers after player saw the reveal card
  if (state.solo) {
    const dailyDone = state.solo.maxTurns && state.solo.totalPlayed >= state.solo.maxTurns;
    if (state.solo.lives <= 0 || dailyDone) {
      state.phase = 'finished';
      state.winnerId = state.solo.lives > 0 ? state.players[0]?.id : null;
      return state;
    }
  } else if (state.winnerId) {
    state.phase = 'finished';
    return state;
  }

  const nextCard = drawNextCard(state);
  if (!nextCard) {
    finishMatch(state);
    return state;
  }

  state.currentCard = nextCard;
  state.activePlayerIndex = (state.activePlayerIndex + 1) % state.players.length;
  state.turnNumber += 1;
  state.phase = 'listening';
  state.activePlacement = null;
  state.challenges = [];
  state.passedChallengers = [];
  state.challengeEndsAt = null;
  return state;
}

export function forceSkipTurn(state) {
  if (state.phase === 'revealed') {
    return advanceTurn(state);
  }
  if (state.phase !== 'listening' && state.phase !== 'challenging') {
    throw new EngineError('INVALID_PHASE', 'Cannot skip turn right now.');
  }

  // Refund any opponent challenge tokens spent on this aborted turn
  for (const ch of state.challenges) {
    const opp = state.players.find((p) => p.id === ch.playerId);
    if (opp) addTokens(opp, 1);
  }

  if (state.currentCard) {
    state.discardPile.push(state.currentCard);
  }

  const nextCard = drawNextCard(state);
  if (!nextCard) {
    finishMatch(state);
    return state;
  }

  state.currentCard = nextCard;
  state.activePlayerIndex = (state.activePlayerIndex + 1) % state.players.length;
  state.turnNumber += 1;
  state.phase = 'listening';
  state.activePlacement = null;
  state.challenges = [];
  state.passedChallengers = [];
  state.challengeEndsAt = null;
  return state;
}

export function addPlayerMidMatch(state, player, startingTokens = 2) {
  if (state.phase === 'finished') {
    throw new EngineError('INVALID_PHASE', 'Match already finished.');
  }
  if (state.players.length >= MAX_PLAYERS) {
    throw new EngineError('ROOM_FULL', 'Room is full (max 8 players).');
  }

  const existingCounts = state.players.map((p) => p.timeline.length).filter((n) => n > 0);
  const minExisting = existingCounts.length > 0 ? Math.min(...existingCounts) : 1;
  const maxAllowed = Math.max(1, (state.targetCards || 10) - 1);
  const targetStartCards = Math.max(1, Math.min(minExisting, maxAllowed));

  let timeline = [];
  for (let i = 0; i < targetStartCards; i += 1) {
    const card = drawNextCard(state);
    if (!card) break;
    timeline = insertCardSorted(timeline, card);
  }
  if (timeline.length === 0) {
    throw new EngineError('EMPTY_DECK', 'Not enough cards left in the deck to join.');
  }

  const isClassic = state.ruleset === 'classic';
  const newPlayer = {
    id: player.id || `p-${state.players.length + 1}`,
    name: String(player.name || `Player ${state.players.length + 1}`).trim(),
    avatar: player.avatar || 'vinyl',
    color: player.color || '#ec4899',
    timeline,
    tokens: isClassic ? Math.min(MAX_TOKENS, Math.max(0, startingTokens)) : 0,
    correctCount: 0,
    stealCount: 0,
    wrongCount: 0,
    bonusCount: 0,
    isHost: Boolean(player.isHost),
  };

  state.players.push(newPlayer);

  // Do not stall an already-open challenge phase waiting on a late joiner
  if (state.phase === 'challenging' && !state.passedChallengers.includes(newPlayer.id)) {
    state.passedChallengers.push(newPlayer.id);
  }

  return state;
}

export function removePlayerMidMatch(state, targetId) {
  const removedIdx = state.players.findIndex((p) => p.id === targetId);
  if (removedIdx === -1) return state;

  const oldActiveIdx = state.activePlayerIndex;
  const [removed] = state.players.splice(removedIdx, 1);

  if (removed?.timeline?.length) {
    state.discardPile.push(...removed.timeline);
  }

  const removedActiveChallenges = state.challenges.filter((c) => c.playerId !== targetId);
  const wasActive = removedIdx === oldActiveIdx;

  if (wasActive && (state.phase === 'listening' || state.phase === 'challenging')) {
    for (const ch of removedActiveChallenges) {
      const opp = state.players.find((p) => p.id === ch.playerId);
      if (opp) addTokens(opp, 1);
    }
  }

  state.challenges = removedActiveChallenges;
  state.passedChallengers = state.passedChallengers.filter((id) => id !== targetId);
  if (state.winnerId === targetId) {
    state.winnerId = null;
  }

  if (state.players.length === 0) {
    state.phase = 'finished';
    state.activePlayerIndex = 0;
    state.challengeEndsAt = null;
    return state;
  }

  if (state.players.length < 2 && state.mode !== 'solo' && state.mode !== 'daily') {
    state.activePlayerIndex = 0;
    finishMatch(state);
    return state;
  }

  if (wasActive) {
    if (state.phase === 'finished') {
      state.activePlayerIndex = 0;
      return state;
    }
    if (state.phase === 'revealed' && state.winnerId && state.players.some((p) => p.id === state.winnerId)) {
      state.activePlayerIndex = 0;
      state.phase = 'finished';
      state.challengeEndsAt = null;
      return state;
    }
    if (state.phase !== 'revealed' && state.currentCard) {
      state.discardPile.push(state.currentCard);
    }
    const nextCard = drawNextCard(state);
    if (!nextCard) {
      state.activePlayerIndex = 0;
      finishMatch(state);
      return state;
    }
    state.currentCard = nextCard;
    state.activePlayerIndex = removedIdx % state.players.length;
    state.turnNumber += 1;
    state.phase = 'listening';
    state.activePlacement = null;
    state.challenges = [];
    state.passedChallengers = [];
    state.challengeEndsAt = null;
    return state;
  }

  if (removedIdx < oldActiveIdx) {
    state.activePlayerIndex = Math.max(0, oldActiveIdx - 1);
  }

  if (state.phase === 'challenging' && allChallengersResolved(state)) {
    return revealTurn(state);
  }

  return state;
}

export function sanitizeStateForClient(state, viewerPlayerId = null) {
  const isRevealed = state.phase === 'revealed' || state.phase === 'finished';

  let safeCurrentCard = null;
  if (state.currentCard) {
    safeCurrentCard = isRevealed
      ? { ...state.currentCard, hidden: false }
      : {
          hidden: true,
          itunesId: state.currentCard.itunesId,
          previewUrl: state.currentCard.previewUrl,
        };
  }

  return {
    mode: state.mode,
    ruleset: state.ruleset,
    packId: state.packId,
    era: state.era,
    genre: state.genre || 'all',
    bonusMode: state.bonusMode,
    targetCards: state.targetCards,
    challengeSeconds: state.challengeSeconds,
    dailyDate: state.dailyDate,
    dailyNumber: state.dailyNumber,
    players: state.players.map((p) => ({ ...p, timeline: [...p.timeline] })),
    activePlayerIndex: state.activePlayerIndex,
    turnNumber: state.turnNumber,
    phase: state.phase,
    currentCard: safeCurrentCard,
    deckRemaining: state.deck.length,
    discardCount: state.discardPile.length,
    activePlacement: state.activePlacement
      ? {
          playerId: state.activePlacement.playerId,
          slotIndex: state.activePlacement.slotIndex,
          typedBonus: isRevealed ? state.activePlacement.typedBonus : null,
        }
      : null,
    challenges: [...state.challenges],
    passedChallengers: [...state.passedChallengers],
    challengeEndsAt: state.challengeEndsAt,
    lastResolution: state.lastResolution ? { ...state.lastResolution } : null,
    winnerId: state.winnerId,
    solo: state.solo ? { ...state.solo, history: [...state.solo.history] } : null,
    viewerPlayerId,
  };
}
