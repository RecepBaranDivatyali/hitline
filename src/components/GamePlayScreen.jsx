import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Crown,
  Disc3,
  ExternalLink,
  Eye,
  Flame,
  Heart,
  Lock,
  Pause,
  Play,
  QrCode,
  SkipForward,
  Sparkles,
  Swords,
  UserX,
  WifiOff,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { formatSongGenre, useI18n } from '../i18n/index.jsx';
import { useAudioPlayer } from '../hooks/useAudioPlayer.js';
import { getServerUrl } from '../lib/api.js';
import { copyText } from '../lib/clipboard.js';
import { haptics } from '../lib/haptics.js';
import { isNativePlatform } from '../lib/native.js';
import { sfx } from '../lib/sfx.js';
import { VinylPlayer } from './VinylPlayer.jsx';
import { TimelineBoard } from './TimelineBoard.jsx';

const FAST_PC_KEY = 'hitline_fast_pc_flow';

function loadFastPcFlow() {
  try {
    return localStorage.getItem(FAST_PC_KEY) === '1';
  } catch {
    return false;
  }
}

export function GamePlayScreen({
  game,
  roomCode = '',
  viewerPlayerId,
  isHost = true,
  audioMode = 'all-devices',
  audioSync = null,
  clockOffsetMs = 0,
  error = '',
  onPlace,
  onSkip,
  onBuyCard,
  onSwapBroken,
  onChallenge,
  onPassChallenge,
  onReveal,
  onHonorBonus,
  onNextTurn,
  onHostSkipTurn,
  onKickPlayer,
  onAudioSync,
}) {
  const { lang, t } = useI18n();
  const activePlayer = game.players[game.activePlayerIndex];
  const isOnline = game.mode === 'online';
  const isSolo = game.mode === 'solo' || game.mode === 'daily';
  const canControlActive = !isOnline || viewerPlayerId === activePlayer?.id;
  const viewerPlayer = isOnline
    ? game.players.find((p) => p.id === viewerPlayerId)
    : activePlayer;

  const [selectedSlot, setSelectedSlot] = useState(null);
  const [showBonusDrawer, setShowBonusDrawer] = useState(false);
  const [guessArtist, setGuessArtist] = useState('');
  const [guessTitle, setGuessTitle] = useState('');
  const [partyChallengerId, setPartyChallengerId] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Single-device flow & theatrical reveal states
  const [fastPcFlow, setFastPcFlow] = useState(loadFastPcFlow);
  const [handoffTurn, setHandoffTurn] = useState(null);
  const [isSuspensing, setIsSuspensing] = useState(false);
  const [odometerYear, setOdometerYear] = useState(1984);
  const [peekPlayerId, setPeekPlayerId] = useState(null);
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [inGameQrUrl, setInGameQrUrl] = useState('');
  const [roomCopied, setRoomCopied] = useState(false);
  const [floatingBadge, setFloatingBadge] = useState(null);
  const [stageFlash, setStageFlash] = useState(null);
  const [boughtCardId, setBoughtCardId] = useState(null);
  const [isDraggingCard, setIsDraggingCard] = useState(false);

  const prevPhaseRef = useRef(game.phase);
  const prevTurnRef = useRef(game.turnNumber);
  const handledRevealKeyRef = useRef('');
  const badgeTimerRef = useRef(null);
  const flashTimerRef = useRef(null);
  const prevTimelineIdsRef = useRef('');
  const timelineRef = useRef(null);
  const scoreboardRef = useRef(null);

  // Keep active player chip centered in horizontal scoreboard strip for large rooms (10+ players)
  useEffect(() => {
    const strip = scoreboardRef.current;
    if (!strip) return;
    const activeChip = strip.querySelector('.score-chip.active');
    if (!activeChip) return;
    const targetLeft =
      activeChip.offsetLeft - strip.clientWidth / 2 + activeChip.offsetWidth / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [game.activePlayerIndex, game.players.length]);

  const toggleFastPcFlow = useCallback(() => {
    sfx.click();
    setFastPcFlow((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(FAST_PC_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const showFloatingBadge = useCallback((text, tone) => {
    if (badgeTimerRef.current) clearTimeout(badgeTimerRef.current);
    setFloatingBadge({ key: Date.now(), text, tone });
    badgeTimerRef.current = setTimeout(() => setFloatingBadge(null), 1700);
  }, []);

  const triggerStageFlash = useCallback((tone) => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    setStageFlash({ key: Date.now(), tone });
    flashTimerRef.current = setTimeout(() => setStageFlash(null), 700);
  }, []);

  useEffect(() => {
    return () => {
      if (badgeTimerRef.current) clearTimeout(badgeTimerRef.current);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  const isAwaitingHandoff =
    game.mode === 'party' &&
    game.phase === 'listening' &&
    handoffTurn !== game.turnNumber &&
    (!fastPcFlow || game.turnNumber === 1);

  const hostOnlyMuted = isOnline && audioMode === 'host-only' && !isHost;
  const isSyncedOnlineAudio = isOnline && audioMode === 'all-devices' && game.phase !== 'revealed';
  const audioEnabled =
    (game.phase === 'listening' || game.phase === 'challenging' || game.phase === 'revealed') &&
    !isAwaitingHandoff &&
    !hostOnlyMuted;
  const shouldAutoPlay = game.phase === 'listening' && !isAwaitingHandoff && !hostOnlyMuted;

  const audio = useAudioPlayer({
    previewUrl: game.currentCard?.previewUrl,
    itunesId: game.currentCard?.itunesId,
    enabled: audioEnabled,
    autoPlay: shouldAutoPlay,
    syncState: isSyncedOnlineAudio ? audioSync : null,
    clockOffsetMs,
  });

  const handleTogglePlay = useCallback(() => {
    if (isSyncedOnlineAudio && onAudioSync) {
      if (!isHost) {
        audio.resyncNow();
        return;
      }
      onAudioSync(audio.isPlaying ? 'pause' : 'play', audio.currentTime || 0);
      return;
    }
    audio.togglePlay();
  }, [isSyncedOnlineAudio, onAudioSync, isHost, audio]);

  const handleReplayAudio = useCallback(() => {
    if (isSyncedOnlineAudio && onAudioSync) {
      if (isHost) onAudioSync('replay', 0);
      return;
    }
    audio.replay();
  }, [isSyncedOnlineAudio, onAudioSync, isHost, audio]);

  const handleSeekAudio = useCallback(
    (sec) => {
      if (isSyncedOnlineAudio && onAudioSync) {
        if (isHost) onAudioSync('seek', sec);
        return;
      }
      audio.seek(sec);
    },
    [isSyncedOnlineAudio, onAudioSync, isHost, audio]
  );

  // Compute reveal metrics (tight hit & years off)
  const revealInsight = useMemo(() => {
    const r = game.lastResolution;
    if (!r || !activePlayer) return { isTightHit: false, yearsOff: 0 };
    const preTimeline =
      r.outcome === 'correct'
        ? activePlayer.timeline.filter((c) => c.id !== r.cardId)
        : activePlayer.timeline;
    const slot = r.activeSlotIndex;
    const leftYear = slot > 0 ? preTimeline[slot - 1]?.year ?? null : null;
    const rightYear = slot < preTimeline.length ? preTimeline[slot]?.year ?? null : null;

    if (r.outcome === 'correct') {
      const tightBetween = leftYear !== null && rightYear !== null && rightYear - leftYear <= 5;
      const tightLeft = leftYear !== null && Math.abs(r.year - leftYear) <= 2;
      const tightRight = rightYear !== null && Math.abs(rightYear - r.year) <= 2;
      return { isTightHit: tightBetween || tightLeft || tightRight, yearsOff: 0 };
    }

    if (r.outcome === 'missed') {
      if (leftYear !== null && r.year < leftYear) {
        return { isTightHit: false, yearsOff: leftYear - r.year };
      }
      if (rightYear !== null && r.year > rightYear) {
        return { isTightHit: false, yearsOff: r.year - rightYear };
      }
    }
    return { isTightHit: false, yearsOff: 0 };
  }, [game.lastResolution, activePlayer]);

  // Keep latest reveal metadata & audio.stop in ref so language switches / SSE never cancel suspense
  const latestRevealRef = useRef({ resolution: null, isTightHit: false, t, stopAudio: null });
  latestRevealRef.current = {
    resolution: game.lastResolution,
    isTightHit: revealInsight.isTightHit,
    t,
    stopAudio: audio.stop,
  };

  // Reset selectedSlot & typed bonus inputs if track swaps or active timeline grows (Skip / Swap Broken / Buy Card)
  const activeTimelineKey = (activePlayer?.timeline || []).map((c) => c.id).join(',');
  useEffect(() => {
    if (game.phase === 'listening') {
      setSelectedSlot(null);
      setGuessArtist('');
      setGuessTitle('');
      if (prevTimelineIdsRef.current && prevTimelineIdsRef.current !== activeTimelineKey) {
        const prevSet = new Set(prevTimelineIdsRef.current.split(',').filter(Boolean));
        const added = (activePlayer?.timeline || []).find((c) => !prevSet.has(c.id));
        if (added) {
          setBoughtCardId(added.id);
        }
      }
    } else {
      setBoughtCardId(null);
    }
    prevTimelineIdsRef.current = activeTimelineKey;
  }, [game.phase, game.currentCard?.itunesId, activeTimelineKey, activePlayer?.timeline]);

  // Reset turn controls & drive pre-reveal suspense odometer cleanly using primitive deps
  const revealCardId = game.lastResolution?.cardId || '';
  useEffect(() => {
    const isNewListeningTurn =
      prevTurnRef.current !== game.turnNumber ||
      (game.phase === 'listening' && prevPhaseRef.current !== 'listening');

    if (isNewListeningTurn) {
      setSelectedSlot(null);
      setGuessArtist('');
      setGuessTitle('');
      setShowBonusDrawer(false);
      setPartyChallengerId('');
      setIsSuspensing(false);
      setFloatingBadge(null);
      setStageFlash(null);
      setBoughtCardId(null);

      if (game.mode === 'party' && game.phase === 'listening' && fastPcFlow && game.turnNumber > 1) {
        sfx.needleDrop();
      }
    }

    prevPhaseRef.current = game.phase;
    prevTurnRef.current = game.turnNumber;

    if (game.phase !== 'revealed' || !revealCardId) {
      return undefined;
    }

    const revealKey = `${game.turnNumber}:${revealCardId}`;
    if (handledRevealKeyRef.current === revealKey) {
      return undefined;
    }
    handledRevealKeyRef.current = revealKey;

    latestRevealRef.current.stopAudio?.();
    setIsSuspensing(true);
    sfx.drumroll();

    const tickIv = setInterval(() => {
      setOdometerYear(1955 + Math.floor(Math.random() * 70));
    }, 65);

    const doneTimeout = setTimeout(() => {
      clearInterval(tickIv);
      setIsSuspensing(false);

      const { resolution, isTightHit, t: tr } = latestRevealRef.current;
      const outcome = resolution?.outcome;

      if (outcome === 'correct') {
        if (isTightHit) {
          sfx.tightHit();
          confetti({
            particleCount: 75,
            spread: 75,
            origin: { y: 0.56 },
            shapes: ['star', 'circle'],
            colors: ['#fbbf24', '#10b981', '#fde047'],
          });
        } else {
          sfx.correct();
          confetti({
            particleCount: 44,
            spread: 65,
            origin: { y: 0.58 },
            colors: ['#fbbf24', '#10b981', '#fde047'],
          });
        }
        haptics.success();
        triggerStageFlash('correct');
        showFloatingBadge(tr('floatingPlusCard'), 'emerald');
      } else if (outcome === 'stolen') {
        sfx.steal();
        haptics.steal();
        triggerStageFlash('stolen');
        confetti({
          particleCount: 55,
          angle: 60,
          spread: 55,
          origin: { x: 0.1, y: 0.6 },
          colors: ['#ec4899', '#fbbf24'],
        });
        confetti({
          particleCount: 55,
          angle: 120,
          spread: 55,
          origin: { x: 0.9, y: 0.6 },
          colors: ['#ec4899', '#fbbf24'],
        });
        showFloatingBadge(tr('floatingStolen'), 'magenta');
      } else {
        sfx.miss();
        haptics.miss();
        triggerStageFlash('missed');
      }
    }, 850);

    return () => {
      clearInterval(tickIv);
      clearTimeout(doneTimeout);
    };
  }, [game.phase, game.turnNumber, game.mode, fastPcFlow, revealCardId, showFloatingBadge, triggerStageFlash]);

  // Countdown ticker for online challenge timer
  useEffect(() => {
    if (game.phase !== 'challenging' || !game.challengeEndsAt) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      setSecondsLeft(Math.max(0, Math.ceil((game.challengeEndsAt - Date.now()) / 1000)));
    };
    tick();
    const iv = setInterval(tick, 300);
    return () => clearInterval(iv);
  }, [game.phase, game.challengeEndsAt]);

  const eligibleOpponents = game.players.filter(
    (p) =>
      p.id !== activePlayer?.id &&
      p.tokens >= 1 &&
      !game.challenges.some((c) => c.playerId === p.id)
  );

  const handleDropNeedle = useCallback(() => {
    sfx.needleDrop();
    haptics.tap();
    setHandoffTurn(game.turnNumber);
    audio.unlockAndPlay(game.currentCard?.previewUrl);
  }, [game.turnNumber, game.currentCard?.previewUrl, audio]);

  const handleLockPlacement = useCallback(() => {
    if (selectedSlot === null) return;
    sfx.lock();
    haptics.lock();
    audio.pause();
    const bonusGuess =
      game.ruleset === 'classic' && game.bonusMode === 'type' && (guessArtist.trim() || guessTitle.trim())
        ? { artist: guessArtist.trim(), title: guessTitle.trim() }
        : null;
    onPlace(selectedSlot, bonusGuess);
  }, [selectedSlot, game.ruleset, game.bonusMode, guessArtist, guessTitle, audio, onPlace]);

  // Keyboard shortcuts for desktop players (capture: true prevents double-firing focused buttons)
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (roomModalOpen) {
          e.preventDefault();
          e.stopPropagation();
          setRoomModalOpen(false);
          return;
        }
        if (peekPlayerId) {
          e.preventDefault();
          e.stopPropagation();
          setPeekPlayerId(null);
          return;
        }
        if (game.phase === 'challenging' && partyChallengerId) {
          e.preventDefault();
          e.stopPropagation();
          setPartyChallengerId('');
          return;
        }
      }
      if (peekPlayerId || roomModalOpen) return;

      if (e.code === 'Space' && !isAwaitingHandoff && audioEnabled) {
        e.preventDefault();
        e.stopPropagation();
        handleTogglePlay();
        return;
      }
      if (e.code === 'KeyR' && !isAwaitingHandoff && audioEnabled) {
        e.preventDefault();
        e.stopPropagation();
        handleReplayAudio();
        return;
      }

      if (
        /^Digit[1-9]$/.test(e.code) &&
        game.phase === 'listening' &&
        !isAwaitingHandoff &&
        canControlActive &&
        activePlayer
      ) {
        const slotIdx = Number(e.code.slice(5)) - 1;
        if (slotIdx <= activePlayer.timeline.length) {
          e.preventDefault();
          e.stopPropagation();
          sfx.click();
          setSelectedSlot(slotIdx);
        }
        return;
      }

      if (
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
        game.phase === 'listening' &&
        !isAwaitingHandoff &&
        canControlActive &&
        activePlayer
      ) {
        e.preventDefault();
        e.stopPropagation();
        const maxSlot = activePlayer.timeline.length;
        setSelectedSlot((prev) => {
          const next =
            prev === null
              ? e.key === 'ArrowLeft'
                ? 0
                : maxSlot
              : Math.max(0, Math.min(maxSlot, prev + (e.key === 'ArrowLeft' ? -1 : 1)));
          sfx.click();
          return next;
        });
        return;
      }

      if (e.key === 'Enter') {
        if (isAwaitingHandoff) {
          e.preventDefault();
          e.stopPropagation();
          handleDropNeedle();
        } else if (game.phase === 'listening' && canControlActive && selectedSlot !== null) {
          e.preventDefault();
          e.stopPropagation();
          handleLockPlacement();
        } else if (game.phase === 'challenging' && !isOnline && !partyChallengerId) {
          e.preventDefault();
          e.stopPropagation();
          onReveal();
        } else if (
          game.phase === 'revealed' &&
          !isSuspensing &&
          (!isOnline || isHost)
        ) {
          e.preventDefault();
          e.stopPropagation();
          onNextTurn();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [
    roomModalOpen,
    peekPlayerId,
    partyChallengerId,
    isAwaitingHandoff,
    audioEnabled,
    handleTogglePlay,
    handleReplayAudio,
    game.phase,
    canControlActive,
    activePlayer,
    selectedSlot,
    isSuspensing,
    isOnline,
    isHost,
    viewerPlayerId,
    handleDropNeedle,
    handleLockPlacement,
    onReveal,
    onNextTurn,
  ]);

  const handleBuyCardClick = () => {
    sfx.token();
    haptics.token();
    showFloatingBadge(t('floatingPlusCard'), 'gold');
    confetti({ particleCount: 30, spread: 50, origin: { y: 0.62 }, colors: ['#fbbf24', '#fde047'] });
    onBuyCard();
  };

  const handleSelectChallengeSlot = (slotIdx) => {
    sfx.click();
    haptics.tap();
    if (isOnline) {
      onChallenge(viewerPlayerId, slotIdx);
    } else if (partyChallengerId) {
      onChallenge(partyChallengerId, slotIdx);
      setPartyChallengerId('');
    }
  };

  const safeSelectedSlot =
    selectedSlot !== null &&
    activePlayer &&
    selectedSlot >= 0 &&
    selectedSlot <= (activePlayer.timeline?.length || 0)
      ? selectedSlot
      : null;

  const getSelectedRangeLabel = () => {
    if (safeSelectedSlot === null || !activePlayer) return '';
    const tl = activePlayer.timeline || [];
    if (!tl.length) return '?';
    if (safeSelectedSlot === 0) return t('placingRangeBefore', { year: tl[0].year });
    if (safeSelectedSlot === tl.length) return t('placingRangeAfter', { year: tl[tl.length - 1].year });
    return t('placingRangeBetween', {
      left: tl[safeSelectedSlot - 1].year,
      right: tl[safeSelectedSlot].year,
    });
  };

  const res = game.lastResolution;
  const newlyWonCardId =
    game.phase === 'revealed' &&
    !isSuspensing &&
    res &&
    (res.outcome === 'correct' || res.outcome === 'stolen')
      ? res.cardId
      : boughtCardId;

  const viewerHasChallenged =
    isOnline && game.challenges.some((c) => c.playerId === viewerPlayerId);
  const viewerHasPassed =
    isOnline && game.passedChallengers.includes(viewerPlayerId);
  const canOnlineViewerChallenge =
    isOnline &&
    game.phase === 'challenging' &&
    viewerPlayerId !== activePlayer?.id &&
    (viewerPlayer?.tokens || 0) >= 1 &&
    !viewerHasChallenged;

  const disabledChallengeSlots = [
    ...(game.activePlacement ? [game.activePlacement.slotIndex] : []),
    ...game.challenges.map((c) => c.slotIndex),
  ];

  const isMatchEndingNext =
    (isSolo &&
      game.solo &&
      (game.solo.lives <= 0 || (game.solo.maxTurns && game.solo.totalPlayed >= game.solo.maxTurns))) ||
    (!isSolo && Boolean(game.winnerId));

  const peekPlayer = peekPlayerId ? game.players.find((p) => p.id === peekPlayerId) : null;

  const inGameInviteUrl = useMemo(() => {
    if (!isOnline || !roomCode || typeof window === 'undefined') return '';
    const base = isNativePlatform()
      ? getServerUrl()
      : /^https?:/.test(window.location.protocol)
      ? window.location.origin
      : getServerUrl();
    return `${base}/?room=${roomCode}`;
  }, [isOnline, roomCode]);

  useEffect(() => {
    if (!roomModalOpen || !inGameInviteUrl) return;
    QRCode.toDataURL(inGameInviteUrl, { width: 164, margin: 1 })
      .then(setInGameQrUrl)
      .catch(() => setInGameQrUrl(''));
  }, [roomModalOpen, inGameInviteUrl]);

  const copyRoomInvite = () => {
    if (!inGameInviteUrl) return;
    copyText(inGameInviteUrl).then((ok) => {
      if (ok) {
        setRoomCopied(true);
        setTimeout(() => setRoomCopied(false), 1800);
      }
    });
  };

  const maxCards = Math.max(...game.players.map((p) => p.timeline.length));
  const leaderCount = maxCards > 1 ? game.players.filter((p) => p.timeline.length === maxCards).length : 0;
  const isActiveMatchPoint = !isSolo && activePlayer?.timeline.length === game.targetCards - 1;

  const soloMultiplier =
    game.solo && game.solo.streak >= 3
      ? 1 + Math.min(3, Math.floor((game.solo.streak - 1) / 3)) * 0.5
      : 1;

  const activeTimelineSpan = (() => {
    const tl = activePlayer?.timeline || [];
    if (!tl.length) return '';
    if (tl.length === 1) return t('handoffSingleAnchor', { year: tl[0].year });
    return t('handoffSpan', { min: tl[0].year, max: tl[tl.length - 1].year });
  })();

  const pickedPartyChallenger = partyChallengerId
    ? game.players.find((p) => p.id === partyChallengerId)
    : null;

  const revealTimelineOwner =
    res?.outcome === 'stolen'
      ? game.players.find((p) => p.id === res.stolenBy) || activePlayer
      : activePlayer;

  return (
    <div className="game-layout page-enter">
      {/* Scoreboard Strip */}
      {isSolo && game.solo ? (
        <div>
          <div className="scoreboard-strip">
            <div className="score-chip active" style={{ minWidth: 130, '--chip-color': activePlayer?.color }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{t('livesLabel')}</span>
              <div style={{ display: 'flex', gap: 5 }}>
                {Array.from({ length: game.solo.maxLives }).map((_, i) => (
                  <Heart
                    key={i}
                    size={17}
                    fill={i < game.solo.lives ? '#f43f5e' : 'transparent'}
                    color={i < game.solo.lives ? '#f43f5e' : '#475569'}
                  />
                ))}
              </div>
            </div>

            <div className="score-chip">
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{t('scoreLabel')}</span>
              <strong className="mono" style={{ fontSize: '1.05rem', color: 'var(--gold)' }}>
                {game.solo.score}
              </strong>
            </div>

            <div className="score-chip">
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{t('streakLabel')}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <strong
                  className="mono"
                  style={{ fontSize: '1.05rem', color: 'var(--magenta)', display: 'flex', alignItems: 'center', gap: 4 }}
                >
                  <Flame size={15} /> {game.solo.streak}
                </strong>
                {soloMultiplier > 1 && (
                  <span className="combo-pill mono">
                    {t('comboMultiplier', { mult: soloMultiplier.toFixed(1) })}
                  </span>
                )}
              </div>
            </div>

            <div className="score-chip">
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{t('statsCards')}</span>
              <strong className="mono" style={{ fontSize: '1.05rem' }}>
                {activePlayer.timeline.length}
                {game.solo.maxTurns ? ` / ${game.solo.maxTurns + 1}` : ''}
              </strong>
            </div>

            {game.ruleset === 'classic' && (
              <div className="score-chip">
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{t('statsTokens')}</span>
                <strong className="mono" style={{ fontSize: '1.05rem', color: 'var(--gold)' }}>
                  🪙 {activePlayer.tokens}
                </strong>
              </div>
            )}
          </div>

          {game.mode === 'daily' && game.solo.maxTurns && (
            <div className="daily-pips-bar">
              <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                {t('dailyProgressLabel')}
              </span>
              <div className="daily-pips">
                {Array.from({ length: game.solo.maxTurns }).map((_, i) => {
                  const status = game.solo.history[i];
                  const isCurrent = i === game.solo.history.length && game.phase !== 'finished';
                  return (
                    <span
                      key={i}
                      className={`daily-pip ${status || ''} ${isCurrent ? 'current' : ''}`}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div>
          <div ref={scoreboardRef} className="scoreboard-strip">
            {game.players.map((p, idx) => {
              const isAct = idx === game.activePlayerIndex;
              const isLeader = maxCards > 1 && p.timeline.length === maxCards && leaderCount === 1;
              const isMatchPoint = p.timeline.length === game.targetCards - 1;
              const pct = Math.min(100, Math.round((p.timeline.length / Math.max(1, game.targetCards)) * 100));
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeekPlayerId(p.id)}
                  className={`score-chip clickable ${isAct ? 'active' : ''}`}
                  style={{ '--chip-color': p.color }}
                  title={t('peekTimelineHint')}
                >
                  <div className="score-chip-top">
                    <span
                      className="score-dot"
                      style={{
                        background: p.color,
                        opacity: isOnline && p.connected === false ? 0.45 : 1,
                      }}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                      {p.name}
                    </span>
                    {isOnline && p.connected === false && (
                      <span
                        className="match-point-pill"
                        style={{ background: 'rgba(245, 158, 11, 0.24)', color: '#fbbf24' }}
                      >
                        {t('offlineBadge')}
                      </span>
                    )}
                    {isMatchPoint && <span className="match-point-pill">{t('matchPointBadge')}</span>}
                    {isLeader && <Crown size={13} className="leader-crown" />}
                    <Eye size={13} style={{ opacity: 0.55 }} />
                  </div>
                  <div className="score-chip-meta">
                    <span>{t('cardsProgress', { count: p.timeline.length, target: game.targetCards })}</span>
                    {game.ruleset === 'classic' && <span>🪙 {p.tokens}</span>}
                  </div>
                  <div className="chip-progress-bar">
                    <div
                      className="chip-progress-fill"
                      style={{ width: `${pct}%`, background: p.color }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
          <div className="peek-timeline-hint">
            {t('peekTimelineHint')}
          </div>
        </div>
      )}

      {error && <div className="error-toast">{error}</div>}

      {/* Main Stage */}
      <div
        className="stage-card stage-themed"
        style={{ '--active-color': activePlayer?.color || '#fbbf24' }}
      >
        {stageFlash && (
          <div key={stageFlash.key} className={`stage-flash ${stageFlash.tone}`} aria-hidden="true" />
        )}

        {floatingBadge && (
          <div key={floatingBadge.key} className={`float-badge ${floatingBadge.tone}`}>
            {floatingBadge.text}
          </div>
        )}

        <div className="turn-banner">
          <div className="turn-pill">
            <span className="score-dot" style={{ background: activePlayer?.color }} />
            <span>{t('activeTurnBanner', { name: activePlayer?.name })}</span>
            {isOnline && activePlayer?.connected === false && (
              <span
                className="match-point-pill"
                style={{ background: 'rgba(245, 158, 11, 0.24)', color: '#fbbf24' }}
              >
                {t('offlineBadge')}
              </span>
            )}
            {isActiveMatchPoint && <span className="match-point-pill">{t('matchPointBadge')}</span>}
            {isOnline && canControlActive && (
              <span className="pack-badge ready" style={{ fontSize: '0.68rem' }}>
                {t('yourTurnBadge')}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isOnline && roomCode && (
              <button
                type="button"
                className="icon-pill mono"
                onClick={() => setRoomModalOpen(true)}
                title={t('roomModalTitle', { code: roomCode })}
              >
                <QrCode size={13} />
                <span>{t('roomCodePill', { code: roomCode })}</span>
              </button>
            )}
            {game.mode === 'party' && (
              <button
                type="button"
                className={`icon-pill ${fastPcFlow ? 'fast-pc-active' : ''}`}
                onClick={toggleFastPcFlow}
                title={fastPcFlow ? t('fastPcFlowOn') : t('fastPcFlowOff')}
              >
                <Zap size={13} />
                <span>{t('fastPcShort')}</span>
              </button>
            )}
            <span className="mono" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              {t('turnLabel', { num: game.turnNumber })}
            </span>
          </div>
        </div>

        {/* DISCONNECTED ACTIVE PLAYER ALERT & HOST CONTROLS */}
        {isOnline && activePlayer?.connected === false && game.phase !== 'finished' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 12,
              background: 'rgba(245, 158, 11, 0.14)',
              border: '1px solid rgba(245, 158, 11, 0.38)',
              marginBottom: 10,
              fontSize: '0.84rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fde68a' }}>
              <WifiOff size={15} style={{ flexShrink: 0 }} />
              <span>
                {isHost
                  ? t('activeOfflineHostMsg', { name: activePlayer.name })
                  : t('activeOfflineGuestMsg', { name: activePlayer.name })}
              </span>
            </div>
            {isHost && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {onHostSkipTurn && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onHostSkipTurn}>
                    <SkipForward size={14} />
                    <span>{t('hostSkipTurnBtn')}</span>
                  </button>
                )}
                {onKickPlayer && !activePlayer.isHost && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => onKickPlayer(activePlayer.id)}
                  >
                    <UserX size={14} />
                    <span>{t('kickFromMatchBtn')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* HOST TURN OVERRIDE FOR AFK CONNECTED PLAYERS */}
        {isOnline &&
          isHost &&
          !canControlActive &&
          activePlayer?.connected !== false &&
          game.phase === 'listening' &&
          onHostSkipTurn && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 8,
                fontSize: '0.8rem',
                color: 'var(--text-secondary)',
              }}
            >
              <span>{t('hostManageTurnHint', { name: activePlayer.name })}</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onHostSkipTurn}>
                <SkipForward size={13} />
                <span>{t('hostSkipTurnBtn')}</span>
              </button>
            </div>
          )}

        {/* PASS & PLAY TURN HANDOFF SPLASH */}
        {isAwaitingHandoff && (
          <div className="handoff-stage">
            <div className="handoff-spotlight" />
            <div className="handoff-avatar" style={{ borderColor: activePlayer.color }}>
              <Disc3 size={34} color={activePlayer.color} className="ghost-disc-spin" />
            </div>
            <div className="handoff-sub">{t('handoffSubtitle')}</div>
            <h2 className="handoff-name display" style={{ color: activePlayer.color }}>
              {activePlayer.name}
            </h2>
            <div className="handoff-stats">
              <span className="handoff-stat-pill">
                {t('cardsProgress', { count: activePlayer.timeline.length, target: game.targetCards })}
              </span>
              {game.ruleset === 'classic' && (
                <span className="handoff-stat-pill">🪙 {activePlayer.tokens}</span>
              )}
              {activeTimelineSpan && (
                <span className="handoff-stat-pill mono">{activeTimelineSpan}</span>
              )}
              {isActiveMatchPoint && (
                <span className="match-point-pill">{t('matchPointBadge')}</span>
              )}
            </div>
            <button type="button" className="btn btn-primary btn-handoff pulse-cta" onClick={handleDropNeedle}>
              <Disc3 size={20} />
              <span>{t('dropNeedleBtn')}</span>
            </button>
            <button
              type="button"
              className={`icon-pill ${fastPcFlow ? 'fast-pc-active' : ''}`}
              style={{ marginTop: 4 }}
              onClick={toggleFastPcFlow}
            >
              <Zap size={13} />
              <span>{fastPcFlow ? t('fastPcFlowOn') : t('fastPcFlowOff')}</span>
            </button>
          </div>
        )}

        {/* LISTENING PHASE */}
        {game.phase === 'listening' && !isAwaitingHandoff && (
          <>
            <VinylPlayer
              audio={audio}
              hostOnlyMuted={hostOnlyMuted}
              syncedGuest={isSyncedOnlineAudio && !isHost}
              syncedHost={isSyncedOnlineAudio && isHost}
              canSwapBroken={isOnline ? isHost : canControlActive}
              canDragCard={canControlActive}
              cardPlaced={selectedSlot !== null}
              isDraggingCard={isDraggingCard}
              onDragCardStart={(e) => timelineRef.current?.startDrag(e)}
              onTogglePlay={handleTogglePlay}
              onReplay={handleReplayAudio}
              onSeek={handleSeekAudio}
              onSwapBroken={onSwapBroken}
            />

            {canControlActive && (
              <div className="token-actions-row">
                {game.ruleset === 'classic' && (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={activePlayer.tokens < 1}
                      onClick={() => {
                        sfx.token();
                        haptics.token();
                        onSkip();
                      }}
                    >
                      <SkipForward size={15} />
                      <span>{t('skipBtn')}</span>
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={activePlayer.tokens < 3}
                      onClick={handleBuyCardClick}
                    >
                      <Coins size={15} />
                      <span>{isSolo ? t('buyCardSoloBtn') : t('buyCardBtn')}</span>
                    </button>

                    {game.bonusMode === 'type' && (
                      <button
                        type="button"
                        className={`btn btn-sm ${showBonusDrawer ? 'btn-magenta' : 'btn-secondary'}`}
                        onClick={() => setShowBonusDrawer((v) => !v)}
                      >
                        <Sparkles size={15} />
                        <span>{t('bonusDrawerToggle')}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {canControlActive && showBonusDrawer && game.ruleset === 'classic' && game.bonusMode === 'type' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: 10,
                  marginTop: 12,
                  padding: 12,
                  borderRadius: 14,
                  background: 'var(--bg-surface)',
                  border: '1px solid rgba(236, 72, 153, 0.3)',
                }}
              >
                <input
                  type="text"
                  className="text-input"
                  value={guessArtist}
                  placeholder={t('guessArtistPlaceholder')}
                  onChange={(e) => setGuessArtist(e.target.value)}
                />
                <input
                  type="text"
                  className="text-input"
                  value={guessTitle}
                  placeholder={t('guessTitlePlaceholder')}
                  onChange={(e) => setGuessTitle(e.target.value)}
                />
              </div>
            )}

            <div className="timeline-header-row">
              <strong style={{ fontSize: '0.94rem' }}>
                {t('timelineTitle', { name: activePlayer.name })}
              </strong>
              {canControlActive && (
                <span className="timeline-select-hint">
                  {t('selectSlotPrompt')}
                </span>
              )}
            </div>

            <TimelineBoard
              ref={timelineRef}
              timeline={activePlayer.timeline}
              players={game.players}
              interactive={canControlActive}
              selectedSlot={selectedSlot}
              newlyWonCardId={boughtCardId}
              onDragChange={setIsDraggingCard}
              onSelectSlot={(idx) => {
                sfx.click();
                haptics.tap();
                setSelectedSlot(idx);
              }}
            />

            {canControlActive && (
              <div className="lock-action-bar">
                {selectedSlot !== null ? (
                  <span className="range-pill mono">{getSelectedRangeLabel()}</span>
                ) : (
                  <span className="keyboard-hint">{t('keyboardHint')}</span>
                )}
                <button
                  type="button"
                  className={`btn btn-primary ${selectedSlot !== null ? 'pulse-cta' : ''}`}
                  disabled={selectedSlot === null}
                  onClick={handleLockPlacement}
                >
                  <Lock size={17} />
                  <span>{t('lockPlacementBtn')}</span>
                </button>
              </div>
            )}
          </>
        )}

        {/* CHALLENGING PHASE */}
        {game.phase === 'challenging' && (
          <>
            <div
              style={{
                padding: 14,
                borderRadius: 16,
                background: 'rgba(236, 72, 153, 0.12)',
                border: '1px solid rgba(236, 72, 153, 0.35)',
                marginBottom: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <strong
                  className="display"
                  style={{ fontSize: '1.12rem', color: '#f472b6', display: 'flex', alignItems: 'center', gap: 8 }}
                >
                  <Swords size={18} /> {t('challengePhaseTitle')}
                </strong>
                {isOnline && game.challengeEndsAt && (
                  <span className="mono" style={{ color: 'var(--gold)', fontWeight: 700 }}>
                    {t('challengeTimerLeft', { sec: secondsLeft })}
                  </span>
                )}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                {t('challengePhaseSub', { name: activePlayer.name })}
              </p>
            </div>

            {!hostOnlyMuted && (
              <div style={{ marginBottom: 12 }}>
                <VinylPlayer audio={audio} compact hostOnlyMuted={hostOnlyMuted} />
              </div>
            )}

            {!isOnline && (
              <div style={{ marginBottom: 12 }}>
                <div
                  style={{
                    fontSize: '0.86rem',
                    color: pickedPartyChallenger ? '#f9a8d4' : 'var(--text-secondary)',
                    fontWeight: pickedPartyChallenger ? 700 : 400,
                    marginBottom: 8,
                  }}
                >
                  {pickedPartyChallenger
                    ? t('challengerPickSlotPrompt', { name: pickedPartyChallenger.name })
                    : eligibleOpponents.length
                    ? t('challengeReadyPrompt')
                    : t('noChallengersYet')}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {game.players
                    .filter((p) => p.id !== activePlayer?.id)
                    .map((opp) => {
                      const alreadyChallenged = game.challenges.some((c) => c.playerId === opp.id);
                      const disabled = alreadyChallenged || opp.tokens < 1;
                      const isPicked = partyChallengerId === opp.id;
                      return (
                        <button
                          key={opp.id}
                          type="button"
                          disabled={disabled}
                          className={`btn btn-sm ${isPicked ? 'btn-magenta pulse-cta' : 'btn-secondary'}`}
                          onClick={() => {
                            sfx.click();
                            haptics.tap();
                            setPartyChallengerId((prev) => (prev === opp.id ? '' : opp.id));
                          }}
                        >
                          <span className="score-dot" style={{ background: opp.color, border: '1.5px solid rgba(255,255,255,0.75)' }} />
                          <span>
                            {opp.name} ({opp.tokens} 🪙)
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            <TimelineBoard
              ref={timelineRef}
              timeline={activePlayer.timeline}
              players={game.players}
              interactive={isOnline ? canOnlineViewerChallenge : Boolean(partyChallengerId)}
              activePlacementSlot={game.activePlacement?.slotIndex}
              activePlayerName={activePlayer.name}
              challenges={game.challenges}
              disabledSlots={disabledChallengeSlots}
              onSelectSlot={handleSelectChallengeSlot}
            />

            <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
              {isOnline && viewerPlayerId !== activePlayer.id && !viewerHasChallenged && !viewerHasPassed && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onPassChallenge(viewerPlayerId)}
                >
                  <span>{t('passChallengeBtn')}</span>
                </button>
              )}

              {(!isOnline || isHost) ? (
                <button type="button" className="btn btn-primary pulse-cta" onClick={onReveal}>
                  <span>{t('revealNowBtn')}</span>
                </button>
              ) : (
                <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', alignSelf: 'center' }}>
                  {t('waitingHostReveal')}
                </span>
              )}
            </div>
          </>
        )}

        {/* PRE-REVEAL SUSPENSE ODOMETER (replaces only the top player area; timeline stays in place!) */}
        {game.phase === 'revealed' && isSuspensing && (
          <>
            <div className="suspense-card inline-suspense">
              <div className="suspense-disc">
                <Disc3 size={34} color="var(--gold)" className="ghost-disc-spin" />
              </div>
              <div className="suspense-inline-body">
                <div className="odometer-year mono">{odometerYear}</div>
                <div className="suspense-charge-track">
                  <div className="suspense-charge-fill" />
                </div>
                <div style={{ color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.84rem' }}>
                  {t('suspenseLabel')}
                </div>
              </div>
            </div>

            <div className="timeline-header-row">
              <strong style={{ fontSize: '0.94rem' }}>
                {t('timelineTitle', { name: activePlayer.name })}
              </strong>
            </div>

            <TimelineBoard
              timeline={
                res?.outcome === 'correct'
                  ? activePlayer.timeline.filter((c) => c.id !== res.cardId)
                  : activePlayer.timeline
              }
              players={game.players}
              interactive={false}
              selectedSlot={res?.activeSlotIndex ?? selectedSlot}
            />
          </>
        )}

        {/* REVEALED PHASE */}
        {game.phase === 'revealed' && !isSuspensing && game.currentCard && res && (
          <>
            <div className={`outcome-banner ${res.outcome}`}>
              {res.outcome === 'correct' && <CheckCircle2 size={20} />}
              {res.outcome === 'stolen' && <Swords size={20} />}
              {res.outcome === 'missed' && <XCircle size={20} />}
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, flex: 1 }}>
                <span>
                  {res.outcome === 'correct'
                    ? t('outcomeCorrect', { name: activePlayer.name })
                    : res.outcome === 'stolen'
                    ? t('outcomeStolen', {
                        thief: game.players.find((p) => p.id === res.stolenBy)?.name || '',
                      })
                    : t('outcomeMissed')}
                </span>

                {res.outcome === 'correct' && revealInsight.isTightHit && (
                  <span className="sharpshooter-pill">
                    <Sparkles size={13} /> {t('tightHitBadge')}
                  </span>
                )}

                {res.outcome === 'missed' && revealInsight.yearsOff > 0 && (
                  <span className="years-off-pill mono">
                    {revealInsight.yearsOff === 1 ? t('yearsOffOne') : t('yearsOffText', { diff: revealInsight.yearsOff })}
                  </span>
                )}
              </div>
            </div>

            <div className={`reveal-panel reveal-card-3d ${res.outcome === 'missed' ? 'shake-miss' : ''}`}>
              {game.currentCard.artworkUrl && (
                <div
                  className="reveal-art-bg"
                  style={{ backgroundImage: `url(${game.currentCard.artworkUrl})` }}
                  aria-hidden="true"
                />
              )}
              {game.currentCard.artworkUrl && (
                <div className="reveal-art-wrap">
                  <img
                    className="reveal-art"
                    src={game.currentCard.artworkUrl}
                    alt={game.currentCard.title}
                  />
                  {!hostOnlyMuted && (
                    <button
                      type="button"
                      className="reveal-play-overlay"
                      onClick={audio.togglePlay}
                      title={audio.isPlaying ? t('pausePreview') : t('playRevealedPreview')}
                      aria-label={audio.isPlaying ? t('pausePreview') : t('playRevealedPreview')}
                    >
                      {audio.isPlaying ? <Pause size={22} /> : <Play size={22} />}
                    </button>
                  )}
                </div>
              )}
              <div style={{ position: 'relative', zIndex: 2 }}>
                <div className="reveal-year">{game.currentCard.year}</div>
                <div className="display" style={{ fontSize: '1.35rem', fontWeight: 700, marginBottom: 4 }}>
                  {game.currentCard.title}
                </div>
                <div style={{ fontSize: '1.05rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
                  {game.currentCard.artist} • {formatSongGenre(game.currentCard, lang, t)}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {!hostOnlyMuted && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={audio.togglePlay}
                    >
                      {audio.isPlaying ? <Pause size={14} /> : <Play size={14} />}
                      <span>{audio.isPlaying ? t('pausePreview') : t('playRevealedPreview')}</span>
                    </button>
                  )}
                  <a
                    href={game.currentCard.spotifySearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-spotify btn-sm"
                  >
                    <ExternalLink size={14} />
                    <span>{t('listenSpotify')}</span>
                  </a>
                  <a
                    href={game.currentCard.appleMusicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    <ExternalLink size={14} />
                    <span>{t('listenApple')}</span>
                  </a>
                </div>

                {res.typedBonus && (res.bonusAwarded || res.typedBonus.bothMatched || res.outcome === 'correct') && (
                  <div
                    style={{
                      marginTop: 12,
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      color: res.bonusAwarded
                        ? '#34d399'
                        : res.outcome !== 'correct'
                        ? 'var(--text-secondary)'
                        : 'var(--gold)',
                    }}
                  >
                    {res.bonusAwarded
                      ? t('typedBonusHit')
                      : res.outcome !== 'correct'
                      ? t('typedBonusMissedYear')
                      : t('typedBonusPartial')}
                  </div>
                )}
              </div>
            </div>

            {/* Honor-system bonus toggle for Pass & Play (only when placement was correct; fixed height prevents button jump) */}
            {!isOnline &&
              game.ruleset === 'classic' &&
              game.bonusMode === 'honor' &&
              res.outcome === 'correct' &&
              (activePlayer.tokens < 5 || res.honorDecided) && (
                <div className="honor-bonus-bar">
                  {!res.honorDecided ? (
                    <>
                      <span style={{ fontWeight: 600, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: 7 }}>
                        <Award size={17} color="var(--gold)" />
                        {t('honorBonusPrompt', { name: activePlayer.name })}
                      </span>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          className="btn btn-emerald btn-sm"
                          onClick={() => {
                            sfx.token();
                            haptics.token();
                            showFloatingBadge(t('floatingPlusToken'), 'gold');
                            onHonorBonus(true);
                          }}
                        >
                          {t('honorYes')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onHonorBonus(false)}
                        >
                          {t('honorNo')}
                        </button>
                      </div>
                    </>
                  ) : (
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: '0.9rem',
                        color: res.honorGranted ? '#34d399' : 'var(--text-secondary)',
                      }}
                    >
                      {res.honorGranted ? t('honorGrantedText') : t('honorSkippedText')}
                    </span>
                  )}
                </div>
              )}

            <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: '0.94rem', color: res.outcome === 'stolen' ? '#f472b6' : 'var(--text-primary)' }}>
                {res.outcome === 'stolen'
                  ? t('stolenTimelineTitle', { name: revealTimelineOwner.name })
                  : t('timelineTitle', { name: revealTimelineOwner.name })}
              </strong>
            </div>

            <TimelineBoard
              timeline={revealTimelineOwner.timeline}
              players={game.players}
              interactive={false}
              newlyWonCardId={newlyWonCardId}
              missedCard={
                res.outcome === 'missed'
                  ? {
                      year: game.currentCard.year,
                      title: game.currentCard.title,
                      artist: game.currentCard.artist,
                      guessedSlotIndex: res.activeSlotIndex,
                    }
                  : null
              }
            />

            {(!isOnline || isHost) ? (
              <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-primary" onClick={onNextTurn}>
                  <span>{isMatchEndingNext ? t('seeResultsBtn') : t('nextTurnBtn')}</span>
                  <ArrowRight size={17} />
                </button>
              </div>
            ) : (
              <div style={{ marginTop: 14, textAlign: 'right', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                {t('waitingHostNext')}
              </div>
            )}
          </>
        )}
      </div>

      {/* Peek Rival Timeline Modal */}
      {peekPlayer && (
        <div className="modal-backdrop" onClick={() => setPeekPlayerId(null)}>
          <div className="modal-card" style={{ maxWidth: 820 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="score-dot" style={{ background: peekPlayer.color, width: 13, height: 13 }} />
                <h3 className="display" style={{ margin: 0 }}>
                  {t('peekTimelineTitle', { name: peekPlayer.name, count: peekPlayer.timeline.length })}
                </h3>
                {isOnline && peekPlayer.connected === false && (
                  <span
                    className="match-point-pill"
                    style={{ background: 'rgba(245, 158, 11, 0.24)', color: '#fbbf24' }}
                  >
                    {t('offlineBadge')}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {isOnline && isHost && !peekPlayer.isHost && onKickPlayer && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => {
                      onKickPlayer(peekPlayer.id);
                      setPeekPlayerId(null);
                    }}
                  >
                    <UserX size={14} />
                    <span>{t('kickFromMatchBtn')}</span>
                  </button>
                )}
                <button type="button" className="icon-pill" onClick={() => setPeekPlayerId(null)}>
                  <X size={16} />
                </button>
              </div>
            </div>
            <TimelineBoard timeline={peekPlayer.timeline} players={game.players} interactive={false} />
          </div>
        </div>
      )}

      {/* In-Game Room Invite & Mid-Match Player Management Modal */}
      {roomModalOpen && isOnline && (
        <div className="modal-backdrop" onClick={() => setRoomModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 className="display" style={{ margin: 0, color: 'var(--gold)' }}>
                {t('roomModalTitle', { code: roomCode })}
              </h3>
              <button type="button" className="icon-pill" onClick={() => setRoomModalOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="room-code-box" style={{ marginBottom: 14 }}>
              <div className="room-code-big">{roomCode}</div>
              {inGameQrUrl && (
                <div className="qr-frame">
                  <img src={inGameQrUrl} alt={roomCode} width={144} height={144} />
                </div>
              )}
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
                {t('roomModalLateJoinHint')}
              </span>
              {inGameInviteUrl && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={copyRoomInvite}>
                  {roomCopied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{roomCopied ? t('copied') : t('copyInvite')}</span>
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {game.players.map((p, idx) => {
                const isAct = idx === game.activePlayerIndex;
                return (
                  <div key={p.id} className="lobby-player-item">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="score-dot" style={{ background: p.color }} />
                      <strong style={{ fontSize: '0.9rem' }}>{p.name}</strong>
                      <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        ({t('cardsProgress', { count: p.timeline.length, target: game.targetCards })})
                      </span>
                      {p.connected === false ? (
                        <span
                          className="pack-badge"
                          style={{
                            fontSize: '0.66rem',
                            background: 'rgba(245, 158, 11, 0.2)',
                            color: '#fbbf24',
                          }}
                        >
                          {t('offlineBadge')}
                        </span>
                      ) : (
                        <span className="pack-badge ready" style={{ fontSize: '0.66rem' }}>
                          {t('onlineBadge')}
                        </span>
                      )}
                    </div>
                    {isHost && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {isAct && onHostSkipTurn && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              onHostSkipTurn();
                              setRoomModalOpen(false);
                            }}
                          >
                            <SkipForward size={13} />
                            <span>{t('hostSkipTurnBtn')}</span>
                          </button>
                        )}
                        {!p.isHost && onKickPlayer && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => onKickPlayer(p.id)}
                            title={t('kickFromMatchBtn')}
                          >
                            <UserX size={14} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
