import { useState } from 'react';
import { ArrowLeft, Calendar, Flame, Play, Trophy } from 'lucide-react';
import { getDailyChallengeKey, getDailyChallengeNumber } from '../../shared/engine.js';
import { useI18n } from '../i18n/index.jsx';
import { PackFilterControls } from './PackFilterControls.jsx';

export function SoloSetupScreen({ soloStats, catalogs = {}, onEnsurePack, onBack, onStartDaily, onStartEndless }) {
  const { t } = useI18n();
  const [packId, setPackId] = useState('world-hits');
  const [ruleset, setRuleset] = useState('classic');
  const [genre, setGenre] = useState('all');
  const [era, setEra] = useState('all');

  const todayKey = getDailyChallengeKey();
  const dailyNum = getDailyChallengeNumber();
  const todayResult = soloStats.dailyResults?.[todayKey];

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel">
        <div className="panel-header">
          <button type="button" className="icon-pill" onClick={onBack}>
            <ArrowLeft size={16} />
            <span>{t('back')}</span>
          </button>
          <h2>{t('soloSetupTitle')}</h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 16 }}>
          <div className="pack-card">
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{t('soloStreakLabel')}</span>
            <strong className="mono" style={{ fontSize: '1.4rem', color: 'var(--gold)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Flame size={18} /> {soloStats.dailyStreak || 0}
            </strong>
          </div>
          <div className="pack-card">
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{t('soloBestLabel')}</span>
            <strong className="mono" style={{ fontSize: '1.4rem', color: 'var(--magenta)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Trophy size={18} /> {soloStats.endlessBestScore || 0}
            </strong>
          </div>
        </div>

        <div
          className="pack-card ready"
          style={{ padding: 18, marginBottom: 16, gap: 10 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--gold)' }}>
            <Calendar size={18} />
            <strong className="display" style={{ fontSize: '1.1rem' }}>
              {t('dailyCardTitle', { num: dailyNum })}
            </strong>
          </div>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            {t('dailyCardDesc', { date: todayKey })}
          </p>
          {todayResult && (
            <div style={{ fontSize: '0.85rem', color: '#34d399', fontWeight: 600 }}>
              {t('dailyReplayNote', { score: todayResult.score })}
            </div>
          )}
          <button type="button" className="btn btn-primary" onClick={() => onStartDaily(todayKey)}>
            <Play size={16} />
            <span>{t('dailyPlayBtn')}</span>
          </button>
        </div>

        <div className="pack-card" style={{ padding: 18, gap: 14 }}>
          <div>
            <strong className="display" style={{ fontSize: '1.1rem' }}>{t('endlessCardTitle')}</strong>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
              {t('endlessCardDesc')}
            </p>
          </div>

          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="field-label">{t('rulesetLabel')}</label>
            <div className="segmented-grid">
              <button
                type="button"
                className={`seg-option ${ruleset === 'classic' ? 'active' : ''}`}
                onClick={() => setRuleset('classic')}
              >
                <div className="seg-title">{t('rulesetClassic')}</div>
              </button>
              <button
                type="button"
                className={`seg-option ${ruleset === 'simple' ? 'active' : ''}`}
                onClick={() => setRuleset('simple')}
              >
                <div className="seg-title">{t('rulesetSimple')}</div>
              </button>
            </div>
          </div>

          <PackFilterControls
            catalogs={catalogs}
            packId={packId}
            genre={genre}
            era={era}
            compact
            onEnsurePack={onEnsurePack}
            onChangePack={(nextPack, next) => {
              setPackId(nextPack);
              setGenre(next.genre);
              setEra(next.era);
            }}
            onChangeGenre={(nextGenre, next) => {
              setGenre(nextGenre);
              setEra(next.era);
            }}
            onChangeEra={setEra}
          />

          <button
            type="button"
            className="btn btn-magenta"
            onClick={() => onStartEndless({ packId, ruleset, era, genre })}
          >
            <Play size={16} />
            <span>{t('endlessPlayBtn')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
