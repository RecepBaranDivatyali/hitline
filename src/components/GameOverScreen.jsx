import { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import { Award, Check, Crown, Home, RotateCcw, Share2, Swords, Target, Trophy } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { copyText } from '../lib/clipboard.js';
import { sfx } from '../lib/sfx.js';
import { TimelineBoard } from './TimelineBoard.jsx';

export function GameOverScreen({
  game,
  isHost = true,
  onPlayAgain,
  onGoHome,
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const isSolo = game.mode === 'solo' || game.mode === 'daily';
  const sorted = useMemo(
    () =>
      [...game.players].sort(
        (a, b) => b.timeline.length - a.timeline.length || b.tokens - a.tokens || b.correctCount - a.correctCount
      ),
    [game.players]
  );
  const winner = sorted.find((p) => p.id === game.winnerId) || sorted[0];

  const awards = useMemo(() => {
    if (isSolo || sorted.length < 2) return [];
    const list = [];

    const withGuesses = sorted
      .map((p) => {
        const tot = p.correctCount + p.wrongCount;
        return { p, tot, acc: tot > 0 ? p.correctCount / tot : 0 };
      })
      .filter((x) => x.tot >= 1)
      .sort((a, b) => b.acc - a.acc || b.p.correctCount - a.p.correctCount);
    if (withGuesses[0]) {
      list.push({
        key: 'acc',
        icon: Target,
        label: t('awardSharpshooter'),
        player: withGuesses[0].p,
        val: `${Math.round(withGuesses[0].acc * 100)}%`,
      });
    }

    const topThief = [...sorted].sort((a, b) => b.stealCount - a.stealCount)[0];
    if (topThief && topThief.stealCount > 0) {
      list.push({
        key: 'thief',
        icon: Swords,
        label: t('awardThief'),
        player: topThief,
        val: `${topThief.stealCount}`,
      });
    }

    const topGuru = [...sorted].sort((a, b) => b.bonusCount - a.bonusCount)[0];
    if (topGuru && topGuru.bonusCount > 0) {
      list.push({
        key: 'guru',
        icon: Award,
        label: t('awardTrivia'),
        player: topGuru,
        val: `${topGuru.bonusCount}`,
      });
    }

    return list;
  }, [isSolo, sorted, t]);

  useEffect(() => {
    sfx.victory();
    confetti({ particleCount: 75, spread: 75, origin: { y: 0.6 }, colors: ['#fbbf24', '#ec4899', '#10b981'] });
    const t1 = setTimeout(() => {
      confetti({ particleCount: 55, angle: 60, spread: 60, origin: { x: 0.12, y: 0.65 }, colors: ['#fbbf24', '#38bdf8'] });
    }, 450);
    const t2 = setTimeout(() => {
      confetti({ particleCount: 55, angle: 120, spread: 60, origin: { x: 0.88, y: 0.65 }, colors: ['#ec4899', '#fde047'] });
    }, 900);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const shareDaily = () => {
    if (!game.solo) return;
    const grid = game.solo.history.map((h) => (h === 'hit' ? '🟩' : '🟥')).join('');
    const text = `HitLine Daily #${game.dailyNumber} — ${game.solo.score} pts\n${grid}`;
    copyText(text).then((ok) => {
      if (ok) {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    });
  };

  return (
    <div className="panel page-enter" style={{ maxWidth: 820, margin: '0 auto' }}>
      <div style={{ textAlign: 'center', marginBottom: 22 }}>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: '50%',
            background: 'rgba(251, 191, 36, 0.16)',
            border: '2px solid var(--gold)',
            display: 'inline-grid',
            placeItems: 'center',
            color: 'var(--gold)',
            marginBottom: 10,
          }}
        >
          <Trophy size={30} />
        </div>
        <h2 className="display" style={{ margin: 0, fontSize: '1.8rem' }}>
          {game.mode === 'daily'
            ? t('dailyCompleteTitle', { num: game.dailyNumber })
            : isSolo
            ? t('soloOverTitle')
            : t('winnerTitle', { name: winner?.name })}
        </h2>
      </div>

      {isSolo && game.solo ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: 10,
            marginBottom: 18,
          }}
        >
          <div className="pack-card">
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{t('scoreLabel')}</span>
            <strong className="mono" style={{ fontSize: '1.5rem', color: 'var(--gold)' }}>
              {game.solo.score}
            </strong>
          </div>
          <div className="pack-card">
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{t('statsCards')}</span>
            <strong className="mono" style={{ fontSize: '1.5rem' }}>
              {winner?.timeline.length || 0}
            </strong>
          </div>
          <div className="pack-card">
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{t('streakLabel')}</span>
            <strong className="mono" style={{ fontSize: '1.5rem', color: 'var(--magenta)' }}>
              {game.solo.bestStreak}
            </strong>
          </div>
        </div>
      ) : (
        <>
          <div className="podium-grid">
            {sorted.slice(0, 3).map((p, idx) => (
              <div key={p.id} className={`podium-card rank-${idx + 1}`}>
                <div className="podium-rank mono">
                  {idx === 0 ? <Crown size={18} color="var(--gold)" /> : `#${idx + 1}`}
                </div>
                <span className="score-dot" style={{ background: p.color, width: 14, height: 14 }} />
                <strong style={{ fontSize: '1rem' }}>{p.name}</strong>
                <span className="mono" style={{ fontSize: '0.84rem', color: 'var(--gold)' }}>
                  {p.timeline.length} {t('statsCards')}
                </span>
              </div>
            ))}
          </div>

          {awards.length > 0 && (
            <div className="awards-strip">
              {awards.map((a) => {
                const Icon = a.icon;
                return (
                  <div key={a.key} className="award-pill">
                    <Icon size={15} color={a.player.color} />
                    <span style={{ color: 'var(--text-secondary)' }}>{a.label}:</span>
                    <strong>{a.player.name}</strong>
                    <span className="mono" style={{ color: 'var(--gold)' }}>({a.val})</span>
                  </div>
                );
              })}
            </div>
          )}

          <div style={{ marginBottom: 18 }}>
            <strong style={{ display: 'block', marginBottom: 10 }}>{t('finalStandings')}</strong>
            {sorted.map((p, idx) => {
              const totalGuesses = p.correctCount + p.wrongCount;
              const acc = totalGuesses > 0 ? Math.round((p.correctCount / totalGuesses) * 100) : 0;
              return (
                <div key={p.id} className="lobby-player-item" style={{ padding: '12px 14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="mono" style={{ fontWeight: 800, color: idx === 0 ? 'var(--gold)' : 'var(--text-secondary)' }}>
                      #{idx + 1}
                    </span>
                    <span className="score-dot" style={{ background: p.color }} />
                    <strong>{p.name}</strong>
                  </div>
                  <div className="mono" style={{ display: 'flex', gap: 14, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    <span>{t('statsCards')}: <strong style={{ color: 'var(--text-primary)' }}>{p.timeline.length}</strong></span>
                    <span>{t('statsSteals')}: {p.stealCount}</span>
                    <span>{t('statsAccuracy')}: {acc}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {game.mode === 'daily' && game.solo && (
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <div style={{ fontSize: '1.4rem', letterSpacing: 4, marginBottom: 10 }}>
            {game.solo.history.map((h) => (h === 'hit' ? '🟩' : '🟥')).join('')}
          </div>
          <button type="button" className="btn btn-emerald" onClick={shareDaily}>
            {copied ? <Check size={16} /> : <Share2 size={16} />}
            <span>{copied ? t('copied') : t('shareDailyBtn')}</span>
          </button>
        </div>
      )}

      {winner && (
        <div style={{ marginBottom: 18 }}>
          <strong style={{ fontSize: '0.92rem' }}>{t('timelineTitle', { name: winner.name })}</strong>
          <TimelineBoard timeline={winner.timeline} players={game.players} interactive={false} />
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10 }}>
        {(game.mode !== 'online' || isHost) && (
          <button type="button" className="btn btn-primary" onClick={onPlayAgain}>
            <RotateCcw size={16} />
            <span>{game.mode === 'online' ? t('rematchBtn') : t('playAgainBtn')}</span>
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={onGoHome}>
          <Home size={16} />
          <span>{t('backHomeBtn')}</span>
        </button>
      </div>
    </div>
  );
}
