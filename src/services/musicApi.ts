import {
  AiChatMessage,
  ArtistProfile,
  CredentialsStatus,
  LyricsCandidate,
  OnlinePlaylist,
  OpenRouterModel,
  SponsorBlockSegment,
  Track,
  UnifiedSearchResult,
} from '../types';

export async function fetchAudiusTrending(genre?: string, limit = 16): Promise<Track[]> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (genre && genre !== 'All') params.set('genre', genre);
  const res = await fetch(`/api/audius/trending?${params.toString()}`);
  if (!res.ok) throw new Error('Unable to load Audius trending tracks');
  const data = (await res.json()) as { tracks?: Track[] };
  return data.tracks || [];
}

export async function searchAudius(
  query: string,
  limit = 16
): Promise<{ tracks: Track[]; artists: ArtistProfile[]; playlists: OnlinePlaylist[] }> {
  const res = await fetch(
    `/api/audius/search?q=${encodeURIComponent(query)}&limit=${limit}`
  );
  if (!res.ok) throw new Error('Audius search failed');
  const data = (await res.json()) as {
    tracks?: Track[];
    artists?: ArtistProfile[];
    playlists?: OnlinePlaylist[];
  };
  return {
    tracks: data.tracks || [],
    artists: data.artists || [],
    playlists: data.playlists || [],
  };
}

export async function searchArchive(
  query: string,
  collection?: string,
  limit = 14
): Promise<Track[]> {
  const params = new URLSearchParams({ q: query, limit: String(limit) });
  if (collection) params.set('collection', collection);
  const res = await fetch(`/api/archive/search?${params.toString()}`);
  if (!res.ok) throw new Error('Internet Archive search failed');
  const data = (await res.json()) as { tracks?: Track[] };
  return data.tracks || [];
}

export async function searchCatalog(
  query: string,
  country = 'IN',
  limit = 12
): Promise<Track[]> {
  const res = await fetch(
    `/api/catalog/search?q=${encodeURIComponent(query)}&country=${country}&limit=${limit}`
  );
  if (!res.ok) throw new Error('Catalog search failed');
  const data = (await res.json()) as { tracks?: Track[] };
  return data.tracks || [];
}

export async function searchJamendo(
  query: string,
  clientId?: string,
  tags?: string
): Promise<{ configured: boolean; tracks: Track[]; message?: string }> {
  const params = new URLSearchParams({ q: query });
  if (clientId) params.set('clientId', clientId);
  if (tags) params.set('tags', tags);
  const res = await fetch(`/api/jamendo/search?${params.toString()}`);
  if (!res.ok) throw new Error('Jamendo search failed');
  return (await res.json()) as { configured: boolean; tracks: Track[]; message?: string };
}

export async function searchUnifiedSources(options: {
  query: string;
  language?: string;
  genre?: string;
  source?: string;
  jamendoClientId?: string;
  youtubeApiKey?: string;
}): Promise<UnifiedSearchResult> {
  const params = new URLSearchParams({ q: options.query });
  if (options.language) params.set('language', options.language);
  if (options.genre) params.set('genre', options.genre);
  if (options.source) params.set('source', options.source);
  if (options.jamendoClientId) params.set('jamendoClientId', options.jamendoClientId);
  if (options.youtubeApiKey) params.set('youtubeApiKey', options.youtubeApiKey);
  const res = await fetch(`/api/sources/search?${params.toString()}`);
  if (!res.ok) throw new Error('Unified Music Source Engine search failed');
  return (await res.json()) as UnifiedSearchResult;
}

export async function resolveArchiveTrack(identifier: string): Promise<{
  fileName: string;
  streamUrl: string;
  duration: number;
  licenseName: string;
  licenseUrl: string;
}> {
  const res = await fetch(`/api/archive/resolve/${encodeURIComponent(identifier)}`);
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || 'No playable full audio found for this archive item');
  }
  return (await res.json()) as {
    fileName: string;
    streamUrl: string;
    duration: number;
    licenseName: string;
    licenseUrl: string;
  };
}

