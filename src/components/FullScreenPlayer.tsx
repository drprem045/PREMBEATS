import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  Heart,
  Loader2,
  MoonStar,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { AudioPalette, DownloadTask, LyricLine, RepeatMode, Track, VisualizerStyle } from '../types';
import { canDownloadTrack, formatTime, getPlaybackLabel } from '../utils/format';
import { Artwork } from './Artwork';
import { VisualizerCanvas } from './VisualizerCanvas';

interface FullScreenPlayerProps {
  open: boolean;
  track: Track | null;
  palette: AudioPalette;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeat: RepeatMode;
  isLiked: boolean;
  isDownloaded?: boolean;
  downloadTask?: DownloadTask;
  syncedLyrics: LyricLine[];
  plainLyrics: string | null;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: (track: Track) => void;
  onDownloadTrack?: (track: Track) => void;
  onPauseDownload?: (id: string) => void;
  onCancelDownload?: (id: string) => void;
  sleepTimerActive?: boolean;
  sleepTimerLabel?: string;
  onOpenSleepTimer?: () => void;
}

export const FullScreenPlayer: React.FC<FullScreenPlayerProps> = ({
  open,
  track,
  palette,
  isPlaying,
  currentTime,
  duration,
  shuffle,
  repeat,
  isLiked,
  isDownloaded = false,
  downloadTask,
  syncedLyrics,
  plainLyrics,
  analyserRef,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onDownloadTrack,
  onPauseDownload,
  onCancelDownload,
  sleepTimerActive = false,
  sleepTimerLabel = '',
  onOpenSleepTimer,
}) => {
  const [rightTab, setRightTab] = useState<'lyrics' | 'visuals'>('lyrics');
  const [vizStyle, setVizStyle] = useState<VisualizerStyle>('radial');

  if (!open || !track) return null;

  const effectiveDuration = duration > 0 ? duration : track.duration || 0;
  const pct = effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;
  const downloadable = canDownloadTrack(track);
  const isDownloading = downloadTask?.status === 'downloading' || downloadTask?.status === 'queued';
  const isPausedDl = downloadTask?.status === 'paused';
  const isFailedDl = downloadTask?.status === 'failed';

  let activeLyricIdx = -1;
  for (let i = 0; i < syncedLyrics.length; i++) {
    if (currentTime >= syncedLyrics[i].time) activeLyricIdx = i;
    else break;
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#06060b] text-white overflow-hidden">
      {/* Dynamic Artwork Ambient Background */}
      <div
        className="absolute inset-0 opacity-60 transition-all duration-1000"
        style={{
          background: `radial-gradient(circle at 24% 30%, ${palette.primary}88 0%, transparent 52%), radial-gradient(circle at 78% 68%, ${palette.secondary}77 0%, transparent 55%), radial-gradient(circle at 50% 90%, ${palette.tertiary}66 0%, transparent 50%)`,
        }}
      />
      <div className="absolute inset-0 backdrop-blur-3xl bg-black/35" />

      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between px-6 py-4">
        <button
          onClick={onClose}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/16 text-[13px] font-medium cursor-pointer"
        >
          <ChevronDown className="w-4 h-4" />
          Return
        </button>

        <div className="flex items-center gap-1 p-1 rounded-full bg-white/10">
          <button
            onClick={() => setRightTab('lyrics')}
            className={`px-3.5 py-1 rounded-full text-[12.5px] font-medium cursor-pointer ${
              rightTab === 'lyrics' ? 'bg-white text-slate-900' : 'text-white/75'
            }`}
          >
            Lyrics
          </button>
          <button
            onClick={() => setRightTab('visuals')}
            className={`px-3.5 py-1 rounded-full text-[12.5px] font-medium cursor-pointer ${
              rightTab === 'visuals' ? 'bg-white text-slate-900' : 'text-white/75'
            }`}
          >
            Visuals
          </button>
        </div>

        {onOpenSleepTimer ? (
          <button
            onClick={onOpenSleepTimer}
            title="PREMBEATS Sleep Timer"
            aria-label="Open Sleep Timer"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium cursor-pointer transition-colors ${
              sleepTimerActive
                ? 'bg-indigo-500/35 text-indigo-100 border border-indigo-300/40'
                : 'bg-white/10 hover:bg-white/16 text-white/85'
            }`}
          >
            <MoonStar className="w-3.5 h-3.5" />
            <span>{sleepTimerActive && sleepTimerLabel ? sleepTimerLabel : 'Sleep'}</span>
          </button>
        ) : (
          <div className="w-10" />
        )}
      </div>

      {/* Main Split */}
      <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-2 gap-8 px-6 sm:px-14 pb-10 pt-2 items-center overflow-y-auto">
        {/* Left: Artwork + Transport */}
        <div className="flex flex-col items-center max-w-md mx-auto w-full space-y-6">
          <div className="relative w-64 h-64 sm:w-80 sm:h-80">
            <div
              className={`w-full h-full rounded-3xl overflow-hidden shadow-2xl shadow-black/60 border border-white/15 transition-transform duration-500 ${
                isPlaying ? 'scale-100' : 'scale-[0.94] opacity-90'
              }`}
            >
              <Artwork
                src={track.artwork}
                alt={track.title}
                className="w-full h-full"
                roundedClass="rounded-3xl"
                seed={track.id}
              />
            </div>
          </div>

          <div className="w-full flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight truncate">
                {track.title}
              </h1>
              <p className="text-[15px] text-white/75 truncate mt-0.5">{track.artist}</p>
              <p className="text-[12px] text-white/50 mt-1">
                {getPlaybackLabel(track.provider, track.playbackType)}
              </p>
            </div>
            <button
              onClick={() => onToggleLike(track)}
              aria-label="Toggle like"
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Heart className={`w-5 h-5 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
            </button>
          </div>

          {/* Download Action Row on Now Playing */}
          {downloadable && onDownloadTrack ? (
            <div className="w-full flex items-center gap-2">
              <button
                onClick={() => {
                  if (isDownloaded) return;
                  if (isDownloading) onPauseDownload?.(track.id);
                  else onDownloadTrack(track);
                }}
                disabled={isDownloaded}
                className={`flex-1 h-10 px-4 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-default ${
                  isDownloaded
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                    : isDownloading
                    ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                    : isPausedDl || isFailedDl
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40 hover:bg-amber-500/35'
                    : 'bg-white/14 hover:bg-rose-500 text-white border border-white/20'
                }`}
              >
                {isDownloaded ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Available Offline
                  </>
                ) : isDownloading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="font-mono tabular-nums">
                      Downloading {downloadTask && downloadTask.totalBytes > 0 ? `${downloadTask.progress}%` : '...'}
                    </span>
                    <Pause className="w-3.5 h-3.5 ml-1" />
                  </>
                ) : isFailedDl ? (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    Retry Download
                  </>
                ) : isPausedDl ? (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    Resume Download{downloadTask && downloadTask.progress > 0 ? ` (${downloadTask.progress}%)` : ''}
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    Download for Offline
                  </>
                )}
              </button>
              {(isDownloading || isPausedDl || isFailedDl) && onCancelDownload && (
                <button
                  onClick={() => onCancelDownload(track.id)}
                  aria-label="Cancel download"
                  title="Cancel download"
                  className="w-10 h-10 rounded-xl bg-white/10 hover:bg-rose-500/30 text-white/80 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            track.provider !== 'local' && (
              <p className="w-full text-[11.5px] text-white/50">
                Online stream only — this source does not authorize offline downloads.
              </p>
            )
          )}

          {/* Seek */}
          <div className="w-full space-y-1.5">
            <div className="relative flex items-center h-4">
              <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full rounded-full bg-white"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={effectiveDuration || 1}
                step={0.5}
                value={Math.min(currentTime, effectiveDuration || 1)}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Seek full screen player"
                className="prem-slider absolute inset-0 w-full opacity-0 hover:opacity-100"
              />
            </div>
            <div className="flex justify-between text-[11.5px] font-mono tabular-nums text-white/60">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(effectiveDuration)}</span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-center gap-5">
            <button
              onClick={onToggleShuffle}
              className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer ${
                shuffle ? 'text-rose-400 bg-white/12' : 'text-white/70 hover:text-white'
              }`}
            >
              <Shuffle className="w-5 h-5" />
            </button>
            <button
              onClick={onPrev}
              className="w-12 h-12 rounded-full flex items-center justify-center text-white hover:bg-white/12 cursor-pointer"
            >
              <SkipBack className="w-6 h-6 fill-current" />
            </button>
            <button
              onClick={onTogglePlay}
              className="w-16 h-16 rounded-full bg-white text-slate-950 flex items-center justify-center shadow-xl hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-7 h-7 fill-current" />
              ) : (
                <Play className="w-7 h-7 fill-current ml-1" />
              )}
            </button>
            <button
              onClick={onNext}
              className="w-12 h-12 rounded-full flex items-center justify-center text-white hover:bg-white/12 cursor-pointer"
            >
              <SkipForward className="w-6 h-6 fill-current" />
            </button>
            <button
              onClick={onCycleRepeat}
              className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer ${
                repeat !== 'off' ? 'text-rose-400 bg-white/12' : 'text-white/70 hover:text-white'
              }`}
            >
              {repeat === 'one' ? (
                <Repeat1 className="w-5 h-5" />
              ) : (
                <Repeat className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* Right: Lyrics or Visuals */}
        <div className="h-[420px] lg:h-[520px] flex flex-col justify-center">
          {rightTab === 'lyrics' ? (
            <div className="h-full overflow-y-auto prem-scroll pr-2 space-y-4">
              {syncedLyrics.length > 0 ? (
                syncedLyrics.map((line, i) => (
                  <button
                    key={`${line.time}_${i}`}
                    onClick={() => onSeek(line.time)}
                    className={`block w-full text-left font-display text-2xl sm:text-[26px] leading-snug transition-all duration-200 cursor-pointer ${
                      i === activeLyricIdx
                        ? 'text-white font-semibold scale-[1.01] origin-left'
                        : 'text-white/35 hover:text-white/70'
                    }`}
                  >
                    {line.text}
                  </button>
                ))
              ) : plainLyrics ? (
                <p className="whitespace-pre-line font-display text-xl leading-relaxed text-white/80">
                  {plainLyrics}
                </p>
              ) : (
                <div className="text-center text-white/55 space-y-2 py-20">
                  <p className="font-display text-xl text-white/80">No lyrics found yet</p>
                  <p className="text-[13.5px]">
                    Synchronized lyrics are retrieved from LRCLIB when available for the current song.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <VisualizerCanvas
                analyserRef={analyserRef}
                isPlaying={isPlaying}
                styleMode={vizStyle}
                accentColor={palette.primary}
                secondaryColor={palette.secondary}
                tertiaryColor={palette.tertiary}
                className="w-full h-[360px]"
              />
              <div className="flex items-center gap-2">
                {(['bars', 'wave', 'radial', 'aurora'] as VisualizerStyle[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setVizStyle(m)}
                    className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium capitalize cursor-pointer ${
                      vizStyle === m
                        ? 'bg-white text-slate-900'
                        : 'bg-white/10 text-white/75 hover:bg-white/16'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
