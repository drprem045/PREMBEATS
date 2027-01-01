import { DEFAULT_SETTINGS } from '../constants';
import {
  AppSettings,
  ArtistProfile,
  ListeningEvent,
  Track,
  UserPlaylist,
} from '../types';

const KEYS = {
  settings: 'prembeats_settings_v1',
  liked: 'prembeats_liked_v1',
  recent: 'prembeats_recent_v1',
  playlists: 'prembeats_playlists_v1',
  favArtists: 'prembeats_fav_artists_v1',
  eq: 'prembeats_eq_v1',
  history: 'prembeats_listening_history_v1',
  playback: 'prembeats_playback_state_v1',
  searchHistory: 'prembeats_search_history_v1',
  ytCache: 'prembeats_yt_cache_v1',
  islandState: 'prembeats_island_state_v1',
};

export interface PersistedYouTubeCacheEntry {
  tracks: Track[];
  nextPageToken?: string;
  prevPageToken?: string;
  totalResults?: number;
  savedAt: number;
  ttlMs: number;
}

export interface PersistedPlaybackState {
  track: Track | null;
  queue: Track[];
  position: number;
  shuffle?: boolean;
  repeat?: 'off' | 'all' | 'one';
  autoNext?: boolean;
  volume?: number;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota or storage unavailable
  }
}

export const storage = {
  getSettings(): AppSettings {
    const saved = readJson<Partial<AppSettings>>(KEYS.settings, {});
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      glass: {
        ...DEFAULT_SETTINGS.glass,
        ...(saved.glass || {}),
      },
    };
  },
  saveSettings: (v: AppSettings) => {
    // Never persist plaintext API keys in browser localStorage;
    // secrets live in server env vars, server session memory, or Electron safeStorage DPAPI vault.
    const sanitized: AppSettings = {
      ...v,
      youtubeApiKey: '',
      jamendoClientId: '',
      spotifyClientId: '',
    };
    writeJson(KEYS.settings, sanitized);
  },

  getLiked: () => readJson<Track[]>(KEYS.liked, []),
  saveLiked: (v: Track[]) => writeJson(KEYS.liked, v),

  getRecent: () => readJson<Track[]>(KEYS.recent, []),
  saveRecent: (v: Track[]) => writeJson(KEYS.recent, v),

  getPlaylists: () =>
    readJson<UserPlaylist[]>(KEYS.playlists, [
      {
        id: 'pl-default-night',
        name: 'Late Night Glass',
        description: 'Curated night drives, acoustics, and atmospheric beats',
        createdAt: Date.now() - 86400000,
        tracks: [],
      },
    ]),
  savePlaylists: (v: UserPlaylist[]) => writeJson(KEYS.playlists, v),

  getFavArtists: () => readJson<ArtistProfile[]>(KEYS.favArtists, []),
  saveFavArtists: (v: ArtistProfile[]) => writeJson(KEYS.favArtists, v),

  getEq: () =>
    readJson<{ presetId: string; gains: number[] }>(KEYS.eq, {
      presetId: 'flat',
      gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    }),
  saveEq: (v: { presetId: string; gains: number[] }) => writeJson(KEYS.eq, v),

  getHistory: () => readJson<ListeningEvent[]>(KEYS.history, []),
  saveHistory: (v: ListeningEvent[]) => writeJson(KEYS.history, v),

  getSearchHistory: () => readJson<string[]>(KEYS.searchHistory, []),
  saveSearchHistory: (items: string[]) => {
    const clean: string[] = [];
    const seen = new Set<string>();
    for (const raw of items) {
      const s = raw.trim();
      if (!s) continue;
      const lower = s.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      clean.push(s);
      if (clean.length >= 15) break;
    }
    writeJson(KEYS.searchHistory, clean);
  },

  getYouTubeCache(key: string): PersistedYouTubeCacheEntry | null {
    const map = readJson<Record<string, PersistedYouTubeCacheEntry>>(KEYS.ytCache, {});
    const entry = map[key];
    if (!entry) return null;
    if (Date.now() - entry.savedAt > entry.ttlMs) return null;
    return entry;
  },

  setYouTubeCache(
    key: string,
    payload: Omit<PersistedYouTubeCacheEntry, 'savedAt' | 'ttlMs'>,
    ttlMs = 6 * 60 * 60 * 1000
  ): void {
    const map = readJson<Record<string, PersistedYouTubeCacheEntry>>(KEYS.ytCache, {});
    const now = Date.now();
    // Prune expired entries and cap cache size to protect localStorage quota
    for (const k of Object.keys(map)) {
      if (now - map[k].savedAt > map[k].ttlMs) delete map[k];
    }
    const keys = Object.keys(map);
    if (keys.length >= 28) {
      keys
        .sort((a, b) => map[a].savedAt - map[b].savedAt)
        .slice(0, keys.length - 27)
        .forEach((k) => delete map[k]);
    }
    map[key] = { ...payload, savedAt: now, ttlMs };
    writeJson(KEYS.ytCache, map);
  },

  getPlaybackState: () =>
    readJson<PersistedPlaybackState>(KEYS.playback, {
      track: null,
      queue: [],
      position: 0,
      shuffle: false,
      repeat: 'off',
      autoNext: true,
      volume: 0.82,
    }),
  savePlaybackState: (v: PersistedPlaybackState) => writeJson(KEYS.playback, v),

  getIslandState: () =>
    readJson<{ x: number; y: number; expanded: boolean } | null>(KEYS.islandState, null),
  saveIslandState: (v: { x: number; y: number; expanded: boolean } | null) =>
    writeJson(KEYS.islandState, v),

  exportBackup(): string {
    const safeSettings: AppSettings = {
      ...this.getSettings(),
      youtubeApiKey: '',
      jamendoClientId: '',
      spotifyClientId: '',
    };
    return JSON.stringify(
      {
        app: 'PREMBEATS',
        version: '1.3.0',
        exportedAt: new Date().toISOString(),
        settings: safeSettings,
        liked: this.getLiked(),
        playlists: this.getPlaylists(),
        favArtists: this.getFavArtists(),
        eq: this.getEq(),
        history: this.getHistory(),
      },
      null,
      2
    );
  },

  importBackup(jsonText: string): boolean {
    try {
      const parsed = JSON.parse(jsonText) as Record<string, any>;
      if (parsed.app !== 'PREMBEATS') return false;
      if (parsed.settings) this.saveSettings(parsed.settings);
      if (Array.isArray(parsed.liked)) this.saveLiked(parsed.liked);
      if (Array.isArray(parsed.playlists)) this.savePlaylists(parsed.playlists);
      if (Array.isArray(parsed.favArtists)) this.saveFavArtists(parsed.favArtists);
      if (parsed.eq) this.saveEq(parsed.eq);
      if (Array.isArray(parsed.history)) this.saveHistory(parsed.history);
      return true;
    } catch {
      return false;
    }
  },
};
