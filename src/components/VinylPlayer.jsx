import { useEffect, useRef } from 'react';
import { Disc3, GripVertical, Pause, Play, RefreshCw, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

function formatSec(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `0:${String(s).padStart(2, '0')}`;
}

const EQ_BAR_HEIGHTS = [
  34, 62, 88, 52, 94, 46, 82, 68, 98, 58,
  86, 44, 90, 74, 56, 92, 48, 80, 64, 42,
];

export function VinylPlayer({
  audio,
  hostOnlyMuted = false,
  syncedGuest = false,
  syncedHost = false,
  canSwapBroken = false,
  canDragCard = false,
  cardPlaced = false,
  isDraggingCard = false,
  onDragCardStart,
  onTogglePlay,
  onReplay,
  onSeek,
  compact = false,
  onSwapBroken,
}) {
  const { lang, t } = useI18n();
  const handleToggle = onTogglePlay || audio.togglePlay;
  const handleReplay = onReplay || audio.replay;
  const handleSeek = onSeek || audio.seek;
  const stageRef = useRef(null);
  const barRefs = useRef([]);

  // 60fps real-time FFT spectrum + bass beat-energy driver (falls back to CSS bars if unavailable)
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!audio?.isPlaying || hostOnlyMuted || compact) {
      if (stageEl) stageEl.style.setProperty('--beat-energy', '0');
      barRefs.current.forEach((bar) => {
        if (bar) bar.style.height = '';
      });
      return undefined;
    }

    let rafId = 0;
    let bins = null;

    const frame = () => {
      const analyser = audio.analyserRef?.current;
      if (analyser) {
        if (!bins || bins.length !== analyser.frequencyBinCount) {
          bins = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(bins);

        let sum = 0;
        for (let i = 0; i < bins.length; i++) sum += bins[i];

        if (sum > 0) {
          const bass = (bins[0] + bins[1] + bins[2] + bins[3]) / (4 * 255);
          if (stageEl) stageEl.style.setProperty('--beat-energy', bass.toFixed(3));
          for (let i = 0; i < EQ_BAR_HEIGHTS.length; i++) {
            const bar = barRefs.current[i];
            if (!bar) continue;
            const binIdx = Math.min(bins.length - 1, Math.floor((i / EQ_BAR_HEIGHTS.length) * (bins.length * 0.8)));
            const pct = Math.max(16, Math.min(100, Math.round((bins[binIdx] / 255) * 100)));
            bar.style.height = `${pct}%`;
          }
        }
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      if (stageEl) stageEl.style.setProperty('--beat-energy', '0');
    };
  }, [audio?.isPlaying, audio?.analyserRef, hostOnlyMuted, compact]);

  if (hostOnlyMuted) {
    if (compact) return null;
    const showTopCardHostMuted = canDragCard && !cardPlaced && !isDraggingCard;
    return (
      <div className="vinyl-deck">
        {canDragCard ? (
          <div className="deck-stack-stage">
            <div className={`deck-next-card ${!showTopCardHostMuted ? 'revealed' : ''}`} aria-hidden="true">
              <span className="deck-next-strip" />
              <Disc3 size={18} style={{ opacity: 0.45 }} />
              <span className="mono deck-next-label">
                {lang === 'tr' ? 'SONRAKİ TUR' : 'NEXT TURN'}
              </span>
            </div>

            {showTopCardHostMuted && (
              <div
                role="button"
                tabIndex={0}
                className="deck-top-card is-playing"
                onPointerDown={onDragCardStart}
                aria-label={lang === 'tr' ? 'Gizemli kartı zaman çizelgesine sürükle' : 'Drag mystery card to timeline'}
              >
                <span className="vinyl-mystery-strip" />
                <div className="vinyl-mystery-top">
                  <GripVertical size={12} style={{ opacity: 0.7 }} />
                  <span className="mono">{lang === 'tr' ? 'SÜRÜKLE' : 'DRAG'}</span>
                </div>
                <Disc3 size={24} className="ghost-disc-spin" />
                <span className="mono vinyl-mystery-q">????</span>
              </div>
            )}
          </div>
        ) : (
          <div className="turntable-stage">
            <div className="turntable-halo playing" />
            <div className="vinyl-ripple r1" />
            <div className="vinyl-ripple r2" />
            <div className="turntable-btn spinning">
              <div className="vinyl-sheen" />
              <div className="turntable-center">
                <Volume2 size={20} />
              </div>
            </div>
            <div className="tonearm engaged" aria-hidden="true">
              <div className="tonearm-pivot" />
              <div className="tonearm-arm" />
              <div className="tonearm-head" />
            </div>
          </div>
        )}
        <div className="vinyl-controls">
          <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{t('listeningTitle')}</div>
          <div style={{ color: 'var(--sky)', fontSize: '0.92rem', fontWeight: 600 }}>
            {t('audioHostPlaying')}
          </div>
        </div>
      </div>
    );
  }

  const dur = audio.duration || 30;
  const ratio = dur > 0 ? Math.max(0, Math.min(1, audio.currentTime / dur)) : 0;
  const pct = ratio * 100;

  if (compact) {
    return (
      <div className="vinyl-compact">
        <button type="button" className="btn btn-secondary btn-sm" onClick={audio.togglePlay}>
          {audio.isPlaying ? <Pause size={14} /> : <Play size={14} />}
          <span>{t('listenSnippetAgain')}</span>
        </button>
        <div className="progress-track" style={{ flex: 1, minWidth: 90 }}>
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          {formatSec(audio.currentTime)} / {formatSec(dur)}
        </span>
      </div>
    );
  }

  const ringRadius = 62;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - ratio);
  const endingSoon = audio.isPlaying && dur - audio.currentTime <= 5;

  const showTopCard = canDragCard && !cardPlaced && !isDraggingCard;

  return (
    <div className={`vinyl-deck ${audio.isPlaying ? 'is-playing' : ''}`}>
      {canDragCard ? (
        <div className="deck-stack-stage">
          <div className={`deck-next-card ${!showTopCard ? 'revealed' : ''}`} aria-hidden="true">
            <span className="deck-next-strip" />
            <Disc3 size={18} style={{ opacity: 0.45 }} />
            <span className="mono deck-next-label">
              {lang === 'tr' ? 'SONRAKİ TUR' : 'NEXT TURN'}
            </span>
          </div>

          {showTopCard && (
            <div
              role="button"
              tabIndex={0}
              className={`deck-top-card ${audio.isPlaying ? 'is-playing' : ''}`}
              onPointerDown={onDragCardStart}
              aria-label={lang === 'tr' ? 'Gizemli kartı zaman çizelgesine sürükle' : 'Drag mystery card to timeline'}
            >
              <span className="vinyl-mystery-strip" />
              <div className="vinyl-mystery-top">
                <GripVertical size={12} style={{ opacity: 0.7 }} />
                <span className="mono">{lang === 'tr' ? 'SÜRÜKLE' : 'DRAG'}</span>
              </div>
              <Disc3 size={24} className={audio.isPlaying ? 'ghost-disc-spin' : ''} />
              <span className="mono vinyl-mystery-q">????</span>
            </div>
          )}
        </div>
      ) : (
        <div ref={stageRef} className="turntable-stage">
          <div className={`turntable-halo ${audio.isPlaying ? 'playing' : ''}`} />

          {audio.isPlaying && (
            <>
              <div className="vinyl-ripple r1" aria-hidden="true" />
              <div className="vinyl-ripple r2" aria-hidden="true" />
              <div className="floating-notes" aria-hidden="true">
                <span className="float-note n1">♪</span>
                <span className="float-note n2">♫</span>
                <span className="float-note n3">✦</span>
                <span className="float-note n4">♬</span>
              </div>
            </>
          )}

          <svg className={`radial-ring ${endingSoon ? 'ending-soon' : ''}`} viewBox="0 0 136 136" aria-hidden="true">
            <defs>
              <linearGradient id="hitlineRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#ec4899" />
              </linearGradient>
            </defs>
            <circle
              cx="68"
              cy="68"
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="4"
            />
            <circle
              cx="68"
              cy="68"
              r={ringRadius}
              fill="none"
              stroke="url(#hitlineRingGrad)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 68 68)"
            />
          </svg>

          <button
            type="button"
            className={`turntable-btn ${audio.isPlaying ? 'spinning' : ''}`}
            onClick={handleToggle}
            aria-label={audio.isPlaying ? t('pauseBtn') : t('playBtn')}
          >
            <div className="vinyl-sheen" />
            <div className="turntable-center">
              {audio.isPlaying ? <Pause size={18} /> : <Play size={18} />}
              <span className="turntable-spindle" aria-hidden="true" />
            </div>
          </button>

          <div className={`tonearm ${audio.isPlaying ? 'engaged' : ''}`} aria-hidden="true">
            <div className="tonearm-pivot" />
            <div className="tonearm-arm" />
            <div className="tonearm-head" />
          </div>
        </div>
      )}

      <div className="vinyl-controls">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span style={{ fontWeight: 700, fontSize: '1.05rem' }}>{t('listeningTitle')}</span>
          </div>
          <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            {formatSec(audio.currentTime)} / {formatSec(dur)}
          </span>
        </div>

        <div className={`eq-visualizer ${audio.isPlaying ? 'active' : ''}`} aria-hidden="true">
          {EQ_BAR_HEIGHTS.map((h, i) => (
            <span
              key={i}
              ref={(el) => {
                barRefs.current[i] = el;
              }}
              className="eq-vbar"
              style={{
                '--bar-max': `${h}%`,
                animationDelay: `${(i % 7) * 0.08}s`,
              }}
            />
          ))}
        </div>

        {audio.isLoading && (
          <div style={{ fontSize: '0.84rem', color: 'var(--gold)' }}>{t('audioLoading')}</div>
        )}
        {!audio.isLoading && audio.autoplayBlocked && !audio.isPlaying && (
          <div style={{ fontSize: '0.84rem', color: 'var(--gold)', fontWeight: 600 }}>
            {t('audioBlocked')}
          </div>
        )}
        {!audio.isLoading && !audio.autoplayBlocked && !audio.isPlaying && !audio.hasError && (
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            {t('tapVinylToPlay')}
          </div>
        )}

        <div
          className="progress-track"
          style={syncedGuest ? { cursor: 'default' } : undefined}
          onClick={(e) => {
            if (syncedGuest) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratioClick = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            handleSeek(ratioClick * dur);
          }}
        >
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>

        <div className="vinyl-btn-row">
          {syncedGuest ? (
            <>
              {audio.autoplayBlocked || !audio.isPlaying ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={audio.resyncNow}>
                  <Play size={14} />
                  <span>{t('syncAudioBtn')}</span>
                </button>
              ) : (
                <span className="pack-badge ready" style={{ fontSize: '0.72rem' }}>
                  {t('audioSyncedBadge')}
                </span>
              )}
            </>
          ) : (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleToggle}>
                {audio.isPlaying ? <Pause size={14} /> : <Play size={14} />}
                <span>{audio.isPlaying ? t('pauseBtn') : t('playBtn')}</span>
              </button>

              <button type="button" className="btn btn-secondary btn-sm" onClick={handleReplay}>
                <RotateCcw size={14} />
                <span>{t('replayBtn')}</span>
              </button>

              {syncedHost && (
                <span className="pack-badge ready" style={{ fontSize: '0.7rem' }}>
                  {t('audioSyncedBadge')}
                </span>
              )}
            </>
          )}

          {canSwapBroken && (audio.hasError || !audio.isLoading) && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onSwapBroken}
              title={t('audioBrokenPrompt')}
            >
              <RefreshCw size={13} />
              <span>{t('swapBrokenBtn')}</span>
            </button>
          )}

          <div className="volume-control">
            <button
              type="button"
              className="icon-pill"
              style={{ padding: '5px 7px' }}
              onClick={() => audio.setVolume(audio.volume > 0 ? 0 : 0.9)}
              aria-label={t('volumeLabel')}
            >
              {audio.volume === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={audio.volume}
              onChange={(e) => audio.setVolume(Number(e.target.value))}
              className="volume-slider"
              aria-label={t('musicVolumeLabel')}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
