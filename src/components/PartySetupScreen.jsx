import { useEffect, useState } from 'react';
import { ArrowLeft, Play, Plus, Shuffle, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { sfx } from '../lib/sfx.js';
import { PLAYER_COLORS } from '../lib/storage.js';
import { PackFilterControls } from './PackFilterControls.jsx';

export function PartySetupScreen({ catalogs = {}, onEnsurePack, onBack, onStart }) {
  const { lang, t } = useI18n();
  const defaultPrefix = lang === 'tr' ? 'Oyuncu' : 'Player';

  const [players, setPlayers] = useState([
    { id: 'p1', name: `${defaultPrefix} 1`, color: PLAYER_COLORS[0] },
    { id: 'p2', name: `${defaultPrefix} 2`, color: PLAYER_COLORS[1] },
  ]);
  const [packId, setPackId] = useState('world-hits');
  const [ruleset, setRuleset] = useState('classic');
  const [targetCards, setTargetCards] = useState(10);
  const [genre, setGenre] = useState('all');
  const [era, setEra] = useState('all');
  const [bonusMode, setBonusMode] = useState('honor');
  const [error, setError] = useState('');

  useEffect(() => {
    setPlayers((prev) =>
      prev.map((p, idx) => {
        const isDefault = /^(Player|Oyuncu)\s+\d+$/.test(p.name.trim());
        return isDefault ? { ...p, name: `${defaultPrefix} ${idx + 1}` } : p;
      })
    );
  }, [defaultPrefix]);

  const addPlayer = () => {
    if (players.length >= 8) return;
    sfx.click();
    const idx = players.length;
    setPlayers([
      ...players,
      {
        id: `p${Date.now()}_${idx}`,
        name: `${defaultPrefix} ${idx + 1}`,
        color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      },
    ]);
  };

  const removePlayer = (id) => {
    if (players.length <= 2) return;
    sfx.click();
    setPlayers(players.filter((p) => p.id !== id));
  };

  const updateName = (id, name) => {
    setPlayers(players.map((p) => (p.id === id ? { ...p, name } : p)));
  };

  const cycleColor = (id) => {
    sfx.click();
    setPlayers(
      players.map((p) => {
        if (p.id !== id) return p;
        const idx = PLAYER_COLORS.indexOf(p.color);
        return { ...p, color: PLAYER_COLORS[(idx + 1) % PLAYER_COLORS.length] };
      })
    );
  };

  const shuffleOrder = () => {
    sfx.click();
    setPlayers((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      return next;
    });
  };

  const handleStart = () => {
    const cleaned = players
      .map((p, i) => ({
        ...p,
        name: p.name.trim() || `${defaultPrefix} ${i + 1}`,
      }))
      .slice(0, 8);
    if (cleaned.length < 2) {
      setError(t('needTwoPlayers'));
      return;
    }
    onStart({
      players: cleaned,
      packId,
      ruleset,
      targetCards,
      genre,
      era,
      bonusMode,
    });
  };

  return (
    <div className="panel" style={{ maxWidth: 720, margin: '0 auto' }}>
      <div className="panel-header">
        <button type="button" className="icon-pill" onClick={onBack}>
          <ArrowLeft size={16} />
          <span>{t('back')}</span>
        </button>
        <h2>{t('partySetupTitle')}</h2>
      </div>

      {error && <div className="error-toast">{error}</div>}

      <div className="field-group">
        <label className="field-label">{t('playersLabel', { count: players.length })}</label>
        {players.map((p, idx) => (
          <div key={p.id} className="player-row">
            <button
              type="button"
              className="color-dot color-dot-btn"
              style={{ background: p.color }}
              onClick={() => cycleColor(p.id)}
              title={t('playerColorLabel', { num: idx + 1 })}
              aria-label={t('playerColorLabel', { num: idx + 1 })}
            />
            <input
              type="text"
              className="text-input"
              maxLength={20}
              value={p.name}
              placeholder={`${t('playerPlaceholder')} ${idx + 1}`}
              onChange={(e) => updateName(p.id, e.target.value)}
            />
            {players.length > 2 && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => removePlayer(p.id)}
                aria-label="Remove"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        ))}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {players.length < 8 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={addPlayer}>
              <Plus size={15} />
              <span>{t('addPlayer')}</span>
            </button>
          )}
          {players.length >= 3 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={shuffleOrder}>
              <Shuffle size={14} />
              <span>{t('shuffleOrderBtn')}</span>
            </button>
          )}
        </div>
      </div>

      <div className="field-group">
        <label className="field-label">{t('rulesetLabel')}</label>
        <div className="segmented-grid">
          <button
            type="button"
            className={`seg-option ${ruleset === 'classic' ? 'active' : ''}`}
            onClick={() => setRuleset('classic')}
          >
            <div className="seg-title">{t('rulesetClassic')}</div>
            <div className="seg-desc">{t('rulesetClassicDesc')}</div>
          </button>
          <button
            type="button"
            className={`seg-option ${ruleset === 'simple' ? 'active' : ''}`}
            onClick={() => setRuleset('simple')}
          >
            <div className="seg-title">{t('rulesetSimple')}</div>
            <div className="seg-desc">{t('rulesetSimpleDesc')}</div>
          </button>
        </div>
      </div>

      {ruleset === 'classic' && (
        <div className="field-group">
          <label className="field-label">{t('bonusVerifyLabel')}</label>
          <div className="segmented-grid">
            <button
              type="button"
              className={`seg-option ${bonusMode === 'honor' ? 'active' : ''}`}
              onClick={() => setBonusMode('honor')}
            >
              <div className="seg-title">{t('bonusHonor')}</div>
              <div className="seg-desc">{t('bonusHonorDesc')}</div>
            </button>
            <button
              type="button"
              className={`seg-option ${bonusMode === 'type' ? 'active' : ''}`}
              onClick={() => setBonusMode('type')}
            >
              <div className="seg-title">{t('bonusType')}</div>
              <div className="seg-desc">{t('bonusTypeDesc')}</div>
            </button>
          </div>
        </div>
      )}

      <div className="field-group">
        <label className="field-label">{t('targetCardsLabel')}</label>
        <div className="segmented-grid">
          {[7, 10, 12].map((count) => (
            <button
              key={count}
              type="button"
              className={`seg-option ${targetCards === count ? 'active' : ''}`}
              onClick={() => setTargetCards(count)}
            >
              <div className="seg-title mono">{count}</div>
            </button>
          ))}
        </div>
      </div>

      <PackFilterControls
        catalogs={catalogs}
        packId={packId}
        genre={genre}
        era={era}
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

      <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={handleStart}>
        <Play size={18} />
        <span>{t('startMatch')}</span>
      </button>
    </div>
  );
}
