import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  GripHorizontal,
  ListEnd,
  ListMusic,
  Loader2,
  Maximize2,
  MoonStar,
  Pause,
  Pin,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { storage } from '../services/storage';
import { DownloadTask, RepeatMode, Track } from '../types';
import { canDownloadTrack, formatTime, getProviderLabel } from '../utils/format';
import { Artwork } from './Artwork';

interface PremIslandProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  queue: Track[];
  playbackError?: string | null;
  webAudioActive: boolean;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  alwaysOnTop: boolean;
  isDesktop: boolean;
  onToggleAlwaysOnTop: () => void;
  onOpenFloatingWindow: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onPlayQueueTrack: (track: Track) => void;
  isDownloaded?: boolean;
  downloadTask?: DownloadTask;
  onDownloadTrack?: (track: Track) => void;
  onPauseDownload?: (id: string) => void;
  sleepTimerActive?: boolean;
  sleepTimerLabel?: string;
  onOpenSleepTimer?: () => void;
  autoNext?: boolean;
  onToggleAutoNext?: () => void;
  onClose: () => void;
  onOpenFullScreen: () => void;
}

const DEFAULT_COLLAPSED_W = 346;
const EXPANDED_W = 382;

function clampPos(x: number, y: number, width: number, expanded: boolean) {
  const maxX = Math.max(12, window.innerWidth - width - 12);
  const maxY = Math.max(56, window.innerHeight - (expanded ? 220 : 96));
  return {
    x: Math.max(12, Math.min(maxX, x)),
    y: Math.max(56, Math.min(maxY, y)),
  };
}

