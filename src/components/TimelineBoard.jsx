import { Fragment, forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, Plus, Sparkles, Swords, Target, XCircle } from 'lucide-react';
import { formatDecade, useI18n } from '../i18n/index.jsx';
import { sfx } from '../lib/sfx.js';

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

export const TimelineBoard = forwardRef(function TimelineBoard(
  {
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
  },
  ref
) {
  const { lang, t } = useI18n();
  const scrollRef = useRef(null);
  const trackRef = useRef(null);
  const cardRefs = useRef([]);
  const selectedSlotRef = useRef(null);
  const wonCardRef = useRef(null);
  const actualMissRef = useRef(null);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [dragState, setDragState] = useState(null); // { x, y, hoverSlot }

  const dragSlotRef = useRef(null);
  const isDraggingRef = useRef(false);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const isFanDeck = timeline.length >= 2;
  const isTightFan = timeline.length >= 6;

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
    if (selectedSlot !== null && selectedSlotRef.current && !isDraggingRef.current) {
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

  // Compute nearest valid slot index from horizontal pointer position
  const findNearestSlot = useCallback(
    (clientX) => {
      let candidate = timeline.length;
      for (let i = 0; i < timeline.length; i += 1) {
        const el = cardRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const midX = rect.left + rect.width * 0.45;
        if (clientX < midX) {
          candidate = i;
          break;
        }
      }
      if (!disabledSlots.includes(candidate)) return candidate;
      let best = null;
      let bestDist = Infinity;
      for (let s = 0; s <= timeline.length; s += 1) {
        if (disabledSlots.includes(s)) continue;
        const dist = Math.abs(s - candidate);
        if (dist < bestDist) {
          bestDist = dist;
          best = s;
        }
      }
      return best;
    },
    [timeline.length, disabledSlots]
  );

  const autoPanOnDrag = useCallback((clientX) => {
    const el = scrollRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 4) return;
    const rect = el.getBoundingClientRect();
    const edge = 48;
    if (clientX < rect.left + edge) {
      el.scrollLeft -= 14;
    } else if (clientX > rect.right - edge) {
      el.scrollLeft += 14;
    }
  }, []);

  const startDrag = useCallback(
    (e) => {
      if (!interactive) return;
      e.preventDefault();
      isDraggingRef.current = true;
      const initialSlot = findNearestSlot(e.clientX);
      dragSlotRef.current = initialSlot;
      setDragState({ x: e.clientX, y: e.clientY, hoverSlot: initialSlot });

      const onMove = (ev) => {
        if (!isDraggingRef.current) return;
        ev.preventDefault();
        autoPanOnDrag(ev.clientX);
        const nextSlot = findNearestSlot(ev.clientX);
        if (nextSlot !== dragSlotRef.current && nextSlot !== null) {
          dragSlotRef.current = nextSlot;
          sfx.click();
        }
        setDragState({ x: ev.clientX, y: ev.clientY, hoverSlot: nextSlot });
      };

      const onUp = () => {
        if (!isDraggingRef.current) return;
        isDraggingRef.current = false;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        const finalSlot = dragSlotRef.current;
        setDragState(null);
        dragSlotRef.current = null;
        if (finalSlot !== null && !disabledSlots.includes(finalSlot)) {
          onSelectSlot?.(finalSlot);
        }
      };

      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [interactive, findNearestSlot, autoPanOnDrag, disabledSlots, onSelectSlot]
  );

  useImperativeHandle(ref, () => ({ startDrag }), [startDrag]);

  const activePreviewSlot = dragState ? dragState.hoverSlot : selectedSlot;

  const renderSlot = (slotIdx) => {
    const isDragTarget = dragState?.hoverSlot === slotIdx;
    const isSelected = !dragState && selectedSlot === slotIdx;
    const isProtruding = isSelected || isDragTarget;
    const isActiveLocked = activePlacementSlot === slotIdx;
    const isActualMiss = actualMissSlotIndex === slotIdx;
    const isWrongGuess = missedCard && missedCard.guessedSlotIndex === slotIdx && !isActualMiss;
    const challenge = challenges.find((c) => c.slotIndex === slotIdx);
    const challenger = challenge ? playerMap.get(challenge.playerId) : null;
    const isDisabled = !interactive || disabledSlots.includes(slotIdx);

    const isEdgeSlot = slotIdx === 0 || slotIdx === timeline.length;
    const isForcedOpen =
      isProtruding ||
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
        onClick={() => {
          if (!isDraggingRef.current) onSelectSlot?.(slotIdx);
        }}
        onPointerDown={isSelected && interactive ? startDrag : undefined}
        className={`timeline-slot ${isEdgeSlot ? 'edge-slot' : 'inner-slot'} ${
          isForcedOpen ? 'forced-open' : 'collapsible'
        } ${isProtruding ? 'protruding-card' : ''} ${isSelected ? 'selected' : ''} ${
          isDragTarget ? 'drag-hover' : ''
        } ${isActiveLocked ? 'locked-active' : ''} ${challenge ? 'challenged' : ''} ${
          isActualMiss ? 'actual-miss' : ''
        } ${isWrongGuess ? 'wrong-guess' : ''}`}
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
              {isProtruding ? (
                <div className="ghost-card-preview">
                  <span className="protrude-top-pill mono">
                    {lang === 'tr' ? 'YENİ KART' : 'NEW CARD'}
                  </span>
                  <Disc3 size={20} className="ghost-disc-spin" />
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
          onClick={() => panBy(-260)}
          aria-label={lang === 'tr' ? 'Sola kaydır' : 'Scroll left'}
        >
          <ChevronLeft size={16} />
        </button>
      )}
      {canScrollRight && (
        <button
          type="button"
          className="timeline-nav-btn right"
          onClick={() => panBy(260)}
          aria-label={lang === 'tr' ? 'Sağa kaydır' : 'Scroll right'}
        >
          <ChevronRight size={16} />
        </button>
      )}
      <div ref={scrollRef} className="timeline-scroll">
        <div
          ref={trackRef}
          className={`timeline-track-inner ${isFanDeck ? 'fan-deck' : ''} ${isTightFan ? 'tight-fan' : ''} ${
            dragState ? 'dragging-active' : ''
          }`}
        >
          {renderSlot(0)}
          {timeline.map((card, idx) => {
            const isWon = newlyWonCardId === card.id;
            const isAfterOpenSlot = activePreviewSlot === idx;
            const isBeforeOpenSlot = activePreviewSlot === idx + 1;
            const accent = getDecadeAccent(card.year);
            return (
              <Fragment key={card.id}>
                <div
                  ref={(node) => {
                    cardRefs.current[idx] = node;
                    if (isWon) wonCardRef.current = node;
                  }}
                  className={`song-card ${isWon ? 'newly-won' : ''} ${
                    isAfterOpenSlot ? 'after-open-slot' : ''
                  } ${isBeforeOpenSlot ? 'before-open-slot' : ''}`}
                  style={{ '--decade-accent': accent, '--card-z': idx + 2 }}
                >
                  <span className="decade-strip" />
                  <div className="song-card-head">
                    <div className="song-card-year-col">
                      <span className="song-card-year">{card.year}</span>
                      <span className="decade-mini mono">{formatDecade(card.year, lang)}</span>
                    </div>
                    {card.artworkUrl && (
                      <img className="song-card-art" src={card.artworkUrl} alt={card.title} loading="lazy" />
                    )}
                  </div>
                  <div className="song-card-foot">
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

      {dragState && (
        <div
          className="drag-floating-card"
          style={{
            left: dragState.x,
            top: dragState.y,
          }}
          aria-hidden="true"
        >
          <Disc3 size={22} className="ghost-disc-spin" />
          <span className="mono">????</span>
          {dragState.hoverSlot !== null && (
            <span className="drag-floating-range">{getSlotLabel(dragState.hoverSlot)}</span>
          )}
        </div>
      )}
    </div>
  );
});
