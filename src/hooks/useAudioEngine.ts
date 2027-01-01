import { useCallback, useEffect, useRef, useState } from 'react';
import { EQ_FREQUENCIES } from '../constants';
import { RepeatMode, Track } from '../types';

interface UseAudioEngineOptions {
  initialEqGains: number[];
  crossfadeSeconds: number;
  audioDeviceId: string;
  onTrackEnded?: () => void;
  onListenTick?: (track: Track, deltaSeconds: number) => void;
}

export function useAudioEngine({
  initialEqGains,
  crossfadeSeconds,
  audioDeviceId,
  onTrackEnded,
  onListenTick,
}: UseAudioEngineOptions) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const gainRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const eqConnectedRef = useRef(false);
  const activeTrackRef = useRef<Track | null>(null);
  const onEndedRef = useRef(onTrackEnded);
  const onTickRef = useRef(onListenTick);

  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.82);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [eqGains, setEqGainsState] = useState<number[]>(initialEqGains);
  const [webAudioActive, setWebAudioActive] = useState(false);

  onEndedRef.current = onTrackEnded;
  onTickRef.current = onListenTick;
  activeTrackRef.current = currentTrack;

  const ensureAudioGraph = useCallback((el: HTMLAudioElement) => {
    if (eqConnectedRef.current) return true;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return false;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(el);
      const filters = EQ_FREQUENCIES.map((freq, idx) => {
        const f = ctx.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = 1.1;
        f.gain.value = eqGains[idx] ?? 0;
        return f;
      });
      const gain = ctx.createGain();
      gain.gain.value = isMuted ? 0 : volume;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;

      source.connect(filters[0]);
      for (let i = 0; i < filters.length - 1; i++) {
        filters[i].connect(filters[i + 1]);
      }
      filters[filters.length - 1].connect(gain);
      gain.connect(analyser);
      analyser.connect(ctx.destination);

      ctxRef.current = ctx;
      sourceRef.current = source;
      filtersRef.current = filters;
      gainRef.current = gain;
      analyserRef.current = analyser;
      eqConnectedRef.current = true;
      setWebAudioActive(true);
      return true;
    } catch {
      setWebAudioActive(false);
      return false;
    }
  }, [eqGains, isMuted, volume]);

  // Create singleton audio element
  useEffect(() => {
    const el = new Audio();
    el.preload = 'metadata';
    el.crossOrigin = 'anonymous';
    el.volume = 0.82;
    audioRef.current = el;

    const handleTimeUpdate = () => setCurrentTime(el.currentTime || 0);
    const handleLoadedMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
      }
      setIsLoading(false);
    };
    const handlePlay = () => {
      setIsPlaying(true);
      setIsLoading(false);
      setError(null);
    };
    const handlePause = () => setIsPlaying(false);
    const handleWaiting = () => setIsLoading(true);
    const handleCanPlay = () => setIsLoading(false);
    const handleEnded = () => {
      setIsPlaying(false);
      onEndedRef.current?.();
    };
    const handleError = () => {
      setIsLoading(false);
      setIsPlaying(false);
      setError('Unable to play this stream right now. Try another track or provider.');
    };

    el.addEventListener('timeupdate', handleTimeUpdate);
    el.addEventListener('loadedmetadata', handleLoadedMeta);
    el.addEventListener('play', handlePlay);
    el.addEventListener('pause', handlePause);
    el.addEventListener('waiting', handleWaiting);
    el.addEventListener('canplay', handleCanPlay);
    el.addEventListener('ended', handleEnded);
    el.addEventListener('error', handleError);

    return () => {
      el.pause();
      el.removeEventListener('timeupdate', handleTimeUpdate);
      el.removeEventListener('loadedmetadata', handleLoadedMeta);
      el.removeEventListener('play', handlePlay);
      el.removeEventListener('pause', handlePause);
      el.removeEventListener('waiting', handleWaiting);
      el.removeEventListener('canplay', handleCanPlay);
      el.removeEventListener('ended', handleEnded);
      el.removeEventListener('error', handleError);
    };
  }, []);

  // Audio output device routing (Prem Connect)
  useEffect(() => {
    const el = audioRef.current as any;
    if (!el || typeof el.setSinkId !== 'function') return;
    if (!audioDeviceId || audioDeviceId === 'default') return;
    el.setSinkId(audioDeviceId).catch(() => {});
  }, [audioDeviceId]);

  // Listen duration tracking for PREM RECAP
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      if (activeTrackRef.current) {
        onTickRef.current?.(activeTrackRef.current, 1);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  const applyEqGains = useCallback((gains: number[]) => {
    setEqGainsState(gains);
    filtersRef.current.forEach((filter, idx) => {
      filter.gain.value = gains[idx] ?? 0;
    });
  }, []);

  const setVolume = useCallback(
    (v: number) => {
      const clamped = Math.max(0, Math.min(1, v));
      setVolumeState(clamped);
      if (clamped > 0 && isMuted) setIsMuted(false);
      if (gainRef.current) {
        gainRef.current.gain.value = clamped;
      }
      if (audioRef.current) {
        audioRef.current.volume = eqConnectedRef.current ? 1 : clamped;
      }
    },
    [isMuted]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (gainRef.current) gainRef.current.gain.value = next ? 0 : volume;
      if (audioRef.current) audioRef.current.volume = eqConnectedRef.current ? 1 : next ? 0 : volume;
      return next;
    });
  }, [volume]);

  const setPlaybackRate = useCallback((rate: number) => {
    const clamped = Math.max(0.5, Math.min(2, rate));
    setPlaybackRateState(clamped);
    if (audioRef.current) audioRef.current.playbackRate = clamped;
  }, []);

  const loadAndPlay = useCallback(
    async (track: Track, newQueue?: Track[], startAt = 0) => {
      const el = audioRef.current;
      if (!el) return;

      setError(null);
      setIsLoading(true);
      setCurrentTrack(track);
      setCurrentTime(startAt);
      setDuration(track.duration || 0);

      if (newQueue) {
        setQueue(newQueue);
        const idx = newQueue.findIndex((t) => t.id === track.id);
        setQueueIndex(idx >= 0 ? idx : 0);
      } else {
        setQueue((prev) => {
          const idx = prev.findIndex((t) => t.id === track.id);
          if (idx >= 0) {
            setQueueIndex(idx);
            return prev;
          }
          const updated = [...prev, track];
          setQueueIndex(updated.length - 1);
          return updated;
        });
      }

      // Connect Web Audio EQ & analyser for CORS-safe sources (Audius/Archive proxies & local blobs)
      const isCorsSafe =
        track.streamUrl.startsWith('/api/') ||
        track.streamUrl.startsWith('blob:') ||
        track.provider === 'local' ||
        track.provider === 'audius' ||
        track.provider === 'archive';

      if (isCorsSafe) {
        ensureAudioGraph(el);
        if (ctxRef.current && ctxRef.current.state === 'suspended') {
          ctxRef.current.resume().catch(() => {});
        }
      }

      // Crossfade-in gain envelope when enabled
      if (gainRef.current && crossfadeSeconds > 0 && ctxRef.current) {
        const now = ctxRef.current.currentTime;
        const target = isMuted ? 0 : volume;
        gainRef.current.gain.cancelScheduledValues(now);
        gainRef.current.gain.setValueAtTime(Math.max(0.01, target * 0.15), now);
        gainRef.current.gain.linearRampToValueAtTime(target, now + Math.min(crossfadeSeconds, 2.5));
      }

      el.src = track.streamUrl;
      el.playbackRate = playbackRate;
      el.volume = eqConnectedRef.current ? 1 : isMuted ? 0 : volume;

      try {
        el.load();
        if (startAt > 0) {
          el.currentTime = startAt;
        }
        await el.play();
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        if (!message.toLowerCase().includes('abort')) {
          setIsLoading(false);
          setIsPlaying(false);
          setError('Playback blocked or stream unreachable. Press play to retry.');
        }
      }
    },
    [crossfadeSeconds, ensureAudioGraph, isMuted, playbackRate, volume]
  );

  const togglePlay = useCallback(async () => {
    const el = audioRef.current;
    if (!el || !currentTrack) return;
    if (ctxRef.current && ctxRef.current.state === 'suspended') {
      ctxRef.current.resume().catch(() => {});
    }
    if (el.paused) {
      if (!el.src) {
        await loadAndPlay(currentTrack, undefined, currentTime);
        return;
      }
      try {
        await el.play();
      } catch {
        setError('Unable to resume playback. Try selecting the track again.');
      }
    } else {
      el.pause();
    }
  }, [currentTime, currentTrack, loadAndPlay]);

  const seek = useCallback((time: number) => {
    const el = audioRef.current;
    if (!el) return;
    const target = Math.max(0, Math.min(time, el.duration || duration || 0));
    try {
      el.currentTime = target;
      setCurrentTime(target);
    } catch {
      // ignore invalid seek
    }
  }, [duration]);

  const playNext = useCallback(() => {
    if (queue.length === 0) return;
    if (repeat === 'one' && currentTrack) {
      seek(0);
      audioRef.current?.play().catch(() => {});
      return;
    }
    let nextIdx: number;
    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length);
      } while (nextIdx === queueIndex);
    } else {
      nextIdx = queueIndex + 1;
      if (nextIdx >= queue.length) {
        if (repeat === 'all') nextIdx = 0;
        else return;
      }
    }
    const nextTrack = queue[nextIdx];
    if (nextTrack) {
      setQueueIndex(nextIdx);
      loadAndPlay(nextTrack);
    }
  }, [currentTrack, loadAndPlay, queue, queueIndex, repeat, seek, shuffle]);

  const playPrev = useCallback(() => {
    if (currentTime > 3) {
      seek(0);
      return;
    }
    if (queue.length === 0) return;
    const prevIdx = queueIndex - 1 < 0 ? (repeat === 'all' ? queue.length - 1 : 0) : queueIndex - 1;
    const prevTrack = queue[prevIdx];
    if (prevTrack) {
      setQueueIndex(prevIdx);
      loadAndPlay(prevTrack);
    }
  }, [currentTime, loadAndPlay, queue, queueIndex, repeat, seek]);

  const addToQueue = useCallback((track: Track) => {
    setQueue((prev) => {
      if (prev.some((t) => t.id === track.id)) return prev;
      return [...prev, track];
    });
  }, []);

  const playNextInQueue = useCallback(
    (track: Track, anchorTrackId?: string | null) => {
      setQueue((prev) => {
        const filtered = prev.filter((t) => t.id !== track.id);
        const targetId = anchorTrackId ?? currentTrack?.id ?? null;
        if (!targetId) return [track, ...filtered];
        const anchorIdx = filtered.findIndex((t) => t.id === targetId);
        if (anchorIdx < 0) return [track, ...filtered];
        const next = [...filtered];
        next.splice(anchorIdx + 1, 0, track);
        return next;
      });
    },
    [currentTrack?.id]
  );

  const moveQueueItem = useCallback((fromIndex: number, toIndex: number) => {
    setQueue((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const removeFromQueue = useCallback((trackId: string) => {
    setQueue((prev) => prev.filter((t) => t.id !== trackId));
  }, []);

  const clearQueue = useCallback(() => {
    setQueue(currentTrack ? [currentTrack] : []);
    setQueueIndex(currentTrack ? 0 : -1);
  }, [currentTrack]);

  // Keep queueIndex aligned when active track or queue order changes
  useEffect(() => {
    if (!currentTrack) {
      setQueueIndex(-1);
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    if (idx >= 0 && idx !== queueIndex) {
      setQueueIndex(idx);
    }
  }, [currentTrack, queue, queueIndex]);

  // Hardware Media Session keys support
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album,
        artwork: currentTrack.artwork
          ? [{ src: currentTrack.artwork, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.setActionHandler('play', () => togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => togglePlay());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') seek(details.seekTime);
      });
    } catch {
      // unsupported browser API
    }
  }, [currentTrack, playNext, playPrev, seek, togglePlay]);

  return {
    currentTrack,
    setCurrentTrack,
    queue,
    setQueue,
    queueIndex,
    isPlaying,
    isLoading,
    error,
    setError,
    currentTime,
    duration,
    volume,
    isMuted,
    playbackRate,
    shuffle,
    setShuffle,
    repeat,
    setRepeat,
    eqGains,
    applyEqGains,
    webAudioActive,
    analyserRef,
    loadAndPlay,
    togglePlay,
    seek,
    playNext,
    playPrev,
    setVolume,
    toggleMute,
    setPlaybackRate,
    addToQueue,
    playNextInQueue,
    moveQueueItem,
    removeFromQueue,
    clearQueue,
  };
}
