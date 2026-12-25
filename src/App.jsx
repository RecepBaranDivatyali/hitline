import { useEffect, useRef, useState, useCallback } from 'react';
import { getCachedPackCatalog, loadPackCatalog } from './shared_catalog_proxy.js';
import {
  advanceTurn,
  awardHonorBonus,
  buyCardWithTokens,
  collectMatchSongIds,
  createMatchState,
  passChallenge,
  placeCard,
  revealTurn,
  skipCurrentSong,
  submitChallenge,
  swapBrokenSong,
} from '../shared/engine.js';
import { I18nProvider, useI18n } from './i18n/index.jsx';
import {
  createRoom,
  joinRoom,
  sendRoomAction,
  startRoomMatch,
  subscribeRoomEvents,
  updateRoomSettings,
} from './lib/api.js';
import { sfx } from './lib/sfx.js';
import {
  exitOrMinimizeApp,
  isNativePlatform,
  onAppStateChange,
  onNativeBackButton,
} from './lib/native.js';
import { loadRecentSongIds, loadSoloStats, recordPlayedSongIds, recordSoloCompletion } from './lib/storage.js';
import { TopBar } from './components/TopBar.jsx';
import { RulesModal } from './components/RulesModal.jsx';
import { HomeScreen } from './components/HomeScreen.jsx';
import { PartySetupScreen } from './components/PartySetupScreen.jsx';
import { SoloSetupScreen } from './components/SoloSetupScreen.jsx';
import { OnlineLobbyScreen } from './components/OnlineLobbyScreen.jsx';
import { GamePlayScreen } from './components/GamePlayScreen.jsx';
import { GameOverScreen } from './components/GameOverScreen.jsx';

const SESSION_KEY = 'hitline_room_session';
const LAST_ROOM_KEY = 'hitline_last_room_v1';
const PROFILE_KEY = 'hitline_player_profile_v1';
const LAST_ROOM_TTL_MS = 3 * 60 * 60 * 1000;

function savePlayerProfile(profile) {
  if (!profile?.name) return;
  try {
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({ name: String(profile.name).slice(0, 20), color: profile.color || '' })
    );
  } catch {
    // ignore
  }
}

function loadPlayerProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveLastRoomSession(sess) {
  try {
    if (sess) {
      localStorage.setItem(
        LAST_ROOM_KEY,
        JSON.stringify({ ...sess, ts: Date.now() })
      );
    } else {
      localStorage.removeItem(LAST_ROOM_KEY);
    }
  } catch {
    // ignore
  }
}

