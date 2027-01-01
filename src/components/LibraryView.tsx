import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  FolderOpen,
  Heart,
  ListMusic,
  Music2,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ArtistProfile, DownloadTask, Track, UserPlaylist } from '../types';
import { cleanFileTitle, formatNumberCompact } from '../utils/format';
import { Artwork } from './Artwork';
import { TrackRow } from './TrackRow';

interface LibraryViewProps {
  likedTracks: Track[];
  recentTracks: Track[];
  localTracks: Track[];
  offlineTracks?: Track[];
  favArtists: ArtistProfile[];
  playlists: UserPlaylist[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  downloadedIds?: Set<string>;
  activeDownloadMap?: Map<string, DownloadTask>;
  showProviderLabels: boolean;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onDownloadTrack?: (track: Track) => void;
  onImportLocalTracks: (tracks: Track[]) => void;
  onRemoveLocalTrack: (trackId: string) => void;
  onCreatePlaylist: (name: string, description: string) => void;
  onRenamePlaylist: (playlistId: string, name: string, description: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onRemoveFromPlaylist: (playlistId: string, trackId: string) => void;
  onToggleFavArtist: (artist: ArtistProfile) => void;
}

type LibTab = 'liked' | 'offline' | 'local' | 'recent' | 'playlists' | 'artists';

export const LibraryView: React.FC<LibraryViewProps> = ({
  likedTracks,
  recentTracks,
  localTracks,
  offlineTracks = [],
  favArtists,
  playlists,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds,
  activeDownloadMap,
  showProviderLabels,
  onPlayTrack,
  onToggleLike,
  onAddToQueue,
  onDownloadTrack,
  onImportLocalTracks,
  onRemoveLocalTrack,
  onCreatePlaylist,
  onRenamePlaylist,
  onDeletePlaylist,
  onRemoveFromPlaylist,
  onToggleFavArtist,
}) => {
  const [tab, setTab] = useState<LibTab>('liked');
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'artist' | 'duration'>('recent');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    playlists[0]?.id || null
  );
  const [newPlName, setNewPlName] = useState('');
  const [newPlDesc, setNewPlDesc] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingPlId, setEditingPlId] = useState<string | null>(null);
  const [editPlName, setEditPlName] = useState('');
  const [editPlDesc, setEditPlDesc] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList) return;
    const accepted = /\.(mp3|wav|flac|aac|m4a|ogg|opus)$/i;
    const imported: Track[] = [];
    Array.from(fileList).forEach((file) => {
      if (!accepted.test(file.name) && !file.type.startsWith('audio/')) return;
      const url = URL.createObjectURL(file);
      imported.push({
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        title: cleanFileTitle(file.name),
        artist: 'Local Audio File',
        album: (file as any).webkitRelativePath
          ? (file as any).webkitRelativePath.split('/')[0] || 'Local Folder'
          : 'Imported Music',
        genre: file.name.split('.').pop()?.toUpperCase() || 'Audio',
        duration: 0,
        artwork: '',
        streamUrl: url,
        provider: 'local',
        playbackType: 'local',
        adStatus: 'ad-free',
        localFileName: file.name,
        addedAt: Date.now(),
      });
    });
    if (imported.length > 0) {
      onImportLocalTracks(imported);
      setTab('local');
    }
  };

  const applyFilterAndSort = (tracks: Track[]) => {
    const q = filterText.trim().toLowerCase();
    let list = q
      ? tracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.album.toLowerCase().includes(q)
        )
      : [...tracks];
    if (sortBy === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
    if (sortBy === 'artist') list.sort((a, b) => a.artist.localeCompare(b.artist));
    if (sortBy === 'duration') list.sort((a, b) => b.duration - a.duration);
    return list;
  };

  const activeTracks = useMemo(() => {
    if (tab === 'liked') return applyFilterAndSort(likedTracks);
    if (tab === 'offline') return applyFilterAndSort(offlineTracks);
    if (tab === 'local') return applyFilterAndSort(localTracks);
    if (tab === 'recent') return applyFilterAndSort(recentTracks);
    if (tab === 'playlists') {
      const pl = playlists.find((p) => p.id === selectedPlaylistId) || playlists[0];
      return pl ? applyFilterAndSort(pl.tracks) : [];
    }
    return [];
  }, [tab, likedTracks, offlineTracks, localTracks, recentTracks, playlists, selectedPlaylistId, filterText, sortBy]);

  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId) || playlists[0];

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-6 max-w-[1360px] mx-auto">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".mp3,.wav,.flac,.aac,.m4a,.ogg,audio/*"
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Music Library
          </h1>
          <p className="text-[13.5px] text-slate-600 dark:text-slate-400 mt-1">
            MP3, WAV, FLAC, AAC, M4A & OGG · Saved playlists, liked songs, and offline files.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-medium text-white cursor-pointer"
            style={{ backgroundColor: 'var(--prem-accent)' }}
          >
            <Upload className="w-4 h-4" />
            Import Audio Files
          </button>
          <button
            onClick={() => folderInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-medium bg-slate-900/6 dark:bg-white/8 text-slate-800 dark:text-slate-100 hover:bg-slate-900/12 dark:hover:bg-white/14 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            Scan Folder
          </button>
        </div>
      </div>

      {/* Tabs & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-900/[0.05] dark:bg-white/[0.06] overflow-x-auto">
          {[
            { id: 'liked', label: `Liked (${likedTracks.length})` },
            { id: 'offline', label: `Offline (${offlineTracks.length})` },
            { id: 'local', label: `Local Files (${localTracks.length})` },
            { id: 'playlists', label: `Playlists (${playlists.length})` },
            { id: 'recent', label: `Recent (${recentTracks.length})` },
            { id: 'artists', label: `Artists (${favArtists.length})` },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as LibTab)}
              className={`px-3.5 py-1.5 rounded-xl text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                tab === item.id
                  ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab !== 'artists' && (
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter list..."
                className="h-9 pl-8 pr-3 w-44 rounded-xl bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-900/8 dark:border-white/8 text-[12.5px] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort tracks"
              className="h-9 px-3 rounded-xl bg-slate-900/[0.045] dark:bg-[#13131d] border border-slate-900/8 dark:border-white/10 text-[12.5px] text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="recent">Sort: Default</option>
              <option value="title">Sort: Title</option>
              <option value="artist">Sort: Artist</option>
              <option value="duration">Sort: Duration</option>
            </select>
          </div>
        )}
      </div>

      {/* Playlists Manager */}
      {tab === 'playlists' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {playlists.map((pl) => (
              <button
                key={pl.id}
                onClick={() => setSelectedPlaylistId(pl.id)}
                className={`px-4 py-2 rounded-xl text-[13px] font-medium cursor-pointer transition-colors ${
                  activePlaylist?.id === pl.id
                    ? 'bg-rose-500/18 text-rose-600 dark:text-rose-300 border border-rose-500/35'
                    : 'prem-glass-subtle text-slate-700 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/10'
                }`}
              >
                {pl.name} · {pl.tracks.length}
              </button>
            ))}
            <button
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-medium text-slate-700 dark:text-slate-300 border border-dashed border-slate-400/40 hover:border-rose-500/60 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Playlist
            </button>
          </div>

          {showCreateForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newPlName.trim()) return;
                onCreatePlaylist(newPlName.trim(), newPlDesc.trim());
                setNewPlName('');
                setNewPlDesc('');
                setShowCreateForm(false);
              }}
              className="prem-glass rounded-2xl p-4 flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={newPlName}
                onChange={(e) => setNewPlName(e.target.value)}
                placeholder="Playlist name"
                className="flex-1 h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px] focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />
              <input
                type="text"
                value={newPlDesc}
                onChange={(e) => setNewPlDesc(e.target.value)}
                placeholder="Short description (optional)"
                className="flex-1 h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px] focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />
              <button
                type="submit"
                className="h-10 px-5 rounded-xl text-[13px] font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--prem-accent)' }}
              >
                Create
              </button>
            </form>
          )}

          {activePlaylist && (
            <div className="pt-2">
              {editingPlId === activePlaylist.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!editPlName.trim()) return;
                    onRenamePlaylist(activePlaylist.id, editPlName.trim(), editPlDesc.trim());
                    setEditingPlId(null);
                  }}
                  className="prem-glass rounded-2xl p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
                >
                  <input
                    type="text"
                    value={editPlName}
                    onChange={(e) => setEditPlName(e.target.value)}
                    placeholder="Playlist name"
                    autoFocus
                    className="flex-1 h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px] focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                  />
                  <input
                    type="text"
                    value={editPlDesc}
                    onChange={(e) => setEditPlDesc(e.target.value)}
                    placeholder="Description (optional)"
                    className="flex-1 h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px] focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-xl text-[13px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      style={{ backgroundColor: 'var(--prem-accent)' }}
                    >
                      <Check className="w-4 h-4" /> Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPlId(null)}
                      aria-label="Cancel rename"
                      className="h-10 w-10 rounded-xl flex items-center justify-center bg-slate-900/6 dark:bg-white/10 text-slate-500 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                      {activePlaylist.name}
                    </h2>
                    <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                      {activePlaylist.description || 'User playlist'} · {activePlaylist.tracks.length} songs · Saved locally
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {activePlaylist.tracks.length > 0 && (
                      <button
                        onClick={() => onPlayTrack(activePlaylist.tracks[0], activePlaylist.tracks)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--prem-accent)' }}
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Play All
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setEditingPlId(activePlaylist.id);
                        setEditPlName(activePlaylist.name);
                        setEditPlDesc(activePlaylist.description || '');
                      }}
                      aria-label="Rename playlist"
                      title="Rename playlist"
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/8 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDeletePlaylist(activePlaylist.id)}
                      aria-label="Delete playlist"
                      title="Delete playlist"
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Artists Tab */}
      {tab === 'artists' ? (
        favArtists.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {favArtists.map((artist) => (
              <div
                key={artist.id}
                className="prem-glass-subtle rounded-2xl p-4 flex flex-col items-center text-center gap-3"
              >
                <Artwork
                  src={artist.avatar}
                  alt={artist.name}
                  className="w-20 h-20"
                  roundedClass="rounded-full"
                  seed={artist.id}
                />
                <div className="min-w-0 w-full">
                  <p className="text-[14px] font-semibold text-slate-900 dark:text-white truncate">
                    {artist.name}
                  </p>
                  <p className="text-[12px] text-slate-500 font-mono tabular-nums">
                    {formatNumberCompact(artist.followers)} followers
                  </p>
                </div>
                <button
                  onClick={() => onToggleFavArtist(artist)}
                  className="text-[12px] text-rose-500 hover:underline cursor-pointer"
                >
                  Remove favourite
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="prem-glass-subtle rounded-3xl p-10 text-center space-y-2">
            <Heart className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="font-display text-lg font-medium text-slate-900 dark:text-white">
              No favourite artists yet
            </p>
            <p className="text-[13px] text-slate-500 dark:text-slate-400">
              Search on Audius and tap the heart icon next to any artist to follow them locally.
            </p>
          </div>
        )
      ) : activeTracks.length > 0 ? (
        <div className="divide-y divide-slate-900/5 dark:divide-white/[0.05]">
          {activeTracks.map((t, idx) => (
            <TrackRow
              key={`${tab}_${t.id}`}
              track={t}
              index={idx}
              isActive={currentTrack?.id === t.id}
              isPlaying={isPlaying}
              isLiked={likedIds.has(t.id)}
              isDownloaded={downloadedIds?.has(t.id)}
              downloadTask={activeDownloadMap?.get(t.id)}
              showProviderLabel={showProviderLabels}
              onPlay={(tr) => onPlayTrack(tr, activeTracks)}
              onToggleLike={onToggleLike}
              onAddToQueue={onAddToQueue}
              onDownloadTrack={onDownloadTrack}
              onRemove={
                tab === 'local'
                  ? (tr) => onRemoveLocalTrack(tr.id)
                  : tab === 'playlists' && activePlaylist
                  ? (tr) => onRemoveFromPlaylist(activePlaylist.id, tr.id)
                  : undefined
              }
            />
          ))}
        </div>
      ) : (
        <div className="prem-glass-subtle rounded-3xl p-10 text-center space-y-3">
          {tab === 'local' ? (
            <Music2 className="w-8 h-8 text-slate-400 mx-auto" />
          ) : (
            <ListMusic className="w-8 h-8 text-slate-400 mx-auto" />
          )}
          <p className="font-display text-lg font-medium text-slate-900 dark:text-white">
            {tab === 'local'
              ? 'No local audio imported yet'
              : tab === 'liked'
              ? 'Your liked songs will appear here'
              : 'This list is currently empty'}
          </p>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {tab === 'local'
              ? 'Import MP3, WAV, FLAC, AAC, M4A, or OGG files from your computer for completely ad-free, lossless playback with full EQ support.'
              : 'Use the heart icon or plus button on any song card or row to build your collection.'}
          </p>
          {tab === 'local' && (
            <button
              onClick={() => fileInputRef.current?.click()}
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13px] font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--prem-accent)' }}
            >
              <Upload className="w-4 h-4" />
              Import Audio Files
            </button>
          )}
        </div>
      )}
    </div>
  );
};
