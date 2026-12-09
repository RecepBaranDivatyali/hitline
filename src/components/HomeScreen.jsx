import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BarChart3, Clapperboard, Disc3, Flame, Globe2, Headphones, Heart, Mic2, Music2, Sparkles, Trophy, Users, Wifi, X, Zap } from 'lucide-react';
import { GENRE_FILTERS, PACKS, getDailyChallengeKey, getDailyChallengeNumber, getSongGenreBucket } from '../../shared/engine.js';
import { formatDecade, useI18n } from '../i18n/index.jsx';

const DECADES_ORDER = ['1950s', '1960s', '1970s', '1980s', '1990s', '2000s', '2010s', '2020s'];
const DECADE_COLORS = {
  '1950s': '#fb7185',
  '1960s': '#f97316',
  '1970s': '#fbbf24',
  '1980s': '#ec4899',
  '1990s': '#14b8a6',
  '2000s': '#38bdf8',
  '2010s': '#a855f7',
  '2020s': '#10b981',
};

const GENRE_COLORS = {
  pop: '#ec4899',
  rock: '#f97316',
  'indie-alt': '#06b6d4',
  'metal-punk': '#ef4444',
  hiphop: '#a855f7',
  'rnb-soul': '#fbbf24',
  'funk-disco': '#f43f5e',
  electronic: '#38bdf8',
  'jazz-reggae': '#84cc16',
  'latin-global': '#fb923c',
  soundtrack: '#eab308',
  'anatolian-rock': '#f59e0b',
  'arabesk-folk': '#10b981',
};

function getPackIcon(packId) {
  switch (packId) {
    case 'turkish-hits':
      return Music2;
    case 'turkish-rap-oldschool':
      return Mic2;
    case 'turkish-rap-newschool':
      return Flame;
    case 'rock-metal':
      return Zap;
    case 'cinema-tv':
      return Clapperboard;
    case 'electronic-club':
      return Headphones;
    case 'turkish-arabesk':
      return Heart;
    default:
      return Globe2;
  }
}

