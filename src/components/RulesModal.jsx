import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

export function RulesModal({ open, onClose }) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 className="display" style={{ margin: 0, color: 'var(--gold)' }}>
            {t('rulesTitle')}
          </h2>
          <button type="button" className="icon-pill" onClick={onClose} aria-label={t('close')}>
            <X size={16} />
          </button>
        </div>

        <p style={{ color: 'var(--text-secondary)', lineHeight: 1.55, marginTop: 0 }}>{t('rulesIntro')}</p>

        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            style={{
              padding: '12px 14px',
              borderRadius: 14,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              marginBottom: 10,
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 4, color: 'var(--text-primary)' }}>
              {t(`rulesStep${n}Title`)}
            </div>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {t(`rulesStep${n}`)}
            </div>
          </div>
        ))}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
}
