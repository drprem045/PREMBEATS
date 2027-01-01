import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  ListMusic,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  ShieldAlert,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { RepeatMode, SponsorBlockSegment, Track } from '../types';
import { fetchSponsorBlockSegments } from '../services/musicApi';
import { formatTime, getProviderLabel } from '../utils/format';
import { Artwork } from './Artwork';

export interface OfficialEmbedHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (vol0to1: number) => void;
  setMuted: (muted: boolean) => void;
}

export interface EmbedPlaybackSnapshot {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
}

interface OfficialEmbedPlayerProps {
  track: Track | null;
  fullscreen: boolean;
  autoPlay?: boolean;
  isPlaying?: boolean;
  currentTime?: number;
  duration?: number;
  volume?: number;
  isMuted?: boolean;
  shuffle?: boolean;
  repeat?: RepeatMode;
  onToggleFullscreen: () => void;
  onTogglePlay?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onSeek?: (seconds: number) => void;
  onVolumeChange?: (vol: number) => void;
  onToggleMute?: () => void;
  onToggleShuffle?: () => void;
  onCycleRepeat?: () => void;
  onToggleQueue?: () => void;
  onClose: () => void;
  onStateChange?: (snap: EmbedPlaybackSnapshot) => void;
  onEnded?: () => void;
  onPlaybackError?: (track: Track, message: string) => void;
  initialVolume?: number;
  sponsorBlockEnabled?: boolean;
  sponsorBlockCategories?: string[];
}

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<any> | null = null;

function loadYouTubeIframeApi(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      resolve(window.YT);
    };
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => reject(new Error('Failed to load YouTube IFrame API'));
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

