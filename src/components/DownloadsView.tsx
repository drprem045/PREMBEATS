import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderOpen,
  HardDrive,
  ListPlus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  DownloadedTrack,
  DownloadSettings,
  DownloadTask,
  Track,
} from '../types';
import {
  formatBytes,
  formatSpeed,
  formatTime,
  getProviderLabel,
} from '../utils/format';
import { Artwork } from './Artwork';

interface DownloadsViewProps {
  isElectron: boolean;
  settings: DownloadSettings;
  onUpdateSettings: (patch: Partial<DownloadSettings>) => void;
  tasks: DownloadTask[];
  offlineTracks: DownloadedTrack[];
  offlineArtworkUrls?: Record<string, string>;
  storageStats: {
    tracksBytes: number;
    fileCount: number;
    browserQuota?: number;
    browserUsage?: number;
  };
  currentTrack: Track | null;
  isPlaying: boolean;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onCreateOfflinePlaylist: (name: string, tracks: Track[]) => void;
  onPauseDownload: (id: string) => void;
  onResumeDownload: (id: string) => void;
  onCancelDownload: (id: string) => void;
  onRetryDownload: (id: string) => void;
  onRemoveTask: (id: string) => void;
  onPauseAll: () => void;
  onResumeAll: () => void;
  onClearCompleted: () => void;
  onRemoveDownloaded: (id: string) => void;
  onRedownload: (record: DownloadedTrack) => void;
  onVerifyFiles: () => void;
  onSelectFolder: () => void;
  onOpenFolder: (targetPath?: string) => void;
  onBrowseDownloadable?: () => void;
}

type DownloadsTab = 'library' | 'manager' | 'storage';

function formatShortDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  isElectron,
  settings,
  onUpdateSettings,
  tasks,
  offlineTracks,
  offlineArtworkUrls = {},
  storageStats,
  currentTrack,
  isPlaying,
  onPlayTrack,
  onAddToQueue,
  onAddToPlaylist,
  onCreateOfflinePlaylist,
  onPauseDownload,
  onResumeDownload,
  onCancelDownload,
  onRetryDownload,
  onRemoveTask,
  onPauseAll,
  onResumeAll,
  onClearCompleted,
  onRemoveDownloaded,
  onRedownload,
  onVerifyFiles,
  onSelectFolder,
  onOpenFolder,
  onBrowseDownloadable,
}) => {
  const [tab, setTab] = useState<DownloadsTab>('library');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'title' | 'artist' | 'size' | 'duration'>('date');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'audius' | 'archive' | 'jamendo' | 'missing'>('all');
  const [showOfflinePlForm, setShowOfflinePlForm] = useState(false);
  const [offlinePlName, setOfflinePlName] = useState('Offline Favorites');

  const activeTasks = useMemo(
    () => tasks.filter((t) => t.status === 'downloading'),
    [tasks]
  );
  const queuedTasks = useMemo(
    () => tasks.filter((t) => t.status === 'queued'),
    [tasks]
  );
  const pausedOrFailedTasks = useMemo(
    () => tasks.filter((t) => t.status === 'paused' || t.status === 'failed'),
    [tasks]
  );
  const completedTasks = useMemo(
    () => tasks.filter((t) => t.status === 'completed' || t.status === 'cancelled'),
    [tasks]
  );

  const playableOfflineList = useMemo(
    () => offlineTracks.filter((r) => !r.fileMissing).map((r) => r.track),
    [offlineTracks]
  );

  const filteredDownloads = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = offlineTracks.filter((rec) => {
      if (sourceFilter === 'missing' && !rec.fileMissing) return false;
      if (
        sourceFilter !== 'all' &&
        sourceFilter !== 'missing' &&
        rec.track.provider !== sourceFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        rec.track.title.toLowerCase().includes(q) ||
        rec.track.artist.toLowerCase().includes(q) ||
        rec.track.album.toLowerCase().includes(q) ||
        getProviderLabel(rec.track.provider).toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortBy === 'title') return a.track.title.localeCompare(b.track.title);
      if (sortBy === 'artist') return a.track.artist.localeCompare(b.track.artist);
      if (sortBy === 'size') return (b.fileSize || 0) - (a.fileSize || 0);
      if (sortBy === 'duration') return (b.track.duration || 0) - (a.track.duration || 0);
      return b.downloadedAt - a.downloadedAt;
    });
    return list;
  }, [offlineTracks, query, sortBy, sourceFilter]);

  const missingCount = useMemo(
    () => offlineTracks.filter((r) => r.fileMissing).length,
    [offlineTracks]
  );

  const quotaPct = useMemo(() => {
    if (!storageStats.browserQuota || storageStats.browserQuota <= 0) return 0;
    return Math.min(100, Math.max(2, Math.round((storageStats.tracksBytes / storageStats.browserQuota) * 100)));
  }, [storageStats.browserQuota, storageStats.tracksBytes]);

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-6 max-w-[1380px] mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-rose-500 mb-1">
            PREM DOWNLOAD MANAGER · APP-ONLY OFFLINE LIBRARY
          </p>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
            My Downloads
          </h1>
          <p className="text-[13.5px] text-slate-600 dark:text-slate-400 mt-1">
            Play legally downloaded tracks completely offline inside PREMBEATS · {storageStats.fileCount} ready ·{' '}
            <span className="font-mono tabular-nums">{formatBytes(storageStats.tracksBytes)}</span> stored
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {playableOfflineList.length > 0 && (
            <button
              onClick={() => onPlayTrack(playableOfflineList[0], playableOfflineList)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: 'var(--prem-accent)' }}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Play All Offline
            </button>
          )}
          <button
            onClick={onVerifyFiles}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-medium bg-slate-900/6 dark:bg-white/8 text-slate-800 dark:text-slate-100 hover:bg-slate-900/12 dark:hover:bg-white/14 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Verify Files
          </button>
        </div>
      </div>

      {/* Honest Licensing Notice */}
      <div className="prem-glass-subtle rounded-2xl px-4 py-3 flex items-start gap-3 text-[12.5px] text-slate-600 dark:text-slate-300">
        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-slate-900 dark:text-white">Licensed Offline Access Only:</strong>{' '}
          Downloads are enabled exclusively for tracks authorized by their source (downloadable Audius releases, Creative Commons / Public Domain Internet Archive audio, and permitted Jamendo tracks). YouTube videos, Spotify embeds, and 30-second iTunes previews never show a download button.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-900/[0.05] dark:bg-white/[0.06] overflow-x-auto">
          <button
            onClick={() => setTab('library')}
            className={`px-4 py-1.5 rounded-xl text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'library'
                ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            My Downloads ({offlineTracks.length})
          </button>
          <button
            onClick={() => setTab('manager')}
            className={`px-4 py-1.5 rounded-xl text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
              tab === 'manager'
                ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>Download Queue</span>
            {(activeTasks.length + queuedTasks.length + pausedOrFailedTasks.length) > 0 && (
              <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded-md bg-rose-500/20 text-rose-500 tabular-nums">
                {activeTasks.length + queuedTasks.length + pausedOrFailedTasks.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setTab('storage')}
            className={`px-4 py-1.5 rounded-xl text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'storage'
                ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Storage Settings
          </button>
        </div>

        {tab === 'library' && playableOfflineList.length > 0 && (
          <button
            onClick={() => setShowOfflinePlForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12.5px] font-medium prem-glass-subtle text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/12 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Offline Playlist
          </button>
        )}
      </div>

      {/* Inline Create Offline Playlist */}
      {tab === 'library' && showOfflinePlForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!offlinePlName.trim() || playableOfflineList.length === 0) return;
            onCreateOfflinePlaylist(offlinePlName.trim(), playableOfflineList);
            setShowOfflinePlForm(false);
          }}
          className="prem-glass rounded-2xl p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
        >
          <input
            type="text"
            value={offlinePlName}
            onChange={(e) => setOfflinePlName(e.target.value)}
            placeholder="Offline playlist name"
            className="flex-1 h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
          />
          <span className="text-[12px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Includes {playableOfflineList.length} ready offline track{playableOfflineList.length !== 1 ? 's' : ''}
          </span>
          <button
            type="submit"
            className="h-10 px-5 rounded-xl text-[13px] font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--prem-accent)' }}
          >
            Save Playlist
          </button>
        </form>
      )}

      {/* TAB 1: MY DOWNLOADS LIBRARY */}
      {tab === 'library' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: `All (${offlineTracks.length})` },
                { id: 'audius', label: 'Audius' },
                { id: 'archive', label: 'Internet Archive' },
                { id: 'jamendo', label: 'Jamendo' },
                ...(missingCount > 0 ? [{ id: 'missing', label: `Missing (${missingCount})` }] : []),
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setSourceFilter(f.id as typeof sourceFilter)}
                  className={`px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer transition-colors ${
                    sourceFilter === f.id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/12'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search downloads..."
                  className="h-9 pl-8 pr-3 w-48 rounded-xl bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-900/8 dark:border-white/8 text-[12.5px] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label="Sort downloads"
                className="h-9 px-3 rounded-xl bg-slate-900/[0.045] dark:bg-[#13131d] border border-slate-900/8 dark:border-white/10 text-[12.5px] text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="date">Sort: Download Date</option>
                <option value="title">Sort: Title</option>
                <option value="artist">Sort: Artist</option>
                <option value="size">Sort: File Size</option>
                <option value="duration">Sort: Duration</option>
              </select>
            </div>
          </div>

          {filteredDownloads.length > 0 ? (
            <div className="divide-y divide-slate-900/6 dark:divide-white/[0.06] prem-glass-subtle rounded-3xl px-3 sm:px-4 py-2">
              {filteredDownloads.map((rec, idx) => {
                const isActive = currentTrack?.id === rec.id;
                return (
                  <div
                    key={rec.id}
                    className={`group grid grid-cols-[28px_minmax(0,1.6fr)_auto] md:grid-cols-[32px_minmax(0,1.8fr)_120px_96px_110px_auto] items-center gap-3 px-2 py-3 rounded-xl transition-colors ${
                      isActive
                        ? 'bg-slate-900/6 dark:bg-white/8'
                        : 'hover:bg-slate-900/[0.035] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <button
                      onClick={() =>
                        rec.fileMissing
                          ? onRedownload(rec)
                          : onPlayTrack(rec.track, playableOfflineList)
                      }
                      aria-label={rec.fileMissing ? `Re-download ${rec.track.title}` : `Play ${rec.track.title} offline`}
                      className="w-7 h-7 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer"
                    >
                      {rec.fileMissing ? (
                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                      ) : isActive && isPlaying ? (
                        <Pause className="w-3.5 h-3.5 text-rose-500 fill-current" />
                      ) : (
                        <>
                          <span className="text-xs font-mono tabular-nums group-hover:hidden">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <Play className="w-3.5 h-3.5 hidden group-hover:block text-slate-900 dark:text-white fill-current ml-0.5" />
                        </>
                      )}
                    </button>

                    <button
                      onClick={() =>
                        rec.fileMissing
                          ? onRedownload(rec)
                          : onPlayTrack(rec.track, playableOfflineList)
                      }
                      className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                    >
                      <Artwork
                        src={offlineArtworkUrls[rec.id] || rec.track.artwork}
                        alt={rec.track.title}
                        className="w-11 h-11"
                        roundedClass="rounded-lg"
                        seed={rec.id}
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-[13.5px] font-semibold truncate ${
                            isActive ? 'text-rose-500' : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {rec.track.title}
                        </p>
                        <p className="text-[12px] text-slate-600 dark:text-slate-400 truncate">
                          {rec.track.artist} · {getProviderLabel(rec.track.provider)}
                        </p>
                        <p
                          className={`text-[10.5px] font-mono mt-0.5 flex items-center gap-1 ${
                            rec.fileMissing
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {rec.fileMissing ? (
                            <>
                              <AlertTriangle className="w-3 h-3" />
                              FILE MISSING — RE-DOWNLOAD
                            </>
                          ) : (
                            <>
                              <WifiOff className="w-3 h-3" />
                              OFFLINE READY · {rec.ext.toUpperCase()}
                            </>
                          )}
                        </p>
                      </div>
                    </button>

                    <span className="hidden md:block text-[12px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatShortDate(rec.downloadedAt)}
                    </span>

                    <span className="hidden md:block text-[12px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {formatBytes(rec.fileSize)}
                    </span>

                    <span className="hidden md:block text-[12px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {rec.track.duration > 0 ? formatTime(rec.track.duration) : 'Full'}
                    </span>

                    <div className="flex items-center justify-end gap-0.5">
                      {rec.fileMissing ? (
                        <button
                          onClick={() => onRedownload(rec)}
                          title="Re-download track"
                          className="px-2.5 py-1 rounded-lg text-[11.5px] font-medium bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 cursor-pointer"
                        >
                          Re-download
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => onAddToPlaylist(rec.track)}
                            title="Add to playlist"
                            aria-label="Add to playlist"
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <ListPlus className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onAddToQueue(rec.track)}
                            title="Add to queue"
                            aria-label="Add to queue"
                            className="w-8 h-8 rounded-lg hidden sm:flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                          {isElectron && rec.localPath && (
                            <button
                              onClick={() => onOpenFolder(rec.localPath)}
                              title="Show in folder"
                              aria-label="Show in folder"
                              className="w-8 h-8 rounded-lg hidden sm:flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <FolderOpen className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                      <button
                        onClick={() => onRemoveDownloaded(rec.id)}
                        title="Remove offline file"
                        aria-label={`Remove ${rec.track.title}`}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="prem-glass-subtle rounded-3xl p-12 text-center space-y-3">
              <Download className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="font-display text-lg font-medium text-slate-900 dark:text-white">
                {offlineTracks.length === 0 ? 'No offline songs downloaded yet' : 'No matching downloads'}
              </p>
              <p className="text-[13px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {offlineTracks.length === 0
                  ? 'Click the Download button on any legally downloadable track from Internet Archive, Audius, or Jamendo to save it for genuine offline playback.'
                  : 'Try clearing your search or changing the source filter.'}
              </p>
              {offlineTracks.length === 0 && onBrowseDownloadable && (
                <button
                  onClick={onBrowseDownloadable}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13px] font-semibold text-white cursor-pointer mt-1"
                  style={{ backgroundColor: 'var(--prem-accent)' }}
                >
                  <Search className="w-4 h-4" />
                  Find Downloadable Music
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DOWNLOAD MANAGER */}
      {tab === 'manager' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 prem-glass-subtle rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-4 text-[12.5px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
              <span>Active: <strong className="text-rose-500">{activeTasks.length}</strong></span>
              <span>Queued: <strong>{queuedTasks.length}</strong></span>
              <span>Paused/Failed: <strong className="text-amber-500">{pausedOrFailedTasks.length}</strong></span>
              <span>Completed: <strong className="text-emerald-500">{completedTasks.length}</strong></span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onPauseAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12.5px] font-medium bg-slate-900/6 dark:bg-white/10 text-slate-800 dark:text-slate-100 hover:bg-slate-900/12 dark:hover:bg-white/16 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                Pause All
              </button>
              <button
                onClick={onResumeAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12.5px] font-medium text-white cursor-pointer"
                style={{ backgroundColor: 'var(--prem-accent)' }}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Resume All
              </button>
              <button
                onClick={onClearCompleted}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12.5px] font-medium bg-slate-900/6 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Completed
              </button>
            </div>
          </div>

          {tasks.length === 0 ? (
            <div className="prem-glass-subtle rounded-3xl p-12 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500/70 mx-auto" />
              <p className="font-display text-lg font-medium text-slate-900 dark:text-white">
                Download queue is empty
              </p>
              <p className="text-[13px] text-slate-500 dark:text-slate-400">
                Authorized tracks you download will show live progress, speed, pause/resume controls, and completion status here.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Active Downloads */}
              {activeTasks.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Active Downloads ({activeTasks.length})
                  </h2>
                  <div className="space-y-2">
                    {activeTasks.map((t) => (
                      <TaskRow
                        key={t.id}
                        task={t}
                        onPause={onPauseDownload}
                        onResume={onResumeDownload}
                        onCancel={onCancelDownload}
                        onRetry={onRetryDownload}
                        onRemove={onRemoveTask}
                        onPlay={() => onPlayTrack(t.track, playableOfflineList)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Download Queue */}
              {queuedTasks.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Download Queue ({queuedTasks.length})
                  </h2>
                  <div className="space-y-2">
                    {queuedTasks.map((t) => (
                      <TaskRow
                        key={t.id}
                        task={t}
                        onPause={onPauseDownload}
                        onResume={onResumeDownload}
                        onCancel={onCancelDownload}
                        onRetry={onRetryDownload}
                        onRemove={onRemoveTask}
                        onPlay={() => onPlayTrack(t.track, playableOfflineList)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Failed / Paused Downloads */}
              {pausedOrFailedTasks.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Paused & Failed Downloads ({pausedOrFailedTasks.length})
                  </h2>
                  <div className="space-y-2">
                    {pausedOrFailedTasks.map((t) => (
                      <TaskRow
                        key={t.id}
                        task={t}
                        onPause={onPauseDownload}
                        onResume={onResumeDownload}
                        onCancel={onCancelDownload}
                        onRetry={onRetryDownload}
                        onRemove={onRemoveTask}
                        onPlay={() => onPlayTrack(t.track, playableOfflineList)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Completed Downloads */}
              {completedTasks.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Completed & History ({completedTasks.length})
                  </h2>
                  <div className="space-y-2">
                    {completedTasks.map((t) => (
                      <TaskRow
                        key={t.id}
                        task={t}
                        onPause={onPauseDownload}
                        onResume={onResumeDownload}
                        onCancel={onCancelDownload}
                        onRetry={onRetryDownload}
                        onRemove={onRemoveTask}
                        onPlay={() => onPlayTrack(t.track, playableOfflineList)}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STORAGE SETTINGS */}
      {tab === 'storage' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="prem-glass-subtle rounded-3xl p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
                <HardDrive className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Storage Usage
                </h2>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                  {isElectron
                    ? 'Local Windows disk folder'
                    : 'Persistent browser offline database (IndexedDB)'}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-slate-600 dark:text-slate-400">Downloaded music</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatBytes(storageStats.tracksBytes)}
                </span>
              </div>
              {storageStats.browserQuota ? (
                <>
                  <div className="h-2.5 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${quotaPct}%`,
                        backgroundColor: 'var(--prem-accent)',
                      }}
                    />
                  </div>
                  <p className="text-[11.5px] font-mono tabular-nums text-slate-500">
                    {storageStats.fileCount} offline files · Browser quota {formatBytes(storageStats.browserQuota)}
                  </p>
                </>
              ) : (
                <p className="text-[11.5px] font-mono tabular-nums text-slate-500">
                  {storageStats.fileCount} offline files saved cleanly on disk
                </p>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-900/8 dark:border-white/8">
              <p className="text-[12px] font-medium text-slate-700 dark:text-slate-300">
                Download Location
              </p>
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] font-mono text-[12px] text-slate-700 dark:text-slate-200 break-all">
                {settings.folderPath}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={onSelectFolder}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--prem-accent)' }}
                >
                  Change Folder
                </button>
                <button
                  onClick={() => onOpenFolder()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[12.5px] font-medium bg-slate-900/6 dark:bg-white/10 text-slate-800 dark:text-slate-100 hover:bg-slate-900/12 dark:hover:bg-white/16 cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" />
                  Open Containing Folder
                </button>
              </div>
              {!isElectron && (
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                  Web preview keeps real audio files inside your browser&apos;s persistent IndexedDB so offline playback works immediately. In the Windows Desktop build, files save directly into <span className="font-mono">Documents/PREMBEATS/Music/</span>.
                </p>
              )}
            </div>
          </div>

          <div className="prem-glass-subtle rounded-3xl p-6 space-y-5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Organization & Queue Preferences
            </h2>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-[13.5px] font-medium text-slate-900 dark:text-white">
                  Organize by Artist & Album
                </p>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                  Saves as <span className="font-mono">Artist/Album/Song Title.ext</span> with sanitized filenames
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.organizeByArtistAlbum}
                onChange={(e) => onUpdateSettings({ organizeByArtistAlbum: e.target.checked })}
                className="w-4 h-4 accent-rose-500 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer pt-3 border-t border-slate-900/8 dark:border-white/8">
              <div>
                <p className="text-[13.5px] font-medium text-slate-900 dark:text-white">
                  Save Permitted Album Artwork
                </p>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                  Caches cover images locally alongside audio for offline display
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.downloadArtwork}
                onChange={(e) => onUpdateSettings({ downloadArtwork: e.target.checked })}
                className="w-4 h-4 accent-rose-500 cursor-pointer"
              />
            </label>

            <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-900/8 dark:border-white/8">
              <div>
                <p className="text-[13.5px] font-medium text-slate-900 dark:text-white">
                  Simultaneous Downloads
                </p>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                  Lower values keep playback smoother on slower connections
                </p>
              </div>
              <select
                value={settings.maxConcurrent}
                onChange={(e) => onUpdateSettings({ maxConcurrent: Number(e.target.value) })}
                className="h-9 px-3 rounded-xl bg-slate-900/5 dark:bg-[#13131d] border border-slate-900/10 dark:border-white/10 text-[12.5px] font-mono"
              >
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
              </select>
            </div>

            <div className="pt-3 border-t border-slate-900/8 dark:border-white/8">
              <button
                onClick={onVerifyFiles}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[12.5px] font-medium bg-slate-900/6 dark:bg-white/10 text-slate-800 dark:text-slate-100 hover:bg-slate-900/12 dark:hover:bg-white/16 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Check for Missing Files
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface TaskRowProps {
  task: DownloadTask;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onRemove: (id: string) => void;
  onPlay: () => void;
}

const TaskRow: React.FC<TaskRowProps> = ({
  task,
  onPause,
  onResume,
  onCancel,
  onRetry,
  onRemove,
  onPlay,
}) => {
  const isDownloading = task.status === 'downloading';
  const isQueued = task.status === 'queued';
  const isPaused = task.status === 'paused';
  const isFailed = task.status === 'failed';
  const isCompleted = task.status === 'completed';

  return (
    <div className="prem-glass-subtle rounded-2xl p-4 space-y-2.5">
      <div className="flex items-center gap-3.5">
        <Artwork
          src={task.track.artwork}
          alt={task.track.title}
          className="w-12 h-12 shrink-0"
          roundedClass="rounded-xl"
          seed={task.id}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
              {task.track.title}
            </p>
            <span
              className={`text-[10.5px] font-mono uppercase tracking-wider shrink-0 font-semibold ${
                isCompleted
                  ? 'text-emerald-500'
                  : isDownloading
                  ? 'text-rose-500'
                  : isFailed
                  ? 'text-rose-500'
                  : isPaused
                  ? 'text-amber-500'
                  : 'text-slate-500'
              }`}
            >
              {task.status}
              {isDownloading && task.totalBytes > 0 ? ` · ${task.progress}%` : ''}
            </span>
          </div>
          <p className="text-[12px] text-slate-600 dark:text-slate-400 truncate">
            {task.track.artist} · {getProviderLabel(task.track.provider)}
            {task.totalBytes > 0
              ? ` · ${formatBytes(task.downloadedBytes)} / ${formatBytes(task.totalBytes)}`
              : task.downloadedBytes > 0
              ? ` · ${formatBytes(task.downloadedBytes)}`
              : ''}
            {isDownloading && task.speedBps > 0 ? ` · ${formatSpeed(task.speedBps)}` : ''}
          </p>
          {task.error && (
            <p className="text-[11.5px] text-amber-600 dark:text-amber-400 mt-0.5 line-clamp-2">
              {task.error}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isDownloading && (
            <>
              <button
                onClick={() => onPause(task.id)}
                title="Pause download"
                aria-label="Pause download"
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-slate-900/6 dark:bg-white/10 text-slate-700 dark:text-white hover:bg-slate-900/12 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onCancel(task.id)}
                title="Cancel download"
                aria-label="Cancel download"
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-rose-500/12 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          )}
          {isQueued && (
            <>
              <button
                onClick={() => onPause(task.id)}
                title="Pause queued download"
                aria-label="Pause queued download"
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-slate-900/6 dark:bg-white/10 text-slate-700 dark:text-white cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onCancel(task.id)}
                title="Cancel"
                aria-label="Cancel"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          )}
          {isPaused && (
            <>
              <button
                onClick={() => onResume(task.id)}
                title="Resume download"
                aria-label="Resume download"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white cursor-pointer"
                style={{ backgroundColor: 'var(--prem-accent)' }}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
              </button>
              <button
                onClick={() => onCancel(task.id)}
                title="Cancel download"
                aria-label="Cancel download"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          )}
          {isFailed && (
            <button
              onClick={() => onRetry(task.id)}
              title="Retry download"
              aria-label="Retry download"
              className="w-8 h-8 rounded-lg flex items-center justify-center bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          {isCompleted && (
            <button
              onClick={onPlay}
              title="Play offline"
              aria-label="Play offline"
              className="w-8 h-8 rounded-lg flex items-center justify-center bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
            </button>
          )}
          {!isDownloading && !isQueued && (
            <button
              onClick={() => onRemove(task.id)}
              title="Remove entry"
              aria-label="Remove entry"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {(isDownloading || isPaused || isQueued || isCompleted) && (
        <div className="h-1.5 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-200 ${
              isCompleted ? 'bg-emerald-500' : isPaused ? 'bg-amber-500' : ''
            }`}
            style={{
              width: `${isCompleted ? 100 : Math.max(isDownloading && task.totalBytes === 0 ? 15 : task.progress, isDownloading ? 4 : 0)}%`,
              backgroundColor:
                isDownloading || isQueued ? 'var(--prem-accent)' : undefined,
            }}
          />
        </div>
      )}
    </div>
  );
};
