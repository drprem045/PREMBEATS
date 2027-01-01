import React from 'react';
import {
  CheckCircle2,
  Download,
  Heart,
  ListEnd,
  ListMusic,
  Loader2,
  Maximize2,
  Mic2,
  MoonStar,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DownloadTask, RepeatMode, Track } from '../types';
import { canDownloadTrack, formatTime, getPlaybackLabel } from '../utils/format';
import { Artwork } from './Artwork';

interface PlayerBarProps {
  track: Track | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  playbackRate: number;
  isLiked: boolean;
  isDownloaded?: boolean;
  downloadTask?: DownloadTask;
  queueOpen: boolean;
  showProviderLabels: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onCycleSpeed: () => void;
  onToggleLike: (track: Track) => void;
  onDownloadTrack?: (track: Track) => void;
  onPauseDownload?: (id: string) => void;
  onToggleQueue: () => void;
  onOpenLyrics: () => void;
  onOpenEq: () => void;
  onOpenFullScreen: () => void;
  sleepTimerActive?: boolean;
  sleepTimerLabel?: string;
  onOpenSleepTimer?: () => void;
  autoNext?: boolean;
  onToggleAutoNext?: () => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  track,
  isPlaying,
  isLoading,
  currentTime,
  duration,
  volume,
  isMuted,
  shuffle,
  repeat,
  playbackRate,
  isLiked,
  isDownloaded = false,
  downloadTask,
  queueOpen,
  showProviderLabels,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onCycleSpeed,
  onToggleLike,
  onDownloadTrack,
  onPauseDownload,
  onToggleQueue,
  onOpenLyrics,
  onOpenEq,
  onOpenFullScreen,
  sleepTimerActive = false,
  sleepTimerLabel = '',
  onOpenSleepTimer,
  autoNext = true,
  onToggleAutoNext,
}) => {
  const effectiveDuration = duration > 0 ? duration : track?.duration || 0;
  const pct = effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;
  const downloadable = canDownloadTrack(track);
  const isDownloading = downloadTask?.status === 'downloading' || downloadTask?.status === 'queued';
  const isPausedDl = downloadTask?.status === 'paused';
  const isFailedDl = downloadTask?.status === 'failed';

  return (
    <footer className="h-[78px] shrink-0 border-t border-slate-900/8 dark:border-white/10 bg-white/70 dark:bg-[#08080e]/78 backdrop-blur-2xl px-4 flex items-center justify-between gap-4 z-30">
      {/* Left: Track Info */}
      <div className="flex items-center gap-3 min-w-0 w-[30%] max-w-[340px]">
        {track ? (
          <>
            <button
              onClick={onOpenFullScreen}
              aria-label="Open full-screen player"
              className="relative group shrink-0 cursor-pointer rounded-xl overflow-hidden"
            >
              <Artwork
                src={track.artwork}
                alt={track.title}
                className="w-12 h-12"
                roundedClass="rounded-xl"
                seed={track.id}
              />
              <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                <Maximize2 className="w-4 h-4" />
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <button
                onClick={onOpenFullScreen}
                className="block w-full text-left text-[13.5px] font-semibold text-slate-900 dark:text-white truncate hover:underline cursor-pointer"
              >
                {track.title}
              </button>
              <p className="text-[12px] text-slate-600 dark:text-slate-400 truncate">
                {track.artist}
              </p>
              {showProviderLabels && (
                <div className="hidden md:flex items-center gap-1.5 text-[10.5px] truncate">
                  <span
                    className={`font-mono font-semibold ${
                      track.playbackType === 'full' || track.playbackType === 'local'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : track.playbackType === 'embed'
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {getPlaybackLabel(track.provider, track.playbackType)}
                  </span>
                  {track.permalink && (
                    <a
                      href={track.permalink}
                      target="_blank"
                      rel="noreferrer"
                      className="text-slate-500 hover:underline shrink-0"
                    >
                      Source
                    </a>
                  )}
                </div>
              )}
            </div>
            <button
              onClick={() => onToggleLike(track)}
              aria-label={isLiked ? 'Remove from liked songs' : 'Add to liked songs'}
              className="hidden sm:flex w-8 h-8 rounded-lg items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-900/6 dark:hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
            </button>
            {downloadable && onDownloadTrack && (
              <button
                onClick={() => {
                  if (isDownloaded) return;
                  if (isDownloading) onPauseDownload?.(track.id);
                  else onDownloadTrack(track);
                }}
                disabled={isDownloaded}
                aria-label={
                  isDownloaded
                    ? `${track.title} ready offline`
                    : isDownloading
                    ? `Pause download ${track.title}`
                    : isPausedDl
                    ? `Resume download ${track.title}`
                    : isFailedDl
                    ? `Retry download ${track.title}`
                    : `Download ${track.title}`
                }
                title={
                  isDownloaded
                    ? 'Downloaded · Ready offline'
                    : isDownloading
                    ? `Downloading ${downloadTask?.progress || 0}% · Click to pause`
                    : isPausedDl
                    ? `Paused (${downloadTask?.progress || 0}%) · Click to resume`
                    : isFailedDl
                    ? downloadTask?.error || 'Download failed · Click to retry'
                    : 'Download authorized track for offline playback'
                }
                className={`flex h-8 px-2 min-w-8 rounded-lg items-center justify-center gap-1 text-[11px] font-semibold shrink-0 cursor-pointer disabled:cursor-default ${
                  isDownloaded
                    ? 'text-emerald-500 bg-emerald-500/12'
                    : isDownloading
                    ? 'text-rose-500 bg-rose-500/12'
                    : isPausedDl || isFailedDl
                    ? 'text-amber-500 bg-amber-500/15'
                    : 'text-slate-700 dark:text-slate-200 bg-slate-900/6 dark:bg-white/10 hover:bg-rose-500 hover:text-white'
                }`}
              >
                {isDownloaded ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : isDownloading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span className="font-mono tabular-nums">
                      {downloadTask && downloadTask.totalBytes > 0 ? `${downloadTask.progress}%` : '...'}
                    </span>
                  </>
                ) : isFailedDl ? (
                  <RotateCcw className="w-3.5 h-3.5" />
                ) : isPausedDl ? (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
              </button>
            )}
          </>
        ) : (
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-slate-900/6 dark:bg-white/6 flex items-center justify-center text-slate-500 dark:text-slate-400">
              <ListMusic className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-slate-700 dark:text-slate-300 truncate">
                Select a track
              </p>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-500 truncate">
                PREMBEATS Audio Engine
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Center: Transport & Seek */}
      <div className="flex flex-col items-center gap-1.5 flex-1 max-w-[560px] min-w-0">
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={onToggleShuffle}
            aria-label="Toggle shuffle"
            className={`hidden sm:flex w-8 h-8 rounded-full items-center justify-center transition-colors cursor-pointer ${
              shuffle
                ? 'text-rose-500 bg-rose-500/12'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Shuffle className="w-4 h-4" />
          </button>
          <button
            onClick={onPrev}
            aria-label="Previous track"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>
          <button
            onClick={onTogglePlay}
            disabled={!track}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-10 h-10 rounded-full flex items-center justify-center text-white shadow-md disabled:opacity-40 transition-transform active:scale-95 cursor-pointer"
            style={{ backgroundColor: 'var(--prem-accent)' }}
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>
          <button
            onClick={onNext}
            aria-label="Next track"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>
          <button
            onClick={onCycleRepeat}
            aria-label="Cycle repeat mode"
            className={`hidden sm:flex w-8 h-8 rounded-full items-center justify-center transition-colors cursor-pointer ${
              repeat !== 'off'
                ? 'text-rose-500 bg-rose-500/12'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {repeat === 'one' ? (
              <Repeat1 className="w-4 h-4" />
            ) : (
              <Repeat className="w-4 h-4" />
            )}
          </button>
          {onToggleAutoNext && (
            <button
              onClick={onToggleAutoNext}
              aria-label={`AutoNext Play: ${autoNext ? 'ON' : 'OFF'}`}
              title={`AutoNext Play: ${autoNext ? 'ON — plays next song automatically' : 'OFF'}`}
              className={`hidden sm:inline-flex h-7 px-2 rounded-full items-center gap-1 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                autoNext
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-900/6 dark:hover:bg-white/10'
              }`}
            >
              <ListEnd className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Auto</span>
            </button>
          )}
        </div>

        <div className="w-full flex items-center gap-2.5">
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 w-9 text-right">
            {formatTime(currentTime)}
          </span>
          <div className="relative flex-1 flex items-center h-4">
            <div className="w-full h-1 rounded-full bg-slate-900/12 dark:bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, backgroundColor: 'var(--prem-accent)' }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={effectiveDuration || 1}
              step={0.5}
              value={Math.min(currentTime, effectiveDuration || 1)}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Seek track position"
              className="prem-slider absolute inset-0 w-full opacity-0 hover:opacity-100 focus:opacity-100"
            />
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 w-9">
            {formatTime(effectiveDuration)}
          </span>
        </div>
      </div>

      {/* Compact Mobile Sleep Timer button */}
      {onOpenSleepTimer && (
        <button
          onClick={onOpenSleepTimer}
          aria-label="Open Sleep Timer"
          title="Sleep Timer"
          className={`md:hidden h-8 px-2 min-w-8 rounded-lg flex items-center justify-center gap-1 shrink-0 cursor-pointer transition-colors ${
            sleepTimerActive
              ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-400/35'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/6 dark:hover:bg-white/10'
          }`}
        >
          <MoonStar className="w-4 h-4" />
          {sleepTimerActive && sleepTimerLabel && (
            <span className="font-mono text-[10px] tabular-nums">{sleepTimerLabel}</span>
          )}
        </button>
      )}

      {/* Right: Utility controls */}
      <div className="hidden md:flex items-center justify-end gap-1.5 w-[30%] max-w-[330px]">
        {onOpenSleepTimer && (
          <button
            onClick={onOpenSleepTimer}
            aria-label="Open Sleep Timer"
            title="PREMBEATS Sleep Timer — Listen, Relax & Sleep (T)"
            className={`h-8 px-2 rounded-lg flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 ${
              sleepTimerActive
                ? 'bg-indigo-500/20 text-indigo-500 dark:text-indigo-200 border border-indigo-400/35'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/6 dark:hover:bg-white/10'
            }`}
          >
            <MoonStar className="w-4 h-4" />
            {sleepTimerActive && sleepTimerLabel && (
              <span className="font-mono text-[10.5px] tabular-nums">{sleepTimerLabel}</span>
            )}
          </button>
        )}
        <button
          onClick={onCycleSpeed}
          title="Playback speed"
          className="px-2 h-7 rounded-lg text-[11.5px] font-mono tabular-nums text-slate-600 dark:text-slate-300 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
        >
          {playbackRate.toFixed(playbackRate % 1 === 0 ? 1 : 2)}x
        </button>
        <button
          onClick={onOpenLyrics}
          aria-label="Open Prem Lyrics"
          title="Prem Lyrics"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
        >
          <Mic2 className="w-4 h-4" />
        </button>
        <button
          onClick={onOpenEq}
          aria-label="Open Prem EQ"
          title="Prem EQ"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
        <button
          onClick={onToggleQueue}
          aria-label="Toggle queue panel"
          title="Queue & Smart Queue"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            queueOpen
              ? 'bg-rose-500/15 text-rose-500'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/6 dark:hover:bg-white/10'
          }`}
        >
          <ListMusic className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 ml-1 w-28">
          <button
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute' : 'Mute'}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            {isMuted || volume === 0 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <div className="relative flex-1 flex items-center h-4">
            <div className="w-full h-1 rounded-full bg-slate-900/12 dark:bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-slate-800 dark:bg-white"
                style={{ width: `${(isMuted ? 0 : volume) * 100}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Volume"
              className="prem-slider absolute inset-0 w-full opacity-0 hover:opacity-100"
            />
          </div>
        </div>
      </div>
    </footer>
  );
};
