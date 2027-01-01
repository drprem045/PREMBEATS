import React, { useState } from 'react';
import {
  ExternalLink,
  Heart,
  Info,
  Link2,
  Search,
  UserCheck,
} from 'lucide-react';
import { ArtistProfile, DownloadTask, OnlinePlaylist, Track } from '../types';
import { canDownloadTrack, formatNumberCompact, parseOfficialEmbedUrl } from '../utils/format';
import { Artwork } from './Artwork';
import { TrackRow } from './TrackRow';

interface SearchViewProps {
  query: string;
  onQueryChange: (q: string) => void;
  language: string;
  onLanguageChange: (lang: string) => void;
  genre: string;
  onGenreChange: (genre: string) => void;
  sourceFilter: string;
  onSourceFilterChange: (src: string) => void;
  onSearch: (q: string, overrides?: { language?: string; genre?: string; source?: string }) => void;
  isSearching: boolean;
  error: string | null;
  sourceStatuses: Record<string, string>;
  audiusTracks: Track[];
  archiveTracks: Track[];
  jamendoTracks: Track[];
  catalogTracks: Track[];
  spotifyTracks?: Track[];
  youtubeTracks: Track[];
  artists: ArtistProfile[];
  playlists: OnlinePlaylist[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  downloadedIds?: Set<string>;
  activeDownloadMap?: Map<string, DownloadTask>;
  favArtistIds: Set<string>;
  showProviderLabels: boolean;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onDownloadTrack?: (track: Track) => void;
  onPauseDownload?: (id: string) => void;
  onCancelDownload?: (id: string) => void;
  onToggleFavArtist: (artist: ArtistProfile) => void;
  onOpenSettings: () => void;
}

const LANGUAGES = ['All', 'Hindi', 'Bollywood', 'Bhojpuri', 'Punjabi', 'English', 'International'];
const GENRES = ['All', 'Pop', 'Hip-Hop', 'Electronic', 'Lo-Fi', 'Classical', 'Devotional', 'Rock', 'Folk', 'Live Concert'];
const SOURCES = [
  { id: 'all', label: 'All Sources' },
  { id: 'downloadable', label: 'Downloadable Only' },
  { id: 'full', label: 'Full Tracks Only' },
  { id: 'audius', label: 'Audius' },
  { id: 'archive', label: 'Internet Archive' },
  { id: 'jamendo', label: 'Jamendo' },
  { id: 'spotify', label: 'Spotify (Optional)' },
  { id: 'itunes', label: 'iTunes Preview' },
  { id: 'youtube', label: 'YouTube Embed' },
];

const QUICK_SEARCHES = [
  'Live Acoustic Concert',
  'Hindi Classical',
  'Bhojpuri Folk',
  'Punjabi Pop',
  'Arijit Singh',
  'Lofi Chill',
  'Synthwave',
  'Devotional Bhajan',
];

export const SearchView: React.FC<SearchViewProps> = ({
  query,
  onQueryChange,
  language,
  onLanguageChange,
  genre,
  onGenreChange,
  sourceFilter,
  onSourceFilterChange,
  onSearch,
  isSearching,
  error,
  sourceStatuses,
  audiusTracks,
  archiveTracks,
  jamendoTracks,
  catalogTracks,
  spotifyTracks = [],
  youtubeTracks,
  artists,
  playlists,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds,
  activeDownloadMap,
  favArtistIds,
  showProviderLabels,
  onPlayTrack,
  onToggleLike,
  onAddToQueue,
  onAddToPlaylist,
  onDownloadTrack,
  onPauseDownload,
  onCancelDownload,
  onToggleFavArtist,
  onOpenSettings,
}) => {
  const [embedUrlInput, setEmbedUrlInput] = useState('');
  const [embedUrlError, setEmbedUrlError] = useState<string | null>(null);

  const combinedFull = [...audiusTracks, ...jamendoTracks, ...archiveTracks].sort((a, b) => {
    const ad = canDownloadTrack(a) ? 0 : 1;
    const bd = canDownloadTrack(b) ? 0 : 1;
    return ad - bd;
  });
  const fullTracks =
    sourceFilter === 'downloadable'
      ? combinedFull.filter((t) => canDownloadTrack(t))
      : combinedFull;
  const downloadableCount = combinedFull.filter((t) => canDownloadTrack(t)).length;
  const allPlayableCount =
    fullTracks.length +
    (sourceFilter === 'downloadable'
      ? 0
      : catalogTracks.length + spotifyTracks.length + youtubeTracks.length);
  const hasResults = allPlayableCount > 0 || artists.length > 0 || playlists.length > 0;

  const handleOpenEmbedUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseOfficialEmbedUrl(embedUrlInput);
    if (!parsed) {
      setEmbedUrlError(
        'Paste a valid YouTube / YouTube Music video URL or Spotify track, album, or playlist URL.'
      );
      return;
    }
    setEmbedUrlError(null);
    setEmbedUrlInput('');
    onPlayTrack(parsed, [parsed]);
  };

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-6 max-w-[1380px] mx-auto">
      <div className="space-y-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Universal Music Source Engine
          </h1>
          <p className="text-[13.5px] text-slate-600 dark:text-slate-400 mt-1">
            Search across Audius, Internet Archive, Jamendo, iTunes Catalog, and YouTube official embeds by song, singer, album, language, or genre.
          </p>
        </div>

