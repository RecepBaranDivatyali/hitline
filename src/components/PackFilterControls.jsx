import { useEffect } from 'react';
import {
  ERA_FILTERS,
  GENRE_FILTERS,
  PACKS,
  filterCatalogByEra,
  filterCatalogByGenre,
} from '../../shared/engine.js';
import { useI18n } from '../i18n/index.jsx';

const ERA_LABEL_KEYS = {
  all: 'eraAll',
  'classic-50s-80s': 'eraClassic',
  '90s-00s': 'era90s00s',
  'modern-10s-20s': 'eraModern',
};

export function PackFilterControls({
  catalogs = {},
  packId = 'world-hits',
  genre = 'all',
  era = 'all',
  disabled = false,
  compact = false,
  onEnsurePack,
  onChangePack,
  onChangeGenre,
  onChangeEra,
}) {
  const { lang, t } = useI18n();
  const availablePacks = PACKS.filter((p) => p.available);
  const activePack = availablePacks.find((p) => p.id === packId) || availablePacks[0];
  const packCatalog = catalogs[activePack.id] || [];

  useEffect(() => {
    onEnsurePack?.(activePack.id);
  }, [activePack.id, onEnsurePack]);

  const genreOptions = GENRE_FILTERS.map((g) => ({
    id: g.id,
    count: filterCatalogByGenre(packCatalog, g.id).length,
  }));
  const populatedSpecificGenres = genreOptions.filter((g) => g.id !== 'all' && g.count >= 6);
  const showGenres = activePack.supportsGenres !== false && populatedSpecificGenres.length >= 2;
  const visibleGenres = genreOptions.filter((g) => g.id === 'all' || g.count >= 6);

  const genreFiltered = showGenres ? filterCatalogByGenre(packCatalog, genre) : packCatalog;
  const eraOptions = ERA_FILTERS.map((e) => ({
    id: e.id,
    label: t(ERA_LABEL_KEYS[e.id] || 'eraAll'),
    count: filterCatalogByEra(genreFiltered, e.id).length,
  })).filter((e) => e.id === 'all' || e.count >= 6);

  const handleSelectPack = (nextPackId) => {
    onEnsurePack?.(nextPackId);
    const nextPack = availablePacks.find((p) => p.id === nextPackId);
    const nextCatalog = catalogs[nextPackId] || [];
    if (nextCatalog.length === 0) {
      onChangePack?.(nextPackId, { genre: 'all', era: 'all' });
      return;
    }
    const nextSpecificGenres = GENRE_FILTERS.filter(
      (g) => g.id !== 'all' && filterCatalogByGenre(nextCatalog, g.id).length >= 6
    );
    const nextGenre =
      nextPack?.supportsGenres === false || nextSpecificGenres.length < 2 ? 'all' : genre;
    const nextGenrePool = filterCatalogByGenre(nextCatalog, nextGenre);
    const nextEraCount = filterCatalogByEra(nextGenrePool, era).length;
    const nextEra = nextEraCount >= 6 ? era : 'all';

    onChangePack?.(nextPackId, { genre: nextGenre, era: nextEra });
  };

  const handleSelectGenre = (nextGenre) => {
    const nextGenrePool = filterCatalogByGenre(packCatalog, nextGenre);
    const nextEraCount = filterCatalogByEra(nextGenrePool, era).length;
    onChangeGenre?.(nextGenre, { era: nextEraCount >= 6 ? era : 'all' });
  };

  const marginBottom = compact ? 0 : undefined;

  return (
    <>
      <div className="field-group" style={marginBottom !== undefined ? { marginBottom } : undefined}>
        <label className="field-label">{t('packLabel')}</label>
        <div className="segmented-grid">
          {availablePacks.map((pack) => {
            const count = catalogs[pack.id]?.length || pack.trackCount || 0;
            const isSelected = activePack.id === pack.id;
            return (
              <button
                key={pack.id}
                type="button"
                disabled={disabled}
                className={`seg-option ${isSelected ? 'active' : ''}`}
                style={isSelected ? { borderColor: pack.accent } : undefined}
                onClick={() => handleSelectPack(pack.id)}
              >
                <div className="seg-title">{lang === 'tr' ? pack.nameTr : pack.nameEn}</div>
                <div className="seg-desc mono">
                  <span style={{ whiteSpace: 'nowrap' }}>{pack.years}</span>
                  {count > 0 ? (
                    <span className="seg-desc-sep" aria-hidden="true">{' • '}</span>
                  ) : null}
                  {count > 0 ? (
                    <span style={{ whiteSpace: 'nowrap' }}>{t('packModalTracks', { count })}</span>
                  ) : ''}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {showGenres && (
        <div className="field-group" style={marginBottom !== undefined ? { marginBottom } : undefined}>
          <label className="field-label">{t('genreLabel')}</label>
          <div className="segmented-grid">
            {visibleGenres.map((g) => (
              <button
                key={g.id}
                type="button"
                disabled={disabled}
                className={`seg-option ${genre === g.id ? 'active' : ''}`}
                onClick={() => handleSelectGenre(g.id)}
              >
                <div className="seg-title">{t(`genre_${g.id}`)}</div>
                {packCatalog.length > 0 && (
                  <div className="seg-desc mono" style={{ whiteSpace: 'nowrap' }}>
                    {t('packModalTracks', { count: g.count })}
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {eraOptions.length > 1 && (
        <div className="field-group" style={marginBottom !== undefined ? { marginBottom } : undefined}>
          <label className="field-label">{t('eraLabel')}</label>
          <div className="segmented-grid">
            {eraOptions.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                className={`seg-option ${era === item.id ? 'active' : ''}`}
                onClick={() => onChangeEra?.(item.id)}
              >
                <div className="seg-title">{item.label}</div>
                {packCatalog.length > 0 && (
                  <div className="seg-desc mono" style={{ whiteSpace: 'nowrap' }}>
                    {t('packModalTracks', { count: item.count })}
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
