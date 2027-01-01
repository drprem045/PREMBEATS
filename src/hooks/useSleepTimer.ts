import { useCallback, useEffect, useRef, useState } from 'react';

export type SleepTimerMode = 'off' | 'duration' | 'end-of-track';

interface SleepTimerPrefs {
  fadeOut: boolean;
  fadeDurationSeconds: number;
  dimScreen: boolean;
}

const PREFS_KEY = 'prembeats_sleep_timer_prefs_v1';

function loadPrefs(): SleepTimerPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { fadeOut: true, fadeDurationSeconds: 15, dimScreen: false };
    const parsed = JSON.parse(raw);
    return {
      fadeOut: typeof parsed.fadeOut === 'boolean' ? parsed.fadeOut : true,
      fadeDurationSeconds: [10, 15, 20, 30].includes(parsed.fadeDurationSeconds)
        ? parsed.fadeDurationSeconds
        : 15,
      dimScreen: Boolean(parsed.dimScreen),
    };
  } catch {
    return { fadeOut: true, fadeDurationSeconds: 15, dimScreen: false };
  }
}

interface UseSleepTimerOptions {
  currentVolume: number;
  isPlaying: boolean;
  onSetVolume: (volume: number) => void;
  onPausePlayback: () => void;
  onNotify: (message: string) => void;
}