export async function searchYouTubeBollywood(options: {
  query: string;
  limit?: number;
  pageToken?: string;
  regionCode?: string;
  relevanceLanguage?: 'hi' | 'en';
  videoDuration?: 'any' | 'short' | 'medium' | 'long';
  publishedAfter?: string;
  order?: 'relevance' | 'date' | 'viewCount';
  apiKey?: string;
}): Promise<{
  configured: boolean;
  tracks: Track[];
  nextPageToken?: string;
  prevPageToken?: string;
  totalResults?: number;
  cached?: boolean;
  errorCode?: string;
  error?: string;
}> {
  const params = new URLSearchParams({
    q: options.query,
    limit: String(options.limit || 25),
    regionCode: options.regionCode || 'IN',
    relevanceLanguage: options.relevanceLanguage || 'hi',
  });
  if (options.pageToken) params.set('pageToken', options.pageToken);
  if (options.videoDuration && options.videoDuration !== 'any') {
    params.set('videoDuration', options.videoDuration);
  }
  if (options.publishedAfter) params.set('publishedAfter', options.publishedAfter);
  if (options.order && options.order !== 'relevance') params.set('order', options.order);
  if (options.apiKey) params.set('apiKey', options.apiKey);

  const res = await fetch(`/api/youtube/search?${params.toString()}`);
  const data = (await res.json()) as {
    configured: boolean;
    tracks?: Track[];
    nextPageToken?: string;
    prevPageToken?: string;
    totalResults?: number;
    cached?: boolean;
    errorCode?: string;
    error?: string;
  };
  if (!res.ok) {
    const err = new Error(data.error || 'YouTube search failed') as Error & { code?: string };
    err.code = data.errorCode;
    throw err;
  }
  return {
    configured: data.configured,
    tracks: data.tracks || [],
    nextPageToken: data.nextPageToken,
    prevPageToken: data.prevPageToken,
    totalResults: data.totalResults,
    cached: data.cached,
    errorCode: data.errorCode,
    error: data.error,
  };
}

export async function fetchYouTubeVideoDetails(ids: string[]): Promise<Track[]> {
  if (ids.length === 0) return [];
  const res = await fetch(`/api/youtube/videos?ids=${encodeURIComponent(ids.slice(0, 25).join(','))}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { videos?: Track[] };
  return data.videos || [];
}

export async function fetchLyrics(
  title: string,
  artist: string,
  album?: string,
  duration?: number
): Promise<{
  syncedLyrics: string | null;
  plainLyrics: string | null;
  source?: string;
  trackName?: string;
  artistName?: string;
}> {
  const params = new URLSearchParams({ title, artist });
  if (album) params.set('album', album);
  if (duration && duration > 0) params.set('duration', String(Math.round(duration)));
  const res = await fetch(`/api/lyrics?${params.toString()}`);
  if (!res.ok) return { syncedLyrics: null, plainLyrics: null };
  return (await res.json()) as {
    syncedLyrics: string | null;
    plainLyrics: string | null;
    source?: string;
    trackName?: string;
    artistName?: string;
  };
}

export async function searchLyricsCandidates(query: string): Promise<LyricsCandidate[]> {
  const q = query.trim();
  if (!q) return [];
  const res = await fetch(`/api/lyrics/search?q=${encodeURIComponent(q)}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: LyricsCandidate[]; candidates?: LyricsCandidate[] };
  return data.results || data.candidates || [];
}

export async function searchSpotify(
  query: string,
  limit = 12
): Promise<{
  configured: boolean;
  tracks: Track[];
  artists: ArtistProfile[];
  message?: string;
}> {
  const res = await fetch(
    `/api/spotify/search?q=${encodeURIComponent(query)}&limit=${limit}`
  );
  if (!res.ok) {
    return { configured: false, tracks: [], artists: [], message: 'Spotify search unavailable' };
  }
  const data = (await res.json()) as {
    configured?: boolean;
    tracks?: Track[];
    artists?: ArtistProfile[];
    message?: string;
  };
  return {
    configured: Boolean(data.configured),
    tracks: data.tracks || [],
    artists: data.artists || [],
    message: data.message,
  };
}

