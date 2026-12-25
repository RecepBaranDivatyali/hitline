const STATS_KEY = 'hitline_solo_stats_v1';

const DEFAULT_STATS = {
  endlessBestScore: 0,
  endlessBestCards: 0,
  dailyStreak: 0,
  lastDailyCompletedDate: null,
  dailyResults: {},
};

export function loadSoloStats() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

function getPreviousDateKey(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function recordSoloCompletion({ mode, score, cards, dailyDate, history }) {
  const stats = loadSoloStats();

  if (mode === 'solo') {
    stats.endlessBestScore = Math.max(stats.endlessBestScore, score);
    stats.endlessBestCards = Math.max(stats.endlessBestCards, cards);
  }

  if (mode === 'daily' && dailyDate) {
    const prevDate = getPreviousDateKey(dailyDate);
    if (stats.lastDailyCompletedDate !== dailyDate) {
      stats.dailyStreak = stats.lastDailyCompletedDate === prevDate ? stats.dailyStreak + 1 : 1;
      stats.lastDailyCompletedDate = dailyDate;
    }
    const prevBest = stats.dailyResults[dailyDate]?.score || 0;
    if (score >= prevBest) {
      stats.dailyResults[dailyDate] = { score, cards, history };
    }
  }

  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage quota errors
  }
  return stats;
}

export const PLAYER_COLORS = [
  '#fbbf24',
  '#ec4899',
  '#38bdf8',
  '#10b981',
  '#a855f7',
  '#f97316',
  '#22d3ee',
  '#f43f5e',
  '#84cc16',
  '#6366f1',
  '#14b8a6',
  '#eab308',
];

const RECENT_SONGS_KEY = 'hitline_recent_songs_v1';

function getRecentStorageKey(packId = 'world-hits') {
  return !packId || packId === 'world-hits' ? RECENT_SONGS_KEY : `${RECENT_SONGS_KEY}_${packId}`;
}

export function loadRecentSongIds(packId = 'world-hits') {
  try {
    const raw = localStorage.getItem(getRecentStorageKey(packId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function recordPlayedSongIds(ids, packId = 'world-hits', maxKeep = 500) {
  const resolvedPackId = typeof packId === 'string' ? packId : 'world-hits';
  const limit = typeof packId === 'number' ? packId : maxKeep;
  const list = Array.isArray(ids) ? ids.filter((id) => typeof id === 'string' && id) : [];
  if (list.length === 0) return loadRecentSongIds(resolvedPackId);
  const prev = loadRecentSongIds(resolvedPackId);
  // Move newly seen IDs to the tail so oldest-played stay at the head (FIFO wrap-around)
  const listSet = new Set(list);
  const merged = [...prev.filter((id) => !listSet.has(id)), ...Array.from(listSet)].slice(-limit);
  try {
    localStorage.setItem(getRecentStorageKey(resolvedPackId), JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }
  return merged;
}

export function clearRecentSongIds(packId = 'world-hits') {
  try {
    localStorage.removeItem(getRecentStorageKey(packId));
  } catch {
    // ignore
  }
}
