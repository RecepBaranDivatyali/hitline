import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { getSongGenreBucket } from '../../shared/engine.js';
import { TRANSLATIONS } from './translations.js';

const TR_DECADE_SUFFIX = {
  1950: '1950’ler',
  1960: '1960’lar',
  1970: '1970’ler',
  1980: '1980’ler',
  1990: '1990’lar',
  2000: '2000’ler',
  2010: '2010’lar',
  2020: '2020’ler',
};

export function formatDecade(decadeOrYear, lang = 'en') {
  const num = Number.parseInt(String(decadeOrYear || ''), 10);
  if (!Number.isFinite(num)) return String(decadeOrYear || '');
  const base = Math.floor(num / 10) * 10;
  if (lang === 'tr') {
    return TR_DECADE_SUFFIX[base] || `${base}’ler`;
  }
  return `${base}s`;
}

const TR_GENRE_LABELS = {
  'Turkish Pop': 'Türkçe Pop',
  'Turkish Rock': 'Türkçe Rock',
  'Anatolian Rock': 'Anadolu Rock',
  'Turkish Folk': 'Türk Halk Müziği',
  'Özgün Müzik': 'Özgün Müzik',
  Arabesk: 'Arabesk',
  'Old School Rap': 'Old School Rap',
  'New School Rap': 'New School Rap',
  'Indie Rock': 'Indie Rock',
  Alternative: 'Alternatif',
  'Dance-Pop': 'Dans-Pop',
  'Disco-Pop': 'Disko-Pop',
  Electronic: 'Elektronik',
  Pop: 'Pop',
  Rock: 'Rock',
  'Pop Rock': 'Pop Rock',
  'Alt-Pop': 'Alternatif Pop',
  'Synth-Pop': 'Synth-Pop',
  Electropop: 'Elektropop',
  'Art Pop': 'Art Pop',
  'Vocal Pop': 'Vokal Pop',
  'Latin Pop': 'Latin Pop',
  'Country Pop': 'Country Pop',
  'Country Rock': 'Country Rock',
  'Country Rap': 'Country Rap',
  'Hip-Hop': 'Hip-Hop',
  'Pop Rap': 'Pop Rap',
  'Pop Punk': 'Pop Punk',
  'Punk Rock': 'Punk Rock',
  'Funk Rock': 'Funk Rock',
  'Folk Rock': 'Folk Rock',
  'Rock & Roll': 'Rock & Roll',
};

export function formatSongGenre(song, lang = 'en', t = (k) => k) {
  const raw = song?.genre || '';
  if (lang !== 'tr') return raw;
  if (TR_GENRE_LABELS[raw]) return TR_GENRE_LABELS[raw];
  return raw || t(`genre_${getSongGenreBucket(song)}`);
}

const STORAGE_KEY = 'hitline_lang_v2';

function detectInitialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'tr') return saved;
  } catch {
    // ignore
  }
  return 'en';
}

const I18nContext = createContext({
  lang: 'en',
  setLang: () => {},
  t: (k) => k,
});

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(detectInitialLang);

  const setLang = useCallback((next) => {
    const valid = next === 'tr' ? 'tr' : 'en';
    setLangState(valid);
    try {
      localStorage.setItem(STORAGE_KEY, valid);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback(
    (key, vars = null) => {
      const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
      let str = dict[key] ?? TRANSLATIONS.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          str = str.replaceAll(`{${k}}`, String(v));
        }
      }
      return str;
    },
    [lang]
  );

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