function extractYouTubeVideoId(track: Track): string | null {
  if (track.id.startsWith('youtube_')) {
    const id = track.id.replace('youtube_', '');
    if (/^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
  }
  const m = (track.embedUrl || track.permalink || '').match(
    /(?:embed\/|watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return m ? m[1] : null;
}

function mapYouTubeError(code: number): string {
  switch (code) {
    case 2:
      return 'Invalid YouTube video ID. Skipping to next available track.';
    case 5:
      return 'YouTube HTML5 player encountered a playback error.';
    case 100:
      return 'This video was removed or marked private on YouTube.';
    case 101:
    case 150:
      return 'The video owner disabled embedded playback. Skipping to next available track.';
    default:
      return 'Unable to play this YouTube video inside the embedded player.';
  }
}

export const OfficialEmbedPlayer = React.forwardRef<OfficialEmbedHandle, OfficialEmbedPlayerProps>(
  (
    {
      track,
      fullscreen,
      autoPlay = true,
      isPlaying = false,
      currentTime = 0,
      duration = 0,
      volume = 0.82,
      isMuted = false,
      shuffle = false,
      repeat = 'off',
      onToggleFullscreen,
      onTogglePlay,
      onPrev,
      onNext,
      onSeek,
      onVolumeChange,
      onToggleMute,
      onToggleShuffle,
      onCycleRepeat,
      onToggleQueue,
      onClose,
      onStateChange,
      onEnded,
      onPlaybackError,
      initialVolume = 0.82,
      sponsorBlockEnabled = true,
      sponsorBlockCategories = ['music_offtopic', 'intro', 'outro'],
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const playerRef = useRef<any>(null);
    const currentVideoIdRef = useRef<string | null>(null);
    const onStateChangeRef = useRef(onStateChange);
    const onEndedRef = useRef(onEnded);
    const onPlaybackErrorRef = useRef(onPlaybackError);
    const trackRef = useRef(track);
    const [playerError, setPlayerError] = useState<string | null>(null);
    const [minimized, setMinimized] = useState(false);
    const [sbSegments, setSbSegments] = useState<SponsorBlockSegment[]>([]);
    const [activeSegment, setActiveSegment] = useState<SponsorBlockSegment | null>(null);
    const [skippedNote, setSkippedNote] = useState<string | null>(null);
    const autoSkippedRef = useRef<Set<string>>(new Set());

    onStateChangeRef.current = onStateChange;
    onEndedRef.current = onEnded;
    onPlaybackErrorRef.current = onPlaybackError;
    trackRef.current = track;

    const isSpotify = track?.provider === 'spotify';
    const isYoutube = track?.provider === 'youtube';
    const videoId = track && isYoutube ? extractYouTubeVideoId(track) : null;

    useImperativeHandle(ref, () => ({
      play: () => {
        try {
          playerRef.current?.playVideo?.();
        } catch {
          // ignore
        }
      },
      pause: () => {
        try {
          playerRef.current?.pauseVideo?.();
        } catch {
          // ignore
        }
      },
      seekTo: (seconds: number) => {
        try {
          playerRef.current?.seekTo?.(seconds, true);
        } catch {
          // ignore
        }
      },
      setVolume: (vol0to1: number) => {
        try {
          playerRef.current?.setVolume?.(Math.round(Math.max(0, Math.min(1, vol0to1)) * 100));
        } catch {
          // ignore
        }
      },
      setMuted: (muted: boolean) => {
        try {
          if (muted) playerRef.current?.mute?.();
          else playerRef.current?.unMute?.();
        } catch {
          // ignore
        }
      },
    }));

    // Initialize / load official YouTube IFrame Player API
    useEffect(() => {
      if (!track || !isYoutube || !videoId) return;
      let cancelled = false;
      setPlayerError(null);

      // Reuse existing YT.Player instance when switching videos
      if (playerRef.current && typeof playerRef.current.loadVideoById === 'function') {
        if (currentVideoIdRef.current !== videoId) {
          currentVideoIdRef.current = videoId;
          if (autoPlay) playerRef.current.loadVideoById({ videoId });
          else playerRef.current.cueVideoById({ videoId });
        }
        return;
      }

      loadYouTubeIframeApi()
        .then((YT) => {
          if (cancelled || !containerRef.current) return;
          currentVideoIdRef.current = videoId;
          playerRef.current = new YT.Player(containerRef.current, {
            videoId,
            width: '100%',
            height: '100%',
            playerVars: {
              autoplay: autoPlay ? 1 : 0,
              rel: 0,
              playsinline: 1,
              modestbranding: 0,
              enablejsapi: 1,
            },
            events: {
              onReady: (ev: any) => {
                try {
                  ev.target.setVolume(Math.round(initialVolume * 100));
                  if (autoPlay) ev.target.playVideo();
                } catch {
                  // ignore autoplay policies
                }
                const dur = Number(ev.target.getDuration?.()) || track.duration || 0;
                onStateChangeRef.current?.({
                  isPlaying: autoPlay,
                  currentTime: 0,
                  duration: dur,
                  error: null,
                });
              },
              onStateChange: (ev: any) => {
                const state = ev.data;
                // YT.PlayerState: ENDED=0, PLAYING=1, PAUSED=2, BUFFERING=3
                if (state === 0) {
                  onStateChangeRef.current?.({
                    isPlaying: false,
                    currentTime: Number(ev.target.getDuration?.()) || 0,
                    duration: Number(ev.target.getDuration?.()) || 0,
                    error: null,
                  });
                  onEndedRef.current?.();
                } else {
                  onStateChangeRef.current?.({
                    isPlaying: state === 1 || state === 3,
                    currentTime: Number(ev.target.getCurrentTime?.()) || 0,
                    duration: Number(ev.target.getDuration?.()) || trackRef.current?.duration || 0,
                    error: null,
                  });
                }
              },
              onError: (ev: any) => {
                const msg = mapYouTubeError(Number(ev.data));
                setPlayerError(msg);
                onStateChangeRef.current?.({
                  isPlaying: false,
                  currentTime: 0,
                  duration: trackRef.current?.duration || 0,
                  error: msg,
                });
                if (trackRef.current) {
                  onPlaybackErrorRef.current?.(trackRef.current, msg);
                }
              },
            },
          });
        })
        .catch(() => {
          if (!cancelled) {
            setPlayerError('Could not initialize the official YouTube IFrame Player.');
          }
        });

      return () => {
        cancelled = true;
      };
    }, [track?.id, isYoutube, videoId, initialVolume, autoPlay]);

    // Poll current time cleanly while a YouTube video is active
    useEffect(() => {
      if (!track || !isYoutube) return;
      const id = window.setInterval(() => {
        const p = playerRef.current;
        if (!p || typeof p.getPlayerState !== 'function') return;
        try {
          const st = p.getPlayerState();
          if (st === 1) {
            onStateChangeRef.current?.({
              isPlaying: true,
              currentTime: Number(p.getCurrentTime?.()) || 0,
              duration: Number(p.getDuration?.()) || track.duration || 0,
              error: null,
            });
          }
        } catch {
          // ignore
        }
      }, 600);
      return () => window.clearInterval(id);
    }, [track?.id, isYoutube]);

    // Cleanly destroy player when embed closes
    useEffect(() => {
      if (!track) {
        try {
          playerRef.current?.destroy?.();
        } catch {
          // ignore
        }
        playerRef.current = null;
        currentVideoIdRef.current = null;
      }
    }, [track]);

    // Fetch SponsorBlock user-submitted non-music segments (never YouTube platform ads)
    useEffect(() => {
      autoSkippedRef.current.clear();
      setActiveSegment(null);
      setSkippedNote(null);
      if (!isYoutube || !videoId || !sponsorBlockEnabled || sponsorBlockCategories.length === 0) {
        setSbSegments([]);
        return;
      }
      let cancelled = false;
      fetchSponsorBlockSegments(videoId, sponsorBlockCategories)
        .then((segs) => {
          if (!cancelled) setSbSegments(segs);
        })
        .catch(() => {
          if (!cancelled) setSbSegments([]);
        });
      return () => {
        cancelled = true;
      };
    }, [isYoutube, videoId, sponsorBlockEnabled, sponsorBlockCategories.join(',')]);

    // Detect active SponsorBlock segment and optionally auto-skip non-music intros/outros once per segment
    useEffect(() => {
      if (!isYoutube || !sponsorBlockEnabled || sbSegments.length === 0) {
        setActiveSegment(null);
        return;
      }
      const hit = sbSegments.find(
        (s) =>
          Array.isArray(s.segment) &&
          currentTime >= s.segment[0] &&
          currentTime < s.segment[1] - 0.5
      );
      if (!hit) {
        setActiveSegment(null);
        return;
      }
      setActiveSegment(hit);
      if (
        !autoSkippedRef.current.has(hit.UUID) &&
        (hit.category === 'music_offtopic' || hit.category === 'intro' || hit.category === 'outro')
      ) {
        autoSkippedRef.current.add(hit.UUID);
        const endTime = hit.segment[1];
        try {
          playerRef.current?.seekTo?.(endTime, true);
        } catch {
          // ignore
        }
        onSeek?.(endTime);
        const pretty = hit.category.replace(/_/g, ' ');
        setSkippedNote(`Skipped user-submitted segment: ${pretty}`);
        window.setTimeout(() => setSkippedNote(null), 3500);
      }
    }, [currentTime, isYoutube, onSeek, sbSegments, sponsorBlockEnabled]);

    if (!track) return null;

    const frameClasses = fullscreen
      ? 'fixed inset-0 z-50 flex flex-col bg-[#06060b]'
      : minimized
      ? 'fixed bottom-[88px] right-4 z-40 w-[336px] rounded-3xl shadow-2xl shadow-black/55 border border-slate-900/12 dark:border-white/14'
      : 'fixed bottom-[88px] right-4 z-40 w-[min(94vw,460px)] rounded-3xl shadow-2xl shadow-black/55 border border-slate-900/12 dark:border-white/14';

    const effectiveDuration = duration || track.duration || 0;

    return (
      <div
        className={`${frameClasses} ${fullscreen ? '' : 'prem-glass-strong'} overflow-hidden transition-[width,height] duration-200`}
        role="dialog"
        aria-label={`Official ${getProviderLabel(track.provider)} player`}
      >
        {/* Dynamic Blurred Artwork Backdrop in Fullscreen Glass Mode */}
        {fullscreen && track.artwork && (
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center scale-110 blur-3xl opacity-35"
            style={{ backgroundImage: `url(${track.artwork})` }}
            aria-hidden="true"
          />
        )}
        {fullscreen && (
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/70 to-black/92"
            aria-hidden="true"
          />
        )}

        {/* Header Bar */}
        <div
          className={`relative z-10 flex items-center justify-between gap-3 px-4 ${
            fullscreen ? 'py-4 border-b border-white/10' : 'py-3 border-b border-slate-900/8 dark:border-white/10'
          } shrink-0`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {fullscreen && (
              <Artwork
                src={track.artwork}
                alt={track.title}
                className={`w-10 h-10 shrink-0 ${isPlaying ? 'scale-[1.03]' : ''} transition-transform duration-500`}
                roundedClass="rounded-xl"
                seed={track.id}
              />
            )}
            <div className="min-w-0">
              <p
                className={`text-[13.5px] font-semibold truncate ${
                  fullscreen ? 'text-white' : 'text-slate-900 dark:text-white'
                }`}
              >
                {track.title}
              </p>
              <p
                className={`text-[11px] truncate ${
                  fullscreen ? 'text-white/65' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {track.artist} · OFFICIAL EMBED · {getProviderLabel(track.provider)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isYoutube && !fullscreen && (
              <button
                onClick={() => setMinimized((m) => !m)}
                aria-label={minimized ? 'Enlarge YouTube video' : 'Compact YouTube video'}
                title={minimized ? 'Enlarge official video player' : 'Compact view (video remains visible)'}
                className="px-2 h-7 rounded-lg text-[11px] font-medium text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
              >
                {minimized ? 'Expand' : 'Compact'}
              </button>
            )}
            {fullscreen && onToggleQueue && (
              <button
                onClick={onToggleQueue}
                aria-label="Toggle queue"
                className="w-8 h-8 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <ListMusic className="w-4 h-4" />
              </button>
            )}
            {isYoutube && (
              <button
                onClick={() => {
                  setMinimized(false);
                  onToggleFullscreen();
                }}
                aria-label={fullscreen ? 'Exit fullscreen video' : 'Fullscreen video mode'}
                className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                  fullscreen
                    ? 'text-white/80 hover:text-white hover:bg-white/10'
                    : 'text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10'
                }`}
              >
                {fullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            )}
            {track.permalink && (
              <a
                href={track.permalink}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open on ${getProviderLabel(track.provider)}`}
                className={`w-8 h-8 rounded-full flex items-center justify-center ${
                  fullscreen
                    ? 'text-white/80 hover:text-white hover:bg-white/10'
                    : 'text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10'
                }`}
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
            <button
              onClick={onClose}
              aria-label="Close embedded player"
              className={`w-8 h-8 rounded-full flex items-center justify-center hover:text-rose-500 hover:bg-rose-500/15 cursor-pointer ${
                fullscreen ? 'text-white/80' : 'text-slate-500'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Media Viewport — Official YouTube player ALWAYS remains visible & usable (never hidden for audio-only simulation) */}
        <div
          className={`relative z-10 ${
            fullscreen
              ? 'flex-1 min-h-0 flex items-center justify-center p-4 sm:p-8'
              : minimized
              ? 'aspect-video w-full min-h-[188px] bg-black'
              : isSpotify
              ? 'h-[152px] bg-black'
              : 'aspect-video w-full bg-black'
          }`}
        >
          <div
            className={`relative overflow-hidden bg-black ${
              fullscreen
                ? 'w-full max-w-5xl aspect-video max-h-full rounded-3xl shadow-2xl shadow-black/70 ring-1 ring-white/12'
                : 'w-full h-full'
            }`}
          >
            {isSpotify && track.embedUrl ? (
              <iframe
                title={track.title}
                src={track.embedUrl}
                width="100%"
                height="152"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
                className="border-0 block"
              />
            ) : (
              <div ref={containerRef} className="w-full h-full" />
            )}

            {playerError && (
              <div className="absolute inset-0 bg-black/92 flex flex-col items-center justify-center p-5 text-center gap-3">
                <AlertCircle className="w-8 h-8 text-rose-400" />
                <p className="text-[13.5px] text-white/90 max-w-sm">{playerError}</p>
                <div className="flex items-center gap-2">
                  {onNext && (
                    <button
                      onClick={onNext}
                      className="px-4 py-1.5 rounded-full bg-white/15 text-white text-[12px] font-medium hover:bg-white/25 cursor-pointer"
                    >
                      Skip to Next
                    </button>
                  )}
                  {track.permalink && (
                    <a
                      href={track.permalink}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-1.5 rounded-full bg-rose-600 text-white text-[12px] font-medium hover:bg-rose-500"
                    >
                      Watch on YouTube
                    </a>
                  )}
                </div>
              </div>
            )}
            {activeSegment && !playerError && (
              <div className="absolute top-3 right-3 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-[11.5px] text-white shadow-lg">
                <span className="capitalize">
                  Segment: {activeSegment.category.replace(/_/g, ' ')}
                </span>
                <button
                  onClick={() => {
                    autoSkippedRef.current.add(activeSegment.UUID);
                    const end = activeSegment.segment[1];
                    try {
                      playerRef.current?.seekTo?.(end, true);
                    } catch {
                      // ignore
                    }
                    onSeek?.(end);
                    setActiveSegment(null);
                  }}
                  className="px-2 py-0.5 rounded-full bg-rose-500 hover:bg-rose-400 text-white font-semibold cursor-pointer"
                >
                  Skip Segment
                </button>
              </div>
            )}

            {skippedNote && !activeSegment && !playerError && (
              <div className="absolute top-3 right-3 z-20 px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-emerald-400/30 text-[11.5px] text-emerald-300 shadow-lg">
                {skippedNote}
              </div>
            )}
          </div>
        </div>

        {/* Fullscreen Glass Transport Controls */}
        {fullscreen && isYoutube && (
          <div className="relative z-10 px-6 pb-6 pt-3 border-t border-white/10 backdrop-blur-xl bg-black/35 shrink-0">
            <div className="max-w-3xl mx-auto space-y-3">
              {/* Progress */}
              <div className="flex items-center gap-3">
                <span className="text-[11.5px] font-mono tabular-nums text-white/65 w-11 text-right">
                  {formatTime(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(effectiveDuration, 1)}
                  step={0.5}
                  value={Math.min(currentTime, Math.max(effectiveDuration, 1))}
                  onChange={(e) => onSeek?.(Number(e.target.value))}
                  aria-label="Seek video"
                  className="flex-1 prem-slider cursor-pointer"
                />
                <span className="text-[11.5px] font-mono tabular-nums text-white/65 w-11">
                  {formatTime(effectiveDuration)}
                </span>
              </div>

              {/* Buttons + Volume */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span className="hidden sm:flex items-center gap-1.5 text-[11px] text-white/55">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                  Original ads &amp; YouTube controls preserved
                </span>

                <div className="flex items-center gap-2 sm:gap-3 mx-auto sm:mx-0">
                  <button
                    onClick={onToggleShuffle}
                    aria-label="Toggle shuffle"
                    className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                      shuffle ? 'text-rose-400 bg-rose-500/15' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <Shuffle className="w-4 h-4" />
                  </button>
                  <button
                    onClick={onPrev}
                    aria-label="Previous track"
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-white/10 cursor-pointer"
                  >
                    <SkipBack className="w-5 h-5 fill-current" />
                  </button>
                  <button
                    onClick={onTogglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-12 h-12 rounded-full flex items-center justify-center text-white shadow-lg cursor-pointer hover:scale-105 transition-transform"
                    style={{ backgroundColor: 'var(--prem-accent)' }}
                  >
                    {isPlaying ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    onClick={onNext}
                    aria-label="Next track"
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-white/10 cursor-pointer"
                  >
                    <SkipForward className="w-5 h-5 fill-current" />
                  </button>
                  <button
                    onClick={onCycleRepeat}
                    aria-label={`Repeat mode: ${repeat}`}
                    className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                      repeat !== 'off' ? 'text-rose-400 bg-rose-500/15' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {repeat === 'one' ? (
                      <Repeat1 className="w-4 h-4" />
                    ) : (
                      <Repeat className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <div className="hidden sm:flex items-center gap-2 w-32">
                  <button
                    onClick={onToggleMute}
                    aria-label="Toggle mute"
                    className="text-white/70 hover:text-white cursor-pointer"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => onVolumeChange?.(Number(e.target.value))}
                    aria-label="Volume"
                    className="w-full prem-slider cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {!fullscreen && !minimized && (
          <div className="px-4 py-2 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2 shrink-0">
            <span className="flex items-center gap-1.5 truncate">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-amber-500" />
              <span className="truncate">
                {isSpotify
                  ? 'Full playback depends on Spotify account eligibility.'
                  : sponsorBlockEnabled && sbSegments.length > 0
                  ? `SponsorBlock active (${sbSegments.length} non-music segment${sbSegments.length === 1 ? '' : 's'}) · Platform ads preserved.`
                  : 'Official YouTube IFrame Player · Original ads & controls preserved.'}
              </span>
            </span>
          </div>
        )}
      </div>
    );
  }
);

OfficialEmbedPlayer.displayName = 'OfficialEmbedPlayer';