export function useSleepTimer({
  currentVolume,
  isPlaying,
  onSetVolume,
  onPausePlayback,
  onNotify,
}: UseSleepTimerOptions) {
  const [mode, setMode] = useState<SleepTimerMode>('off');
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [prefs, setPrefs] = useState<SleepTimerPrefs>(loadPrefs);
  const [isFading, setIsFading] = useState(false);

  const endTimeRef = useRef<number | null>(null);
  const baseVolumeRef = useRef<number | null>(null);
  const isFadingRef = useRef(false);
  const callbacksRef = useRef({ onSetVolume, onPausePlayback, onNotify, currentVolume, isPlaying, prefs });
  callbacksRef.current = { onSetVolume, onPausePlayback, onNotify, currentVolume, isPlaying, prefs };

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota issues
    }
  }, [prefs]);

  const restoreVolumeIfNeeded = useCallback(() => {
    if (baseVolumeRef.current !== null) {
      const saved = baseVolumeRef.current;
      baseVolumeRef.current = null;
      isFadingRef.current = false;
      setIsFading(false);
      callbacksRef.current.onSetVolume(saved);
    }
  }, []);

  const cancelTimer = useCallback(
    (silent = false) => {
      endTimeRef.current = null;
      setMode('off');
      setTotalSeconds(0);
      setRemainingSeconds(0);
      restoreVolumeIfNeeded();
      if (!silent) {
        callbacksRef.current.onNotify('Sleep Timer turned off');
      }
    },
    [restoreVolumeIfNeeded]
  );

  const completeTimer = useCallback(
    (reason: 'duration' | 'end-of-track') => {
      endTimeRef.current = null;
      setMode('off');
      setTotalSeconds(0);
      setRemainingSeconds(0);
      callbacksRef.current.onPausePlayback();
      // Restore original volume after pausing so next play isn't muted
      if (baseVolumeRef.current !== null) {
        const restoreTo = baseVolumeRef.current;
        baseVolumeRef.current = null;
        isFadingRef.current = false;
        setIsFading(false);
        window.setTimeout(() => {
          callbacksRef.current.onSetVolume(restoreTo);
        }, 120);
      } else {
        isFadingRef.current = false;
        setIsFading(false);
      }
      callbacksRef.current.onNotify(
        reason === 'end-of-track'
          ? 'Sleep Timer paused after track ended — Sweet dreams'
          : 'Sleep Timer finished — Sweet dreams'
      );
    },
    []
  );

  const startDurationTimer = useCallback(
    (minutes: number) => {
      const safeMins = Math.max(1, Math.min(360, Math.round(minutes)));
      const secs = safeMins * 60;
      restoreVolumeIfNeeded();
      endTimeRef.current = Date.now() + secs * 1000;
      setMode('duration');
      setTotalSeconds(secs);
      setRemainingSeconds(secs);
      callbacksRef.current.onNotify(
        `Sleep Timer set for ${safeMins} min · Listen, Relax & Sleep`
      );
    },
    [restoreVolumeIfNeeded]
  );

  const startEndOfTrackTimer = useCallback(() => {
    restoreVolumeIfNeeded();
    endTimeRef.current = null;
    setMode('end-of-track');
    setTotalSeconds(0);
    setRemainingSeconds(0);
    callbacksRef.current.onNotify('Sleep Timer will pause when this track ends');
  }, [restoreVolumeIfNeeded]);

  const extendTimer = useCallback((extraMinutes: number) => {
    const addSecs = Math.max(1, extraMinutes) * 60;
    if (endTimeRef.current === null) return;
    restoreVolumeIfNeeded();
    endTimeRef.current += addSecs * 1000;
    const rem = Math.max(1, Math.ceil((endTimeRef.current - Date.now()) / 1000));
    setRemainingSeconds(rem);
    setTotalSeconds((prev) => Math.max(prev + addSecs, rem));
    callbacksRef.current.onNotify(`Sleep Timer extended by +${extraMinutes} min`);
  }, [restoreVolumeIfNeeded]);

  const handleTrackEndedForSleep = useCallback((): boolean => {
    if (mode === 'end-of-track') {
      completeTimer('end-of-track');
      return true;
    }
    return false;
  }, [completeTimer, mode]);

  // High-accuracy interval (uses Date.now delta so background mobile tabs stay accurate)
  useEffect(() => {
    if (mode !== 'duration') return;
    const tick = () => {
      const end = endTimeRef.current;
      if (!end) return;
      const diffMs = end - Date.now();
      const remSec = Math.max(0, Math.ceil(diffMs / 1000));
      setRemainingSeconds(remSec);

      const { prefs: p, currentVolume: vol, isPlaying: playing, onSetVolume: setVol } =
        callbacksRef.current;

      if (diffMs <= 0) {
        completeTimer('duration');
        return;
      }

      if (p.fadeOut && playing && diffMs <= p.fadeDurationSeconds * 1000) {
        if (baseVolumeRef.current === null) {
          baseVolumeRef.current = vol > 0 ? vol : 0.7;
        }
        isFadingRef.current = true;
        setIsFading(true);
        const ratio = Math.max(0.02, diffMs / (p.fadeDurationSeconds * 1000));
        setVol(Number((baseVolumeRef.current * ratio).toFixed(3)));
      } else if (isFadingRef.current && diffMs > p.fadeDurationSeconds * 1000) {
        restoreVolumeIfNeeded();
      }
    };

    tick();
    const id = window.setInterval(tick, 400);
    return () => window.clearInterval(id);
  }, [completeTimer, mode, restoreVolumeIfNeeded]);

  const updatePrefs = useCallback((patch: Partial<SleepTimerPrefs>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const formatCountdown = useCallback(() => {
    if (mode === 'end-of-track') return 'Track';
    if (mode !== 'duration' || remainingSeconds <= 0) return '';
    const hrs = Math.floor(remainingSeconds / 3600);
    const mins = Math.floor((remainingSeconds % 3600) / 60);
    const secs = remainingSeconds % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }, [mode, remainingSeconds]);

  return {
    mode,
    isActive: mode !== 'off',
    totalSeconds,
    remainingSeconds,
    progress:
      mode === 'duration' && totalSeconds > 0
        ? Math.max(0, Math.min(1, remainingSeconds / totalSeconds))
        : 0,
    isFading,
    prefs,
    countdownLabel: formatCountdown(),
    startDurationTimer,
    startEndOfTrackTimer,
    extendTimer,
    cancelTimer,
    updatePrefs,
    handleTrackEndedForSleep,
  };
}
