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
    onDragChange,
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
  const dragGhostRef = useRef(null);
  const dragRangeRef = useRef(null);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [hoverSlot, setHoverSlot] = useState(null);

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

  const getSlotLabel = useCallback(
    (idx) => {
      if (timeline.length === 0) return '?';
      if (idx === 0) return t('slotBefore', { year: timeline[0].year });
      if (idx === timeline.length) return t('slotAfter', { year: timeline[timeline.length - 1].year });
      return t('slotBetween', { left: timeline[idx - 1].year, right: timeline[idx].year });
    },
    [timeline, t]
  );

  // Zero-lag GPU-accelerated drag with:
  // 1) Drop-zone Y threshold (no slot opens while card is still up by the deck)
  // 2) Hysteresis against live neighbor card rects (no jitter / premature jump when cards part)
  // 3) Dropping outside timeline (e.g. back on the deck) returns card to deck (selectedSlot = null)
  const startDrag = useCallback(
    (e) => {
      if (!interactive) return;
      e.preventDefault();
      isDraggingRef.current = true;
      onDragChange?.(true);

      const scrollEl = scrollRef.current;

      const isOverTimeline = (clientY) => {
        if (!scrollEl) return true;
        const rect = scrollEl.getBoundingClientRect();
        return clientY >= rect.top - 28 && clientY <= rect.bottom + 56;
      };

      const pickNearestValid = (candidate) => {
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
      };

      const resolveSlot = (clientX, clientY, currentSlot) => {
        if (!isOverTimeline(clientY)) return null;

        // Hysteresis: if already hovering a slot k, stay in k until pointer clearly crosses
        // past the left neighbor (k-1) or right neighbor (k) live bounding rect.
        if (currentSlot !== null && currentSlot !== undefined) {
          const leftCard = currentSlot > 0 ? cardRefs.current[currentSlot - 1] : null;
          const rightCard = currentSlot < timeline.length ? cardRefs.current[currentSlot] : null;
          const leftThreshold = leftCard
            ? leftCard.getBoundingClientRect().left + leftCard.getBoundingClientRect().width * 0.32
            : -Infinity;
          const rightThreshold = rightCard
            ? rightCard.getBoundingClientRect().left + rightCard.getBoundingClientRect().width * 0.68
            : Infinity;

          if (clientX >= leftThreshold && clientX <= rightThreshold) {
            return currentSlot;
          }
        }

        // Compute slot from live card positions
        let candidate = timeline.length;
        for (let i = 0; i < timeline.length; i += 1) {
          const el = cardRefs.current[i];
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          if (clientX < rect.left + rect.width * 0.5) {
            candidate = i;
            break;
          }
        }
        return pickNearestValid(candidate);
      };

      const positionGhost = (x, y) => {
        const ghost = dragGhostRef.current;
        if (ghost) {
          ghost.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -82%) rotate(-4deg)`;
        }
      };

      const updateRangeBadge = (slot) => {
        if (!dragRangeRef.current) return;
        if (slot === null) {
          dragRangeRef.current.textContent = '';
          dragRangeRef.current.style.display = 'none';
        } else {
          dragRangeRef.current.textContent = getSlotLabel(slot);
          dragRangeRef.current.style.display = '';
        }
      };

      const initialSlot = resolveSlot(e.clientX, e.clientY, null);
      dragSlotRef.current = initialSlot;
      setIsDragging(true);
      setHoverSlot(initialSlot);

      requestAnimationFrame(() => {
        positionGhost(e.clientX, e.clientY);
        updateRangeBadge(initialSlot);
      });

      let rafPending = false;
      let lastX = e.clientX;
      let lastY = e.clientY;

      const onMove = (ev) => {
        if (!isDraggingRef.current) return;
        ev.preventDefault();
        lastX = ev.clientX;
        lastY = ev.clientY;
        if (rafPending) return;
        rafPending = true;
        requestAnimationFrame(() => {
          rafPending = false;
          if (!isDraggingRef.current) return;
          positionGhost(lastX, lastY);

          if (scrollEl && scrollEl.scrollWidth > scrollEl.clientWidth + 4 && isOverTimeline(lastY)) {
            const sRect = scrollEl.getBoundingClientRect();
            const edge = 44;
            if (lastX < sRect.left + edge) scrollEl.scrollLeft -= 12;
            else if (lastX > sRect.right - edge) scrollEl.scrollLeft += 12;
          }

          const nextSlot = resolveSlot(lastX, lastY, dragSlotRef.current);
          if (nextSlot !== dragSlotRef.current) {
            dragSlotRef.current = nextSlot;
            setHoverSlot(nextSlot);
            updateRangeBadge(nextSlot);
            if (nextSlot !== null) sfx.click();
          }
        });
      };

      const onUp = () => {
        if (!isDraggingRef.current) return;
        isDraggingRef.current = false;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        const finalSlot = dragSlotRef.current;
        dragSlotRef.current = null;
        setIsDragging(false);
        setHoverSlot(null);
        onDragChange?.(false);
        if (finalSlot === null) {
          // Dropped outside timeline (e.g. back on the deck) -> return card to deck
          onSelectSlot?.(null);
        } else if (!disabledSlots.includes(finalSlot)) {
          onSelectSlot?.(finalSlot);
        }
      };

      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [interactive, timeline.length, disabledSlots, getSlotLabel, onSelectSlot, onDragChange]
  );

  useImperativeHandle(ref, () => ({ startDrag }), [startDrag]);

  const activePreviewSlot = isDragging ? hoverSlot : selectedSlot;

  const renderSlot = (slotIdx) => {
    const isDragTarget = isDragging && hoverSlot === slotIdx;
    const isSelected = !isDragging && selectedSlot === slotIdx;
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
            isDragging ? 'dragging-active' : ''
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

      {isDragging && (
        <div ref={dragGhostRef} className="drag-floating-card" aria-hidden="true">
          <span className="vinyl-mystery-strip" />
          <Disc3 size={22} className="ghost-disc-spin" />
          <span className="mono vinyl-mystery-q">????</span>
          <span ref={dragRangeRef} className="drag-floating-range" />
        </div>
      )}
    </div>
  );
});
