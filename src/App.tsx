import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Film,
  Flame,
  Home,
  Library,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { AiAssistantView } from './components/AiAssistantView';
import { BollywoodView } from './components/BollywoodView';
import { DownloadsView } from './components/DownloadsView';
import { FullScreenPlayer } from './components/FullScreenPlayer';
import { HomeView } from './components/HomeView';
import { LibraryView } from './components/LibraryView';
import {
  EmbedPlaybackSnapshot,
  OfficialEmbedHandle,
  OfficialEmbedPlayer,
} from './components/OfficialEmbedPlayer';
import { OnlineSourcesView } from './components/OnlineSourcesView';
import { PlayerBar } from './components/PlayerBar';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PremIsland } from './components/PremIsland';
import { QueueDrawer } from './components/QueueDrawer';
import { SearchView } from './components/SearchView';
import { SettingsView } from './components/SettingsView';
import { Sidebar as SidebarWrapper } from './components/Sidebar';
import { SleepTimerModal } from './components/SleepTimerModal';
import { TitleBar as TitleBarWrapper } from './components/TitleBar';
import {
  ConnectView,
  EqView,
  LyricsView,
  MoodView,
  RadioView,
  RecapView,
} from './components/StudioViews';
import { VideoTheatreView } from './components/VideoTheatreView';
import { VisualsView } from './components/StudioViews';
import {
  ASSETS,
  HOME_SECTIONS,
  MOODS,
  PREM_RADIO_MOOD_STATIONS,
  RADIO_STATIONS,
} from './constants';
import { useAudioEngine } from './hooks/useAudioEngine';
import { useDownloadManager } from './hooks/useDownloadManager';
import { useSleepTimer } from './hooks/useSleepTimer';
import {
  fetchAudiusTrending,
  fetchCredentialsStatus,
  fetchLyrics,
  resolveArchiveTrack,
  saveSessionCredentials,
  searchArchive,
  searchAudius,
  searchCatalog,
  searchJamendo,
  searchUnifiedSources,
  searchYouTubeBollywood,
} from './services/musicApi';
import { storage } from './services/storage';
import {
  AppSettings,
  ArtistProfile,
  AudioPalette,
  CredentialsStatus,
  ListeningEvent,
  LyricLine,
  LyricsCandidate,
  MoodId,
  NavView,
  OnlinePlaylist,
  Track,
  UserPlaylist,
} from './types';
import {
  checkTrackPlaybackLicence,
  extractPaletteFromImage,
  parseLrc,
  parseOfficialEmbedUrl,
} from './utils/format';

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => storage.getSettings());
  const [likedTracks, setLikedTracks] = useState<Track[]>(() => storage.getLiked());
  const [recentTracks, setRecentTracks] = useState<Track[]>(() => storage.getRecent());
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<UserPlaylist[]>(() => storage.getPlaylists());
  const [favArtists, setFavArtists] = useState<ArtistProfile[]>(() => storage.getFavArtists());
  const [listeningHistory, setListeningHistory] = useState<ListeningEvent[]>(() =>
    storage.getHistory()
  );
  const [eqState, setEqState] = useState<{ presetId: string; gains: number[] }>(() =>
    storage.getEq()
  );

  // Navigation history
  const [navHistory, setNavHistory] = useState<NavView[]>(['home']);
  const [navIndex, setNavIndex] = useState(0);
  const activeView = navHistory[navIndex];

  // UI overlays
  const [queueOpen, setQueueOpen] = useState(false);
  const [fullScreenOpen, setFullScreenOpen] = useState(false);
  const [windowFullscreen, setWindowFullscreen] = useState(false);
  const [standbyMode, setStandbyMode] = useState(false);
  const [sleepTimerOpen, setSleepTimerOpen] = useState(false);
  const [autoNext, setAutoNext] = useState<boolean>(() => {
    const saved = storage.getPlaybackState();
    return typeof saved.autoNext === 'boolean' ? saved.autoNext : true;
  });
  const [playlistModalTrack, setPlaylistModalTrack] = useState<Track | null>(null);
  const sleepTrackEndRef = useRef<() => boolean>(() => false);
  const autoNextHandlerRef = useRef<(fromAutoEnd?: boolean) => void>(() => {});
  const smartSuggestionsRef = useRef<Track[]>([]);

  // Home feed state
  const [sectionTracks, setSectionTracks] = useState<Record<string, Track[]>>({});
  const [sectionLoading, setSectionLoading] = useState<Record<string, boolean>>({});
  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLanguage, setSearchLanguage] = useState('All');
  const [searchGenre, setSearchGenre] = useState('All');
  const [searchSourceFilter, setSearchSourceFilter] = useState('all');
  const [searchStatuses, setSearchStatuses] = useState<Record<string, string>>({});
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchAudiusTracks, setSearchAudiusTracks] = useState<Track[]>([]);
  const [searchArchiveTracks, setSearchArchiveTracks] = useState<Track[]>([]);
  const [searchCatalogTracks, setSearchCatalogTracks] = useState<Track[]>([]);
  const [searchJamendoTracks, setSearchJamendoTracks] = useState<Track[]>([]);
  const [searchSpotifyTracks, setSearchSpotifyTracks] = useState<Track[]>([]);
  const [searchYoutubeTracks, setSearchYoutubeTracks] = useState<Track[]>([]);
  const [searchArtists, setSearchArtists] = useState<ArtistProfile[]>([]);
  const [searchPlaylists, setSearchPlaylists] = useState<OnlinePlaylist[]>([]);
  const [credentialsStatus, setCredentialsStatus] = useState<CredentialsStatus | null>(null);
  const [embedTrack, setEmbedTrack] = useState<Track | null>(null);
  const [embedFullscreen, setEmbedFullscreen] = useState(false);
  const [embedAutoPlay, setEmbedAutoPlay] = useState(true);
  const [unavailableTrackIds, setUnavailableTrackIds] = useState<Set<string>>(() => new Set());
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [embedState, setEmbedState] = useState<EmbedPlaybackSnapshot>({
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    error: null,
  });
  const embedRef = useRef<OfficialEmbedHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const autoSkipTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  // Automatically sync downloaded tracks' offline metadata across Library & Playlists
  const handleDownloadSynced = useCallback((record: { id: string; track: Track }) => {
    setLikedTracks((prev) =>
      prev.map((t) => (t.id === record.id ? { ...t, ...record.track, offlineAvailable: true, fileMissing: false } : t))
    );
    setPlaylists((prev) =>
      prev.map((pl) => ({
        ...pl,
        tracks: pl.tracks.map((t) =>
          t.id === record.id ? { ...t, ...record.track, offlineAvailable: true, fileMissing: false } : t
        ),
      }))
    );
    setRecentTracks((prev) =>
      prev.map((t) => (t.id === record.id ? { ...t, ...record.track, offlineAvailable: true, fileMissing: false } : t))
    );
  }, []);

  const handleDownloadRemoved = useCallback((id: string, reason: 'removed' | 'missing') => {
    const patch = (t: Track): Track =>
      t.id === id
        ? {
            ...t,
            offlineAvailable: false,
            fileMissing: reason === 'missing',
          }
        : t;
    setLikedTracks((prev) => prev.map(patch));
    setPlaylists((prev) => prev.map((pl) => ({ ...pl, tracks: pl.tracks.map(patch) })));
    setRecentTracks((prev) => prev.map(patch));
  }, []);

  const downloads = useDownloadManager({
    onNotify: showToast,
    onSyncComplete: handleDownloadSynced,
    onSyncRemove: handleDownloadRemoved,
  });

  const syncedOfflineTracks = useMemo(
    () => downloads.offlineTracks.filter((r) => !r.fileMissing).map((r) => r.track),
    [downloads.offlineTracks]
  );

  // Mood & Radio state
  const [selectedMood, setSelectedMood] = useState<MoodId>('romantic');
  const [moodTracks, setMoodTracks] = useState<Track[]>([]);
  const [moodLoading, setMoodLoading] = useState(false);
  const [activeStationId, setActiveStationId] = useState<string | null>(null);
  const [loadingStationId, setLoadingStationId] = useState<string | null>(null);

  // Lyrics state
  const [syncedLyrics, setSyncedLyrics] = useState<LyricLine[]>([]);
  const [plainLyrics, setPlainLyrics] = useState<string | null>(null);
  const [lyricsSource, setLyricsSource] = useState<string | undefined>(undefined);
  const [lyricsLoading, setLyricsLoading] = useState(false);

  // Dynamic ambient palette
  const [artworkPalette, setArtworkPalette] = useState<AudioPalette | null>(null);

  const historyRef = useRef(listeningHistory);
  historyRef.current = listeningHistory;

  const handleListenTick = useCallback(
    (track: Track, deltaSeconds: number) => {
      if (!settings.privacySaveHistory) return;
      setListeningHistory((prev) => {
        const idx = prev.findIndex((e) => e.trackId === track.id);
        let next: ListeningEvent[];
        if (idx >= 0) {
          next = prev.map((e, i) =>
            i === idx
              ? { ...e, seconds: e.seconds + deltaSeconds, timestamp: Date.now() }
              : e
          );
        } else {
          next = [
            {
              trackId: track.id,
              title: track.title,
              artist: track.artist,
              genre: track.genre,
              artwork: track.artwork,
              seconds: deltaSeconds,
              timestamp: Date.now(),
            },
            ...prev,
          ].slice(0, 120);
        }
        return next;
      });
    },
    [settings.privacySaveHistory]
  );

  // Periodically persist listening history (avoids hammering localStorage every second)
  useEffect(() => {
    const id = window.setInterval(() => {
      storage.saveHistory(historyRef.current);
    }, 6000);
    return () => window.clearInterval(id);
  }, []);

  const engine = useAudioEngine({
    initialEqGains: eqState.gains,
    crossfadeSeconds: settings.crossfadeSeconds,
    audioDeviceId: settings.selectedAudioDeviceId,
    onTrackEnded: () => {
      if (sleepTrackEndRef.current()) return;
      autoNextHandlerRef.current(true);
    },
    onListenTick: handleListenTick,
  });

  // Restore last playback track, queue, and transport prefs gently on mount (paused)
  useEffect(() => {
    const saved = storage.getPlaybackState();
    if (typeof saved.volume === 'number') engine.setVolume(saved.volume);
    if (typeof saved.shuffle === 'boolean') engine.setShuffle(saved.shuffle);
    if (saved.repeat) engine.setRepeat(saved.repeat);
    if (saved.queue?.length) engine.setQueue(saved.queue);
    if (saved.track && saved.track.provider !== 'local') {
      if (saved.track.provider === 'youtube' || saved.track.provider === 'spotify') {
        setEmbedAutoPlay(false);
        setEmbedTrack(saved.track);
        setEmbedState({
          isPlaying: false,
          currentTime: 0,
          duration: saved.track.duration || 0,
          error: null,
        });
      } else {
        engine.setCurrentTrack(saved.track);
      }
    }
    // Load credentials status & hydrate Electron DPAPI vault into active session memory
    fetchCredentialsStatus()
      .then((status) => setCredentialsStatus(status))
      .catch(() => {});
    const eApi = typeof window !== 'undefined' ? (window as any).prembeatsElectron : null;
    if (eApi?.vaultLoad) {
      eApi
        .vaultLoad()
        .then((stored: Record<string, string>) => {
          if (stored && Object.keys(stored).length > 0) {
            return saveSessionCredentials(stored).then((updated) => setCredentialsStatus(updated));
          }
          return undefined;
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist playback snapshot (supports both HTML5 audio and YouTube queue/metadata)
  const persistedActiveTrack = embedTrack || engine.currentTrack;
  useEffect(() => {
    const queueToSave = engine.queue.filter((t) => t.provider !== 'local').slice(0, 60);
    const trackToSave =
      persistedActiveTrack && persistedActiveTrack.provider !== 'local'
        ? persistedActiveTrack
        : null;
    if (!trackToSave && queueToSave.length === 0) return;
    storage.savePlaybackState({
      track: trackToSave,
      queue: queueToSave,
      position: embedTrack ? embedState.currentTime : engine.currentTime,
      shuffle: engine.shuffle,
      repeat: engine.repeat,
      autoNext,
      volume: engine.volume,
    });
  }, [
    persistedActiveTrack,
    engine.queue,
    engine.shuffle,
    engine.repeat,
    autoNext,
    engine.volume,
    embedTrack,
  ]);

  // Apply CSS glass variables & theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.glass.theme === 'dark');
    root.classList.toggle('reduce-motion', settings.glass.reduceMotion);
    root.style.setProperty('--prem-blur', `${settings.glass.blur}px`);
    root.style.setProperty('--prem-opacity', String(settings.glass.opacity));
    root.style.setProperty('--prem-accent', settings.glass.accentColor);
    root.style.setProperty('--prem-accent-2', settings.glass.secondaryColor);
    root.style.setProperty('--prem-accent-3', settings.glass.tertiaryColor);
    storage.saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    storage.saveLiked(likedTracks);
  }, [likedTracks]);

  useEffect(() => {
    storage.saveRecent(recentTracks);
  }, [recentTracks]);

  useEffect(() => {
    storage.savePlaylists(playlists);
  }, [playlists]);

  useEffect(() => {
    storage.saveFavArtists(favArtists);
  }, [favArtists]);

  useEffect(() => {
    storage.saveEq(eqState);
  }, [eqState]);

  // Dynamic ambient lighting from currently playing album artwork or YouTube thumbnail
  useEffect(() => {
    const art = persistedActiveTrack?.artwork;
    if (!settings.glass.dynamicArtworkBg || !art) {
      setArtworkPalette(null);
      return;
    }
    let cancelled = false;
    extractPaletteFromImage(art).then((pal) => {
      if (!cancelled) setArtworkPalette(pal);
    });
    return () => {
      cancelled = true;
    };
  }, [persistedActiveTrack?.artwork, settings.glass.dynamicArtworkBg]);

  const activePalette: AudioPalette = useMemo(
    () =>
      artworkPalette || {
        primary: settings.glass.accentColor,
        secondary: settings.glass.secondaryColor,
        tertiary: settings.glass.tertiaryColor,
      },
    [
      artworkPalette,
      settings.glass.accentColor,
      settings.glass.secondaryColor,
      settings.glass.tertiaryColor,
    ]
  );

  // Automatic synchronized lyrics fetch when active track changes (supports local, online streams & YouTube!)
  useEffect(() => {
    const track = persistedActiveTrack;
    if (!track) {
      setSyncedLyrics([]);
      setPlainLyrics(null);
      setLyricsSource(undefined);
      return;
    }
    let cancelled = false;
    setLyricsLoading(true);
    setSyncedLyrics([]);
    setPlainLyrics(null);
    setLyricsSource(undefined);
    fetchLyrics(
      track.title,
      track.artist === 'Local Audio File' ? '' : track.artist,
      track.album && track.album !== 'YouTube' ? track.album : undefined,
      track.duration || undefined
    )
      .then((res) => {
        if (cancelled) return;
        setSyncedLyrics(res.syncedLyrics ? parseLrc(res.syncedLyrics) : []);
        setPlainLyrics(res.plainLyrics || null);
        setLyricsSource(res.source);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [persistedActiveTrack?.id]);

  // Home section loader (fetches real Audius & iTunes data)
  const loadSection = useCallback(async (sectionId: string) => {
    const def = HOME_SECTIONS.find((s) => s.id === sectionId);
    if (!def) return;
    setSectionLoading((prev) => ({ ...prev, [sectionId]: true }));
    setSectionErrors((prev) => {
      const next = { ...prev };
      delete next[sectionId];
      return next;
    });
    try {
      let tracks: Track[] = [];
      if (def.source === 'audius-trending') {
        tracks = await fetchAudiusTrending(undefined, 16);
      } else if (def.source === 'audius-search') {
        const res = await searchAudius(def.query, 14);
        tracks = res.tracks;
      } else if (def.source === 'archive') {
        tracks = await searchArchive(def.query, def.collection, 14);
      } else if (def.source === 'jamendo') {
        const res = await searchJamendo(def.query, settings.jamendoClientId);
        tracks = res.tracks;
        if (!res.configured) {
          setSectionErrors((prev) => ({
            ...prev,
            [sectionId]: 'Add your free Jamendo Client ID in Settings to load licensed full tracks.',
          }));
        }
      } else {
        tracks = await searchCatalog(def.query, def.country || 'IN', 14);
      }
      setSectionTracks((prev) => ({ ...prev, [sectionId]: tracks }));
    } catch (err) {
      setSectionErrors((prev) => ({
        ...prev,
        [sectionId]: err instanceof Error ? err.message : 'Unable to load tracks',
      }));
    } finally {
      setSectionLoading((prev) => ({ ...prev, [sectionId]: false }));
    }
  }, [settings.jamendoClientId]);

  // Load home sections progressively on mount so UI renders instantaneously
  useEffect(() => {
    const priority = HOME_SECTIONS.slice(0, 4);
    const rest = HOME_SECTIONS.slice(4);
    priority.forEach((s) => loadSection(s.id));
    const t = window.setTimeout(() => {
      rest.slice(0, 4).forEach((s) => loadSection(s.id));
    }, 650);
    const t2 = window.setTimeout(() => {
      rest.slice(4).forEach((s) => loadSection(s.id));
    }, 1400);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(t2);
    };
  }, [loadSection]);

  const navigate = useCallback(
    (view: NavView) => {
      setStandbyMode(false);
      setNavHistory((prev) => {
        if (prev[navIndex] === view) return prev;
        const sliced = prev.slice(0, navIndex + 1);
        return [...sliced, view];
      });
      setNavIndex((idx) => idx + 1);
    },
    [navIndex]
  );

  const goBack = () => setNavIndex((i) => Math.max(0, i - 1));
  const goForward = () => setNavIndex((i) => Math.min(navHistory.length - 1, i + 1));

  const playTrackWithHistory = useCallback(
    async (track: Track, list?: Track[]) => {
      // Pre-playback licence & source compliance check
      const licence = checkTrackPlaybackLicence(track);
      if (licence.requiresEmbed) {
        if (autoSkipTimerRef.current) window.clearTimeout(autoSkipTimerRef.current);
        // Pause direct audio engine when switching to official embed
        if (engine.isPlaying) engine.togglePlay();
        engine.setError(null);
        setEmbedAutoPlay(true);
        setEmbedTrack(track);
        setEmbedState({
          isPlaying: true,
          currentTime: 0,
          duration: track.duration || 0,
          error: null,
        });
        if (list && list.length > 0) {
          engine.setQueue(list);
        } else if (!engine.queue.some((t) => t.id === track.id)) {
          engine.addToQueue(track);
        }
        setRecentTracks((prev) => [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 30));
        return;
      }
      if (!licence.allowedDirect) {
        engine.setError(
          licence.message || 'This source does not permit direct full playback.'
        );
        return;
      }

      // Close embed if switching back to direct audio engine
      setEmbedTrack(null);
      setEmbedFullscreen(false);

      let playable = track;

      // Prefer genuine offline copy (IndexedDB blob or Electron local disk) whenever available!
      if (track.provider !== 'local' && (downloads.downloadedIds.has(track.id) || downloads.missingIds.has(track.id))) {
        const offlineResult = await downloads.resolveOfflineTrack(track.id);
        if (offlineResult.track) {
          playable = offlineResult.track;
          setRecentTracks((prev) =>
            [playable, ...prev.filter((t) => t.id !== playable.id)].slice(0, 30)
          );
          const safeQueue = list?.filter(
            (t) => t.playbackType !== 'embed' && t.licenseStatus !== 'restricted'
          );
          engine.loadAndPlay(playable, safeQueue);
          return;
        }
        if (offlineResult.missing && !navigator.onLine) {
          engine.setError(
            `Offline file for "${track.title}" is missing. Reconnect and re-download it from My Downloads.`
          );
          return;
        }
      }

      // Resolve real file stream & duration for Internet Archive items when streaming online
      if (track.provider === 'archive' && track.archiveIdentifier) {
        try {
          const resolved = await resolveArchiveTrack(track.archiveIdentifier);
          playable = {
            ...track,
            streamUrl: resolved.streamUrl,
            duration: resolved.duration || track.duration,
            licenseName: resolved.licenseName || track.licenseName,
            licenseUrl: resolved.licenseUrl || track.licenseUrl,
          };
        } catch (err) {
          engine.setError(
            err instanceof Error
              ? err.message
              : 'This Internet Archive entry has no browser-playable audio.'
          );
          return;
        }
      }

      setRecentTracks((prev) =>
        [playable, ...prev.filter((t) => t.id !== playable.id)].slice(0, 30)
      );
      const safeQueue = list?.filter(
        (t) => t.playbackType !== 'embed' && t.licenseStatus !== 'restricted'
      );
      engine.loadAndPlay(playable, safeQueue);
    },
    [downloads, engine]
  );

  // Unified transport controls that work seamlessly for both audio engine and YouTube IFrame Player API
  const isYoutubeActive = Boolean(embedTrack && embedTrack.provider === 'youtube');
  const activeDisplayTrack = embedTrack || engine.currentTrack;
  const activeIsPlaying = isYoutubeActive ? embedState.isPlaying : engine.isPlaying;
  const activeCurrentTime = isYoutubeActive ? embedState.currentTime : engine.currentTime;
  const activeDuration = isYoutubeActive
    ? embedState.duration || embedTrack?.duration || 0
    : engine.duration;

  const handleUnifiedTogglePlay = useCallback(() => {
    if (isYoutubeActive) {
      if (embedState.isPlaying) embedRef.current?.pause();
      else embedRef.current?.play();
      return;
    }
    engine.togglePlay();
  }, [embedState.isPlaying, engine, isYoutubeActive]);

  const handleUnifiedSeek = useCallback(
    (time: number) => {
      if (isYoutubeActive) {
        embedRef.current?.seekTo(time);
        setEmbedState((prev) => ({ ...prev, currentTime: time }));
        return;
      }
      engine.seek(time);
    },
    [engine, isYoutubeActive]
  );

  const handleUnifiedVolume = useCallback(
    (v: number) => {
      engine.setVolume(v);
      if (isYoutubeActive) embedRef.current?.setVolume(v);
    },
    [engine, isYoutubeActive]
  );

  const handleUnifiedPause = useCallback(() => {
    if (isYoutubeActive) {
      embedRef.current?.pause();
      return;
    }
    if (engine.isPlaying) {
      engine.togglePlay();
    }
  }, [engine, isYoutubeActive]);

  const sleepTimer = useSleepTimer({
    currentVolume: engine.volume,
    isPlaying: activeIsPlaying,
    onSetVolume: handleUnifiedVolume,
    onPausePlayback: handleUnifiedPause,
    onNotify: showToast,
  });

  sleepTrackEndRef.current = sleepTimer.handleTrackEndedForSleep;

  const handleUnifiedMute = useCallback(() => {
    const nextMuted = !engine.isMuted;
    engine.toggleMute();
    if (isYoutubeActive) embedRef.current?.setMuted(nextMuted);
  }, [engine, isYoutubeActive]);

  const handleUnifiedNext = useCallback(
    (fromAutoEnd = false) => {
      const current = embedTrack || engine.currentTrack;

      // Respect Repeat One on natural track completion
      if (fromAutoEnd && engine.repeat === 'one' && current) {
        if (isYoutubeActive) {
          embedRef.current?.seekTo(0);
          embedRef.current?.play();
        } else {
          engine.seek(0);
          engine.togglePlay();
        }
        return;
      }

      // If user turned AutoNext OFF and Repeat is Off, stop cleanly after the track finishes
      if (fromAutoEnd && !autoNext && engine.repeat === 'off') {
        return;
      }

      const queue = engine.queue;
      const playableFromQueue = queue.filter(
        (t) =>
          (!current || t.id !== current.id) &&
          !unavailableTrackIds.has(t.id) &&
          t.licenseStatus !== 'restricted'
      );

      // Shuffle mode across queue
      if (engine.shuffle && playableFromQueue.length > 0) {
        const pick = playableFromQueue[Math.floor(Math.random() * playableFromQueue.length)];
        if (pick) {
          playTrackWithHistory(pick);
          if (fromAutoEnd) showToast(`AutoNext: ${pick.title}`);
          return;
        }
      }

      // Sequential search for the next playable item in queue (works across mixed HTML5/YouTube queues!)
      if (queue.length > 0 && current) {
        const idx = queue.findIndex((t) => t.id === current.id);
        for (let step = 1; step <= queue.length; step++) {
          const nextPos = idx + step;
          if (nextPos >= queue.length) {
            if (engine.repeat === 'all') {
              const wrapped = queue[nextPos % queue.length];
              if (
                wrapped &&
                !unavailableTrackIds.has(wrapped.id) &&
                wrapped.licenseStatus !== 'restricted'
              ) {
                if (wrapped.id === current.id && isYoutubeActive) {
                  embedRef.current?.seekTo(0);
                  embedRef.current?.play();
                } else {
                  playTrackWithHistory(wrapped);
                }
                return;
              }
            }
            break;
          }
          const candidate = queue[nextPos];
          if (
            candidate &&
            candidate.id !== current.id &&
            !unavailableTrackIds.has(candidate.id) &&
            candidate.licenseStatus !== 'restricted'
          ) {
            playTrackWithHistory(candidate);
            if (fromAutoEnd) showToast(`AutoNext: ${candidate.title}`);
            return;
          }
        }
      }

      // Repeat All fallback when queue has only the current track
      if (engine.repeat === 'all' && current && !unavailableTrackIds.has(current.id)) {
        if (isYoutubeActive) {
          embedRef.current?.seekTo(0);
          embedRef.current?.play();
        } else {
          playTrackWithHistory(current);
        }
        return;
      }

      // Smart AutoNext continuation: pull next unplayed track from Smart Suggestions when queue ends
      if (autoNext) {
        const nextSuggested = smartSuggestionsRef.current.find(
          (t) =>
            (!current || t.id !== current.id) &&
            !unavailableTrackIds.has(t.id) &&
            t.licenseStatus !== 'restricted'
        );
        if (nextSuggested) {
          engine.addToQueue(nextSuggested);
          playTrackWithHistory(nextSuggested);
          showToast(`AutoNext: ${nextSuggested.title}`);
          return;
        }
      }

      // Final fallback if not auto-end
      if (!fromAutoEnd) {
        engine.playNext();
      }
    },
    [
      autoNext,
      embedTrack,
      engine,
      isYoutubeActive,
      playTrackWithHistory,
      showToast,
      unavailableTrackIds,
    ]
  );

  autoNextHandlerRef.current = handleUnifiedNext;

  const toggleAutoNext = useCallback(() => {
    setAutoNext((prev) => {
      const next = !prev;
      showToast(
        next
          ? 'AutoNext Play ON — next song will play automatically'
          : 'AutoNext Play OFF — stops after current song'
      );
      return next;
    });
  }, [showToast]);

  const handleUnifiedPrev = useCallback(() => {
    if (isYoutubeActive && embedTrack && engine.queue.length > 0) {
      if (embedState.currentTime > 3) {
        embedRef.current?.seekTo(0);
        return;
      }
      const idx = engine.queue.findIndex((t) => t.id === embedTrack.id);
      for (let step = 1; step <= engine.queue.length; step++) {
        const prevPos = (idx - step + engine.queue.length) % engine.queue.length;
        const candidate = engine.queue[prevPos];
        if (
          candidate &&
          candidate.id !== embedTrack.id &&
          !unavailableTrackIds.has(candidate.id) &&
          candidate.licenseStatus !== 'restricted'
        ) {
          playTrackWithHistory(candidate);
          return;
        }
      }
      return;
    }
    engine.playPrev();
  }, [embedState.currentTime, embedTrack, engine, isYoutubeActive, playTrackWithHistory, unavailableTrackIds]);

  const handlePlayNextInQueue = useCallback(
    (track: Track) => {
      engine.playNextInQueue(track, activeDisplayTrack?.id);
      showToast(`Queued next: ${track.title}`);
    },
    [activeDisplayTrack?.id, engine, showToast]
  );

  // Never autoplay unavailable or non-embeddable videos; auto-skip cleanly with loop guard
  const handleYouTubePlaybackError = useCallback(
    (failedTrack: Track, message: string) => {
      setUnavailableTrackIds((prev) => {
        const next = new Set(prev);
        next.add(failedTrack.id);
        return next;
      });
      const hasFallback = engine.queue.some(
        (t) =>
          t.id !== failedTrack.id &&
          !unavailableTrackIds.has(t.id) &&
          t.licenseStatus !== 'restricted'
      );
      if (hasFallback) {
        showToast(`${message} Skipping to next available track...`);
        if (autoSkipTimerRef.current) window.clearTimeout(autoSkipTimerRef.current);
        autoSkipTimerRef.current = window.setTimeout(() => {
          handleUnifiedNext(true);
        }, 1200);
      } else {
        showToast(message);
      }
    },
    [engine.queue, handleUnifiedNext, showToast, unavailableTrackIds]
  );

  const toggleLike = useCallback((track: Track) => {
    setLikedTracks((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      if (exists) return prev.filter((t) => t.id !== track.id);
      return [track, ...prev];
    });
  }, []);

  const likedIds = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);
  const favArtistIds = useMemo(() => new Set(favArtists.map((a) => a.id)), [favArtists]);

  const toggleFavArtist = useCallback((artist: ArtistProfile) => {
    setFavArtists((prev) =>
      prev.some((a) => a.id === artist.id)
        ? prev.filter((a) => a.id !== artist.id)
        : [artist, ...prev]
    );
  }, []);

  const executeSearch = useCallback(
    async (
      rawQuery: string,
      overrides?: { language?: string; genre?: string; source?: string }
    ) => {
      const q = rawQuery.trim();
      const lang = overrides?.language ?? searchLanguage;
      const g = overrides?.genre ?? searchGenre;
      const src = overrides?.source ?? searchSourceFilter;

      // Support pasting a YouTube or Spotify URL directly in the universal search bar
      const embedParsed = parseOfficialEmbedUrl(q);
      if (embedParsed) {
        setEmbedTrack(embedParsed);
        setRecentTracks((prev) =>
          [embedParsed, ...prev.filter((t) => t.id !== embedParsed.id)].slice(0, 30)
        );
        return;
      }

      if (!q && lang === 'All' && g === 'All') return;
      navigate('search');
      setIsSearching(true);
      setSearchError(null);
      try {
        const res = await searchUnifiedSources({
          query: q,
          language: lang,
          genre: g,
          source: src === 'downloadable' ? 'full' : src,
          jamendoClientId: settings.jamendoClientId,
          youtubeApiKey: settings.youtubeApiKey,
        });
        setSearchAudiusTracks(res.audiusTracks || []);
        setSearchArchiveTracks(res.archiveTracks || []);
        setSearchJamendoTracks(res.jamendoTracks || []);
        setSearchCatalogTracks(res.itunesTracks || []);
        setSearchSpotifyTracks(res.spotifyTracks || []);
        setSearchYoutubeTracks(res.youtubeTracks || []);
        setSearchArtists(res.artists || []);
        setSearchPlaylists(res.playlists || []);
        setSearchStatuses(res.statuses || {});
      } catch {
        setSearchError('Search could not reach online music sources. Check your connection.');
      } finally {
        setIsSearching(false);
      }
    },
    [
      navigate,
      searchGenre,
      searchLanguage,
      searchSourceFilter,
      settings.jamendoClientId,
      settings.youtubeApiKey,
    ]
  );

  const loadMood = useCallback(async (moodId: MoodId) => {
    const mood = MOODS.find((m) => m.id === moodId) || MOODS[0];
    setSelectedMood(moodId);
    setMoodLoading(true);
    try {
      const [aud, cat] = await Promise.allSettled([
        searchAudius(mood.audiusQuery, 10),
        searchCatalog(mood.query, 'IN', 10),
      ]);
      const combined = [
        ...(aud.status === 'fulfilled' ? aud.value.tracks : []),
        ...(cat.status === 'fulfilled' ? cat.value : []),
      ];
      setMoodTracks(combined);
    } finally {
      setMoodLoading(false);
    }
  }, []);

  const startRadioStation = useCallback(
    async (stationId: string) => {
      const st = RADIO_STATIONS.find((s) => s.id === stationId);
      if (!st) return;
      setLoadingStationId(stationId);
      try {
        let tracks: Track[] = [];
        if (st.source === 'audius-trending') tracks = await fetchAudiusTrending(undefined, 20);
        else if (st.source === 'audius-search') tracks = (await searchAudius(st.query, 20)).tracks;
        else tracks = await searchCatalog(st.query, 'IN', 20);
        if (tracks.length > 0) {
          setActiveStationId(stationId);
          playTrackWithHistory(tracks[0], tracks);
        }
      } finally {
        setLoadingStationId(null);
      }
    },
    [playTrackWithHistory]
  );

  // Start mood-based YouTube search discovery playlist (cached to save API quota)
  const startMoodRadioStation = useCallback(
    async (stationId: string) => {
      const st = PREM_RADIO_MOOD_STATIONS.find((s) => s.id === stationId);
      if (!st) return;
      setLoadingStationId(stationId);
      try {
        const cacheKey = `radio_mood|${st.id}`;
        const cached = storage.getYouTubeCache(cacheKey);
        let tracks: Track[] = cached?.tracks || [];
        if (tracks.length === 0) {
          const res = await searchYouTubeBollywood({
            query: st.query,
            limit: 18,
            regionCode: 'IN',
            relevanceLanguage: 'hi',
          });
          if (!res.configured) {
            showToast('YouTube Data API key is not configured.');
            return;
          }
          tracks = res.tracks;
          if (tracks.length > 0) {
            storage.setYouTubeCache(cacheKey, { tracks }, 6 * 60 * 60 * 1000);
          }
        }
        const playable = tracks.filter(
          (t) => !unavailableTrackIds.has(t.id) && t.licenseStatus !== 'restricted'
        );
        if (playable.length > 0) {
          setActiveStationId(stationId);
          playTrackWithHistory(playable[0], playable);
          showToast(`Prem Radio · ${st.name} (search-based video playlist)`);
        } else {
          showToast('No embeddable videos found for this mood right now.');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to start mood channel.');
      } finally {
        setLoadingStationId(null);
      }
    },
    [playTrackWithHistory, showToast, unavailableTrackIds]
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateGlass = useCallback((patch: Partial<AppSettings['glass']>) => {
    setSettings((prev) => ({ ...prev, glass: { ...prev.glass, ...patch } }));
  }, []);

  const toggleFullscreenWindow = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setWindowFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setWindowFullscreen(false);
    }
  }, []);

  // Global Keyboard Shortcuts (works for both HTML5 audio & YouTube IFrame Player API)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleUnifiedTogglePlay();
      } else if (e.code === 'ArrowRight') {
        handleUnifiedSeek(activeCurrentTime + 5);
      } else if (e.code === 'ArrowLeft') {
        handleUnifiedSeek(Math.max(0, activeCurrentTime - 5));
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        handleUnifiedVolume(engine.volume + 0.05);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        handleUnifiedVolume(engine.volume - 0.05);
      } else if (e.key.toLowerCase() === 'm') {
        handleUnifiedMute();
      } else if (e.key.toLowerCase() === 's') {
        engine.setShuffle((v) => !v);
      } else if (e.key.toLowerCase() === 'r') {
        engine.setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
      } else if (e.key.toLowerCase() === 'l') {
        navigate('lyrics');
      } else if (e.key.toLowerCase() === 'f') {
        if (isYoutubeActive) setEmbedFullscreen((v) => !v);
        else if (engine.currentTrack) setFullScreenOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'i') {
        updateSettings({ premIslandVisible: !settings.premIslandVisible });
      } else if (e.key.toLowerCase() === 't') {
        setSleepTimerOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeCurrentTime,
    engine,
    handleUnifiedMute,
    handleUnifiedSeek,
    handleUnifiedTogglePlay,
    handleUnifiedVolume,
    isYoutubeActive,
    navigate,
    settings.premIslandVisible,
    updateSettings,
  ]);

  // Prem Smart Queue recommendations from loaded catalog & mood
  const smartSuggestions = useMemo(() => {
    const inQueue = new Set(engine.queue.map((t) => t.id));
    const pool = [
      ...moodTracks,
      ...(sectionTracks['trending'] || []),
      ...(sectionTracks['workout'] || []),
      ...(sectionTracks['hindi-hits'] || []),
    ];
    return pool.filter((t) => !inQueue.has(t.id)).slice(0, 8);
  }, [engine.queue, moodTracks, sectionTracks]);

  smartSuggestionsRef.current = smartSuggestions;

  const cycleRepeat = () => {
    engine.setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  };

  const cycleSpeed = () => {
    const speeds = [0.75, 1, 1.25, 1.5, 2];
    const nextIdx = (speeds.indexOf(engine.playbackRate) + 1) % speeds.length;
    engine.setPlaybackRate(speeds[nextIdx]);
  };

  const electronApi = typeof window !== 'undefined' ? (window as any).prembeatsElectron : null;
  const isDesktop = Boolean(electronApi?.isDesktop);
  const activePlaybackError = isYoutubeActive ? embedState.error : engine.error;

  const handleOpenFloatingWindow = useCallback(() => {
    if (electronApi?.openFloatingWindow) {
      electronApi.openFloatingWindow();
      showToast('Opened always-on-top PREM ISLAND floating window');
    } else {
      updateSettings({ premIslandVisible: true });
      showToast('OS-level floating window is available in the Windows Electron desktop app. In-app Prem Island is active.');
    }
  }, [electronApi, showToast, updateSettings]);

  // Synchronize single shared playback state to Electron floating PREM ISLAND window (zero duplicate YouTube players!)
  useEffect(() => {
    if (!electronApi?.syncIslandState) return;
    electronApi.syncIslandState({
      track: activeDisplayTrack
        ? {
            id: activeDisplayTrack.id,
            title: activeDisplayTrack.title,
            artist: activeDisplayTrack.artist,
            artwork: activeDisplayTrack.artwork,
            duration: activeDisplayTrack.duration,
            provider: activeDisplayTrack.provider,
          }
        : null,
      isPlaying: activeIsPlaying,
      currentTime: activeCurrentTime,
      duration: activeDuration,
      volume: engine.volume,
      isMuted: engine.isMuted,
      shuffle: engine.shuffle,
      repeat: engine.repeat,
      isYoutube: isYoutubeActive,
      error: activePlaybackError,
      alwaysOnTop: settings.premIslandAlwaysOnTop,
      queue: engine.queue.slice(0, 10).map((t) => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
        duration: t.duration,
      })),
    });
  }, [
    electronApi,
    activeDisplayTrack,
    activeIsPlaying,
    activeCurrentTime,
    activeDuration,
    engine.volume,
    engine.isMuted,
    engine.shuffle,
    engine.repeat,
    engine.queue,
    isYoutubeActive,
    activePlaybackError,
    settings.premIslandAlwaysOnTop,
  ]);

  // Listen to remote control actions coming from the Electron floating PREM ISLAND window
  useEffect(() => {
    if (!electronApi?.onIslandAction) return;
    const unsub = electronApi.onIslandAction((payload: any) => {
      if (!payload || typeof payload !== 'object') return;
      switch (payload.type) {
        case 'toggle-play':
          handleUnifiedTogglePlay();
          break;
        case 'prev':
          handleUnifiedPrev();
          break;
        case 'next':
          handleUnifiedNext(false);
          break;
        case 'seek':
          if (typeof payload.time === 'number') handleUnifiedSeek(payload.time);
          break;
        case 'volume':
          if (typeof payload.volume === 'number') handleUnifiedVolume(payload.volume);
          break;
        case 'toggle-mute':
          handleUnifiedMute();
          break;
        case 'toggle-shuffle':
          engine.setShuffle((s) => !s);
          break;
        case 'cycle-repeat':
          engine.setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
          break;
        case 'play-queue-item': {
          const target = engine.queue.find((t) => t.id === payload.trackId);
          if (target) playTrackWithHistory(target);
          break;
        }
        case 'toggle-always-on-top':
          updateSettings({ premIslandAlwaysOnTop: !settings.premIslandAlwaysOnTop });
          break;
        case 'open-fullscreen':
          if (isYoutubeActive) setEmbedFullscreen(true);
          else if (engine.currentTrack) setFullScreenOpen(true);
          break;
        default:
          break;
      }
    });
    return () => {
      unsub?.();
    };
  }, [
    electronApi,
    engine,
    handleUnifiedMute,
    handleUnifiedNext,
    handleUnifiedPrev,
    handleUnifiedSeek,
    handleUnifiedTogglePlay,
    handleUnifiedVolume,
    isYoutubeActive,
    playTrackWithHistory,
    settings.premIslandAlwaysOnTop,
    updateSettings,
  ]);

  const createPlaylist = (name: string, description: string) => {
    const pl: UserPlaylist = {
      id: `pl_${Date.now()}`,
      name,
      description,
      createdAt: Date.now(),
      tracks: [],
    };
    setPlaylists((prev) => [pl, ...prev]);
    showToast(`Created playlist: ${name}`);
  };

  const renamePlaylist = (playlistId: string, name: string, description: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => (pl.id === playlistId ? { ...pl, name, description } : pl))
    );
    showToast(`Renamed playlist to ${name}`);
  };

  const addTrackToPlaylist = (playlistId: string, track: Track) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        if (pl.tracks.some((t) => t.id === track.id)) return pl;
        return { ...pl, tracks: [...pl.tracks, track] };
      })
    );
    setPlaylistModalTrack(null);
    showToast(`Added to playlist`);
  };

  return (
    <div className="relative h-screen w-full overflow-hidden flex flex-col bg-[#f4f5f8] dark:bg-[#050508] text-slate-900 dark:text-slate-100">
      {/* Ambient Dynamic Gradient Lighting (Red, Purple, Blue tinted by album art) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
        <div
          className="prem-ambient-orb absolute -top-32 -left-24 w-[520px] h-[520px] rounded-full opacity-25 dark:opacity-38"
          style={{ background: activePalette.primary }}
        />
        <div
          className="prem-ambient-orb absolute top-1/3 right-[-120px] w-[540px] h-[540px] rounded-full opacity-20 dark:opacity-32"
          style={{ background: activePalette.secondary }}
        />
        <div
          className="prem-ambient-orb absolute -bottom-40 left-1/3 w-[560px] h-[480px] rounded-full opacity-18 dark:opacity-28"
          style={{ background: activePalette.tertiary }}
        />
      </div>

      {/* Custom Glass Title Bar */}
      <TitleBarWrapper
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={executeSearch}
        theme={settings.glass.theme}
        onToggleTheme={() =>
          updateGlass({ theme: settings.glass.theme === 'dark' ? 'light' : 'dark' })
        }
        isFullscreen={windowFullscreen}
        onMinimizeToIsland={() => {
          updateSettings({ premIslandVisible: true });
          if (electronApi?.minimizeToIsland) {
            electronApi.minimizeToIsland();
          }
        }}
        onToggleMaximize={toggleFullscreenWindow}
        onGoBack={goBack}
        onGoForward={goForward}
        canGoBack={navIndex > 0}
        canGoForward={navIndex < navHistory.length - 1}
        onTogglePremIsland={() =>
          updateSettings({ premIslandVisible: !settings.premIslandVisible })
        }
        premIslandVisible={settings.premIslandVisible}
        downloadCount={syncedOfflineTracks.length}
        activeDownloadCount={downloads.activeCount}
        onOpenDownloads={() => navigate('downloads')}
        sleepTimerActive={sleepTimer.isActive}
        sleepTimerLabel={sleepTimer.countdownLabel}
        onOpenSleepTimer={() => setSleepTimerOpen(true)}
        onStandby={() => setStandbyMode(true)}
      />

      <OfflineIndicator />

      {/* Main Desktop Shell */}
      <div className="relative z-10 flex-1 flex min-h-0 overflow-hidden">
        <SidebarWrapper
          activeView={activeView}
          onNavigate={navigate}
          likedCount={likedTracks.length}
          playlistCount={playlists.length}
          downloadCount={syncedOfflineTracks.length}
          activeDownloadCount={downloads.activeCount}
        />

        <main
          className={`flex-1 overflow-y-auto prem-scroll min-w-0 ${
            queueOpen ? 'lg:mr-[348px]' : ''
          }`}
        >
          {engine.error && (
            <div className="mx-5 sm:mx-8 mt-4 rounded-2xl bg-rose-500/12 border border-rose-500/30 px-4 py-2.5 flex items-center justify-between gap-3 text-[13px] text-rose-600 dark:text-rose-300">
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {engine.error}
              </span>
              <button
                onClick={() => engine.setError(null)}
                className="p-1 hover:bg-rose-500/20 rounded-lg cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeView === 'home' && (
            <HomeView
              accountName={settings.accountName}
              sectionTracks={sectionTracks}
              sectionLoading={sectionLoading}
              sectionErrors={sectionErrors}
              recentTracks={recentTracks}
              currentTrack={engine.currentTrack}
              isPlaying={engine.isPlaying}
              likedIds={likedIds}
              downloadedIds={downloads.downloadedIds}
              activeDownloadMap={downloads.activeTaskMap}
              showProviderLabels={settings.showProviderLabels}
              onlyAdFree={settings.onlyAdFreeQueue}
              onPlayTrack={playTrackWithHistory}
              onToggleLike={toggleLike}
              onAddToQueue={engine.addToQueue}
              onDownloadTrack={(t) => downloads.enqueueDownload(t)}
              onPauseDownload={downloads.pauseDownload}
              onCancelDownload={downloads.cancelDownload}
              onRetrySection={loadSection}
              onSelectMood={(m) => {
                navigate('mood');
                loadMood(m);
              }}
              onSelectLanguage={(lang) => {
                setSearchLanguage(lang);
                setSearchQuery(lang);
                executeSearch(lang, { language: lang });
              }}
              onNavigate={navigate}
            />
          )}

          {activeView === 'bollywood' && (
            <BollywoodView
              currentTrack={activeDisplayTrack}
              isPlaying={activeIsPlaying}
              likedIds={likedIds}
              onPlayTrack={playTrackWithHistory}
              onPlayNext={handlePlayNextInQueue}
              onToggleLike={toggleLike}
              onAddToQueue={(t) => {
                engine.addToQueue(t);
                showToast(`Added to queue: ${t.title}`);
              }}
              onAddToPlaylist={(t) => setPlaylistModalTrack(t)}
            />
          )}

          {activeView === 'search' && (
            <SearchView
              query={searchQuery}
              onQueryChange={setSearchQuery}
              language={searchLanguage}
              onLanguageChange={setSearchLanguage}
              genre={searchGenre}
              onGenreChange={setSearchGenre}
              sourceFilter={searchSourceFilter}
              onSourceFilterChange={setSearchSourceFilter}
              onSearch={executeSearch}
              isSearching={isSearching}
              error={searchError}
              sourceStatuses={searchStatuses}
              audiusTracks={searchAudiusTracks}
              archiveTracks={searchArchiveTracks}
              jamendoTracks={searchJamendoTracks}
              catalogTracks={searchCatalogTracks}
              spotifyTracks={searchSpotifyTracks}
              youtubeTracks={searchYoutubeTracks}
              artists={searchArtists}
              playlists={searchPlaylists}
              currentTrack={engine.currentTrack}
              isPlaying={engine.isPlaying}
              likedIds={likedIds}
              downloadedIds={downloads.downloadedIds}
              activeDownloadMap={downloads.activeTaskMap}
              favArtistIds={favArtistIds}
              showProviderLabels={settings.showProviderLabels}
              onPlayTrack={playTrackWithHistory}
              onToggleLike={toggleLike}
              onAddToQueue={engine.addToQueue}
              onAddToPlaylist={(t) => setPlaylistModalTrack(t)}
              onDownloadTrack={(t) => downloads.enqueueDownload(t)}
              onPauseDownload={downloads.pauseDownload}
              onCancelDownload={downloads.cancelDownload}
              onToggleFavArtist={toggleFavArtist}
              onOpenSettings={() => navigate('settings')}
            />
          )}

          {activeView === 'library' && (
            <LibraryView
              likedTracks={likedTracks}
              recentTracks={recentTracks}
              localTracks={localTracks}
              offlineTracks={syncedOfflineTracks}
              favArtists={favArtists}
              playlists={playlists}
              currentTrack={engine.currentTrack}
              isPlaying={engine.isPlaying}
              likedIds={likedIds}
              downloadedIds={downloads.downloadedIds}
              activeDownloadMap={downloads.activeTaskMap}
              showProviderLabels={settings.showProviderLabels}
              onPlayTrack={playTrackWithHistory}
              onToggleLike={toggleLike}
              onAddToQueue={engine.addToQueue}
              onDownloadTrack={(t) => downloads.enqueueDownload(t)}
              onImportLocalTracks={(tracks) => setLocalTracks((prev) => [...tracks, ...prev])}
              onRemoveLocalTrack={(id) =>
                setLocalTracks((prev) => {
                  const target = prev.find((t) => t.id === id);
                  if (target) URL.revokeObjectURL(target.streamUrl);
                  return prev.filter((t) => t.id !== id);
                })
              }
              onCreatePlaylist={createPlaylist}
              onRenamePlaylist={renamePlaylist}
              onDeletePlaylist={(id) => setPlaylists((prev) => prev.filter((p) => p.id !== id))}
              onRemoveFromPlaylist={(plId, trId) =>
                setPlaylists((prev) =>
                  prev.map((p) =>
                    p.id === plId ? { ...p, tracks: p.tracks.filter((t) => t.id !== trId) } : p
                  )
                )
              }
              onToggleFavArtist={toggleFavArtist}
            />
          )}

          {activeView === 'downloads' && (
            <DownloadsView
              isElectron={downloads.isElectron}
              settings={downloads.settings}
              onUpdateSettings={downloads.updateSettings}
              tasks={downloads.tasks}
              offlineTracks={downloads.offlineTracks}
              offlineArtworkUrls={downloads.offlineArtworkUrls}
              storageStats={downloads.storageStats}
              currentTrack={activeDisplayTrack}
              isPlaying={activeIsPlaying}
              onPlayTrack={playTrackWithHistory}
              onAddToQueue={(t) => {
                engine.addToQueue(t);
                showToast(`Added to queue: ${t.title}`);
              }}
              onAddToPlaylist={(t) => setPlaylistModalTrack(t)}
              onCreateOfflinePlaylist={(name, tracks) => {
                const pl: UserPlaylist = {
                  id: `pl_offline_${Date.now()}`,
                  name,
                  description: 'Offline playlist (plays without internet)',
                  createdAt: Date.now(),
                  tracks,
                };
                setPlaylists((prev) => [pl, ...prev]);
                showToast(`Created offline playlist: ${name}`);
              }}
              onPauseDownload={downloads.pauseDownload}
              onResumeDownload={downloads.resumeDownload}
              onCancelDownload={downloads.cancelDownload}
              onRetryDownload={downloads.retryDownload}
              onRemoveTask={downloads.removeTask}
              onPauseAll={downloads.pauseAll}
              onResumeAll={downloads.resumeAll}
              onClearCompleted={downloads.clearCompleted}
              onRemoveDownloaded={downloads.removeDownloaded}
              onRedownload={downloads.redownloadTrack}
              onVerifyFiles={() => void downloads.verifyFiles()}
              onSelectFolder={() => void downloads.selectStorageFolder()}
              onOpenFolder={(p) => void downloads.openStorageFolder(p)}
              onBrowseDownloadable={() => {
                setSearchSourceFilter('downloadable');
                setSearchQuery('classical acoustic');
                void executeSearch('classical acoustic', { source: 'downloadable' });
              }}
            />
          )}

          {activeView === 'radio' && (
            <RadioView
              activeStationId={activeStationId}
              loadingStationId={loadingStationId}
              onStartStation={startRadioStation}
              onStartMoodRadio={startMoodRadioStation}
            />
          )}

          {activeView === 'mood' && (
            <MoodView
              selectedMood={selectedMood}
              moodTracks={moodTracks}
              loading={moodLoading}
              currentTrack={engine.currentTrack}
              isPlaying={engine.isPlaying}
              likedIds={likedIds}
              downloadedIds={downloads.downloadedIds}
              activeDownloadMap={downloads.activeTaskMap}
              showProviderLabels={settings.showProviderLabels}
              onSelectMood={loadMood}
              onPlayTrack={playTrackWithHistory}
              onToggleLike={toggleLike}
              onAddToQueue={engine.addToQueue}
              onDownloadTrack={(t) => downloads.enqueueDownload(t)}
              onPauseDownload={downloads.pauseDownload}
              onCancelDownload={downloads.cancelDownload}
            />
          )}

          {activeView === 'sources' && (
            <OnlineSourcesView
              settings={settings}
              credentialsStatus={credentialsStatus}
              onUpdateSettings={updateSettings}
              onOpenSettings={() => navigate('settings')}
            />
          )}

          {activeView === 'theatre' && <VideoTheatreView />}

          {activeView === 'visuals' && (
            <VisualsView
              track={engine.currentTrack}
              isPlaying={engine.isPlaying}
              palette={activePalette}
              analyserRef={engine.analyserRef}
            />
          )}

          {activeView === 'eq' && (
            <EqView
              presetId={eqState.presetId}
              gains={engine.eqGains}
              webAudioActive={engine.webAudioActive}
              onSelectPreset={(id, gains) => {
                setEqState({ presetId: id, gains });
                engine.applyEqGains(gains);
              }}
              onChangeBand={(idx, val) => {
                const next = [...engine.eqGains];
                next[idx] = val;
                setEqState({ presetId: 'custom', gains: next });
                engine.applyEqGains(next);
              }}
            />
          )}

          {activeView === 'lyrics' && (
            <LyricsView
              track={activeDisplayTrack}
              syncedLyrics={syncedLyrics}
              plainLyrics={plainLyrics}
              lyricsSource={lyricsSource}
              loading={lyricsLoading}
              currentTime={activeCurrentTime}
              onSeek={handleUnifiedSeek}
              onSelectCandidate={(cand: LyricsCandidate) => {
                setSyncedLyrics(cand.syncedLyrics ? parseLrc(cand.syncedLyrics) : []);
                setPlainLyrics(cand.plainLyrics || null);
                setLyricsSource('LRCLIB (Selected)');
                showToast(`Loaded lyrics: ${cand.trackName}`);
              }}
            />
          )}

          {activeView === 'ai' && (
            <AiAssistantView
              selectedModel={settings.openRouterModel}
              onModelChange={(modelId) => updateSettings({ openRouterModel: modelId })}
              credentialsStatus={credentialsStatus}
              currentTrack={activeDisplayTrack}
              isPlaying={activeIsPlaying}
              likedTracks={likedTracks}
              likedIds={likedIds}
              listeningHistory={listeningHistory}
              downloadedIds={downloads.downloadedIds}
              activeDownloadMap={downloads.activeTaskMap}
              showProviderLabels={settings.showProviderLabels}
              onPlayTrack={playTrackWithHistory}
              onToggleLike={toggleLike}
              onAddToQueue={(t) => {
                engine.addToQueue(t);
                showToast(`Added to queue: ${t.title}`);
              }}
              onAddToPlaylist={(t) => setPlaylistModalTrack(t)}
              onDownloadTrack={(t) => downloads.enqueueDownload(t)}
              onSaveGeneratedPlaylist={(name, description, tracks) => {
                const pl: UserPlaylist = {
                  id: `pl_ai_${Date.now()}`,
                  name,
                  description,
                  createdAt: Date.now(),
                  tracks,
                };
                setPlaylists((prev) => [pl, ...prev]);
                showToast(`Saved AI playlist: ${name}`);
              }}
              onOpenSettings={() => navigate('settings')}
            />
          )}

          {activeView === 'recap' && (
            <RecapView
              history={listeningHistory}
              likedCount={likedTracks.length}
              playlistCount={playlists.length}
              onClearHistory={() => {
                setListeningHistory([]);
                storage.saveHistory([]);
              }}
            />
          )}

          {activeView === 'connect' && (
            <ConnectView
              selectedDeviceId={settings.selectedAudioDeviceId}
              onSelectDevice={(id) => updateSettings({ selectedAudioDeviceId: id })}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              settings={settings}
              credentialsStatus={credentialsStatus}
              onCredentialsUpdated={(updated) => setCredentialsStatus(updated)}
              onUpdateSettings={updateSettings}
              onUpdateGlass={updateGlass}
              onRestored={() => {
                setSettings(storage.getSettings());
                setLikedTracks(storage.getLiked());
                setPlaylists(storage.getPlaylists());
                setFavArtists(storage.getFavArtists());
                setListeningHistory(storage.getHistory());
                const restoredEq = storage.getEq();
                setEqState(restoredEq);
                engine.applyEqGains(restoredEq.gains);
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden flex items-center justify-around py-1.5 border-t border-slate-900/8 dark:border-white/8 bg-white/75 dark:bg-[#090910]/85 backdrop-blur-xl z-20">
        {[
          { id: 'home', label: 'Home', icon: Home },
          { id: 'bollywood', label: 'Bollywood', icon: Flame },
          { id: 'search', label: 'Search', icon: Search },
          { id: 'library', label: 'Library', icon: Library },
          { id: 'downloads', label: 'Downloads', icon: Download },
          { id: 'theatre', label: 'Video', icon: Film },
          { id: 'settings', label: 'More', icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id as NavView)}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 text-[10.5px] font-medium cursor-pointer ${
                active ? 'text-rose-500' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Glass Player Bar (synced to both HTML5 Audio & YouTube IFrame Player API) */}
      <PlayerBar
        track={activeDisplayTrack}
        isPlaying={activeIsPlaying}
        isLoading={!isYoutubeActive && engine.isLoading}
        currentTime={activeCurrentTime}
        duration={activeDuration}
        volume={engine.volume}
        isMuted={engine.isMuted}
        shuffle={engine.shuffle}
        repeat={engine.repeat}
        playbackRate={engine.playbackRate}
        isLiked={activeDisplayTrack ? likedIds.has(activeDisplayTrack.id) : false}
        isDownloaded={activeDisplayTrack ? downloads.downloadedIds.has(activeDisplayTrack.id) : false}
        downloadTask={activeDisplayTrack ? downloads.activeTaskMap.get(activeDisplayTrack.id) : undefined}
        queueOpen={queueOpen}
        showProviderLabels={settings.showProviderLabels}
        onTogglePlay={handleUnifiedTogglePlay}
        onPrev={handleUnifiedPrev}
        onNext={() => handleUnifiedNext(false)}
        onSeek={handleUnifiedSeek}
        onVolumeChange={handleUnifiedVolume}
        onToggleMute={handleUnifiedMute}
        onToggleShuffle={() => engine.setShuffle((s) => !s)}
        onCycleRepeat={cycleRepeat}
        onCycleSpeed={cycleSpeed}
        onToggleLike={toggleLike}
        onDownloadTrack={(t) => downloads.enqueueDownload(t)}
        onPauseDownload={downloads.pauseDownload}
        onToggleQueue={() => setQueueOpen((q) => !q)}
        onOpenLyrics={() => navigate('lyrics')}
        onOpenEq={() => navigate('eq')}
        onOpenFullScreen={() => {
          if (isYoutubeActive) setEmbedFullscreen((f) => !f);
          else if (engine.currentTrack) setFullScreenOpen(true);
        }}
        sleepTimerActive={sleepTimer.isActive}
        sleepTimerLabel={sleepTimer.countdownLabel}
        onOpenSleepTimer={() => setSleepTimerOpen(true)}
        autoNext={autoNext}
        onToggleAutoNext={toggleAutoNext}
      />

      {/* Queue Drawer */}
      <QueueDrawer
        open={queueOpen}
        queue={engine.queue}
        smartSuggestions={smartSuggestions}
        currentTrack={activeDisplayTrack}
        unavailableIds={unavailableTrackIds}
        autoNext={autoNext}
        onToggleAutoNext={toggleAutoNext}
        onClose={() => setQueueOpen(false)}
        onPlayTrack={(t) => playTrackWithHistory(t)}
        onRemoveFromQueue={engine.removeFromQueue}
        onMoveItem={engine.moveQueueItem}
        onClearQueue={engine.clearQueue}
        onAddSuggestion={(t) => {
          engine.addToQueue(t);
          playTrackWithHistory(t);
        }}
      />

      {/* Floating Prem Island (synced to single shared playback state: Local Audio, Open Streams & Official YouTube IFrame) */}
      {settings.premIslandVisible && !fullScreenOpen && !embedFullscreen && (
        <PremIsland
          track={activeDisplayTrack}
          isPlaying={activeIsPlaying}
          currentTime={activeCurrentTime}
          duration={activeDuration}
          volume={engine.volume}
          isMuted={engine.isMuted}
          shuffle={engine.shuffle}
          repeat={engine.repeat}
          queue={engine.queue}
          playbackError={activePlaybackError}
          webAudioActive={engine.webAudioActive}
          analyserRef={engine.analyserRef}
          alwaysOnTop={settings.premIslandAlwaysOnTop}
          isDesktop={isDesktop}
          onToggleAlwaysOnTop={() => {
            const next = !settings.premIslandAlwaysOnTop;
            updateSettings({ premIslandAlwaysOnTop: next });
            electronApi?.setAlwaysOnTop?.(next);
          }}
          onOpenFloatingWindow={handleOpenFloatingWindow}
          onTogglePlay={handleUnifiedTogglePlay}
          onPrev={handleUnifiedPrev}
          onNext={() => handleUnifiedNext(false)}
          onSeek={handleUnifiedSeek}
          onVolumeChange={handleUnifiedVolume}
          onToggleMute={handleUnifiedMute}
          onToggleShuffle={() => engine.setShuffle((s) => !s)}
          onCycleRepeat={cycleRepeat}
          onPlayQueueTrack={(t) => playTrackWithHistory(t)}
          isDownloaded={activeDisplayTrack ? downloads.downloadedIds.has(activeDisplayTrack.id) : false}
          downloadTask={activeDisplayTrack ? downloads.activeTaskMap.get(activeDisplayTrack.id) : undefined}
          onDownloadTrack={(t) => downloads.enqueueDownload(t)}
          onPauseDownload={downloads.pauseDownload}
          sleepTimerActive={sleepTimer.isActive}
          sleepTimerLabel={sleepTimer.countdownLabel}
          onOpenSleepTimer={() => setSleepTimerOpen(true)}
          autoNext={autoNext}
          onToggleAutoNext={toggleAutoNext}
          onClose={() => updateSettings({ premIslandVisible: false })}
          onOpenFullScreen={() => {
            if (isYoutubeActive) setEmbedFullscreen(true);
            else if (engine.currentTrack) setFullScreenOpen(true);
          }}
        />
      )}

      {/* Official YouTube IFrame API / Spotify Embedded Player */}
      <OfficialEmbedPlayer
        ref={embedRef}
        track={embedTrack}
        fullscreen={embedFullscreen}
        autoPlay={embedAutoPlay}
        isPlaying={activeIsPlaying}
        currentTime={activeCurrentTime}
        duration={activeDuration}
        volume={engine.volume}
        isMuted={engine.isMuted}
        shuffle={engine.shuffle}
        repeat={engine.repeat}
        onToggleFullscreen={() => setEmbedFullscreen((f) => !f)}
        onTogglePlay={handleUnifiedTogglePlay}
        onPrev={handleUnifiedPrev}
        onNext={() => handleUnifiedNext(false)}
        onSeek={handleUnifiedSeek}
        onVolumeChange={handleUnifiedVolume}
        onToggleMute={handleUnifiedMute}
        onToggleShuffle={() => engine.setShuffle((s) => !s)}
        onCycleRepeat={cycleRepeat}
        onToggleQueue={() => setQueueOpen((q) => !q)}
        onClose={() => {
          setEmbedTrack(null);
          setEmbedFullscreen(false);
          setEmbedState({ isPlaying: false, currentTime: 0, duration: 0, error: null });
        }}
        onStateChange={(snap) => setEmbedState(snap)}
        onEnded={() => {
          if (sleepTimer.handleTrackEndedForSleep()) return;
          handleUnifiedNext(true);
        }}
        onPlaybackError={handleYouTubePlaybackError}
        initialVolume={engine.volume}
        sponsorBlockEnabled={settings.sponsorBlockEnabled}
        sponsorBlockCategories={settings.sponsorBlockCategories}
      />

      {/* Subtle Toast Notification */}
      {toastMsg && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[70] prem-glass-strong px-4 py-2 rounded-full text-[12.5px] font-medium text-slate-900 dark:text-white shadow-xl border border-slate-900/10 dark:border-white/15 pointer-events-none">
          {toastMsg}
        </div>
      )}

      {/* Full Screen Player */}
      <FullScreenPlayer
        open={fullScreenOpen}
        track={engine.currentTrack}
        palette={activePalette}
        isPlaying={engine.isPlaying}
        currentTime={engine.currentTime}
        duration={engine.duration}
        shuffle={engine.shuffle}
        repeat={engine.repeat}
        isLiked={engine.currentTrack ? likedIds.has(engine.currentTrack.id) : false}
        isDownloaded={engine.currentTrack ? downloads.downloadedIds.has(engine.currentTrack.id) : false}
        downloadTask={engine.currentTrack ? downloads.activeTaskMap.get(engine.currentTrack.id) : undefined}
        syncedLyrics={syncedLyrics}
        plainLyrics={plainLyrics}
        analyserRef={engine.analyserRef}
        onClose={() => setFullScreenOpen(false)}
        onTogglePlay={engine.togglePlay}
        onPrev={engine.playPrev}
        onNext={engine.playNext}
        onSeek={engine.seek}
        onToggleShuffle={() => engine.setShuffle((s) => !s)}
        onCycleRepeat={cycleRepeat}
        onToggleLike={toggleLike}
        onDownloadTrack={(t) => downloads.enqueueDownload(t)}
        onPauseDownload={downloads.pauseDownload}
        onCancelDownload={downloads.cancelDownload}
        sleepTimerActive={sleepTimer.isActive}
        sleepTimerLabel={sleepTimer.countdownLabel}
        onOpenSleepTimer={() => setSleepTimerOpen(true)}
      />

      {/* Night Dim Screen Overlay (active only when Sleep Timer & Dim Mode are ON) */}
      {sleepTimer.isActive && sleepTimer.prefs.dimScreen && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[45] bg-[#03030c]/45 transition-opacity duration-700"
        />
      )}

      {/* PREMBEATS Sleep Timer Modal — Listen, Relax & Sleep */}
      <SleepTimerModal
        open={sleepTimerOpen}
        onClose={() => setSleepTimerOpen(false)}
        mode={sleepTimer.mode}
        isActive={sleepTimer.isActive}
        remainingSeconds={sleepTimer.remainingSeconds}
        progress={sleepTimer.progress}
        isFading={sleepTimer.isFading}
        countdownLabel={sleepTimer.countdownLabel}
        fadeOut={sleepTimer.prefs.fadeOut}
        fadeDurationSeconds={sleepTimer.prefs.fadeDurationSeconds}
        dimScreen={sleepTimer.prefs.dimScreen}
        onStartDuration={sleepTimer.startDurationTimer}
        onStartEndOfTrack={sleepTimer.startEndOfTrackTimer}
        onExtend={sleepTimer.extendTimer}
        onCancel={() => sleepTimer.cancelTimer()}
        onUpdatePrefs={sleepTimer.updatePrefs}
        onStartRelaxMix={(kind) => {
          navigate('mood');
          loadMood(kind);
        }}
      />

      {/* Add to Playlist Modal */}
      {playlistModalTrack && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPlaylistModalTrack(null)}
        >
          <div
            className="prem-glass-strong rounded-3xl p-5 w-full max-w-sm space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Add to Playlist</h3>
              <button
                onClick={() => setPlaylistModalTrack(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 truncate">
              {playlistModalTrack.title} · {playlistModalTrack.artist}
            </p>
            <div className="space-y-1.5 max-h-60 overflow-y-auto prem-scroll">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  onClick={() => addTrackToPlaylist(pl.id, playlistModalTrack)}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] hover:bg-rose-500/18 transition-colors text-[13.5px] font-medium cursor-pointer flex justify-between"
                >
                  <span className="truncate">{pl.name}</span>
                  <span className="text-[11.5px] font-mono text-slate-500">{pl.tracks.length}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Standby overlay when user hits Close on web preview */}
      {standbyMode && (
        <div className="fixed inset-0 z-50 bg-[#050508]/92 backdrop-blur-2xl flex flex-col items-center justify-center p-6 text-center space-y-4">
          <img src={ASSETS.appIcon} alt="PREMBEATS" className="w-16 h-16 rounded-2xl" />
          <h2 className="font-display text-2xl font-semibold text-white">PREMBEATS Standby</h2>
          <p className="text-[13.5px] text-white/60 max-w-sm">
            Music Beyond Boundaries · Developed by Prem Sangam. Audio continues while minimized in standby.
          </p>
          <button
            onClick={() => setStandbyMode(false)}
            className="px-6 py-2.5 rounded-full text-[13.5px] font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--prem-accent)' }}
          >
            Reopen PREMBEATS
          </button>
        </div>
      )}
    </div>
  );
}
