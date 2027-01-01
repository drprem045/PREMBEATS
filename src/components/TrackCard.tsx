import React from 'react';
import { CheckCircle2, Download, ExternalLink, Heart, Loader2, Pause, Play, Plus, RotateCcw, WifiOff, X } from 'lucide-react';
import { DownloadTask, Track } from '../types';
import { canDownloadTrack, formatTime, getPlaybackBadgeText, getProviderLabel } from '../utils/format';
import { Artwork } from './Artwork';

interface TrackCardProps {
  track: Track;
  isActive: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  showProviderLabel?: boolean;
  isDownloaded?: boolean;
  downloadTask?: DownloadTask;
  onPlay: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onDownloadTrack?: (track: Track) => void;
  onPauseDownload?: (id: string) => void;
  onCancelDownload?: (id: string) => void;
}

export const TrackCard: React.FC<TrackCardProps> = ({
  track,
  isActive,
  isPlaying,
  isLiked,
  showProviderLabel = true,
  isDownloaded = false,
  downloadTask,
  onPlay,
  onToggleLike,
  onAddToQueue,
  onDownloadTrack,
  onPauseDownload,
  onCancelDownload,
}) => {
  const isFull = track.playbackType === 'full' || track.playbackType === 'local';
  const isEmbed = track.playbackType === 'embed';
  const downloadable = canDownloadTrack(track);
  const isDownloading = downloadTask?.status === 'downloading' || downloadTask?.status === 'queued';
  const isPausedDl = downloadTask?.status === 'paused';
  const isFailedDl = downloadTask?.status === 'failed';

  const handleDownloadClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDownloaded) return;
    if (isDownloading) {
      onPauseDownload?.(track.id);
      return;
    }
    onDownloadTrack?.(track);
  };

  return (
    <div
      className={`group flex flex-col w-[188px] sm:w-[204px] shrink-0 p-2.5 rounded-2xl transition-colors duration-200 ${
        isActive
          ? 'bg-slate-900/8 dark:bg-white/10'
          : 'hover:bg-slate-900/5 dark:hover:bg-white/[0.055]'
      }`}
    >
      <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-xl">
        <Artwork
          src={track.artwork}
          alt={`${track.title} by ${track.artist}`}
          className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
          roundedClass="rounded-xl"
          seed={track.id}
        />
        <div
          className={`absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent transition-opacity duration-200 ${
            isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        />
        <button
          onClick={() => onPlay(track)}
          aria-label={isActive && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          className={`absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full flex items-center justify-center text-white shadow-lg transition-transform duration-200 cursor-pointer ${
            isActive
              ? 'opacity-100 scale-100'
              : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
          }`}
          style={{ backgroundColor: 'var(--prem-accent)' }}
        >
          {isActive && isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>

        <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleLike(track);
            }}
            aria-label={isLiked ? 'Remove from liked songs' : 'Like song'}
            className="w-7 h-7 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/75 cursor-pointer"
          >
            <Heart
              className={`w-3.5 h-3.5 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`}
            />
          </button>
          {!isEmbed && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onAddToQueue(track);
              }}
              aria-label="Add to queue"
              className="w-7 h-7 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/75 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
          {track.permalink && (
            <a
              href={track.permalink}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              aria-label="Open original source"
              title={`Open on ${getProviderLabel(track.provider)}`}
              className="w-7 h-7 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/75"
            >
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {isDownloaded && (
          <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-emerald-500/90 backdrop-blur-md text-white text-[10px] font-semibold inline-flex items-center gap-1 shadow-sm">
            <WifiOff className="w-2.5 h-2.5" />
            Offline
          </div>
        )}
      </div>

      <button
        onClick={() => onPlay(track)}
        className="text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-md"
      >
        <p
          className={`text-[13.5px] font-semibold leading-snug truncate ${
            isActive ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
          }`}
        >
          {track.title}
        </p>
        <p className="text-[12.5px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
          {track.artist}
        </p>
        {showProviderLabel && (
          <p className="text-[10.5px] mt-1 truncate font-mono tabular-nums flex items-center gap-1">
            {isDownloaded ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold inline-flex items-center gap-0.5">
                <WifiOff className="w-2.5 h-2.5" />
                OFFLINE
              </span>
            ) : (
              <span
                className={
                  isFull
                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                    : isEmbed
                    ? 'text-sky-600 dark:text-sky-400 font-semibold'
                    : 'text-amber-600 dark:text-amber-400 font-semibold'
                }
              >
                {getPlaybackBadgeText(track.playbackType)}
              </span>
            )}
            <span className="text-slate-400">·</span>
            <span className="text-slate-500 dark:text-slate-400 truncate">
              {getProviderLabel(track.provider)}
              {track.duration > 0 ? ` · ${formatTime(track.duration)}` : ''}
            </span>
          </p>
        )}
      </button>

      {/* Always-visible Download button row for every legally downloadable track */}
      {downloadable && onDownloadTrack && (
        <div className="mt-2.5 flex items-center gap-1.5">
          <button
            onClick={handleDownloadClick}
            disabled={isDownloaded}
            aria-label={
              isDownloaded
                ? `${track.title} downloaded for offline playback`
                : isDownloading
                ? `Pause download ${track.title} (${downloadTask?.progress || 0}%)`
                : isPausedDl
                ? `Resume download ${track.title}`
                : isFailedDl
                ? `Retry download ${track.title}`
                : `Download ${track.title}`
            }
            title={
              isDownloaded
                ? 'Saved in My Offline Library'
                : isDownloading
                ? `Downloading ${downloadTask?.progress || 0}% · Click to pause`
                : isPausedDl
                ? `Paused (${downloadTask?.progress || 0}%) · Click to resume`
                : isFailedDl
                ? downloadTask?.error || 'Download failed · Click to retry'
                : 'Download authorized full track for offline playback'
            }
            className={`flex-1 h-8 px-2.5 rounded-xl text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:cursor-default ${
              isDownloaded
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25'
                : isDownloading
                ? 'bg-rose-500/18 text-rose-600 dark:text-rose-300 border border-rose-500/35'
                : isPausedDl || isFailedDl
                ? 'bg-amber-500/18 text-amber-700 dark:text-amber-300 border border-amber-500/35 hover:bg-amber-500/25'
                : 'bg-slate-900/8 dark:bg-white/10 text-slate-800 dark:text-white border border-slate-900/10 dark:border-white/12 hover:bg-rose-500 hover:text-white hover:border-rose-500'
            }`}
          >
            {isDownloaded ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Offline Ready</span>
              </>
            ) : isDownloading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                <span className="font-mono tabular-nums">
                  {downloadTask && downloadTask.totalBytes > 0 ? `${downloadTask.progress}%` : 'Starting'}
                </span>
                <Pause className="w-3 h-3 shrink-0 ml-0.5" />
              </>
            ) : isFailedDl ? (
              <>
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Retry</span>
              </>
            ) : isPausedDl ? (
              <>
                <Play className="w-3 h-3 fill-current shrink-0" />
                <span>Resume {downloadTask && downloadTask.progress > 0 ? `${downloadTask.progress}%` : ''}</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Download</span>
              </>
            )}
          </button>

          {(isDownloading || isPausedDl || isFailedDl) && onCancelDownload && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onCancelDownload(track.id);
              }}
              aria-label={`Cancel download ${track.title}`}
              title="Cancel download"
              className="w-8 h-8 rounded-xl bg-slate-900/8 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-rose-500/20 hover:text-rose-500 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
