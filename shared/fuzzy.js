export function normalizeText(str) {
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
    .replace(/\b(feat\.?|ft\.?|featuring)\b.*$/i, ' ')
    .replace(/&/g, ' and ')
    .replace(/^(the|a|an)\s+/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a, b) {
  const s = String(a || '');
  const t = String(b || '');
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;

  const prev = new Array(t.length + 1);
  const curr = new Array(t.length + 1);
  for (let j = 0; j <= t.length; j++) prev[j] = j;

  for (let i = 1; i <= s.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= t.length; j++) prev[j] = curr[j];
  }
  return prev[t.length];
}

export function isCloseMatch(input, target) {
  const a = normalizeText(input);
  const b = normalizeText(target);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 4 && b.includes(a)) return true;
  if (b.length >= 4 && a.includes(b)) return true;

  const maxLen = Math.max(a.length, b.length);
  const allowed = maxLen <= 5 ? 1 : maxLen <= 11 ? 2 : Math.floor(maxLen * 0.25);
  return levenshtein(a, b) <= allowed;
}

export function evaluateArtistTitleGuess(guessArtist, guessTitle, song) {
  if (!song) {
    return { artistMatched: false, titleMatched: false, bothMatched: false };
  }

  const artistCandidates = [
    song.artist,
    ...String(song.artist || '')
      .split(/&|,|\band\b/i)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3),
    ...(Array.isArray(song.aliases) ? song.aliases : []),
  ];

  const titleCandidates = [
    song.title,
    ...(Array.isArray(song.aliases) ? song.aliases : []),
  ];

  const artistMatched = Boolean(
    guessArtist && artistCandidates.some((cand) => isCloseMatch(guessArtist, cand))
  );
  const titleMatched = Boolean(
    guessTitle && titleCandidates.some((cand) => isCloseMatch(guessTitle, cand))
  );

  return {
    artistMatched,
    titleMatched,
    bothMatched: artistMatched && titleMatched,
  };
}