        {/* Main Universal Search Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearch(query);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search song, singer, artist, album, language, genre — or paste a YouTube/Spotify link..."
              className="w-full h-12 pl-11 pr-4 rounded-2xl prem-glass text-[14.5px] text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500/50"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching}
            className="h-12 px-7 rounded-2xl text-[14px] font-semibold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
            style={{ backgroundColor: 'var(--prem-accent)' }}
          >
            {isSearching ? 'Searching...' : 'Search All'}
          </button>
        </form>

        {/* Language, Genre & Source Filters */}
        <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-3 items-start">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={language}
              onChange={(e) => {
                onLanguageChange(e.target.value);
                onSearch(query || e.target.value, { language: e.target.value });
              }}
              aria-label="Filter by language"
              className="h-9 px-3 rounded-xl prem-glass-subtle bg-transparent dark:bg-[#13131d] text-[12.5px] font-medium cursor-pointer focus:outline-none"
            >
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  Language: {l}
                </option>
              ))}
            </select>

            <select
              value={genre}
              onChange={(e) => {
                onGenreChange(e.target.value);
                onSearch(query || e.target.value, { genre: e.target.value });
              }}
              aria-label="Filter by genre"
              className="h-9 px-3 rounded-xl prem-glass-subtle bg-transparent dark:bg-[#13131d] text-[12.5px] font-medium cursor-pointer focus:outline-none"
            >
              {GENRES.map((g) => (
                <option key={g} value={g}>
                  Genre: {g}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {SOURCES.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  onSourceFilterChange(s.id);
                  if (query.trim() || language !== 'All' || genre !== 'All') {
                    onSearch(query, { source: s.id });
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-[12px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  sourceFilter === s.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/12'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Quick suggestions */}
        <div className="flex flex-wrap items-center gap-2">
          {QUICK_SEARCHES.map((s) => (
            <button
              key={s}
              onClick={() => {
                onQueryChange(s);
                onSearch(s);
              }}
              className="px-3 py-1.5 rounded-xl text-[12px] bg-slate-900/5 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/12 transition-colors cursor-pointer"
            >
              {s}
            </button>
          ))}
        </div>

        {/* Direct Official Spotify / YouTube Embed Launcher */}
        <form
          onSubmit={handleOpenEmbedUrl}
          className="prem-glass-subtle rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5"
        >
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-slate-700 dark:text-slate-300 shrink-0 px-1">
            <Link2 className="w-4 h-4 text-rose-500" />
            Official Embed
          </div>
          <input
            type="text"
            value={embedUrlInput}
            onChange={(e) => {
              setEmbedUrlInput(e.target.value);
              setEmbedUrlError(null);
            }}
            placeholder="Paste a Spotify track/playlist URL or YouTube Music video URL..."
            className="flex-1 h-9 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[12.5px] focus:outline-none focus:ring-2 focus:ring-rose-500/40"
          />
          <button
            type="submit"
            className="h-9 px-4 rounded-xl text-[12.5px] font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            Open Embed Player
          </button>
          <a
            href="https://open.spotify.com"
            target="_blank"
            rel="noopener noreferrer"
            className="h-9 px-3.5 rounded-xl text-[12.5px] font-semibold bg-[#1DB954] text-black hover:brightness-105 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open Spotify
          </a>
        </form>
        {embedUrlError && (
          <p className="text-[12px] text-amber-600 dark:text-amber-400 px-1">{embedUrlError}</p>
        )}
      </div>

      {/* Honest Provider Status Bar (Spotify is completely optional — never shows a warning) */}
      {(sourceStatuses.jamendo === 'needs-key' || sourceStatuses.youtube === 'needs-key') && (
        <div className="prem-glass-subtle rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-slate-600 dark:text-slate-300">
          <span className="flex items-center gap-2">
            <Info className="w-4 h-4 text-sky-500 shrink-0" />
            <span>
              {sourceStatuses.jamendo === 'needs-key' && 'Jamendo needs a free Client ID for full CC tracks. '}
              {sourceStatuses.youtube === 'needs-key' && 'YouTube search needs a Data API v3 key (or paste any YouTube URL above).'}
            </span>
          </span>
          <button
            onClick={onOpenSettings}
            className="text-rose-500 font-medium hover:underline cursor-pointer whitespace-nowrap"
          >
            Configure in Settings
          </button>
        </div>
      )}

      {error && (
        <div className="prem-glass-subtle rounded-2xl p-5 text-[13.5px] text-rose-500">
          {error}
        </div>
      )}

      {isSearching && (
        <div className="space-y-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-14 rounded-xl bg-slate-900/5 dark:bg-white/[0.04] animate-pulse"
            />
          ))}
        </div>
      )}

      {!isSearching && !hasResults && !error && (
        <div className="prem-glass-subtle rounded-3xl p-10 text-center space-y-2">
          <p className="font-display text-lg font-medium text-slate-900 dark:text-white">
            Explore full-length legal music &amp; offline downloads
          </p>
          <p className="text-[13.5px] text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
            Every result clearly shows whether it is a <strong>FULL TRACK</strong> (Audius, Internet Archive, Jamendo, Local), a <strong>PREVIEW · 30s</strong> (iTunes Catalog), or an <strong>OFFICIAL EMBED</strong> (YouTube &amp; optional Spotify URLs).
          </p>
        </div>
      )}

      {/* FULL TRACKS: Downloadable first, then Audius + Jamendo + Internet Archive */}
      {!isSearching &&
        fullTracks.length > 0 &&
        sourceFilter !== 'itunes' &&
        sourceFilter !== 'youtube' &&
        sourceFilter !== 'spotify' && (
        <section className="space-y-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {sourceFilter === 'downloadable'
                ? `Downloadable Full Tracks (${fullTracks.length})`
                : `Full-Length Licensed Tracks (${fullTracks.length}${downloadableCount > 0 ? ` · ${downloadableCount} downloadable` : ''})`}
            </h2>
            <p className="text-[12px] text-emerald-600 dark:text-emerald-400">
              Downloadable tracks appear first · Internet Archive · Audius · Jamendo — Playable in full, ad-free
            </p>
          </div>
          <div className="divide-y divide-slate-900/5 dark:divide-white/[0.05]">
            {fullTracks.map((t, idx) => (
              <TrackRow
                key={t.id}
                track={t}
                index={idx}
                isActive={currentTrack?.id === t.id}
                isPlaying={isPlaying}
                isLiked={likedIds.has(t.id)}
                isDownloaded={downloadedIds?.has(t.id)}
                downloadTask={activeDownloadMap?.get(t.id)}
                showProviderLabel={showProviderLabels}
                onPlay={(tr) => onPlayTrack(tr, fullTracks)}
                onToggleLike={onToggleLike}
                onAddToQueue={onAddToQueue}
                onAddToPlaylist={onAddToPlaylist}
                onDownloadTrack={onDownloadTrack}
                onPauseDownload={onPauseDownload}
                onCancelDownload={onCancelDownload}
              />
            ))}
          </div>
        </section>
      )}

      {/* OFFICIAL YOUTUBE EMBEDS */}
      {!isSearching &&
        youtubeTracks.length > 0 &&
        sourceFilter !== 'downloadable' &&
        (sourceFilter === 'all' || sourceFilter === 'youtube') && (
        <section className="space-y-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              YouTube Official Embeds ({youtubeTracks.length})
            </h2>
            <p className="text-[12px] text-sky-600 dark:text-sky-400">
              Played through YouTube&apos;s official iframe preserving original ads and playback controls
            </p>
          </div>
          <div className="divide-y divide-slate-900/5 dark:divide-white/[0.05]">
            {youtubeTracks.map((t, idx) => (
              <TrackRow
                key={t.id}
                track={t}
                index={idx}
                isActive={currentTrack?.id === t.id}
                isPlaying={false}
                isLiked={likedIds.has(t.id)}
                showProviderLabel={showProviderLabels}
                onPlay={(tr) => onPlayTrack(tr, [tr])}
                onToggleLike={onToggleLike}
                onAddToQueue={onAddToQueue}
                onAddToPlaylist={onAddToPlaylist}
              />
            ))}
          </div>
        </section>
      )}

      {/* SPOTIFY OFFICIAL WEB API (30s Previews or Official Embeds — never downloadable) */}
      {!isSearching &&
        spotifyTracks.length > 0 &&
        sourceFilter !== 'downloadable' &&
        (sourceFilter === 'all' || sourceFilter === 'spotify') && (
        <section className="space-y-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Spotify Official Catalog ({spotifyTracks.length})
            </h2>
            <p className="text-[12px] text-emerald-600 dark:text-emerald-400">
              Official Spotify Web API — plays 30s preview audio when available or opens the official Spotify embed player
            </p>
          </div>
          <div className="divide-y divide-slate-900/5 dark:divide-white/[0.05]">
            {spotifyTracks.map((t, idx) => (
              <TrackRow
                key={t.id}
                track={t}
                index={idx}
                isActive={currentTrack?.id === t.id}
                isPlaying={isPlaying}
                isLiked={likedIds.has(t.id)}
                showProviderLabel={showProviderLabels}
                onPlay={(tr) => onPlayTrack(tr, [tr])}
                onToggleLike={onToggleLike}
                onAddToQueue={onAddToQueue}
                onAddToPlaylist={onAddToPlaylist}
              />
            ))}
          </div>
        </section>
      )}

      {/* ITUNES 30s PREVIEWS */}
      {!isSearching &&
        catalogTracks.length > 0 &&
        sourceFilter !== 'downloadable' &&
        (sourceFilter === 'all' || sourceFilter === 'itunes') && (
        <section className="space-y-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Catalog Previews — 30 Seconds Only ({catalogTracks.length})
            </h2>
            <p className="text-[12px] text-amber-600 dark:text-amber-400">
              Official iTunes Search previews — clearly labeled as PREVIEW, never as full songs
            </p>
          </div>
          <div className="divide-y divide-slate-900/5 dark:divide-white/[0.05]">
            {catalogTracks.map((t, idx) => (
              <TrackRow
                key={t.id}
                track={t}
                index={idx}
                isActive={currentTrack?.id === t.id}
                isPlaying={isPlaying}
                isLiked={likedIds.has(t.id)}
                showProviderLabel={showProviderLabels}
                onPlay={(tr) => onPlayTrack(tr, catalogTracks)}
                onToggleLike={onToggleLike}
                onAddToQueue={onAddToQueue}
                onAddToPlaylist={onAddToPlaylist}
              />
            ))}
          </div>
        </section>
      )}

      {/* Artists */}
      {!isSearching && artists.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Artists on Audius
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {artists.map((artist) => {
              const isFav = favArtistIds.has(artist.id);
              return (
                <div
                  key={artist.id}
                  className="prem-glass-subtle rounded-2xl p-4 flex items-center gap-3.5"
                >
                  <Artwork
                    src={artist.avatar}
                    alt={artist.name}
                    className="w-12 h-12"
                    roundedClass="rounded-full"
                    seed={artist.id}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                      {artist.name}
                    </p>
                    <p className="text-[11.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                      {formatNumberCompact(artist.followers)} followers
                    </p>
                  </div>
                  <button
                    onClick={() => onToggleFavArtist(artist)}
                    aria-label={isFav ? 'Unfollow artist' : 'Favourite artist'}
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                      isFav
                        ? 'bg-rose-500/15 text-rose-500'
                        : 'text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10'
                    }`}
                  >
                    {isFav ? <UserCheck className="w-4 h-4" /> : <Heart className="w-4 h-4" />}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Playlists */}
      {!isSearching && playlists.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Discovered Playlists
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                className="prem-glass-subtle rounded-2xl p-3.5 flex items-center gap-3.5"
              >
                <Artwork
                  src={pl.artwork}
                  alt={pl.title}
                  className="w-14 h-14"
                  roundedClass="rounded-xl"
                  seed={pl.id}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                    {pl.title}
                  </p>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400 truncate">
                    {pl.creator} · {pl.trackCount} tracks
                  </p>
                </div>
                {pl.permalink && (
                  <a
                    href={pl.permalink}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Open playlist on Audius"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
