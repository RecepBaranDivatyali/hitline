import { useEffect, useRef, useState, useCallback } from 'react';
import { lookupItunesPreview } from '../lib/api.js';
import { onAppStateChange } from '../lib/native.js';

const VOLUME_KEY = 'hitline_music_vol';

function loadInitialVolume() {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    const num = raw !== null ? Number(raw) : 0.9;
    return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 0.9;
  } catch {
    return 0.9;
  }
}

export function useAudioPlayer({
  previewUrl,
  itunesId,
  enabled = true,
  autoPlay = true,
  syncState = null,
  clockOffsetMs = 0,
}) {
  const audioRef = useRef(null);
  const retriedIdRef = useRef(null);
  const unlockedUrlRef = useRef(null);
  const syncTimerRef = useRef(null);
  const syncRef = useRef({ syncState: null, clockOffsetMs: 0, enabled: false });
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceNodeRef = useRef(null);

  syncRef.current = { syncState, clockOffsetMs, enabled };

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(30);
  const [activeSrc, setActiveSrc] = useState(previewUrl || '');
  const [volume, setVolumeState] = useState(loadInitialVolume);

  const setVolume = useCallback((val) => {
    const clamped = Math.max(0, Math.min(1, Number(val) || 0));
    setVolumeState(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
    try {
      localStorage.setItem(VOLUME_KEY, String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const ensureAnalyser = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || typeof window === 'undefined') return;
    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      if (!sourceNodeRef.current) {
        const analyser = audioCtxRef.current.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.78;
        const source = audioCtxRef.current.createMediaElementSource(audio);
        source.connect(analyser);
        analyser.connect(audioCtxRef.current.destination);
        sourceNodeRef.current = source;
        analyserRef.current = analyser;
      }
    } catch {
      // Gracefully fall back if Web Audio media source isn't permitted
    }
  }, []);

  // Keep a single persistent HTMLAudioElement for reliable mobile playback
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';
    audio.setAttribute('playsinline', '');
    audio.setAttribute('webkit-playsinline', '');
    audio.volume = loadInitialVolume();
    audioRef.current = audio;

    const onPlay = () => {
      setIsPlaying(true);
      setAutoplayBlocked(false);
      setIsLoading(false);
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const applySyncNow = (forceSeek = false) => {
      const { syncState: s, clockOffsetMs: offsetMs, enabled: isEn } = syncRef.current;
      if (!isEn || !s || !audio.src) return;
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }

      const dur = audio.duration && Number.isFinite(audio.duration) ? audio.duration : 30;
      const baseOffset = Math.max(0, Number(s.offsetSec) || 0);

      if (!s.playing) {
        audio.pause();
        const clamped = Math.min(dur, baseOffset);
        if (audio.readyState >= 1 && Math.abs((audio.currentTime || 0) - clamped) > 0.25) {
          try {
            audio.currentTime = clamped;
          } catch {
            // ignore seek before ready
          }
        }
        return;
      }

      const estServerNow = Date.now() + offsetMs;
      const deltaMs = estServerNow - Number(s.startedAt || estServerNow);

      if (deltaMs < -35) {
        // Pre-buffered lead-in window: wait until exact synchronized start moment
        audio.pause();
        if (audio.readyState >= 1) {
          try {
            audio.currentTime = Math.min(dur, baseOffset);
          } catch {
            // ignore
          }
        }
        syncTimerRef.current = setTimeout(() => {
          syncTimerRef.current = null;
          applySyncNow(true);
        }, Math.min(3000, Math.max(10, -deltaMs)));
        return;
      }

      const targetSec = baseOffset + Math.max(0, deltaMs) / 1000;
      if (targetSec >= dur - 0.15) {
        audio.pause();
        return;
      }

      if (audio.readyState >= 1 && (forceSeek || Math.abs((audio.currentTime || 0) - targetSec) > 0.35)) {
        try {
          audio.currentTime = targetSec;
        } catch {
          // ignore
        }
      }
      if (audio.paused) {
        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            setIsLoading(false);
            setAutoplayBlocked(true);
          });
        }
      }
    };

    const onLoadedMeta = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
      setIsLoading(false);
      if (syncRef.current.syncState) {
        applySyncNow(true);
      }
    };
    const onCanPlay = () => {
      setIsLoading(false);
      if (syncRef.current.syncState && audio.paused && syncRef.current.syncState.playing) {
        applySyncNow(false);
      }
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('canplay', onCanPlay);

    const stopAppState = onAppStateChange(({ isActive }) => {
      if (!isActive) {
        if (!audio.paused) {
          audio.pause();
        }
        if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
          audioCtxRef.current.suspend().catch(() => {});
        }
      } else if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
    });

    return () => {
      stopAppState();
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      audio.pause();
      audio.src = '';
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('canplay', onCanPlay);
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
        analyserRef.current = null;
        sourceNodeRef.current = null;
      }
    };
  }, []);

  // Error recovery: refresh previewUrl once from iTunes lookup if a URL expired
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleError = async () => {
      if (itunesId && retriedIdRef.current !== itunesId) {
        retriedIdRef.current = itunesId;
        try {
          const fresh = await lookupItunesPreview(itunesId);
          if (fresh?.previewUrl && fresh.previewUrl !== activeSrc) {
            unlockedUrlRef.current = null;
            setActiveSrc(fresh.previewUrl);
            return;
          }
        } catch {
          // fall through
        }
      }
      setIsLoading(false);
      setIsPlaying(false);
      setHasError(true);
    };

    audio.addEventListener('error', handleError);
    return () => audio.removeEventListener('error', handleError);
  }, [itunesId, activeSrc]);

  useEffect(() => {
    retriedIdRef.current = null;
    unlockedUrlRef.current = null;
    setActiveSrc(previewUrl || '');
    setHasError(false);
    setAutoplayBlocked(false);
    setCurrentTime(0);
    setDuration(30);
  }, [previewUrl, itunesId]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!enabled || !activeSrc) {
      unlockedUrlRef.current = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      setIsPlaying(false);
      setIsLoading(false);
      return;
    }

    // Skip double load/play when unlockAndPlay already started this exact URL inside a user click
    if (unlockedUrlRef.current === activeSrc && audio.src === activeSrc) {
      unlockedUrlRef.current = null;
      return;
    }

    // If same track is already loaded (e.g. moving from listening -> challenging/revealed), don't reload
    if (audio.src === activeSrc) {
      if (!syncState && autoPlay && audio.paused) {
        audio.play().catch(() => setAutoplayBlocked(true));
      }
      return;
    }

    setIsLoading(true);
    setHasError(false);
    audio.src = activeSrc;
    audio.load();

    if (syncState) {
      // Synchronized playback is driven by the syncState effect & loadedmetadata/canplay
      return;
    }

    if (autoPlay) {
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          setIsLoading(false);
          setAutoplayBlocked(true);
        });
      }
    } else {
      setIsLoading(false);
    }
  }, [activeSrc, enabled, autoPlay, syncState]);

  // Synchronize playback with server clock timestamp when syncState is active (Online All-Devices)
  const syncSeq = syncState?.seq ?? null;
  const syncPlaying = syncState?.playing ?? null;
  const syncStartedAt = syncState?.startedAt ?? null;
  const syncOffsetSec = syncState?.offsetSec ?? null;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !enabled || !activeSrc || !syncState) return undefined;

    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }

    const dur = audio.duration && Number.isFinite(audio.duration) ? audio.duration : 30;
    const baseOffset = Math.max(0, Number(syncOffsetSec) || 0);

    if (!syncPlaying) {
      audio.pause();
      if (audio.readyState >= 1) {
        try {
          audio.currentTime = Math.min(dur, baseOffset);
        } catch {
          // ignore
        }
      }
      return undefined;
    }

    const runPlayAtSyncedOffset = () => {
      const estNow = Date.now() + clockOffsetMs;
      const elapsedSec = Math.max(0, (estNow - Number(syncStartedAt || estNow)) / 1000);
      const targetSec = baseOffset + elapsedSec;
      const liveDur = audio.duration && Number.isFinite(audio.duration) ? audio.duration : 30;
      if (targetSec >= liveDur - 0.15) {
        audio.pause();
        return;
      }
      if (audio.readyState >= 1 && Math.abs((audio.currentTime || 0) - targetSec) > 0.32) {
        try {
          audio.currentTime = targetSec;
        } catch {
          // ignore
        }
      }
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          setIsLoading(false);
          setAutoplayBlocked(true);
        });
      }
    };

    const estServerNow = Date.now() + clockOffsetMs;
    const waitMs = Number(syncStartedAt || estServerNow) - estServerNow;
    if (waitMs > 35) {
      audio.pause();
      if (audio.readyState >= 1) {
        try {
          audio.currentTime = Math.min(dur, baseOffset);
        } catch {
          // ignore
        }
      }
      syncTimerRef.current = setTimeout(() => {
        syncTimerRef.current = null;
        runPlayAtSyncedOffset();
      }, Math.min(3000, waitMs));
    } else {
      runPlayAtSyncedOffset();
    }

    return () => {
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [activeSrc, enabled, syncState, syncSeq, syncPlaying, syncStartedAt, syncOffsetSec, clockOffsetMs]);

  const resyncNow = useCallback(() => {
    const audio = audioRef.current;
    const { syncState: s, clockOffsetMs: offsetMs } = syncRef.current;
    if (!audio || !activeSrc || !enabled) return;
    ensureAnalyser();
    setAutoplayBlocked(false);
    if (!s) {
      audio.play().catch(() => setAutoplayBlocked(true));
      return;
    }
    const dur = audio.duration && Number.isFinite(audio.duration) ? audio.duration : 30;
    const estNow = Date.now() + offsetMs;
    const elapsedSec = s.playing ? Math.max(0, (estNow - Number(s.startedAt || estNow)) / 1000) : 0;
    const targetSec = Math.min(dur - 0.2, Math.max(0, (Number(s.offsetSec) || 0) + elapsedSec));
    if (audio.readyState >= 1) {
      try {
        audio.currentTime = targetSec;
      } catch {
        // ignore
      }
    }
    if (s.playing) {
      audio.play().catch(() => setAutoplayBlocked(true));
    } else {
      audio.pause();
    }
  }, [activeSrc, enabled, ensureAnalyser]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !activeSrc || !enabled) return;
    ensureAnalyser();
    if (audio.paused) {
      setAutoplayBlocked(false);
      audio.play().catch(() => setAutoplayBlocked(true));
    } else {
      audio.pause();
    }
  }, [activeSrc, enabled, ensureAnalyser]);

  const replay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !activeSrc || !enabled) return;
    ensureAnalyser();
    audio.currentTime = 0;
    setAutoplayBlocked(false);
    audio.play().catch(() => setAutoplayBlocked(true));
  }, [activeSrc, enabled, ensureAnalyser]);

  const seek = useCallback((sec) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(sec)) return;
    audio.currentTime = Math.max(0, Math.min(duration || 30, sec));
    setCurrentTime(audio.currentTime);
  }, [duration]);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    unlockedUrlRef.current = null;
    audio.pause();
    audio.currentTime = 0;
  }, []);

  const pause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
  }, []);

  const unlockAndPlay = useCallback((url) => {
    const audio = audioRef.current;
    const srcToPlay = url || activeSrc;
    if (!audio || !srcToPlay) return;
    ensureAnalyser();
    unlockedUrlRef.current = srcToPlay;
    if (audio.src !== srcToPlay) {
      audio.src = srcToPlay;
    }
    setActiveSrc(srcToPlay);
    setAutoplayBlocked(false);
    setHasError(false);
    setIsLoading(true);
    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        setIsLoading(false);
        setAutoplayBlocked(true);
      });
    }
  }, [activeSrc, ensureAnalyser]);

  return {
    isPlaying,
    isLoading,
    autoplayBlocked,
    hasError,
    currentTime,
    duration,
    volume,
    setVolume,
    analyserRef,
    togglePlay,
    replay,
    seek,
    stop,
    pause,
    unlockAndPlay,
    resyncNow,
  };
}