export async function fetchSpotifyArtist(id: string): Promise<ArtistProfile | null> {
  const res = await fetch(`/api/spotify/artist/${encodeURIComponent(id)}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { artist?: ArtistProfile };
  return data.artist || null;
}

export async function fetchSponsorBlockSegments(
  videoId: string,
  categories?: string[]
): Promise<SponsorBlockSegment[]> {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return [];
  const params = new URLSearchParams();
  if (categories && categories.length > 0) {
    params.set('categories', categories.join(','));
  }
  const qs = params.toString();
  const res = await fetch(`/api/sponsorblock/${encodeURIComponent(videoId)}${qs ? `?${qs}` : ''}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { segments?: SponsorBlockSegment[] };
  return Array.isArray(data.segments) ? data.segments : [];
}

export async function fetchCredentialsStatus(): Promise<CredentialsStatus> {
  const res = await fetch('/api/credentials/status');
  if (!res.ok) {
    throw new Error('Unable to check credential status');
  }
  return (await res.json()) as CredentialsStatus;
}

export async function saveSessionCredentials(payload: {
  youtubeApiKey?: string;
  jamendoClientId?: string;
  spotifyClientId?: string;
  spotifyClientSecret?: string;
  openRouterApiKey?: string;
}): Promise<CredentialsStatus> {
  const res = await fetch('/api/credentials/session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'PREMBEATS',
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    status?: CredentialsStatus;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not save credentials to session vault');
  }
  if (!data.status) return fetchCredentialsStatus();
  return data.status;
}

export async function clearSessionCredential(
  provider: 'youtube' | 'jamendo' | 'spotify' | 'openrouter'
): Promise<CredentialsStatus> {
  const res = await fetch(`/api/credentials/session/${encodeURIComponent(provider)}`, {
    method: 'DELETE',
    headers: { 'X-Requested-With': 'PREMBEATS' },
  });
  const data = (await res.json().catch(() => ({}))) as {
    status?: CredentialsStatus;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not clear credential');
  }
  if (!data.status) return fetchCredentialsStatus();
  return data.status;
}

export async function fetchOpenRouterModels(): Promise<{
  models: OpenRouterModel[];
  error?: string;
}> {
  const res = await fetch('/api/openrouter/models');
  if (!res.ok) {
    return {
      models: [{ id: 'openrouter/free', name: 'OpenRouter Free Router (Auto)', isFree: true }],
      error: 'Could not refresh live model catalog',
    };
  }
  const data = (await res.json()) as { models?: OpenRouterModel[]; error?: string };
  return {
    models: data.models || [{ id: 'openrouter/free', name: 'OpenRouter Free Router (Auto)', isFree: true }],
    error: data.error,
  };
}

export async function sendAiChat(payload: {
  messages: Pick<AiChatMessage, 'role' | 'content'>[];
  model?: string;
  currentTrack?: { title: string; artist: string; genre?: string; provider?: string } | null;
  likedSummary?: string[];
  historySummary?: string[];
}): Promise<{ reply: string; model: string }> {
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'PREMBEATS',
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    reply?: string;
    model?: string;
    error?: string;
    errorCode?: string;
  };
  if (!res.ok) {
    const err = new Error(data.error || 'AI Assistant request failed') as Error & {
      code?: string;
    };
    err.code = data.errorCode;
    throw err;
  }
  return { reply: data.reply || '', model: data.model || payload.model || 'openrouter/free' };
}

export async function generateAiPlaylist(payload: {
  mood: string;
  genre?: string;
  artist?: string;
  language?: string;
  count?: number;
  preferFullLength?: boolean;
  model?: string;
  historySummary?: string[];
}): Promise<{
  title: string;
  description: string;
  tracks: Track[];
  requestedCount: number;
  matchedCount: number;
  unmatchedSuggestions: { title: string; artist: string }[];
  model: string;
}> {
  const res = await fetch('/api/ai/playlist', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'PREMBEATS',
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    title?: string;
    description?: string;
    tracks?: Track[];
    requestedCount?: number;
    matchedCount?: number;
    unmatchedSuggestions?: { title: string; artist: string }[];
    model?: string;
    error?: string;
    errorCode?: string;
  };
  if (!res.ok) {
    const err = new Error(data.error || 'AI Playlist generation failed') as Error & {
      code?: string;
    };
    err.code = data.errorCode;
    throw err;
  }
  return {
    title: data.title || 'AI Curated Playlist',
    description: data.description || '',
    tracks: data.tracks || [],
    requestedCount: data.requestedCount || payload.count || 8,
    matchedCount: data.matchedCount || (data.tracks?.length ?? 0),
    unmatchedSuggestions: data.unmatchedSuggestions || [],
    model: data.model || payload.model || 'openrouter/free',
  };
}

