export type ProviderId =
  | 'audius'
  | 'archive'
  | 'jamendo'
  | 'itunes'
  | 'youtube'
  | 'spotify'
  | 'local';

export type PlaybackType = 'full' | 'preview' | 'embed' | 'local';

export type LicenseStatus =
  | 'permitted-full'
  | 'permitted-preview'
  | 'permitted-embed'
  | 'local-owned'
  | 'restricted';

export type NavView =
  | 'home'
  | 'bollywood'
  | 'search'
  | 'library'
  | 'downloads'
  | 'radio'
  | 'mood'
  | 'sources'
  | 'theatre'
  | 'visuals'
  | 'eq'
  | 'lyrics'
  | 'ai'
  | 'recap'
  | 'connect'
  | 'settings';

export type MoodId =
  | 'happy'
  | 'sad'
  | 'romantic'
  | 'energetic'
  | 'chill'
  | 'focus'
  | 'workout';

export type RepeatMode = 'off' | 'all' | 'one';

export type VisualizerStyle = 'bars' | 'wave' | 'radial' | 'aurora';

export interface Track {
  id: string;
  title: string;
  artist: string;
  artistHandle?: string;
  album: string;
  genre: string;
  language?: string;
  duration: number;
  artwork: string;
  streamUrl: string;
  provider: ProviderId;
  playbackType: PlaybackType;
  adStatus: 'ad-free' | 'may-contain-ads';
  licenseStatus?: LicenseStatus;
  licenseName?: string;
  licenseUrl?: string;
  permalink?: string;
  embedUrl?: string;
  archiveIdentifier?: string;
  releaseYear?: string;
  publishedAt?: string;
  playCount?: number;
  mood?: string;
  downloadable?: boolean;
  downloadUrl?: string;
  localFileName?: string;
  restrictionReason?: string;
  addedAt?: number;
  offlineAvailable?: boolean;
  fileMissing?: boolean;
  downloadedAt?: number;
  downloadedSize?: number;
}

export interface ArtistProfile {
  id: string;
  name: string;
  handle?: string;
  avatar: string;
  followers?: number;
  trackCount?: number;
  provider: ProviderId;
  verified?: boolean;
  bio?: string;
}

export interface OnlinePlaylist {
  id: string;
  rawId?: string;
  title: string;
  creator: string;
  artwork: string;
  trackCount: number;
  provider: ProviderId;
  permalink?: string;
}

export interface UserPlaylist {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  tracks: Track[];
  coverArtwork?: string;
}

export interface LocalVideoItem {
  id: string;
  title: string;
  fileName: string;
  url: string;
  size: number;
  mimeType: string;
  subtitleUrl?: string;
  subtitleName?: string;
  duration?: number;
  addedAt: number;
}

export interface LyricLine {
  time: number;
  text: string;
}

export interface ListeningEvent {
  trackId: string;
  title: string;
  artist: string;
  genre: string;
  artwork: string;
  seconds: number;
  timestamp: number;
}

export interface GlassSettings {
  theme: 'dark' | 'light';
  blur: number;
  opacity: number;
  accentColor: string;
  secondaryColor: string;
  tertiaryColor: string;
  reduceMotion: boolean;
  dynamicArtworkBg: boolean;
}

export interface AppSettings {
  glass: GlassSettings;
  audioQuality: 'standard' | 'high' | 'lossless';
  crossfadeSeconds: number;
  gapless: boolean;
  defaultFolderLabel: string;
  downloadFolderLabel: string;
  language: 'English' | 'Hindi' | 'Bhojpuri' | 'Punjabi';
  onlyAdFreeQueue: boolean;
  showProviderLabels: boolean;
  premIslandVisible: boolean;
  premIslandAlwaysOnTop: boolean;
  sponsorBlockEnabled: boolean;
  sponsorBlockCategories: string[];
  openRouterModel: string;
  jamendoClientId: string;
  spotifyClientId: string;
  youtubeApiKey: string;
  youtubeApiKeyConfigured: boolean;
  accountName: string;
  selectedAudioDeviceId: string;
  privacySaveHistory: boolean;
}

export interface EqPreset {
  id: string;
  name: string;
  gains: number[];
}

export interface HomeSectionDef {
  id: string;
  title: string;
  subtitle: string;
  query: string;
  source: 'audius-trending' | 'audius-search' | 'archive' | 'jamendo' | 'itunes';
  genre?: string;
  country?: string;
  collection?: string;
  cover?: string;
}

export interface AudioPalette {
  primary: string;
  secondary: string;
  tertiary: string;
}

export interface UnifiedSearchResult {
  audiusTracks: Track[];
  archiveTracks: Track[];
  jamendoTracks: Track[];
  itunesTracks: Track[];
  spotifyTracks?: Track[];
  youtubeTracks: Track[];
  artists: ArtistProfile[];
  playlists: OnlinePlaylist[];
  statuses: Record<string, string>;
}

export interface SponsorBlockSegment {
  UUID: string;
  segment: [number, number];
  category: string;
  videoDuration?: number;
}

export interface CredentialsStatus {
  youtube: boolean;
  spotify: boolean;
  openrouter: boolean;
  jamendo: boolean;
  sources: {
    youtube: 'env' | 'session' | 'none';
    spotify: 'env' | 'session' | 'none';
    openrouter: 'env' | 'session' | 'none';
    jamendo: 'env' | 'session' | 'none';
  };
}

export interface OpenRouterModel {
  id: string;
  name: string;
  contextLength?: number;
  pricingPrompt?: string;
  isFree?: boolean;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  model?: string;
}

export interface LyricsCandidate {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
  syncedLyrics: string | null;
  plainLyrics: string | null;
}

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface DownloadSettings {
  folderPath: string;
  organizeByArtistAlbum: boolean;
  downloadArtwork: boolean;
  maxConcurrent: number;
}

export interface DownloadTask {
  id: string;
  track: Track;
  status: DownloadStatus;
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBps: number;
  supportsResume: boolean;
  error?: string;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  relativePath?: string;
  localPath?: string;
  mimeType?: string;
  ext?: string;
}

export interface DownloadedTrack {
  id: string;
  track: Track;
  downloadedAt: number;
  fileSize: number;
  mimeType: string;
  ext: string;
  relativePath: string;
  localPath?: string;
  hasBlob: boolean;
  artworkStored: boolean;
  fileMissing?: boolean;
  storageMode: 'electron-disk' | 'indexeddb';
}