export function HomeScreen({ catalogs = {}, catalog = [], soloStats, onSelectMode, onEnsurePack }) {
  const { lang, t } = useI18n();
  const [inspectedPackId, setInspectedPackId] = useState(null);

  const packCatalogMap = useMemo(() => {
    if (Object.keys(catalogs).length > 0) return catalogs;
    return { 'world-hits': catalog };
  }, [catalogs, catalog]);

  const totalCatalogCount = useMemo(
    () =>
      PACKS.filter((p) => p.available).reduce(
        (sum, pack) => sum + (packCatalogMap[pack.id]?.length || pack.trackCount || 0),
        0
      ),
    [packCatalogMap]
  );

  const todayKey = getDailyChallengeKey();
  const dailyNum = getDailyChallengeNumber();
  const todayDone = soloStats.dailyResults?.[todayKey];

  const inspectedPack = inspectedPackId ? PACKS.find((p) => p.id === inspectedPackId) : null;
  const inspectedList = useMemo(
    () => (inspectedPackId ? packCatalogMap[inspectedPackId] || [] : []),
    [inspectedPackId, packCatalogMap]
  );

  const decadeStats = useMemo(() => {
    const counts = new Map();
    for (const s of inspectedList) {
      counts.set(s.decade, (counts.get(s.decade) || 0) + 1);
    }
    const present = DECADES_ORDER.filter((d) => (counts.get(d) || 0) > 0);
    const list = present.length ? present : DECADES_ORDER;
    const max = Math.max(1, ...list.map((d) => counts.get(d) || 0));
    return list.map((dec) => ({
      decade: dec,
      count: counts.get(dec) || 0,
      pct: Math.round(((counts.get(dec) || 0) / max) * 100),
      color: DECADE_COLORS[dec] || '#fbbf24',
    }));
  }, [inspectedList]);

  const genreStats = useMemo(() => {
    const counts = new Map();
    for (const s of inspectedList) {
      const bucket = getSongGenreBucket(s);
      counts.set(bucket, (counts.get(bucket) || 0) + 1);
    }
    const specific = GENRE_FILTERS.filter((g) => g.id !== 'all' && (counts.get(g.id) || 0) > 0);
    const max = Math.max(1, ...specific.map((g) => counts.get(g.id) || 0));
    return specific
      .map((g) => ({
        id: g.id,
        count: counts.get(g.id) || 0,
        pct: Math.round(((counts.get(g.id) || 0) / max) * 100),
        color: GENRE_COLORS[g.id] || '#38bdf8',
      }))
      .sort((a, b) => b.count - a.count);
  }, [inspectedList]);

  useEffect(() => {
    if (!inspectedPackId) return undefined;
    onEnsurePack?.(inspectedPackId);
    const onKey = (e) => {
      if (e.key === 'Escape') setInspectedPackId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectedPackId, onEnsurePack]);

  return (
    <div className="page-enter">
      <section className="hero-panel">
        <div>
          <div className="hero-badge">
            <Sparkles size={13} />
            <span>{t('heroBadge')}</span>
          </div>
          <h1 className="hero-title">{t('heroTitle')}</h1>
          <p className="hero-sub">{t('heroSub')}</p>

          <div className="hero-stats-row">
            <span className="hero-stat-pill mono">{t('statTracks', { count: totalCatalogCount })}</span>
            <span className="hero-stat-pill mono">{t('statDecades')}</span>
            <span className="hero-stat-pill">{t('statZeroLogin')}</span>
          </div>
        </div>

        <div className="hero-visual">
          <div className="hero-vinyl-stack">
            <div className="vinyl-ripple r1" aria-hidden="true" />
            <div className="vinyl-ripple r2" aria-hidden="true" />
            <div className="hero-vinyl-disc">
              <div className="vinyl-sheen" />
              <div className="hero-vinyl-label">
                <span className="hero-vinyl-brand">HITLINE</span>
                <span className="hero-vinyl-years">1954–2025</span>
              </div>
            </div>
            <div className="tonearm engaged hero-tonearm" aria-hidden="true">
              <div className="tonearm-pivot" />
              <div className="tonearm-arm" />
              <div className="tonearm-head" />
            </div>
          </div>
        </div>
      </section>

      <section className="modes-grid">
        <button type="button" className="mode-card" onClick={() => onSelectMode('party-setup')}>
          <div>
            <div className="mode-icon-wrap mode-icon-party">
              <Users size={22} />
            </div>
            <h3>{t('modePartyTitle')}</h3>
            <p>{t('modePartyDesc')}</p>
          </div>
          <span className="mode-cta">
            {t('modePartyCta')} <ArrowRight size={16} />
          </span>
        </button>

        <button type="button" className="mode-card" onClick={() => onSelectMode('solo-setup')}>
          <span className="daily-pill">
            {todayDone
              ? t('dailyCompletedBadge', { score: todayDone.score })
              : t('dailyLiveBadge', { num: dailyNum })}
          </span>
          <div>
            <div className="mode-icon-wrap mode-icon-solo">
              <Trophy size={22} />
            </div>
            <h3>{t('modeSoloTitle')}</h3>
            <p>{t('modeSoloDesc')}</p>
          </div>
          <span className="mode-cta">
            {t('modeSoloCta')} <ArrowRight size={16} />
          </span>
        </button>

        <button type="button" className="mode-card" onClick={() => onSelectMode('online-lobby')}>
          <div>
            <div className="mode-icon-wrap mode-icon-online">
              <Wifi size={22} />
            </div>
            <h3>{t('modeOnlineTitle')}</h3>
            <p>{t('modeOnlineDesc')}</p>
          </div>
          <span className="mode-cta">
            {t('modeOnlineCta')} <ArrowRight size={16} />
          </span>
        </button>
      </section>

      <section>
        <div className="section-head">
          <h2>{t('packsHeading')}</h2>
          <span>{t('packsSub')}</span>
        </div>

        <div className="packs-grid">
          {PACKS.map((pack) => {
            const packSongs = packCatalogMap[pack.id] || [];
            const packCount = packSongs.length || pack.trackCount || 0;
            const IconComp = getPackIcon(pack.id);
            if (pack.available) {
              return (
                <button
                  key={pack.id}
                  type="button"
                  className="pack-card ready pack-card-btn"
                  style={{ '--pack-accent': pack.accent }}
                  onClick={() => setInspectedPackId(pack.id)}
                >
                  <span className="pack-badge ready">
                    {t('packAvailable', { count: packCount })}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <IconComp size={18} color={pack.accent} />
                    <strong style={{ fontSize: '0.96rem' }}>
                      {lang === 'tr' ? pack.nameTr : pack.nameEn}
                    </strong>
                  </div>
                  <div className="pack-card-meta">
                    <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                      {pack.years}
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--gold)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <BarChart3 size={13} /> {t('packInspectHint')}
                    </span>
                  </div>
                </button>
              );
            }
            return (
              <div key={pack.id} className="pack-card locked">
                <span className="pack-badge soon">{t('packComingSoon')}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Disc3 size={18} color={pack.accent} />
                  <strong style={{ fontSize: '0.96rem' }}>
                    {lang === 'tr' ? pack.nameTr : pack.nameEn}
                  </strong>
                </div>
                <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                  {pack.years}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {inspectedPack && (
        <div className="modal-backdrop" onClick={() => setInspectedPackId(null)}>
          <div className="modal-card" role="dialog" aria-modal="true" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 className="display" style={{ margin: 0, fontSize: '1.2rem', color: inspectedPack.accent || 'var(--gold)' }}>
                {t('packModalTitle', { name: lang === 'tr' ? inspectedPack.nameTr : inspectedPack.nameEn })}
              </h2>
              <button type="button" className="icon-pill" aria-label={t('close')} onClick={() => setInspectedPackId(null)}>
                <X size={16} />
              </button>
            </div>

            {inspectedList.length === 0 ? (
              <div style={{ padding: '18px 0', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                {lang === 'tr' ? 'Katalog yükleniyor…' : 'Loading catalog…'}
              </div>
            ) : (
              <>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  {t('packBreakdownDecades')}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                  {decadeStats.map((d) => (
                    <div key={d.decade} className="decade-bar-row">
                      <span className="mono decade-bar-label" style={{ color: d.color }}>
                        {formatDecade(d.decade, lang)}
                      </span>
                      <div className="decade-bar-track">
                        <div
                          className="decade-bar-fill"
                          style={{ width: `${d.pct}%`, background: d.color }}
                        />
                      </div>
                      <span className="mono decade-bar-count">
                        {d.count === 1 ? t('packModalTrackOne') : t('packModalTracks', { count: d.count })}
                      </span>
                    </div>
                  ))}
                </div>

                {genreStats.length > 0 && (
                  <>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
                      {t('packBreakdownGenres')}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {genreStats.map((g) => (
                        <div key={g.id} className="decade-bar-row">
                          <span className="decade-bar-label" style={{ fontWeight: 600, fontSize: '0.82rem', color: g.color }}>
                            {t(`genre_${g.id}`)}
                          </span>
                          <div className="decade-bar-track">
                            <div
                              className="decade-bar-fill"
                              style={{ width: `${g.pct}%`, background: g.color }}
                            />
                          </div>
                          <span className="mono decade-bar-count">
                            {g.count === 1 ? t('packModalTrackOne') : t('packModalTracks', { count: g.count })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setInspectedPackId(null)}>
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
