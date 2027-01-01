import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Flame,
  Heart,
  History,
  ListPlus,
  ListStart,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BOLLYWOOD_CATEGORIES,
  BOLLYWOOD_SUGGESTED_QUERIES,
  SMART_BOLLYWOOD_SHELVES,
} from '../constants';
import { searchYouTubeBollywood } from '../services/musicApi';
import { storage } from '../services/storage';
import { Track } from '../types';
import { formatTime } from '../utils/format';
import { Artwork } from './Artwork';

interface BollywoodViewProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onPlayNext: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
}

type DurationFilter = 'any' | 'short' | 'medium' | 'long';
type DateFilter = 'any' | 'today' | 'week' | 'month' | 'year';

interface CachedPage {
  tracks: Track[];
  nextPageToken?: string;
  prevPageToken?: string;
  totalResults?: number;
}

const SHELF_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours for shelves
const SEARCH_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes for search pages

const sessionCache = new Map<string, CachedPage>();

function dedupeTracks(list: Track[]): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of list) {
    if (!t?.id || seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
  }
  return out;
}

function getPublishedAfterIso(filter: DateFilter): string | undefined {
  if (filter === 'any') return undefined;
  const now = new Date();
  if (filter === 'today') now.setDate(now.getDate() - 1);
  else if (filter === 'week') now.setDate(now.getDate() - 7);
  else if (filter === 'month') now.setMonth(now.getMonth() - 1);
  else if (filter === 'year') now.setFullYear(now.getFullYear() - 1);
  return now.toISOString();
}