function loadLastRoomSession() {
  try {
    const raw = localStorage.getItem(LAST_ROOM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.code || !parsed?.playerId || !parsed?.token) return null;
    if (parsed.ts && Date.now() - parsed.ts > LAST_ROOM_TTL_MS) {
      localStorage.removeItem(LAST_ROOM_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveRoomSession(sess) {
  try {
    if (sess) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(sess));
      saveLastRoomSession(sess);
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // ignore
  }
}

function loadRoomSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return null;
}

function formatError(err, t) {
  if (!err) return '';
  if (err.code) {
    const key = `err_${err.code}`;
    const translated = t(key);
    if (translated && translated !== key) return translated;
  }
  return err.message || 'Error';
}

function cloneGame(state) {
  return {
    ...state,
    players: state.players.map((p) => ({ ...p, timeline: [...p.timeline] })),
    deck: [...state.deck],
    discardPile: [...state.discardPile],
    challenges: [...state.challenges],
    passedChallengers: [...state.passedChallengers],
    lastResolution: state.lastResolution ? { ...state.lastResolution } : null,
    solo: state.solo ? { ...state.solo, history: [...state.solo.history] } : null,
  };
}

function HitLineApp() {
  const { t } = useI18n();
  const [screen, setScreen] = useState('home');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(sfx.muted);
  const [soloStats, setSoloStats] = useState(loadSoloStats);

  // Lazy-loaded catalogs cache synced into React state
  const [loadedCatalogs, setLoadedCatalogs] = useState({});

  const ensurePackLoaded = useCallback(async (packId = 'world-hits') => {
    const cached = getCachedPackCatalog(packId);
    if (cached) {
      setLoadedCatalogs((prev) => (prev[packId] ? prev : { ...prev, [packId]: cached }));
      return cached;
    }
    const list = await loadPackCatalog(packId);
    setLoadedCatalogs((prev) => (prev[packId] === list ? prev : { ...prev, [packId]: list }));
    return list;
  }, []);

  // Local game state (party / solo / daily)
  const [localGame, setLocalGame] = useState(null);
  const [localConfig, setLocalConfig] = useState(null);
  const [localError, setLocalError] = useState('');

  // Online room state
  const [initialRoomCode, setInitialRoomCode] = useState('');
  const [roomSession, setRoomSession] = useState(null); // { code, playerId, token, name }
  const [lastRoomSession, setLastRoomSession] = useState(loadLastRoomSession);
  const [savedProfile, setSavedProfile] = useState(loadPlayerProfile);
  const [roomView, setRoomView] = useState(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [onlineError, setOnlineError] = useState('');

  const applyRoomView = useCallback((view) => {
    if (view && Number.isFinite(view.serverNow)) {
      setClockOffsetMs(view.serverNow - Date.now());
    }
    setRoomView(view);
  }, []);

  // Read ?room=XXXX from invite QR link (auto-rejoining if device has saved credentials for that room), or restore active tab session
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    const lastSaved = loadLastRoomSession();

    if (code.length === 4) {
      try {
        const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
        window.history.replaceState({}, '', cleanUrl);
      } catch {
        // ignore
      }
      if (lastSaved?.code === code && lastSaved?.playerId && lastSaved?.token) {
        joinRoom({ code, playerId: lastSaved.playerId, token: lastSaved.token })
          .then((res) => {
            const me = res.state?.lobbyPlayers?.find((p) => p.id === res.playerId);
            const sess = {
              code: res.code,
              playerId: res.playerId,
              token: res.token,
              name: me?.name || lastSaved.name || '',
            };
            saveRoomSession(sess);
            setLastRoomSession(loadLastRoomSession());
            setRoomSession(sess);
            applyRoomView(res.state);
            setScreen('online-lobby');
          })
          .catch(() => {
            saveLastRoomSession(null);
            setLastRoomSession(null);
            setInitialRoomCode(code);
            setScreen('online-lobby');
          });
        return;
      }
      setInitialRoomCode(code);
      setScreen('online-lobby');
      return;
    }

    const saved = loadRoomSession();
    if (saved?.code && saved?.playerId && saved?.token) {
      joinRoom({ code: saved.code, playerId: saved.playerId, token: saved.token })
        .then((res) => {
          const me = res.state?.lobbyPlayers?.find((p) => p.id === res.playerId);
          const sess = {
            code: res.code,
            playerId: res.playerId,
            token: res.token,
            name: me?.name || saved.name || '',
          };
          saveRoomSession(sess);
          setLastRoomSession(loadLastRoomSession());
          setRoomSession(sess);
          applyRoomView(res.state);
          setScreen('online-lobby');
        })
        .catch(() => {
          saveRoomSession(null);
          saveLastRoomSession(null);
          setLastRoomSession(null);
        });
    }
  }, [applyRoomView]);

  // Escape closes leave modal
  useEffect(() => {
    if (!leaveConfirmOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setLeaveConfirmOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [leaveConfirmOpen]);

  // Subscribe to SSE when in an online room
  useEffect(() => {
    if (!roomSession) return undefined;
    const unsub = subscribeRoomEvents({
      code: roomSession.code,
      playerId: roomSession.playerId,
      token: roomSession.token,
      onState: (view) => {
        applyRoomView(view);
        setOnlineError('');
      },
      onKicked: () => {
        setRoomSession(null);
        setRoomView(null);
        saveRoomSession(null);
        saveLastRoomSession(null);
        setLastRoomSession(null);
        setOnlineError(t('err_KICKED'));
      },
      onError: () => {
        // EventSource reconnects automatically
      },
    });
    return unsub;
  }, [roomSession, t]);

  // Record online played songs into device localStorage so cross-room & local matches avoid repeats
  useEffect(() => {
    const game = roomView?.game;
    if (!game) return;
    const ids = collectMatchSongIds(game);
    if (ids.length > 0) {
      recordPlayedSongIds(ids, game.packId || roomView?.settings?.packId || 'world-hits');
    }
  }, [roomView]);

  // Record solo/daily completion stats once when finished
  useEffect(() => {
    if (!localGame || localGame.phase !== 'finished' || !localGame.solo) return;
    if (localGame._statsRecorded) return;
    localGame._statsRecorded = true;
    const nextStats = recordSoloCompletion({
      mode: localGame.mode,
      score: localGame.solo.score,
      cards: localGame.players[0]?.timeline.length || 0,
      dailyDate: localGame.dailyDate,
      history: localGame.solo.history,
    });
    setSoloStats(nextStats);
  }, [localGame]);

  const toggleSfx = () => {
    const next = !sfxMuted;
    sfx.setMuted(next);
    setSfxMuted(next);
  };

  const performLeaveToHome = useCallback(() => {
    setLeaveConfirmOpen(false);
    setLocalGame(null);
    setRoomSession(null);
    setRoomView(null);
    saveRoomSession(null);
    setLocalError('');
    setOnlineError('');
    setScreen('home');
  }, []);

  const requestLeaveToHome = useCallback(() => {
    const activeLocal = localGame && localGame.phase !== 'finished' && screen === 'local-play';
    const activeOnline = roomView?.game && roomView.game.phase !== 'finished' && screen === 'online-lobby';
    if (activeLocal || activeOnline) {
      setLeaveConfirmOpen(true);
      return;
    }
    performLeaveToHome();
  }, [localGame, roomView, screen, performLeaveToHome]);

  // Keep latest back-button handler in a ref so native/popstate listeners stay stable
  const backActionRef = useRef(null);
  useEffect(() => {
    backActionRef.current = () => {
      if (leaveConfirmOpen) {
        setLeaveConfirmOpen(false);
        return;
      }
      if (rulesOpen) {
        setRulesOpen(false);
        return;
      }
      if (screen !== 'home') {
        requestLeaveToHome();
        return;
      }
      if (isNativePlatform()) {
        exitOrMinimizeApp();
      }
    };
  }, [leaveConfirmOpen, rulesOpen, screen, requestLeaveToHome]);

  // Native Android hardware/gesture back button + Web Audio foreground/background lifecycle
  useEffect(() => {
    const unsubBack = onNativeBackButton(() => {
      backActionRef.current?.();
    });
    const unsubLifecycle = onAppStateChange(({ isActive }) => {
      if (isActive) {
        sfx.resume();
      } else {
        sfx.suspend();
      }
    });
    return () => {
      unsubBack();
      unsubLifecycle();
    };
  }, []);

  // Mobile web browser back button support (prevents accidental tab exit during setup/match)
  const pushedHistoryGuardRef = useRef(false);
  useEffect(() => {
    if (isNativePlatform() || typeof window === 'undefined') return undefined;
    if (screen !== 'home' && !pushedHistoryGuardRef.current) {
      try {
        window.history.pushState({ hitlineScreen: screen }, '');
        pushedHistoryGuardRef.current = true;
      } catch {
        // ignore
      }
    } else if (screen === 'home') {
      pushedHistoryGuardRef.current = false;
    }

    const onPopState = () => {
      pushedHistoryGuardRef.current = false;
      if (screen !== 'home' || rulesOpen || leaveConfirmOpen) {
        backActionRef.current?.();
        if (
          (localGame && localGame.phase !== 'finished' && screen === 'local-play') ||
          (roomView?.game && roomView.game.phase !== 'finished' && screen === 'online-lobby')
        ) {
          try {
            window.history.pushState({ hitlineScreen: screen }, '');
            pushedHistoryGuardRef.current = true;
          } catch {
            // ignore
          }
        }
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [screen, rulesOpen, leaveConfirmOpen, localGame, roomView]);

  const startLocalParty = async (cfg) => {
    const packId = cfg.packId || 'world-hits';
    const genre = cfg.genre || 'all';
    try {
      const catalog = await ensurePackLoaded(packId);
      const state = createMatchState({
        mode: 'party',
        catalog,
        packId,
        players: cfg.players,
        ruleset: cfg.ruleset,
        targetCards: cfg.targetCards,
        genre,
        era: cfg.era,
        bonusMode: cfg.bonusMode,
        startingTokens: 2,
        recentSongIds: loadRecentSongIds(packId),
      });
      recordPlayedSongIds(collectMatchSongIds(state), packId);
      setLocalConfig({ type: 'party', cfg });
      setLocalGame(state);
      setLocalError('');
      setScreen('local-play');
    } catch (err) {
      setLocalError(formatError(err, t));
    }
  };

  const startDaily = async (dateStr) => {
    try {
      const catalog = await ensurePackLoaded('world-hits');
      const state = createMatchState({
        mode: 'daily',
        catalog,
        packId: 'world-hits',
        players: [{ id: 'solo', name: 'Solo', color: '#fbbf24' }],
        ruleset: 'classic',
        dailyDate: dateStr,
        startingTokens: 2,
        bonusMode: 'type',
      });
      setLocalConfig({ type: 'daily', dateStr });
      setLocalGame(state);
      setLocalError('');
      setScreen('local-play');
    } catch (err) {
      setLocalError(formatError(err, t));
    }
  };

  const startEndless = async ({ packId = 'world-hits', ruleset, era, genre = 'all' }) => {
    try {
      const catalog = await ensurePackLoaded(packId);
      const state = createMatchState({
        mode: 'solo',
        catalog,
        packId,
        players: [{ id: 'solo', name: 'Solo', color: '#ec4899' }],
        ruleset,
        genre,
        era,
        startingTokens: 2,
        bonusMode: 'type',
        recentSongIds: loadRecentSongIds(packId),
      });
      recordPlayedSongIds(collectMatchSongIds(state), packId);
      setLocalConfig({ type: 'solo', packId, ruleset, era, genre });
      setLocalGame(state);
      setLocalError('');
      setScreen('local-play');
    } catch (err) {
      setLocalError(formatError(err, t));
    }
  };

  const mutateLocal = useCallback((fn) => {
    setLocalGame((prev) => {
      if (!prev) return prev;
      try {
        const draft = cloneGame(prev);
        fn(draft);
        if (draft.mode !== 'daily') {
          recordPlayedSongIds(collectMatchSongIds(draft), draft.packId || 'world-hits');
        }
        setLocalError('');
        return draft;
      } catch (err) {
        setLocalError(formatError(err, t));
        return prev;
      }
    });
  }, [t]);

  const handleCreateRoom = async ({ name, avatar, color }) => {
    try {
      setOnlineError('');
      savePlayerProfile({ name, color });
      setSavedProfile(loadPlayerProfile());
      const res = await createRoom({ name, avatar, color });
      const me = res.state?.lobbyPlayers?.find((p) => p.id === res.playerId);
      const sess = { code: res.code, playerId: res.playerId, token: res.token, name: me?.name || name };
      saveRoomSession(sess);
      setLastRoomSession(loadLastRoomSession());
      setRoomSession(sess);
      applyRoomView(res.state);
    } catch (err) {
      setOnlineError(formatError(err, t));
    }
  };

  const handleJoinRoom = async ({ code, name, avatar, color, playerId, token }) => {
    try {
      setOnlineError('');
      if (name) {
        savePlayerProfile({ name, color });
        setSavedProfile(loadPlayerProfile());
      }
      const cleanCode = String(code || '').toUpperCase().trim();
      const savedMatch =
        !playerId &&
        !token &&
        lastRoomSession?.code === cleanCode &&
        (!name || !lastRoomSession.name || lastRoomSession.name.toLowerCase() === name.trim().toLowerCase())
          ? lastRoomSession
          : null;
      const res = await joinRoom({
        code: cleanCode,
        name,
        avatar,
        color,
        playerId: playerId || savedMatch?.playerId,
        token: token || savedMatch?.token,
      });
      const me = res.state?.lobbyPlayers?.find((p) => p.id === res.playerId);
      const sess = {
        code: res.code,
        playerId: res.playerId,
        token: res.token,
        name: me?.name || name || savedMatch?.name || '',
      };
      saveRoomSession(sess);
      setLastRoomSession(loadLastRoomSession());
      setRoomSession(sess);
      applyRoomView(res.state);
    } catch (err) {
      if (playerId || token) {
        saveLastRoomSession(null);
        setLastRoomSession(null);
      }
      setOnlineError(formatError(err, t));
    }
  };

  const handleRejoinLastRoom = async () => {
    if (!lastRoomSession?.code) return;
    await handleJoinRoom({
      code: lastRoomSession.code,
      playerId: lastRoomSession.playerId,
      token: lastRoomSession.token,
      name: lastRoomSession.name,
    });
  };

  const dispatchRoomAction = async (type, extra = {}) => {
    if (!roomSession) return;
    try {
      setOnlineError('');
      const res = await sendRoomAction({
        code: roomSession.code,
        playerId: roomSession.playerId,
        token: roomSession.token,
        type,
        ...extra,
      });
      setRoomView(res.state);
    } catch (err) {
      setOnlineError(formatError(err, t));
    }
  };

  const replayLocal = () => {
    if (!localConfig) return;
    if (localConfig.type === 'party') startLocalParty(localConfig.cfg);
    else if (localConfig.type === 'daily') startDaily(localConfig.dateStr);
    else
      startEndless({
        packId: localConfig.packId,
        ruleset: localConfig.ruleset,
        era: localConfig.era,
        genre: localConfig.genre,
      });
  };

  const activeOnlineGame = screen === 'online-lobby' && roomView?.game;

  return (
    <div className="app-shell">
      <TopBar
        showHome={screen !== 'home'}
        sfxMuted={sfxMuted}
        onToggleSfx={toggleSfx}
        onOpenRules={() => setRulesOpen(true)}
        onGoHome={requestLeaveToHome}
      />

      <main className="page-container">
        {screen === 'home' && (
          <HomeScreen
            catalogs={loadedCatalogs}
            soloStats={soloStats}
            onEnsurePack={ensurePackLoaded}
            onSelectMode={(next) => setScreen(next)}
          />
        )}

        {screen === 'party-setup' && (
          <PartySetupScreen
            catalogs={loadedCatalogs}
            onEnsurePack={ensurePackLoaded}
            onBack={() => setScreen('home')}
            onStart={startLocalParty}
          />
        )}

        {screen === 'solo-setup' && (
          <SoloSetupScreen
            soloStats={soloStats}
            catalogs={loadedCatalogs}
            onEnsurePack={ensurePackLoaded}
            onBack={() => setScreen('home')}
            onStartDaily={startDaily}
            onStartEndless={startEndless}
          />
        )}

        {screen === 'local-play' && localGame && localGame.phase !== 'finished' && (
          <GamePlayScreen
            game={localGame}
            viewerPlayerId={localGame.players[localGame.activePlayerIndex]?.id}
            error={localError}
            onPlace={(slotIndex, bonusGuess) =>
              mutateLocal((g) => placeCard(g, g.players[g.activePlayerIndex].id, slotIndex, bonusGuess))
            }
            onSkip={() =>
              mutateLocal((g) => skipCurrentSong(g, g.players[g.activePlayerIndex].id))
            }
            onBuyCard={() =>
              mutateLocal((g) => buyCardWithTokens(g, g.players[g.activePlayerIndex].id))
            }
            onSwapBroken={() =>
              mutateLocal((g) => swapBrokenSong(g, g.players[g.activePlayerIndex].id))
            }
            onChallenge={(challengerId, slotIndex) =>
              mutateLocal((g) => submitChallenge(g, challengerId, slotIndex))
            }
            onPassChallenge={(challengerId) =>
              mutateLocal((g) => passChallenge(g, challengerId))
            }
            onReveal={() => mutateLocal((g) => revealTurn(g))}
            onHonorBonus={(granted) => mutateLocal((g) => awardHonorBonus(g, granted))}
            onNextTurn={() => mutateLocal((g) => advanceTurn(g))}
          />
        )}

        {screen === 'local-play' && localGame && localGame.phase === 'finished' && (
          <GameOverScreen
            game={localGame}
            onPlayAgain={replayLocal}
            onGoHome={performLeaveToHome}
          />
        )}

        {screen === 'online-lobby' && !activeOnlineGame && (
          <OnlineLobbyScreen
            initialCode={initialRoomCode}
            catalogs={loadedCatalogs}
            onEnsurePack={ensurePackLoaded}
            roomState={roomView}
            viewerPlayerId={roomSession?.playerId}
            lastRoomSession={lastRoomSession}
            savedProfile={savedProfile}
            error={onlineError}
            onBack={() => setScreen('home')}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onRejoinLastRoom={handleRejoinLastRoom}
            onUpdateSettings={async (settings) => {
              if (!roomSession) return;
              try {
                const res = await updateRoomSettings({ ...roomSession, settings });
                applyRoomView(res.state);
              } catch (err) {
                setOnlineError(formatError(err, t));
              }
            }}
            onStartMatch={async () => {
              if (!roomSession) return;
              try {
                const packId = roomView?.settings?.packId || 'world-hits';
                const res = await startRoomMatch({
                  ...roomSession,
                  recentSongIds: loadRecentSongIds(packId),
                });
                applyRoomView(res.state);
              } catch (err) {
                setOnlineError(formatError(err, t));
              }
            }}
            onKickPlayer={(targetId) => dispatchRoomAction('kick', { targetId })}
            onLeaveRoom={() => {
              if (roomSession) {
                sendRoomAction({ ...roomSession, type: 'leave' }).catch(() => {});
              }
              setRoomSession(null);
              setRoomView(null);
              saveRoomSession(null);
              saveLastRoomSession(null);
              setLastRoomSession(null);
              setOnlineError('');
            }}
          />
        )}

        {activeOnlineGame && roomView.game.phase !== 'finished' && (
          <GamePlayScreen
            game={roomView.game}
            roomCode={roomView.code}
            viewerPlayerId={roomSession.playerId}
            isHost={roomView.hostId === roomSession.playerId}
            audioMode={roomView.settings.audioMode}
            audioSync={roomView.audioSync}
            clockOffsetMs={clockOffsetMs}
            error={onlineError}
            onPlace={(slotIndex, bonusGuess) =>
              dispatchRoomAction('place', { slotIndex, bonusGuess })
            }
            onSkip={() => dispatchRoomAction('skip')}
            onBuyCard={() => dispatchRoomAction('buy-card')}
            onSwapBroken={() => dispatchRoomAction('swap-broken')}
            onChallenge={(_cid, slotIndex) => dispatchRoomAction('challenge', { slotIndex })}
            onPassChallenge={() => dispatchRoomAction('pass-challenge')}
            onReveal={() => dispatchRoomAction('reveal')}
            onHonorBonus={() => {}}
            onNextTurn={() => dispatchRoomAction('next-turn')}
            onHostSkipTurn={() => dispatchRoomAction('host-skip-turn')}
            onKickPlayer={(targetId) => dispatchRoomAction('kick', { targetId })}
            onAudioSync={(cmd, offsetSec) => dispatchRoomAction('audio-sync', { cmd, offsetSec })}
          />
        )}

        {activeOnlineGame && roomView.game.phase === 'finished' && (
          <GameOverScreen
            game={roomView.game}
            isHost={roomView.hostId === roomSession.playerId}
            onPlayAgain={() => dispatchRoomAction('rematch')}
            onGoHome={performLeaveToHome}
          />
        )}
      </main>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

      {leaveConfirmOpen && (
        <div className="modal-backdrop" onClick={() => setLeaveConfirmOpen(false)}>
          <div className="modal-card" role="dialog" aria-modal="true" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <h2 className="display" style={{ margin: '0 0 8px', color: 'var(--gold)' }}>
              {t('leaveModalTitle')}
            </h2>
            <p style={{ margin: '0 0 20px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {t('leaveModalBody')}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setLeaveConfirmOpen(false)}
              >
                {t('stayBtn')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={performLeaveToHome}
              >
                {t('leaveConfirmBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <HitLineApp />
    </I18nProvider>
  );
}