export const PremIsland: React.FC<PremIslandProps> = ({
  track,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  shuffle,
  repeat,
  queue,
  playbackError,
  webAudioActive,
  analyserRef,
  alwaysOnTop,
  isDesktop,
  onToggleAlwaysOnTop,
  onOpenFloatingWindow,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onPlayQueueTrack,
  isDownloaded = false,
  downloadTask,
  onDownloadTrack,
  onPauseDownload,
  sleepTimerActive = false,
  sleepTimerLabel = '',
  onOpenSleepTimer,
  autoNext = true,
  onToggleAutoNext,
  onClose,
  onOpenFullScreen,
}) => {
  const saved = useMemo(() => storage.getIslandState(), []);
  const [expanded, setExpanded] = useState<boolean>(saved?.expanded ?? false);
  const [vizMode, setVizMode] = useState<'bars' | 'wave'>('bars');
  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => {
    if (!saved || typeof saved.x !== 'number' || typeof saved.y !== 'number') return null;
    if (typeof window === 'undefined') return { x: saved.x, y: saved.y };
    return clampPos(saved.x, saved.y, saved.expanded ? EXPANDED_W : DEFAULT_COLLAPSED_W, saved.expanded);
  });

  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const isYoutube = track?.provider === 'youtube';
  const isSpotify = track?.provider === 'spotify';
  const canAnalyzeAudio = Boolean(webAudioActive && !isYoutube && !isSpotify);
  const effectiveDuration = duration > 0 ? duration : track?.duration || 0;

  // Persist position & expanded state safely
  useEffect(() => {
    if (pos) {
      storage.saveIslandState({ x: pos.x, y: pos.y, expanded });
    }
  }, [pos, expanded]);

  // Keep island inside viewport when resizing window
  useEffect(() => {
    const onResize = () => {
      setPos((prev) => {
        if (!prev) return null;
        return clampPos(prev.x, prev.y, expanded ? EXPANDED_W : DEFAULT_COLLAPSED_W, expanded);
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [expanded]);

  // Lightweight low-CPU canvas visualizer (ONLY runs for local / CORS-safe Web Audio streams when expanded & playing)
  useEffect(() => {
    if (!expanded || !canAnalyzeAudio || !isPlaying) return;
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Cap DPR at 1.5 for smooth Intel integrated graphics performance
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = canvas.clientWidth || 320;
    const height = canvas.clientHeight || 44;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const timeData = new Uint8Array(analyser.fftSize);
    let rafId = 0;

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      if (vizMode === 'bars') {
        analyser.getByteFrequencyData(freqData);
        const barCount = 28;
        const step = Math.max(1, Math.floor((freqData.length * 0.7) / barCount));
        const gap = 3;
        const barW = (width - gap * (barCount - 1)) / barCount;
        const grad = ctx.createLinearGradient(0, height, 0, 0);
        grad.addColorStop(0, '#e11d48');
        grad.addColorStop(1, '#a855f7');
        ctx.fillStyle = grad;
        for (let i = 0; i < barCount; i++) {
          const val = freqData[i * step] / 255;
          const barH = Math.max(3, val * (height - 4));
          const x = i * (barW + gap);
          const y = height - barH;
          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, 2);
          ctx.fill();
        }
      } else {
        analyser.getByteTimeDomainData(timeData);
        ctx.beginPath();
        ctx.lineWidth = 2;
        const grad = ctx.createLinearGradient(0, 0, width, 0);
        grad.addColorStop(0, '#e11d48');
        grad.addColorStop(1, '#7c3aed');
        ctx.strokeStyle = grad;
        const sliceW = width / timeData.length;
        let x = 0;
        for (let i = 0; i < timeData.length; i++) {
          const v = timeData[i] / 128.0;
          const y = (v * height) / 2;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          x += sliceW;
        }
        ctx.stroke();
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [expanded, canAnalyzeAudio, isPlaying, vizMode, analyserRef]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const parent = e.currentTarget.closest('[data-island-root]') as HTMLElement | null;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPos(
      clampPos(
        dragRef.current.origX + dx,
        dragRef.current.origY + dy,
        expanded ? EXPANDED_W : DEFAULT_COLLAPSED_W,
        expanded
      )
    );
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  const resetPosition = () => {
    setPos(null);
    storage.saveIslandState(null);
  };

  // Up next queue preview (show current + next 3 items)
  const queuePreview = useMemo(() => {
    if (!queue.length) return [];
    const idx = track ? queue.findIndex((t) => t.id === track.id) : -1;
    if (idx < 0) return queue.slice(0, 4);
    const slice = queue.slice(idx + 1, idx + 4);
    return slice.length > 0 ? slice : queue.slice(0, 3);
  }, [queue, track]);

  const positionStyle: React.CSSProperties = pos
    ? { left: `${pos.x}px`, top: `${pos.y}px`, transform: 'none' }
    : { top: '58px', left: '50%', transform: 'translateX(-50%)' };

  const sourceBadge = track
    ? track.provider === 'local'
      ? 'LOCAL AUDIO · Ad-Free'
      : track.provider === 'youtube'
      ? 'OFFICIAL EMBED · YouTube'
      : `${getProviderLabel(track.provider)}${track.playbackType === 'preview' ? ' · 30s Preview' : ''}`
    : 'Ready';

  return (
    <div
      data-island-root
      style={positionStyle}
      className={`fixed z-40 select-none backdrop-blur-2xl bg-white/80 dark:bg-[#0b0b12]/80 border border-slate-900/10 dark:border-white/[0.14] shadow-[0_18px_46px_rgba(0,0,0,0.42),0_0_24px_rgba(225,29,72,0.16),0_0_24px_rgba(124,58,237,0.14)] transition-[border-radius,width,padding] duration-200 will-change-transform ${
        expanded
          ? 'w-[min(94vw,382px)] rounded-[28px] p-4'
          : 'w-[min(94vw,346px)] rounded-full px-3 py-2'
      }`}
    >
      {/* Subtle red/purple top lighting sheen */}
      <div
        className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-rose-500/0 via-rose-500/60 to-violet-500/0"
        aria-hidden="true"
      />

      {/* COLLAPSED PILL HEADER */}
      <div className="flex items-center gap-2">
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          title="Drag Prem Island"
          className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0 py-1"
        >
          <GripHorizontal className="w-3.5 h-3.5" />
        </div>

        <button
          onClick={() => {
            if (track) onOpenFullScreen();
          }}
          aria-label="Open full-screen player"
          className="shrink-0 cursor-pointer relative"
        >
          <Artwork
            src={track?.artwork}
            alt={track?.title || 'Prem Island'}
            className="w-9 h-9"
            roundedClass="rounded-full"
            seed={track?.id || 'prem-island'}
          />
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate leading-tight">
            {track ? track.title : 'Prem Island Ready'}
          </p>
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate leading-tight">
            {track ? track.artist : 'Play local audio or YouTube'}
          </p>
        </div>

        {/* Animated Audio State Indicator */}
        <div
          className="hidden sm:flex items-end gap-[2.5px] h-3.5 shrink-0"
          title={
            canAnalyzeAudio
              ? 'Live audio activity'
              : isYoutube
              ? 'Playback state indicator (YouTube audio is not analyzed)'
              : 'Playback state'
          }
          aria-hidden="true"
        >
          {[0.1, 0.32, 0.18].map((delay, i) => (
            <span
              key={i}
              className="w-[2.5px] h-full rounded-full"
              style={{
                background: 'linear-gradient(to top, var(--prem-accent), #a855f7)',
                transform: isPlaying ? undefined : 'scaleY(0.28)',
                animation: isPlaying
                  ? `prem-wave-bar 0.85s ease-in-out ${delay}s infinite`
                  : 'none',
              }}
            />
          ))}
        </div>

        <button
          onClick={onTogglePlay}
          disabled={!track}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0 cursor-pointer disabled:opacity-40 transition-transform hover:scale-105"
          style={{
            background: 'linear-gradient(135deg, var(--prem-accent), #7c3aed)',
          }}
        >
          {isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          )}
        </button>

        <button
          onClick={onNext}
          disabled={!track || queue.length < 2}
          aria-label="Next track"
          title="Next track"
          className="w-7 h-7 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/6 dark:hover:bg-white/10 shrink-0 cursor-pointer disabled:opacity-35"
        >
          <SkipForward className="w-3.5 h-3.5 fill-current" />
        </button>

        <button
          onClick={() => setExpanded((e) => !e)}
          aria-label={expanded ? 'Collapse Prem Island' : 'Expand Prem Island'}
          title={expanded ? 'Collapse' : 'Expand'}
          className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10 shrink-0 cursor-pointer"
        >
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* EXPANDED PLAYER BODY */}
      {expanded && (
        <div className="mt-3.5 pt-3.5 border-t border-slate-900/8 dark:border-white/10 space-y-3.5">
          {/* Large Artwork + Source Metadata */}
          {track && (
            <div className="flex items-center gap-3">
              <div className="relative shrink-0">
                <Artwork
                  src={track.artwork}
                  alt={track.title}
                  className="w-16 h-16 shadow-lg"
                  roundedClass="rounded-2xl"
                  seed={track.id}
                />
                {isPlaying && (
                  <div
                    className="pointer-events-none absolute -inset-0.5 rounded-2xl ring-1 ring-rose-500/45"
                    aria-hidden="true"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-[15px] font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2">
                  {track.title}
                </p>
                <p className="text-[12px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                  {track.artist}
                </p>
                <p className="text-[10px] font-mono text-rose-500 dark:text-rose-400 mt-1">
                  {sourceBadge}
                </p>
              </div>
              {canDownloadTrack(track) && onDownloadTrack && (
                <button
                  onClick={() => {
                    if (isDownloaded) return;
                    if (downloadTask?.status === 'downloading' || downloadTask?.status === 'queued') {
                      onPauseDownload?.(track.id);
                    } else {
                      onDownloadTrack(track);
                    }
                  }}
                  disabled={isDownloaded}
                  title={isDownloaded ? 'Available offline' : 'Download track for offline playback'}
                  aria-label={isDownloaded ? 'Available offline' : `Download ${track.title}`}
                  className={`h-8 px-2.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:cursor-default ${
                    isDownloaded
                      ? 'bg-emerald-500/18 text-emerald-500'
                      : downloadTask?.status === 'downloading' || downloadTask?.status === 'queued'
                      ? 'bg-rose-500/18 text-rose-500'
                      : downloadTask?.status === 'paused' || downloadTask?.status === 'failed'
                      ? 'bg-amber-500/18 text-amber-500'
                      : 'bg-slate-900/8 dark:bg-white/12 text-slate-800 dark:text-white hover:bg-rose-500 hover:text-white'
                  }`}
                >
                  {isDownloaded ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : downloadTask?.status === 'downloading' || downloadTask?.status === 'queued' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span className="font-mono tabular-nums">
                        {downloadTask.totalBytes > 0 ? `${downloadTask.progress}%` : '...'}
                      </span>
                    </>
                  ) : downloadTask?.status === 'failed' ? (
                    <RotateCcw className="w-3.5 h-3.5" />
                  ) : downloadTask?.status === 'paused' ? (
                    <Play className="w-3 h-3 fill-current" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          )}

          {/* Playback Error Notice */}
          {playbackError && (
            <div className="rounded-xl bg-rose-500/12 border border-rose-500/30 px-3 py-2 flex items-start gap-2 text-[11px] text-rose-600 dark:text-rose-300">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{playbackError}</span>
            </div>
          )}

          {/* Real Visualizer (local/CORS-safe audio only) OR Honest YouTube Compliance Notice */}
          {canAnalyzeAudio ? (
            <div className="rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-900/6 dark:border-white/[0.06] px-3 py-2 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                <span>LIVE AUDIO VISUALIZER</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setVizMode('bars')}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${
                      vizMode === 'bars'
                        ? 'bg-rose-500/20 text-rose-500'
                        : 'hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Bars
                  </button>
                  <button
                    onClick={() => setVizMode('wave')}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${
                      vizMode === 'wave'
                        ? 'bg-rose-500/20 text-rose-500'
                        : 'hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Wave
                  </button>
                </div>
              </div>
              <canvas ref={canvasRef} className="w-full h-11 block" />
            </div>
          ) : isYoutube ? (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[10.5px] leading-snug text-amber-800 dark:text-amber-200">
              Official YouTube video player stays visible with original ads &amp; controls. Live frequency analysis is only enabled for local and open audio streams.
            </div>
          ) : null}

          {/* Interactive Progress Slider */}
          <div className="space-y-1">
            <input
              type="range"
              min={0}
              max={Math.max(effectiveDuration, 1)}
              step={0.5}
              value={Math.min(currentTime, Math.max(effectiveDuration, 1))}
              onChange={(e) => onSeek(Number(e.target.value))}
              disabled={!track}
              aria-label="Seek playback"
              className="w-full prem-slider cursor-pointer disabled:opacity-40"
            />
            <div className="flex justify-between text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(effectiveDuration)}</span>
            </div>
          </div>

          {/* Primary Transport Controls */}
          <div className="flex items-center justify-between px-1">
            <button
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              title="Shuffle"
              className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                shuffle
                  ? 'bg-rose-500/18 text-rose-500'
                  : 'text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onPrev}
              disabled={!track}
              aria-label="Previous track"
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer disabled:opacity-35"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            <button
              onClick={onTogglePlay}
              disabled={!track}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-11 h-11 rounded-full flex items-center justify-center text-white shadow-lg cursor-pointer hover:scale-105 transition-transform disabled:opacity-40"
              style={{
                background: 'linear-gradient(135deg, var(--prem-accent), #7c3aed)',
              }}
            >
              {isPlaying ? (
                <Pause className="w-4.5 h-4.5 fill-current" />
              ) : (
                <Play className="w-4.5 h-4.5 fill-current ml-0.5" />
              )}
            </button>

            <button
              onClick={onNext}
              disabled={!track}
              aria-label="Next track"
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer disabled:opacity-35"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>

            <button
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeat}`}
              title={`Repeat: ${repeat}`}
              className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                repeat !== 'off'
                  ? 'bg-rose-500/18 text-rose-500'
                  : 'text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10'
              }`}
            >
              {repeat === 'one' ? (
                <Repeat1 className="w-3.5 h-3.5" />
              ) : (
                <Repeat className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Queue Preview */}
          {queuePreview.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-slate-900/6 dark:border-white/[0.07]">
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                <ListMusic className="w-3 h-3 text-rose-500" />
                Up Next
              </div>
              <div className="space-y-1 max-h-[112px] overflow-y-auto prem-scroll">
                {queuePreview.map((q) => (
                  <button
                    key={q.id}
                    onClick={() => onPlayQueueTrack(q)}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-slate-900/[0.035] dark:bg-white/[0.04] hover:bg-rose-500/12 text-left cursor-pointer transition-colors"
                  >
                    <span className="text-[11.5px] font-medium text-slate-800 dark:text-slate-200 truncate">
                      {q.title}
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 shrink-0">
                      {q.duration > 0 ? formatTime(q.duration) : 'YT'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Footer: Volume + Utility Actions */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-900/6 dark:border-white/[0.07]">
            <div className="flex items-center gap-1.5 flex-1 max-w-[130px]">
              <button
                onClick={onToggleMute}
                aria-label="Toggle mute"
                className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={isMuted ? 0 : volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="Prem Island volume"
                className="w-full prem-slider cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-0.5">
              {onToggleAutoNext && (
                <button
                  onClick={onToggleAutoNext}
                  title={`AutoNext Play: ${autoNext ? 'ON' : 'OFF'}`}
                  aria-label="Toggle AutoNext Play"
                  className={`h-7 px-1.5 min-w-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                    autoNext
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-400/35'
                      : 'text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10'
                  }`}
                >
                  <ListEnd className="w-3.5 h-3.5" />
                </button>
              )}
              {onOpenSleepTimer && (
                <button
                  onClick={onOpenSleepTimer}
                  title={sleepTimerActive ? `Sleep Timer: ${sleepTimerLabel}` : 'Sleep Timer'}
                  aria-label="Open Sleep Timer"
                  className={`h-7 px-1.5 min-w-7 rounded-full flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    sleepTimerActive
                      ? 'bg-indigo-500/25 text-indigo-300 border border-indigo-400/35'
                      : 'text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10'
                  }`}
                >
                  <MoonStar className="w-3.5 h-3.5" />
                  {sleepTimerActive && sleepTimerLabel && (
                    <span className="font-mono text-[10px] tabular-nums">{sleepTimerLabel}</span>
                  )}
                </button>
              )}
              <button
                onClick={onOpenFullScreen}
                disabled={!track}
                title="Open full-screen player"
                aria-label="Open full-screen player"
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer disabled:opacity-35"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onOpenFloatingWindow}
                title={
                  isDesktop
                    ? 'Pop out desktop always-on-top window'
                    : 'Pop-out floating window requires the Windows Electron desktop app'
                }
                aria-label="Open desktop floating window"
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onToggleAlwaysOnTop}
                title={alwaysOnTop ? 'Disable always-on-top' : 'Enable always-on-top'}
                aria-label="Toggle always on top"
                className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                  alwaysOnTop
                    ? 'bg-rose-500/18 text-rose-500'
                    : 'text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
              {pos && (
                <button
                  onClick={resetPosition}
                  title="Reset Prem Island position"
                  aria-label="Reset position"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
              <button
                onClick={onClose}
                title="Hide Prem Island (keeps music playing)"
                aria-label="Hide Prem Island"
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