export const BollywoodView: React.FC<BollywoodViewProps> = ({
  currentTrack,
  isPlaying,
  likedIds,
  onPlayTrack,
  onPlayNext,
  onToggleLike,
  onAddToQueue,
  onAddToPlaylist,
}) => {
  const [mode, setMode] = useState<'home' | 'explore'>('home');

  // Smart Home shelves state (13 real YouTube API collections)
  const [shelfTracks, setShelfTracks] = useState<Record<string, Track[]>>({});
  const [shelfLoading, setShelfLoading] = useState<Record<string, boolean>>({});
  const [shelfErrors, setShelfErrors] = useState<Record<string, string>>({});
  const [shelfCached, setShelfCached] = useState<Record<string, boolean>>({});

  // Smart Search & Category Explorer state
  const [activeCategoryId, setActiveCategoryId] = useState<string>(BOLLYWOOD_CATEGORIES[0].id);
  const [searchInput, setSearchInput] = useState('');
  const [searchHistory, setSearchHistory] = useState<string[]>(() => storage.getSearchHistory());
  const [relevanceLang, setRelevanceLang] = useState<'hi' | 'en'>('hi');
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('any');
  const [dateFilter, setDateFilter] = useState<DateFilter>('any');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>();
  const [prevPageToken, setPrevPageToken] = useState<string | undefined>();
  const [activeQuery, setActiveQuery] = useState<string>(BOLLYWOOD_CATEGORIES[0].query);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cachedNotice, setCachedNotice] = useState(false);

  const debounceRef = useRef<number | null>(null);
  const lastFetchedKeyRef = useRef<string>('');
  const seenIdsOnSearchRef = useRef<Set<string>>(new Set());

  const recordSearchHistory = useCallback((query: string) => {
    const q = query.trim();
    if (q.length < 2) return;
    setSearchHistory((prev) => {
      const next = [q, ...prev.filter((item) => item.toLowerCase() !== q.toLowerCase())].slice(
        0,
        15
      );
      storage.saveSearchHistory(next);
      return next;
    });
  }, []);

  const removeHistoryItem = (item: string) => {
    setSearchHistory((prev) => {
      const next = prev.filter((q) => q !== item);
      storage.saveSearchHistory(next);
      return next;
    });
  };

  const clearSearchHistory = () => {
    setSearchHistory([]);
    storage.saveSearchHistory([]);
  };

  // Load a single Smart Bollywood Home shelf (cached in localStorage for 6 hours to conserve quota)
  const loadShelf = useCallback(
    async (shelfId: string, forceRefresh = false) => {
      const shelf = SMART_BOLLYWOOD_SHELVES.find((s) => s.id === shelfId);
      if (!shelf) return;
      const cacheKey = `shelf|${shelf.id}|${relevanceLang}`;

      if (!forceRefresh) {
        const memHit = sessionCache.get(cacheKey);
        if (memHit) {
          setShelfTracks((prev) => ({ ...prev, [shelfId]: memHit.tracks }));
          setShelfCached((prev) => ({ ...prev, [shelfId]: true }));
          return;
        }
        const diskHit = storage.getYouTubeCache(cacheKey);
        if (diskHit && diskHit.tracks.length > 0) {
          sessionCache.set(cacheKey, { tracks: diskHit.tracks });
          setShelfTracks((prev) => ({ ...prev, [shelfId]: diskHit.tracks }));
          setShelfCached((prev) => ({ ...prev, [shelfId]: true }));
          return;
        }
      }

      setShelfLoading((prev) => ({ ...prev, [shelfId]: true }));
      setShelfErrors((prev) => {
        const next = { ...prev };
        delete next[shelfId];
        return next;
      });
      try {
        const res = await searchYouTubeBollywood({
          query: shelf.query,
          limit: 12,
          regionCode: 'IN',
          relevanceLanguage: relevanceLang,
        });
        if (!res.configured) {
          setShelfErrors((prev) => ({
            ...prev,
            [shelfId]: 'YouTube Data API v3 key is not configured on the server.',
          }));
          return;
        }
        const unique = dedupeTracks(res.tracks);
        sessionCache.set(cacheKey, { tracks: unique });
        storage.setYouTubeCache(cacheKey, { tracks: unique }, SHELF_CACHE_TTL_MS);
        setShelfTracks((prev) => ({ ...prev, [shelfId]: unique }));
        setShelfCached((prev) => ({ ...prev, [shelfId]: Boolean(res.cached) }));
      } catch (err) {
        setShelfErrors((prev) => ({
          ...prev,
          [shelfId]: err instanceof Error ? err.message : 'Could not load this collection.',
        }));
      } finally {
        setShelfLoading((prev) => ({ ...prev, [shelfId]: false }));
      }
    },
    [relevanceLang]
  );

  // Hydrate any cached shelves immediately on mount (0 quota used) & auto-fetch only top 2 uncached shelves
  useEffect(() => {
    const uncachedIds: string[] = [];
    SMART_BOLLYWOOD_SHELVES.forEach((shelf) => {
      const cacheKey = `shelf|${shelf.id}|${relevanceLang}`;
      const hit = storage.getYouTubeCache(cacheKey);
      if (hit && hit.tracks.length > 0) {
        sessionCache.set(cacheKey, { tracks: hit.tracks });
        setShelfTracks((prev) => ({ ...prev, [shelf.id]: hit.tracks }));
        setShelfCached((prev) => ({ ...prev, [shelf.id]: true }));
      } else {
        uncachedIds.push(shelf.id);
      }
    });
    // Protect daily YouTube quota: auto-fetch at most the first 2 shelves that aren't cached yet
    uncachedIds.slice(0, 2).forEach((id) => loadShelf(id));
  }, [relevanceLang, loadShelf]);

  const fetchExploreVideos = useCallback(
    async (
      query: string,
      opts?: {
        lang?: 'hi' | 'en';
        duration?: DurationFilter;
        date?: DateFilter;
        pageToken?: string;
        isNewQuery?: boolean;
      }
    ) => {
      const trimmed = query.trim();
      if (!trimmed) return;
      const lang = opts?.lang ?? relevanceLang;
      const dur = opts?.duration ?? durationFilter;
      const date = opts?.date ?? dateFilter;
      const pageToken = opts?.pageToken;

      const publishedAfter = getPublishedAfterIso(date);
      const cacheKey = `srch|${trimmed.toLowerCase()}|${lang}|${dur}|${date}|${pageToken || ''}`;
      lastFetchedKeyRef.current = cacheKey;

      if (opts?.isNewQuery) seenIdsOnSearchRef.current = new Set();

      const hit = sessionCache.get(cacheKey) || storage.getYouTubeCache(cacheKey);
      if (hit) {
        const cleaned = dedupeTracks(hit.tracks);
        setTracks(cleaned);
        setNextPageToken(hit.nextPageToken);
        setPrevPageToken(hit.prevPageToken);
        setCachedNotice(true);
        setError(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      setCachedNotice(false);
      try {
        const res = await searchYouTubeBollywood({
          query: trimmed,
          limit: 25,
          pageToken,
          regionCode: 'IN',
          relevanceLanguage: lang,
          videoDuration: dur,
          publishedAfter,
        });
        if (lastFetchedKeyRef.current !== cacheKey) return;
        if (!res.configured) {
          setError('YouTube Data API v3 key is not configured on the server.');
          setTracks([]);
          return;
        }
        // Prevent duplicate results across pages and inside current page
        const unique = dedupeTracks(res.tracks).filter((t) => {
          if (!pageToken) return true;
          return !seenIdsOnSearchRef.current.has(t.id);
        });
        unique.forEach((t) => seenIdsOnSearchRef.current.add(t.id));

        const page: CachedPage = {
          tracks: unique,
          nextPageToken: res.nextPageToken,
          prevPageToken: res.prevPageToken,
          totalResults: res.totalResults,
        };
        sessionCache.set(cacheKey, page);
        storage.setYouTubeCache(cacheKey, page, SEARCH_CACHE_TTL_MS);
        setTracks(unique);
        setNextPageToken(res.nextPageToken);
        setPrevPageToken(res.prevPageToken);
        setCachedNotice(Boolean(res.cached));
      } catch (err) {
        if (lastFetchedKeyRef.current !== cacheKey) return;
        setError(err instanceof Error ? err.message : 'YouTube search failed.');
      } finally {
        if (lastFetchedKeyRef.current === cacheKey) setLoading(false);
      }
    },
    [relevanceLang, durationFilter, dateFilter]
  );

  // Debounced instant search (650ms) — never fires on every single keystroke
  useEffect(() => {
    const q = searchInput.trim();
    if (!q) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      setMode('explore');
      setActiveCategoryId('');
      setActiveQuery(q);
      recordSearchHistory(q);
      fetchExploreVideos(q, { isNewQuery: true });
    }, 650);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [searchInput, fetchExploreVideos, recordSearchHistory]);

  const handleSelectCategory = (catId: string) => {
    const cat = BOLLYWOOD_CATEGORIES.find((c) => c.id === catId);
    if (!cat) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    setMode('explore');
    setSearchInput('');
    setActiveCategoryId(cat.id);
    setActiveQuery(cat.query);
    fetchExploreVideos(cat.query, { isNewQuery: true });
  };

  const handleQuickQuery = (q: string) => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    setMode('explore');
    setSearchInput(q);
    setActiveCategoryId('');
    setActiveQuery(q);
    recordSearchHistory(q);
    fetchExploreVideos(q, { isNewQuery: true });
  };

  const handleOpenShelfInExplore = (shelfId: string) => {
    const shelf = SMART_BOLLYWOOD_SHELVES.find((s) => s.id === shelfId);
    if (!shelf) return;
    setMode('explore');
    setSearchInput('');
    setActiveCategoryId('');
    setActiveQuery(shelf.query);
    fetchExploreVideos(shelf.query, { isNewQuery: true });
  };

  const renderVideoCard = (track: Track, list: Track[], compact = false) => {
    const active = currentTrack?.id === track.id;
    const liked = likedIds.has(track.id);
    return (
      <div
        key={track.id}
        className={`group rounded-2xl p-2.5 flex flex-col gap-2.5 transition-colors ${
          compact ? 'w-[260px] sm:w-[276px] shrink-0 snap-start' : ''
        } ${
          active
            ? 'bg-rose-500/12 ring-1 ring-rose-500/35'
            : 'hover:bg-slate-900/5 dark:hover:bg-white/[0.055]'
        }`}
      >
        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
          <Artwork
            src={track.artwork}
            alt={track.title}
            className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
            roundedClass="rounded-xl"
            seed={track.id}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
          {track.duration > 0 && (
            <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-white font-mono tabular-nums text-[11px]">
              {formatTime(track.duration)}
            </span>
          )}
          <button
            onClick={() => onPlayTrack(track, list)}
            aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
            className="absolute bottom-2 right-2 w-10 h-10 rounded-full flex items-center justify-center text-white shadow-lg cursor-pointer transition-transform group-hover:scale-105"
            style={{ backgroundColor: 'var(--prem-accent)' }}
          >
            {active && isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>
        </div>

        <div className="flex flex-col flex-1 justify-between gap-2 px-0.5">
          <button onClick={() => onPlayTrack(track, list)} className="text-left cursor-pointer">
            <p
              className={`text-[13.5px] font-semibold leading-snug line-clamp-2 ${
                active ? 'text-rose-500' : 'text-slate-900 dark:text-white'
              }`}
            >
              {track.title}
            </p>
            <p className="text-[12px] text-slate-600 dark:text-slate-400 truncate mt-1">
              {track.artist}
              {track.releaseYear ? ` · ${track.releaseYear}` : ''}
            </p>
            <p className="text-[10.5px] font-mono text-sky-600 dark:text-sky-400 mt-0.5">
              OFFICIAL EMBED · YouTube
            </p>
          </button>

          <div className="flex items-center justify-between pt-1 border-t border-slate-900/6 dark:border-white/[0.06]">
            <div className="flex items-center gap-0.5">
              <button
                onClick={() => onToggleLike(track)}
                aria-label={liked ? 'Remove from favourites' : 'Add to favourites'}
                title={liked ? 'Remove from favourites' : 'Favourite'}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
              >
                <Heart className={`w-4 h-4 ${liked ? 'fill-rose-500 text-rose-500' : ''}`} />
              </button>
              <button
                onClick={() => onPlayNext(track)}
                aria-label="Play next in queue"
                title="Play next"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-500 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
              >
                <ListStart className="w-4 h-4" />
              </button>
              <button
                onClick={() => onAddToQueue(track)}
                aria-label="Add video to queue"
                title="Add to queue"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                onClick={() => onAddToPlaylist(track)}
                aria-label="Add video to playlist"
                title="Add to playlist"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
              >
                <ListPlus className="w-4 h-4" />
              </button>
            </div>
            {track.permalink && (
              <a
                href={track.permalink}
                target="_blank"
                rel="noreferrer"
                aria-label="Open video on YouTube"
                title="Open on YouTube"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>
    );
  };

  const activeCategoryLabel =
    BOLLYWOOD_CATEGORIES.find((c) => c.id === activeCategoryId)?.label ||
    (searchInput.trim() ? `Results for "${searchInput.trim()}"` : `Results for "${activeQuery}"`);

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-6 max-w-[1440px] mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Flame className="w-7 h-7 text-rose-500" />
            Bollywood Music Engine
          </h1>
          <p className="text-[13.5px] text-slate-600 dark:text-slate-400 mt-1">
            Official YouTube IFrame playback · Real search results cached to save daily API quota · Original ads preserved.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Home vs Explore Switch */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.07]">
            <button
              onClick={() => setMode('home')}
              className={`px-3.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer ${
                mode === 'home'
                  ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Smart Home
            </button>
            <button
              onClick={() => {
                setMode('explore');
                if (tracks.length === 0 && !loading) {
                  fetchExploreVideos(activeQuery, { isNewQuery: true });
                }
              }}
              className={`px-3.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer ${
                mode === 'explore'
                  ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Search &amp; Filters
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.07]">
            <button
              onClick={() => {
                setRelevanceLang('hi');
                if (mode === 'explore') fetchExploreVideos(activeQuery, { lang: 'hi', isNewQuery: true });
              }}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer ${
                relevanceLang === 'hi'
                  ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Hindi · IN
            </button>
            <button
              onClick={() => {
                setRelevanceLang('en');
                if (mode === 'explore') fetchExploreVideos(activeQuery, { lang: 'en', isNewQuery: true });
              }}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer ${
                relevanceLang === 'en'
                  ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              English · IN
            </button>
          </div>
        </div>
      </div>

      {/* Smart Debounced Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (debounceRef.current) window.clearTimeout(debounceRef.current);
          const q = searchInput.trim();
          if (!q) return;
          setMode('explore');
          setActiveCategoryId('');
          setActiveQuery(q);
          recordSearchHistory(q);
          fetchExploreVideos(q, { isNewQuery: true });
        }}
        className="flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search songs, singers, Bollywood albums, Bhojpuri, Punjabi, Hindi, English..."
            className="w-full h-11 pl-11 pr-10 rounded-2xl prem-glass text-[14px] text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500/50"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={loading}
          className="h-11 px-6 rounded-2xl text-[13.5px] font-semibold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
          style={{ backgroundColor: 'var(--prem-accent)' }}
        >
          {loading ? 'Searching...' : 'Search YouTube'}
        </button>
      </form>

      {/* Search History & Suggested Queries */}
      <div className="space-y-2.5">
        {searchHistory.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11.5px] text-slate-500 dark:text-slate-400">
              <History className="w-3.5 h-3.5" /> Recent:
            </span>
            {searchHistory.slice(0, 8).map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900/[0.05] dark:bg-white/[0.06] text-[12px] text-slate-700 dark:text-slate-300 pl-2.5 pr-1 py-1"
              >
                <button
                  onClick={() => handleQuickQuery(item)}
                  className="hover:text-rose-500 cursor-pointer"
                >
                  {item}
                </button>
                <button
                  onClick={() => removeHistoryItem(item)}
                  aria-label={`Remove ${item} from search history`}
                  className="p-0.5 rounded hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-400 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            <button
              onClick={clearSearchHistory}
              className="text-[11.5px] text-slate-500 hover:text-rose-500 cursor-pointer px-1"
            >
              Clear history
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11.5px] text-slate-500 dark:text-slate-400 mr-1">
            <Sparkles className="w-3.5 h-3.5 text-rose-500" /> Suggested:
          </span>
          {BOLLYWOOD_SUGGESTED_QUERIES.map((q) => (
            <button
              key={q}
              onClick={() => handleQuickQuery(q)}
              className="text-[12px] px-2.5 py-1 rounded-lg border border-slate-900/8 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-rose-500/50 hover:text-rose-500 cursor-pointer transition-colors"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* MODE 1: SMART BOLLYWOOD HOME (13 Real YouTube Collections) */}
      {mode === 'home' && (
        <div className="space-y-8 pt-1">
          {SMART_BOLLYWOOD_SHELVES.map((shelf) => {
            const items = shelfTracks[shelf.id] || [];
            const isShelfLoading = Boolean(shelfLoading[shelf.id]);
            const shelfErr = shelfErrors[shelf.id];
            const isCached = Boolean(shelfCached[shelf.id]);
            return (
              <section key={shelf.id} className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                      {shelf.label}
                    </h2>
                    <p className="text-[12px] text-slate-500 dark:text-slate-400">
                      {shelf.subtitle}
                      {items.length > 0 && isCached ? ' · Cached (0 quota used)' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {items.length > 0 && (
                      <>
                        <button
                          onClick={() => loadShelf(shelf.id, true)}
                          disabled={isShelfLoading}
                          title="Refresh collection from YouTube"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isShelfLoading ? 'animate-spin' : ''}`} />
                          Refresh
                        </button>
                        <button
                          onClick={() => handleOpenShelfInExplore(shelf.id)}
                          className="text-[12px] font-medium text-rose-500 hover:underline cursor-pointer"
                        >
                          View all
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {shelfErr ? (
                  <div className="rounded-2xl bg-amber-500/12 border border-amber-500/30 p-3.5 text-[12.5px] text-amber-700 dark:text-amber-200 flex items-center justify-between gap-3">
                    <span>{shelfErr}</span>
                    <button
                      onClick={() => loadShelf(shelf.id, true)}
                      className="text-[12px] font-semibold underline cursor-pointer shrink-0"
                    >
                      Retry
                    </button>
                  </div>
                ) : isShelfLoading ? (
                  <div className="flex gap-3 overflow-x-auto pb-2 prem-scroll">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="w-[260px] shrink-0 rounded-2xl p-2.5 animate-pulse space-y-2.5">
                        <div className="aspect-video rounded-xl bg-slate-900/8 dark:bg-white/6" />
                        <div className="h-4 w-4/5 rounded bg-slate-900/8 dark:bg-white/6" />
                        <div className="h-3 w-1/2 rounded bg-slate-900/6 dark:bg-white/4" />
                      </div>
                    ))}
                  </div>
                ) : items.length > 0 ? (
                  <div className="flex gap-3 overflow-x-auto pb-2 snap-x prem-scroll">
                    {items.map((t) => renderVideoCard(t, items, true))}
                  </div>
                ) : (
                  <div className="prem-glass-subtle rounded-2xl px-4 py-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[12.5px] text-slate-600 dark:text-slate-400">
                      Load real YouTube results for <strong className="text-slate-900 dark:text-white">{shelf.label}</strong> when ready (conserves your daily API quota).
                    </p>
                    <button
                      onClick={() => loadShelf(shelf.id)}
                      className="px-4 py-1.5 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--prem-accent)' }}
                    >
                      Load collection
                    </button>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* MODE 2: SMART SEARCH, FILTERS & ALL 14 CATEGORIES */}
      {mode === 'explore' && (
        <div className="space-y-5">
          {/* Categories */}
          <div className="flex flex-wrap gap-2">
            {BOLLYWOOD_CATEGORIES.map((cat) => {
              const active = activeCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => handleSelectCategory(cat.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'text-white shadow-md'
                      : 'bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/12'
                  }`}
                  style={active ? { backgroundColor: 'var(--prem-accent)' } : undefined}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Duration & Upload Date Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 prem-glass-subtle rounded-2xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-[12.5px]">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span className="text-slate-500 dark:text-slate-400">Duration:</span>
                <select
                  value={durationFilter}
                  onChange={(e) => {
                    const val = e.target.value as DurationFilter;
                    setDurationFilter(val);
                    fetchExploreVideos(activeQuery, { duration: val, isNewQuery: true });
                  }}
                  aria-label="Filter by video duration"
                  className="h-8 px-2.5 rounded-lg bg-white/70 dark:bg-[#13131d] border border-slate-900/10 dark:border-white/10 text-[12px] text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="any">Any length</option>
                  <option value="short">Short (&lt; 4 min)</option>
                  <option value="medium">Medium (4 – 20 min)</option>
                  <option value="long">Long (&gt; 20 min / Jukebox)</option>
                </select>
              </div>

              <div className="flex items-center gap-2 text-[12.5px]">
                <span className="text-slate-500 dark:text-slate-400">Uploaded:</span>
                <select
                  value={dateFilter}
                  onChange={(e) => {
                    const val = e.target.value as DateFilter;
                    setDateFilter(val);
                    fetchExploreVideos(activeQuery, { date: val, isNewQuery: true });
                  }}
                  aria-label="Filter by upload date"
                  className="h-8 px-2.5 rounded-lg bg-white/70 dark:bg-[#13131d] border border-slate-900/10 dark:border-white/10 text-[12px] text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="any">Any time</option>
                  <option value="today">Last 24 hours</option>
                  <option value="week">This week</option>
                  <option value="month">This month</option>
                  <option value="year">This year</option>
                </select>
              </div>
            </div>

            {(prevPageToken || nextPageToken) && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => fetchExploreVideos(activeQuery, { pageToken: prevPageToken })}
                  disabled={!prevPageToken || loading}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-medium bg-slate-900/6 dark:bg-white/8 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <button
                  onClick={() => fetchExploreVideos(activeQuery, { pageToken: nextPageToken })}
                  disabled={!nextPageToken || loading}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-medium bg-slate-900/6 dark:bg-white/8 disabled:opacity-35 cursor-pointer"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Title & Cache Status */}
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              {activeCategoryLabel}
            </h2>
            <p className="text-[12px] text-slate-500 dark:text-slate-400">
              {tracks.length > 0
                ? `${tracks.length} unique embeddable videos${cachedNotice ? ' · Loaded from cache (0 quota used)' : ''}`
                : 'Showing verified embeddable results via YouTube Data API v3'}
            </p>
          </div>

          {/* Clear Quota / Error Alert */}
          {error && (
            <div className="rounded-2xl bg-amber-500/12 border border-amber-500/35 p-4 flex items-start gap-3 text-[13.5px] text-amber-700 dark:text-amber-200">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-500" />
              <div>
                <p className="font-semibold">YouTube API notice</p>
                <p className="opacity-90 mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {/* Grid */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="rounded-2xl p-2.5 animate-pulse space-y-3">
                  <div className="aspect-video w-full rounded-xl bg-slate-900/8 dark:bg-white/6" />
                  <div className="h-4 w-4/5 rounded bg-slate-900/8 dark:bg-white/6" />
                  <div className="h-3 w-1/2 rounded bg-slate-900/6 dark:bg-white/4" />
                </div>
              ))}
            </div>
          ) : tracks.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {tracks.map((t) => renderVideoCard(t, tracks, false))}
            </div>
          ) : (
            !error && (
              <div className="prem-glass-subtle rounded-3xl p-10 text-center space-y-2">
                <p className="font-display text-lg font-medium text-slate-900 dark:text-white">
                  No embeddable music videos matched
                </p>
                <p className="text-[13px] text-slate-500 dark:text-slate-400">
                  Try widening your duration or upload date filters, or pick another category above.
                </p>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};
