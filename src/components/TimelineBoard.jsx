import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, Plus, Sparkles, Swords, Target, XCircle } from 'lucide-react';
import { formatDecade, useI18n } from '../i18n/index.jsx';

const DECADE_ACCENTS = {
  1950: '#fb7185',
  1960: '#f97316',
  1970: '#fbbf24',
  1980: '#ec4899',
  1990: '#14b8a6',
  2000: '#38bdf8',
  2010: '#a855f7',
  2020: '#10b981',
};

function getDecadeAccent(year) {
  const dec = Math.floor(Number(year || 2000) / 10) * 10;
  return DECADE_ACCENTS[dec] || '#fbbf24';
}

export function TimelineBoard({
  timeline = [],
  players = [],
  interactive = false,
  selectedSlot = null,
  activePlacementSlot = null,
  activePlayerName = '',
  challenges = [],
  disabledSlots = [],
  newlyWonCardId = null,
  missedCard = null,
  onSelectSlot,
}) {
  const { lang, t } = useI18n();
  const scrollRef = useRef(null);
  const trackRef = useRef(null);
  const selectedSlotRef = useRef(null);
  const wonCardRef = useRef(null);
  const actualMissRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const playerMap = new Map(players.map((p) => [p.id, p]));

  const actualMissSlotIndex = (() => {
    if (!missedCard) return null;
    const idx = timeline.findIndex((c) => c.year >= missedCard.year);
    return idx === -1 ? timeline.length : idx;
  })();

  const updateScrollBounds = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    const trackEl = trackRef.current;
    if (!el) return undefined;

    updateScrollBounds();
    el.addEventListener('scroll', updateScrollBounds, { passive: true });
    window.addEventListener('resize', updateScrollBounds);

    const onWheel = (e) => {
      if (el.scrollWidth <= el.clientWidth + 4) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const dir = Math.sign(e.deltaY);
      const canPan =
        dir < 0 ? el.scrollLeft > 1 : el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      if (canPan) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });

    let ro;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateScrollBounds);
      ro.observe(el);
      if (trackEl) ro.observe(trackEl);
    }

    return () => {
      el.removeEventListener('scroll', updateScrollBounds);
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', updateScrollBounds);
      ro?.disconnect();
    };
  }, [updateScrollBounds, timeline.length, interactive, selectedSlot]);

  useEffect(() => {
    if (selectedSlot !== null && selectedSlotRef.current) {
      selectedSlotRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [selectedSlot]);

  useEffect(() => {
    if (newlyWonCardId && wonCardRef.current) {
      wonCardRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [newlyWonCardId]);

  useEffect(() => {
    if (actualMissSlotIndex !== null && actualMissRef.current) {
      actualMissRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [actualMissSlotIndex]);

  const panBy = (dx) => {
    scrollRef.current?.scrollBy({ left: dx, behavior: 'smooth' });
  };

  const getSlotLabel = (idx) => {
    if (timeline.length === 0) return '?';
    if (idx === 0) return t('slotBefore', { year: timeline[0].year });
    if (idx === timeline.length) return t('slotAfter', { year: timeline[timeline.length - 1].year });
    return t('slotBetween', { left: timeline[idx - 1].year, right: timeline[idx].year });
  };

  const renderSlot = (slotIdx) => {
    const isSelected = selectedSlot === slotIdx;
    const isActiveLocked = activePlacementSlot === slotIdx;
    const isActualMiss = actualMissSlotIndex === slotIdx;
    const isWrongGuess = missedCard && missedCard.guessedSlotIndex === slotIdx && !isActualMiss;
    const challenge = challenges.find((c) => c.slotIndex === slotIdx);
    const challenger = challenge ? playerMap.get(challenge.playerId) : null;
    const isDisabled = !interactive || disabledSlots.includes(slotIdx);

    const isEdgeSlot = slotIdx === 0 || slotIdx === timeline.length;
    const isForcedOpen =
      isSelected ||
      Boolean(isActiveLocked) ||
      Boolean(challenge) ||
      isActualMiss ||
      isWrongGuess ||
      timeline.length === 0;

    if (!interactive && !isForcedOpen) {
      return null;
    }

    return (
      <button
        key={`slot-${slotIdx}`}
        ref={isActualMiss ? actualMissRef : isSelected ? selectedSlotRef : null}
        type="button"
        disabled={isDisabled}
        aria-label={getSlotLabel(slotIdx)}
        onClick={() => onSelectSlot?.(slotIdx)}
        className={`timeline-slot ${isEdgeSlot ? 'edge-slot' : 'inner-slot'} ${
          isForcedOpen ? 'forced-open' : 'collapsible'
        } ${isSelected ? 'selected' : ''} ${
          isActiveLocked ? 'locked-active' : ''
        } ${challenge ? 'challenged' : ''} ${isActualMiss ? 'actual-miss' : ''} ${
          isWrongGuess ? 'wrong-guess' : ''
        }`}
      >
        <span className="slot-seam-pip" aria-hidden="true">
          <Plus size={13} strokeWidth={2.6} />
        </span>

        <span className="slot-expanded-body">
          {isActualMiss ? (
            <>
              <Sparkles size={16} />
              <span className="mono" style={{ fontWeight: 800, fontSize: '1.08rem' }}>
                {missedCard.year}
              </span>
              <span className="timeline-slot-label">{t('actualSlotLabel', { year: missedCard.year })}</span>
            </>
          ) : isWrongGuess ? (
            <>
              <XCircle size={16} />
              <span className="timeline-slot-label">{t('yourMissSlotLabel')}</span>
            </>
          ) : (
            <>
              {isSelected ? (
                <div className="ghost-card-preview">
                  <Disc3 size={18} className="ghost-disc-spin" />
                  <span className="mono ghost-year-q">????</span>
                </div>
              ) : challenge ? (
                <Swords size={17} />
              ) : isActiveLocked ? (
                <Target size={17} />
              ) : (
                <>
                  {interactive && slotIdx < 9 && (
                    <span className="slot-keycap mono">{slotIdx + 1}</span>
                  )}
                  <Plus size={18} />
                </>
              )}
              <span className="timeline-slot-label">{getSlotLabel(slotIdx)}</span>
              {isActiveLocked && activePlayerName && (
                <span
                  style={{
                    fontSize: '0.66rem',
                    padding: '2px 6px',
                    borderRadius: 999,
                    background: 'var(--sky)',
                    color: '#0b0c16',
                    fontWeight: 800,
                    maxWidth: 82,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {activePlayerName}
                </span>
              )}
              {challenger && (
                <span
                  style={{
                    fontSize: '0.66rem',
                    padding: '2px 6px',
                    borderRadius: 999,
                    background: challenger.color || 'var(--magenta)',
                    color: '#0b0c16',
                    fontWeight: 800,
                    maxWidth: 80,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {challenger.name}
                </span>
              )}
            </>
          )}
        </span>
      </button>
    );
  };

  return (
    <div className={`timeline-wrapper ${canScrollLeft ? 'fade-left' : ''} ${canScrollRight ? 'fade-right' : ''}`}>
      {canScrollLeft && (
        <button
          type="button"
          className="timeline-nav-btn left"
          onClick={() => panBy(-280)}
          aria-label={lang === 'tr' ? 'Sola kaydır' : 'Scroll left'}
        >
          <ChevronLeft size={16} />
        </button>
      )}
      {canScrollRight && (
        <button
          type="button"
          className="timeline-nav-btn right"
          onClick={() => panBy(280)}
          aria-label={lang === 'tr' ? 'Sağa kaydır' : 'Scroll right'}
        >
          <ChevronRight size={16} />
        </button>
      )}
      <div ref={scrollRef} className="timeline-scroll">
        <div ref={trackRef} className="timeline-track-inner">
          {renderSlot(0)}
          {timeline.map((card, idx) => {
            const isWon = newlyWonCardId === card.id;
            const accent = getDecadeAccent(card.year);
            return (
              <Fragment key={card.id}>
                <div
                  ref={isWon ? wonCardRef : null}
                  className={`song-card ${isWon ? 'newly-won' : ''}`}
                  style={{ '--decade-accent': accent }}
                >
                  <span className="decade-strip" />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                    <div>
                      <span className="song-card-year">{card.year}</span>
                      <span className="decade-mini mono">{formatDecade(card.year, lang)}</span>
                    </div>
                    {card.artworkUrl && (
                      <img className="song-card-art" src={card.artworkUrl} alt={card.title} loading="lazy" />
                    )}
                  </div>
                  <div>
                    <div className="song-card-title">{card.title}</div>
                    <div className="song-card-artist">{card.artist}</div>
                  </div>
                </div>
                {renderSlot(idx + 1)}
              </Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}
