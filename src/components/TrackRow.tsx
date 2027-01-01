import React from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Heart,
  ListPlus,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { DownloadTask, Track } from '../types';
import { canDownloadTrack, formatTime, getPlaybackBadgeText, getProviderLabel } from '../utils/format';
import { Artwork } from './Artwork';

interface TrackRowProps {
  track: Track;
  index: number;
  isActive: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  showProviderLabel?: boolean;
  isDownloaded?: boolean;
  downloadTask?: DownloadTask;
  onPlay: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist?: (track: Track) => void;
  onDownloadTrack?: (track: Track) => void;
  onPauseDownload?: (id: string) => void;
  onCancelDownload?: (id: string) => void;
  onRemove?: (track: Track) => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  isActive,
  isPlaying,
  isLiked,
  showProviderLabel = true,
  isDownloaded = false,
  downloadTask,
  onPlay,
  onToggleLike,
  onAddToQueue,
  onAddToPlaylist,
  onDownloadTrack,
  onPauseDownload,
  onCancelDownload,
  onRemove,
}) => {
  const isFull = track.playbackType === 'full' || track.playbackType === 'local';
  const isEmbed = track.playbackType === 'embed';
  const downloadable = canDownloadTrack(track);
  const isDownloading = downloadTask?.status === 'downloading' || downloadTask?.status === 'queued';
  const isPausedDl = downloadTask?.status === 'paused';
  const isFailedDl = downloadTask?.status === 'failed';

  const handleDownloadClick = () => {
    if (isDownloaded) return;
    if (isDownloading) {
      onPauseDownload?.(track.id);
      return;
    }
    onDownloadTrack?.(track);
  };

  return (
    <div
      className={`group grid grid-cols-[28px_minmax(0,1.6fr)_auto_auto] sm:grid-cols-[32px_minmax(0,1.8fr)_minmax(0,0.9fr)_175px_52px_auto] items-center gap-3 px-3 py-2.5 rounded-xl transition-colors duration-150 ${
        isActive
          ? 'bg-slate-900/7 dark:bg-white/9'
          : 'hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.045]'
      }`}
    >
      <button
        onClick={() => onPlay(track)}
        aria-label={isActive && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
        className="w-7 h-7 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer"
      >
        {isActive && isPlaying ? (
          <Pause className="w-3.5 h-3.5 text-rose-500 fill-current" />
        ) : (
          <>
            <span className="text-xs font-mono tabular-nums group-hover:hidden">
              {String(index + 1).padStart(2, '0')}
            </span>
            <Play className="w-3.5 h-3.5 hidden group-hover:block text-slate-900 dark:text-white fill-current ml-0.5" />
          </>
        )}
      </button>

      <button
        onClick={() => onPlay(track)}
        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
      >
        <Artwork
          src={track.artwork}
          alt={track.title}
          className="w-10 h-10"
          roundedClass="rounded-lg"
          seed={track.id}
        />
        <div className="min-w-0">
          <p
            className={`text-[13.5px] font-medium truncate ${
              isActive ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
            }`}
          >
            {track.title}
          </p>
          <p className="text-[12px] text-slate-600 dark:text-slate-400 truncate">
            {track.artist}
            {track.releaseYear ? ` · ${track.releaseYear}` : ''}
          </p>
        </div>
      </button>

      <p className="hidden sm:block text-[12.5px] text-slate-600 dark:text-slate-400 truncate">
        {track.album}
      </p>

      <div className="hidden sm:block min-w-0">
        {showProviderLabel ? (
          <>
            <p
              className={`text-[10.5px] font-mono font-semibold truncate flex items-center gap-1 ${
                isFull
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isEmbed
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {isDownloaded && <WifiOff className="w-3 h-3 shrink-0 text-emerald-500" />}
              <span>
                {isDownloaded ? 'OFFLINE READY' : getPlaybackBadgeText(track.playbackType)} · {getProviderLabel(track.provider)}
              </span>
            </p>
            {track.licenseName && (
              <p className="text-[10.5px] text-slate-500 dark:text-slate-500 truncate">
                {track.licenseName}
              </p>
            )}
          </>
        ) : (
          <p className="text-[12px] text-slate-500 truncate">{track.genre}</p>
        )}
      </div>

      <span className="text-[12px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-right">
        {track.duration > 0 ? formatTime(track.duration) : isEmbed ? 'Embed' : 'Full'}
      </span>

      <div className="flex items-center justify-end gap-1">
        {downloadable && onDownloadTrack && (
          <div className="flex items-center gap-1 mr-0.5">
            <button
              onClick={handleDownloadClick}
              disabled={isDownloaded}
              aria-label={
                isDownloaded
                  ? `${track.title} available offline`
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
                  ? 'Downloaded · Available offline'
                  : isDownloading
                  ? `Downloading ${downloadTask?.progress || 0}% · Click to pause`
                  : isPausedDl
                  ? `Paused (${downloadTask?.progress || 0}%) · Click to resume`
                  : isFailedDl
                  ? downloadTask?.error || 'Failed · Click to retry'
                  : 'Download legally permitted track for offline playback'
              }
              className={`h-8 px-2.5 rounded-lg inline-flex items-center justify-center gap-1.5 text-[11.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default ${
                isDownloaded
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25'
                  : isDownloading
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30'
                  : isPausedDl || isFailedDl
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 hover:bg-amber-500/25'
                  : 'bg-slate-900/8 dark:bg-white/10 text-slate-800 dark:text-white border border-slate-900/10 dark:border-white/12 hover:bg-rose-500 hover:text-white hover:border-rose-500'
              }`}
            >
              {isDownloaded ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">Offline</span>
                </>
              ) : isDownloading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="font-mono tabular-nums">
                    {downloadTask && downloadTask.totalBytes > 0 ? `${downloadTask.progress}%` : '...'}
                  </span>
                  <Pause className="w-3 h-3 shrink-0" />
                </>
              ) : isFailedDl ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">Retry</span>
                </>
              ) : isPausedDl ? (
                <>
                  <Play className="w-3 h-3 fill-current shrink-0" />
                  <span className="hidden md:inline">
                    Resume{downloadTask && downloadTask.progress > 0 ? ` ${downloadTask.progress}%` : ''}
                  </span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">Download</span>
                </>
              )}
            </button>

            {(isDownloading || isPausedDl || isFailedDl) && onCancelDownload && (
              <button
                onClick={() => onCancelDownload(track.id)}
                aria-label={`Cancel download ${track.title}`}
                title="Cancel download"
                className="w-7 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
        <button
          onClick={() => onToggleLike(track)}
          aria-label={isLiked ? 'Unlike song' : 'Like song'}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
        >
          <Heart className={`w-4 h-4 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
        </button>
        <button
          onClick={() => (onAddToPlaylist ? onAddToPlaylist(track) : onAddToQueue(track))}
          aria-label={onAddToPlaylist ? 'Add to playlist' : 'Add to queue'}
          title={onAddToPlaylist ? 'Add to playlist' : 'Add to queue'}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
        >
          <ListPlus className="w-4 h-4" />
        </button>
        {track.permalink && (
          <a
            href={track.permalink}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open source on ${getProviderLabel(track.provider)}`}
            title={`Source & licence on ${getProviderLabel(track.provider)}`}
            className="w-8 h-8 rounded-lg hidden sm:flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-900/6 dark:hover:bg-white/10"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
        {onRemove && (
          <button
            onClick={() => onRemove(track)}
            aria-label="Remove track"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
