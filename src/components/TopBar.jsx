import { BookOpen, Home, Volume2, VolumeX } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

export function TopBar({ showHome, sfxMuted, onToggleSfx, onOpenRules, onGoHome }) {
  const { lang, setLang, t } = useI18n();

  return (
    <header className="top-bar">
      <button type="button" className="brand-btn" onClick={onGoHome}>
        <span className="brand-disc">
          <span className="brand-disc-core" />
        </span>
        <span>{t('appName')}</span>
      </button>

      <div className="top-actions">
        {showHome && (
          <button type="button" className="icon-pill" onClick={onGoHome} title={t('home')}>
            <Home size={15} />
            <span className="hide-xs">{t('home')}</span>
          </button>
        )}

        <button type="button" className="icon-pill" onClick={onOpenRules} title={t('rules')} aria-label={t('rules')}>
          <BookOpen size={15} />
          <span className="hide-xs">{t('rules')}</span>
        </button>

        <button
          type="button"
          className="icon-pill"
          onClick={onToggleSfx}
          title={sfxMuted ? t('soundOff') : t('soundOn')}
        >
          {sfxMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>

        <div className="lang-toggle" role="group" aria-label="Language">
          <button
            type="button"
            className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
            onClick={() => setLang('en')}
          >
            EN
          </button>
          <button
            type="button"
            className={`lang-btn ${lang === 'tr' ? 'active' : ''}`}
            onClick={() => setLang('tr')}
          >
            TR
          </button>
        </div>
      </div>
    </header>
  );
}
