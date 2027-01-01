import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const currentDir =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = process.env.PORT !== undefined ? Number(process.env.PORT) : 3000;
const HOST = process.env.HOST || '0.0.0.0';

app.use(express.json({ limit: '1mb' }));

// Short-lived in-memory metadata cache (respects provider guidelines; never caches audio streams)
const metaCache = new Map<string, { data: unknown; expiresAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

function getCache<T>(key: string): T | null {
  const entry = metaCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    metaCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCache(key: string, data: unknown, ttlMs = CACHE_TTL_MS): void {
  if (metaCache.size > 240) {
    const firstKey = metaCache.keys().next().value;
    if (firstKey) metaCache.delete(firstKey);
  }
  metaCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

// Reusable sliding-window rate limiter (in-memory, zero external dependencies)
function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    const key = req.ip || req.socket.remoteAddress || 'local';
    const now = Date.now();
    const recent = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
        errorCode: 'rateLimited',
      });
      return;
    }
    recent.push(now);
    buckets.set(key, recent);
    if (buckets.size > 500) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey) buckets.delete(oldestKey);
    }
    next();
  };
}

const apiRateLimiter = createRateLimiter(120, 60 * 1000);
const aiRateLimiter = createRateLimiter(20, 60 * 1000);
app.use('/api', apiRateLimiter);

// Resilient fetch with exponential backoff for transient network / 429 / 5xx failures
async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  options: { retries?: number; timeoutMs?: number } = {}
): Promise<Response> {
  const retries = options.retries ?? 2;
  const timeoutMs = options.timeoutMs ?? 8000;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        const delay = 350 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        const delay = 350 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Upstream request failed');
}

// In-memory runtime session credential vault (env vars always take priority; never written to disk)
const sessionVault: {
  openrouterApiKey?: string;
  spotifyClientId?: string;
  spotifyClientSecret?: string;
  jamendoClientId?: string;
  youtubeApiKey?: string;
} = {};

let spotifyTokenCache: { token: string; expiresAt: number; idFingerprint: string } | null = null;

function getEffectiveCredentials() {
  const youtube = process.env.YOUTUBE_API_KEY || sessionVault.youtubeApiKey || '';
  const openrouter = process.env.OPENROUTER_API_KEY || sessionVault.openrouterApiKey || '';
  const spotifyId = process.env.SPOTIFY_CLIENT_ID || sessionVault.spotifyClientId || '';
  const spotifySecret = process.env.SPOTIFY_CLIENT_SECRET || sessionVault.spotifyClientSecret || '';
  const jamendo = process.env.JAMENDO_CLIENT_ID || sessionVault.jamendoClientId || '';
  return { youtube, openrouter, spotifyId, spotifySecret, jamendo };
}

function getCredentialsStatus() {
  return {
    youtube: Boolean(process.env.YOUTUBE_API_KEY || sessionVault.youtubeApiKey),
    spotify: Boolean(
      (process.env.SPOTIFY_CLIENT_ID || sessionVault.spotifyClientId) &&
        (process.env.SPOTIFY_CLIENT_SECRET || sessionVault.spotifyClientSecret)
    ),
    openrouter: Boolean(process.env.OPENROUTER_API_KEY || sessionVault.openrouterApiKey),
    jamendo: Boolean(process.env.JAMENDO_CLIENT_ID || sessionVault.jamendoClientId),
    sources: {
      youtube: process.env.YOUTUBE_API_KEY
        ? 'env'
        : sessionVault.youtubeApiKey
        ? 'session'
        : 'none',
      spotify:
        process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET
          ? 'env'
          : sessionVault.spotifyClientId && sessionVault.spotifyClientSecret
          ? 'session'
          : 'none',
      openrouter: process.env.OPENROUTER_API_KEY
        ? 'env'
        : sessionVault.openrouterApiKey
        ? 'session'
        : 'none',
      jamendo: process.env.JAMENDO_CLIENT_ID
        ? 'env'
        : sessionVault.jamendoClientId
        ? 'session'
        : 'none',
    },
  };
}

async function getSpotifyAccessToken(): Promise<string | null> {
  const { spotifyId, spotifySecret } = getEffectiveCredentials();
  if (!spotifyId || !spotifySecret) return null;
  const fingerprint = `${spotifyId.slice(0, 6)}:${spotifySecret.slice(0, 4)}`;
  if (
    spotifyTokenCache &&
    spotifyTokenCache.idFingerprint === fingerprint &&
    spotifyTokenCache.expiresAt > Date.now() + 30_000
  ) {
    return spotifyTokenCache.token;
  }
  const basic = Buffer.from(`${spotifyId}:${spotifySecret}`).toString('base64');
  const res = await fetchWithRetry(
    'https://accounts.spotify.com/api/token',
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    },
    { retries: 1, timeoutMs: 8000 }
  );
  if (!res.ok) {
    throw new Error('Spotify authentication failed. Check your Client ID and Client Secret.');
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error('Spotify did not return an access token.');
  spotifyTokenCache = {
    token: json.access_token,
    expiresAt: Date.now() + (Number(json.expires_in) || 3600) * 1000,
    idFingerprint: fingerprint,
  };
  return json.access_token;
}

async function searchSpotifyOfficial(query: string, limit = 12): Promise<{
  configured: boolean;
  tracks: NormalizedTrack[];
  artists: { id: string; name: string; avatar: string; followers: number; provider: string; bio?: string }[];
  error?: string;
}> {
  const token = await getSpotifyAccessToken();
  if (!token) return { configured: false, tracks: [], artists: [] };

  const safeLimit = Math.min(Math.max(limit, 1), 20);
  const cacheKey = `spotify_search_${query.toLowerCase()}_${safeLimit}`;
  const cached = getCache<{ tracks: NormalizedTrack[]; artists: any[] }>(cacheKey);
  if (cached) return { configured: true, ...cached };

  const params = new URLSearchParams({
    q: query,
    type: 'track,artist',
    limit: String(safeLimit),
  });
  const res = await fetchWithRetry(
    `https://api.spotify.com/v1/search?${params.toString()}`,
    { headers: { Authorization: `Bearer ${token}` } },
    { retries: 1, timeoutMs: 8000 }
  );
  if (!res.ok) {
    throw new Error(`Spotify Web API returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    tracks?: { items?: Record<string, any>[] };
    artists?: { items?: Record<string, any>[] };
  };

  const tracks: NormalizedTrack[] = (json.tracks?.items || [])
    .filter((item) => item && item.id && item.name)
    .map((item) => {
      const id = String(item.id);
      const hasPreview = Boolean(item.preview_url);
      const artwork =
        item.album?.images?.[0]?.url || item.album?.images?.[1]?.url || '';
      const artists = Array.isArray(item.artists)
        ? item.artists.map((a: any) => String(a.name || '')).filter(Boolean).join(', ')
        : 'Spotify Artist';
      return {
        id: `spotify_${id}`,
        title: String(item.name),
        artist: artists || 'Spotify Artist',
        album: String(item.album?.name || 'Single'),
        genre: 'Spotify Catalog',
        duration: hasPreview ? 30 : Math.round((Number(item.duration_ms) || 0) / 1000),
        artwork: String(artwork),
        streamUrl: hasPreview ? String(item.preview_url) : '',
        embedUrl: `https://open.spotify.com/embed/track/${encodeURIComponent(id)}?utm_source=generator&theme=0`,
        provider: 'spotify',
        playbackType: hasPreview ? 'preview' : 'embed',
        adStatus: hasPreview ? 'ad-free' : 'may-contain-ads',
        licenseStatus: hasPreview ? 'permitted-preview' : 'permitted-embed',
        licenseName: hasPreview
          ? 'Spotify Official 30s Preview'
          : 'Spotify Official Embed (Account Eligible)',
        licenseUrl: 'https://www.spotify.com/legal/',
        permalink: item.external_urls?.spotify
          ? String(item.external_urls.spotify)
          : `https://open.spotify.com/track/${encodeURIComponent(id)}`,
        releaseYear: item.album?.release_date
          ? String(item.album.release_date).slice(0, 4)
          : undefined,
        restrictionReason: hasPreview
          ? 'Spotify Web API provides 30-second previews only.'
          : 'Opens Spotify official embedded player; full playback depends on your Spotify account.',
      };
    });

  const artists = (json.artists?.items || []).map((a) => ({
    id: `spotify_artist_${a.id}`,
    name: String(a.name || 'Artist'),
    avatar: a.images?.[0]?.url || a.images?.[1]?.url || '',
    followers: Number(a.followers?.total) || 0,
    provider: 'spotify',
    bio: Array.isArray(a.genres) && a.genres.length > 0 ? a.genres.slice(0, 3).join(', ') : undefined,
  }));

  setCache(cacheKey, { tracks, artists }, 10 * 60 * 1000);
  return { configured: true, tracks, artists };
}

// Cached Audius discovery node
let cachedAudiusHost: { url: string; expiresAt: number } | null = null;
const AUDIUS_APP_NAME = 'PREMBEATS';

async function getAudiusHost(): Promise<string> {
  if (cachedAudiusHost && cachedAudiusHost.expiresAt > Date.now()) {
    return cachedAudiusHost.url;
  }
  try {
    const res = await fetch('https://api.audius.co', {
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const json = (await res.json()) as { data?: string[] };
      const host = json.data?.find((u) => typeof u === 'string' && u.startsWith('https://'));
      if (host) {
        cachedAudiusHost = { url: host.replace(/\/$/, ''), expiresAt: Date.now() + 10 * 60 * 1000 };
        return cachedAudiusHost.url;
      }
    }
  } catch {
    // Fall back to official discovery gateway
  }
  return 'https://discoveryprovider.audius.co';
}

export interface NormalizedTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  language?: string;
  duration: number;
  artwork: string;
  streamUrl: string;
  provider: 'audius' | 'itunes' | 'jamendo' | 'archive' | 'youtube' | 'spotify';
  playbackType: 'full' | 'preview' | 'embed';
  adStatus: 'ad-free' | 'may-contain-ads';
  licenseStatus: 'permitted-full' | 'permitted-preview' | 'permitted-embed' | 'restricted';
  licenseName: string;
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
  artistHandle?: string;
  restrictionReason?: string;
}

function mapAudiusTrack(item: Record<string, any>, host: string): NormalizedTrack | null {
  const id = String(item?.id ?? '');
  if (!id || !item?.title) return null;
  const isStreamable = item.is_streamable !== false && !item.is_unlisted;
  const artworkObj = item?.artwork ?? {};
  const artwork =
    artworkObj['480x480'] || artworkObj['1000x1000'] || artworkObj['150x150'] || '';
  const streamUrl = isStreamable
    ? `/api/audius/stream/${encodeURIComponent(id)}?host=${encodeURIComponent(host)}`
    : '';
  const releaseDate = typeof item.release_date === 'string' ? item.release_date : '';
  return {
    id: `audius_${id}`,
    title: String(item.title),
    artist: String(item.user?.name || item.user?.handle || 'Independent Artist'),
    artistHandle: item.user?.handle ? String(item.user.handle) : undefined,
    album: String(item.mood || item.genre || 'Audius Release'),
    genre: String(item.genre || 'Electronic'),
    duration: Number(item.duration) || 0,
    artwork: String(artwork),
    streamUrl,
    provider: 'audius',
    playbackType: 'full',
    adStatus: 'ad-free',
    licenseStatus: isStreamable ? 'permitted-full' : 'restricted',
    licenseName: isStreamable ? 'Audius Open Stream' : 'Streaming Restricted by Artist',
    licenseUrl: item.permalink ? `https://audius.co${item.permalink}` : 'https://audius.co',
    permalink: item.permalink ? `https://audius.co${item.permalink}` : undefined,
    releaseYear: releaseDate ? releaseDate.slice(0, 4) : undefined,
    playCount: Number(item.play_count) || undefined,
    mood: item.mood ? String(item.mood) : undefined,
    downloadable: Boolean(item.is_downloadable && isStreamable),
    downloadUrl: item.is_downloadable && isStreamable ? streamUrl : undefined,
    restrictionReason: isStreamable
      ? undefined
      : 'The rights holder has disabled streaming for this Audius release.',
  };
}

function mapItunesTrack(item: Record<string, any>): NormalizedTrack | null {
  if (!item?.trackId || !item?.previewUrl) return null;
  const art = String(item.artworkUrl100 || '')
    .replace('100x100bb', '600x600bb')
    .replace('100x100', '600x600');
  return {
    id: `itunes_${item.trackId}`,
    title: String(item.trackName || 'Untitled'),
    artist: String(item.artistName || 'Unknown Artist'),
    album: String(item.collectionName || 'Single'),
    genre: String(item.primaryGenreName || 'Music'),
    // Preview duration is always ~30 seconds — never mislabel full song duration!
    duration: 30,
    artwork: art,
    streamUrl: String(item.previewUrl),
    provider: 'itunes',
    playbackType: 'preview',
    adStatus: 'ad-free',
    licenseStatus: 'permitted-preview',
    licenseName: 'iTunes Official 30s Preview',
    licenseUrl: item.trackViewUrl ? String(item.trackViewUrl) : 'https://www.apple.com/itunes/',
    permalink: item.trackViewUrl ? String(item.trackViewUrl) : undefined,
    releaseYear: item.releaseDate ? String(item.releaseDate).slice(0, 4) : undefined,
    restrictionReason: 'iTunes Catalog provides official 30-second previews only, not full songs.',
  };
}

function describeArchiveLicense(licenseUrl?: string): { name: string; allowed: boolean } {
  if (!licenseUrl) {
    return { name: 'Internet Archive Public Collection', allowed: true };
  }
  const lower = licenseUrl.toLowerCase();
  if (lower.includes('in_copyright') || lower.includes('all-rights-reserved')) {
    return { name: 'Rights Restricted', allowed: false };
  }
  if (lower.includes('publicdomain') || lower.includes('/zero/')) {
    return { name: 'Public Domain / CC0', allowed: true };
  }
  if (lower.includes('creativecommons.org/licenses/by-nc-nd')) {
    return { name: 'CC BY-NC-ND', allowed: true };
  }
  if (lower.includes('creativecommons.org/licenses/by-nc-sa')) {
    return { name: 'CC BY-NC-SA', allowed: true };
  }
  if (lower.includes('creativecommons.org/licenses/by-nc')) {
    return { name: 'CC BY-NC', allowed: true };
  }
  if (lower.includes('creativecommons.org/licenses/by-sa')) {
    return { name: 'CC BY-SA', allowed: true };
  }
  if (lower.includes('creativecommons.org/licenses/by')) {
    return { name: 'Creative Commons BY', allowed: true };
  }
  return { name: 'Internet Archive Licensed Audio', allowed: true };
}

function parseArchiveIdentifier(val: string): boolean {
  return /^[a-zA-Z0-9._-]+$/.test(val) && val.length <= 160;
}

// ---------- AUDIUS ROUTES ----------

app.get('/api/audius/trending', async (req, res) => {
  try {
    const genre = typeof req.query.genre === 'string' ? req.query.genre.trim() : '';
    const time = typeof req.query.time === 'string' ? req.query.time : 'week';
    const limit = Math.min(Math.max(Number(req.query.limit) || 18, 1), 40);
    const cacheKey = `audius_trending_${genre}_${time}_${limit}`;
    const cached = getCache<{ tracks: NormalizedTrack[]; host: string }>(cacheKey);
    if (cached) {
      res.json({ ...cached, provider: 'audius', cached: true });
      return;
    }

    const host = await getAudiusHost();
    const params = new URLSearchParams({
      app_name: AUDIUS_APP_NAME,
      time,
      limit: String(limit),
    });
    if (genre && genre !== 'All') params.set('genre', genre);
    const upstream = await fetch(`${host}/v1/tracks/trending?${params.toString()}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) {
      res.status(502).json({ error: 'Audius trending service unavailable', tracks: [] });
      return;
    }
    const json = (await upstream.json()) as { data?: Record<string, any>[] };
    const tracks = (json.data || [])
      .map((item) => mapAudiusTrack(item, host))
      .filter((t): t is NormalizedTrack => Boolean(t));
    setCache(cacheKey, { tracks, host });
    res.json({ tracks, provider: 'audius', host });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Audius error', tracks: [] });
  }
});

app.get('/api/audius/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      res.json({ tracks: [], artists: [], playlists: [] });
      return;
    }
    const limit = Math.min(Math.max(Number(req.query.limit) || 18, 1), 35);
    const cacheKey = `audius_search_${q.toLowerCase()}_${limit}`;
    const cached = getCache<any>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const host = await getAudiusHost();
    const [trackRes, userRes, plRes] = await Promise.all([
      fetch(
        `${host}/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=${AUDIUS_APP_NAME}&limit=${limit}`,
        { signal: AbortSignal.timeout(8000) }
      ),
      fetch(
        `${host}/v1/users/search?query=${encodeURIComponent(q)}&app_name=${AUDIUS_APP_NAME}&limit=8`,
        { signal: AbortSignal.timeout(8000) }
      ),
      fetch(
        `${host}/v1/playlists/search?query=${encodeURIComponent(q)}&app_name=${AUDIUS_APP_NAME}&limit=8`,
        { signal: AbortSignal.timeout(8000) }
      ),
    ]);

    const tracksJson = trackRes.ok ? ((await trackRes.json()) as { data?: Record<string, any>[] }) : { data: [] };
    const usersJson = userRes.ok ? ((await userRes.json()) as { data?: Record<string, any>[] }) : { data: [] };
    const playlistsJson = plRes.ok ? ((await plRes.json()) as { data?: Record<string, any>[] }) : { data: [] };

    const tracks = (tracksJson.data || [])
      .map((item) => mapAudiusTrack(item, host))
      .filter((t): t is NormalizedTrack => Boolean(t));

    const artists = (usersJson.data || []).map((u) => ({
      id: `audius_user_${u.id}`,
      name: String(u.name || u.handle || 'Artist'),
      handle: String(u.handle || ''),
      avatar: u.profile_picture?.['480x480'] || u.profile_picture?.['150x150'] || '',
      followers: Number(u.follower_count) || 0,
      trackCount: Number(u.track_count) || 0,
      provider: 'audius',
      verified: Boolean(u.is_verified),
      bio: u.bio ? String(u.bio) : '',
    }));

    const playlists = (playlistsJson.data || []).map((p) => ({
      id: `audius_pl_${p.id}`,
      rawId: String(p.id),
      title: String(p.playlist_name || 'Playlist'),
      creator: String(p.user?.name || 'Audius Curator'),
      artwork: p.artwork?.['480x480'] || p.artwork?.['150x150'] || '',
      trackCount: Number(p.track_count) || 0,
      provider: 'audius',
      permalink: p.permalink ? `https://audius.co${p.permalink}` : undefined,
    }));

    const payload = { tracks, artists, playlists };
    setCache(cacheKey, payload);
    res.json(payload);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Audius search error',
      tracks: [],
      artists: [],
      playlists: [],
    });
  }
});

// Audius Stream Proxy (CORS-safe Web Audio API EQ + Visualizer + seeking)
app.get('/api/audius/stream/:id', async (req, res) => {
  try {
    const id = req.params.id;
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
      res.status(400).send('Invalid track ID');
      return;
    }
    const queryHost =
      typeof req.query.host === 'string' && req.query.host.startsWith('https://')
        ? req.query.host.replace(/\/$/, '')
        : await getAudiusHost();
    const targetUrl = `${queryHost}/v1/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP_NAME}`;

    const headers: Record<string, string> = {};
    if (typeof req.headers.range === 'string') headers.Range = req.headers.range;

    const upstream = await fetch(targetUrl, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
    });

    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).send('Unable to load audio stream');
      return;
    }

    res.status(upstream.status);
    res.setHeader('Access-Control-Allow-Origin', '*');
    for (const h of ['content-type', 'content-length', 'accept-ranges', 'content-range']) {
      const v = upstream.headers.get(h);
      if (v) res.setHeader(h, v);
    }

    if (!upstream.body) {
      res.end();
      return;
    }

    const reader = upstream.body.getReader();
    req.on('close', () => reader.cancel().catch(() => {}));

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) res.write(Buffer.from(value));
    }
    res.end();
  } catch {
    if (!res.headersSent) res.status(502).send('Stream proxy error');
    else res.end();
  }
});

// ---------- INTERNET ARCHIVE LEGAL AUDIO & LIVE CONCERTS ----------

app.get('/api/archive/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = Math.min(Math.max(Number(req.query.limit) || 14, 1), 30);
    const collection = typeof req.query.collection === 'string' ? req.query.collection.trim() : '';
    const cacheKey = `archive_${q.toLowerCase()}_${collection}_${limit}`;
    const cached = getCache<{ tracks: NormalizedTrack[] }>(cacheKey);
    if (cached) {
      res.json({ ...cached, provider: 'archive', cached: true });
      return;
    }

    const safeTerm = q.replace(/[()":]/g, ' ').trim();
    const parts = [
      'mediatype:audio',
      '(collection:etree OR collection:audio_music OR collection:jamendo OR collection:opensource_audio)',
    ];
    if (safeTerm) parts.push(`(${safeTerm})`);
    if (collection === 'live') parts.push('collection:etree');

    const params = new URLSearchParams({
      q: parts.join(' AND '),
      output: 'json',
      rows: String(limit),
      page: '1',
    });
    params.append('fl[]', 'identifier');
    params.append('fl[]', 'title');
    params.append('fl[]', 'creator');
    params.append('fl[]', 'subject');
    params.append('fl[]', 'year');
    params.append('fl[]', 'licenseurl');
    params.append('fl[]', 'downloads');
    params.append('fl[]', 'collection');
    params.append('sort[]', 'downloads desc');

    const upstream = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`, {
      signal: AbortSignal.timeout(9000),
    });
    if (!upstream.ok) {
      res.status(502).json({ error: 'Internet Archive search unavailable', tracks: [] });
      return;
    }
    const json = (await upstream.json()) as { response?: { docs?: Record<string, any>[] } };
    const docs = json.response?.docs || [];

    const tracks: NormalizedTrack[] = docs
      .filter((doc) => doc.identifier && parseArchiveIdentifier(String(doc.identifier)))
      .map((doc) => {
        const id = String(doc.identifier);
        const rawTitle = Array.isArray(doc.title) ? doc.title[0] : doc.title;
        const rawCreator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;
        const rawSubject = Array.isArray(doc.subject) ? doc.subject[0] : doc.subject;
        const licUrl = Array.isArray(doc.licenseurl) ? doc.licenseurl[0] : doc.licenseurl;
        const lic = describeArchiveLicense(licUrl);
        const isLive = Array.isArray(doc.collection)
          ? doc.collection.includes('etree')
          : doc.collection === 'etree';
        return {
          id: `archive_${id}`,
          archiveIdentifier: id,
          title: String(rawTitle || id),
          artist: String(rawCreator || 'Internet Archive Contributor'),
          album: isLive ? 'Live Concert Archive' : 'Internet Archive Audio',
          genre: String(rawSubject || (isLive ? 'Live Concert' : 'Archived Audio')),
          duration: 0,
          artwork: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          streamUrl: `/api/archive/play/${encodeURIComponent(id)}`,
          provider: 'archive',
          playbackType: 'full',
          adStatus: 'ad-free',
          licenseStatus: lic.allowed ? 'permitted-full' : 'restricted',
          licenseName: lic.name,
          licenseUrl: licUrl || `https://archive.org/details/${encodeURIComponent(id)}`,
          permalink: `https://archive.org/details/${encodeURIComponent(id)}`,
          releaseYear: doc.year ? String(doc.year).slice(0, 4) : undefined,
          playCount: Number(doc.downloads) || undefined,
          downloadable: lic.allowed,
          downloadUrl: lic.allowed ? `/api/archive/play/${encodeURIComponent(id)}` : undefined,
        };
      });

    setCache(cacheKey, { tracks });
    res.json({ tracks, provider: 'archive' });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Internet Archive error',
      tracks: [],
    });
  }
});

// Resolve real playable MP3/OGG stream file from an Internet Archive item and stream/proxy with Range support
app.get('/api/archive/resolve/:identifier', async (req, res) => {
  try {
    const identifier = req.params.identifier;
    if (!parseArchiveIdentifier(identifier)) {
      res.status(400).json({ error: 'Invalid archive identifier' });
      return;
    }
    const cacheKey = `archive_meta_${identifier}`;
    let resolved = getCache<{
      fileName: string;
      streamUrl: string;
      duration: number;
      licenseName: string;
      licenseUrl: string;
      tracks: { name: string; title: string; duration: number; streamUrl: string }[];
    }>(cacheKey);

    if (!resolved) {
      const upstream = await fetch(
        `https://archive.org/metadata/${encodeURIComponent(identifier)}`,
        { signal: AbortSignal.timeout(9000) }
      );
      if (!upstream.ok) {
        res.status(502).json({ error: 'Unable to fetch archive metadata' });
        return;
      }
      const meta = (await upstream.json()) as {
        metadata?: Record<string, any>;
        files?: Record<string, any>[];
      };
      const files = (meta.files || []).filter((f) => {
        const name = String(f.name || '').toLowerCase();
        const isPlayable = name.endsWith('.mp3') || name.endsWith('.ogg') || name.endsWith('.flac');
        const isNotPrivate = f.private !== 'true' && f.private !== true;
        return isPlayable && isNotPrivate;
      });
      // Prefer VBR MP3 / MP3 for broadest browser compatibility
      files.sort((a, b) => {
        const aMp3 = String(a.name).toLowerCase().endsWith('.mp3') ? 0 : 1;
        const bMp3 = String(b.name).toLowerCase().endsWith('.mp3') ? 0 : 1;
        return aMp3 - bMp3;
      });

      const first = files[0];
      if (!first) {
        res.status(404).json({ error: 'No browser-playable MP3/OGG audio found in this archive item.' });
        return;
      }

      const licUrl =
        (Array.isArray(meta.metadata?.licenseurl)
          ? meta.metadata?.licenseurl[0]
          : meta.metadata?.licenseurl) ||
        `https://archive.org/details/${encodeURIComponent(identifier)}`;
      const lic = describeArchiveLicense(licUrl);

      resolved = {
        fileName: String(first.name),
        streamUrl: `https://archive.org/download/${encodeURIComponent(identifier)}/${first.name
          .split('/')
          .map(encodeURIComponent)
          .join('/')}`,
        duration: Number(first.length) || 0,
        licenseName: lic.name,
        licenseUrl: String(licUrl),
        tracks: files.slice(0, 20).map((f) => ({
          name: String(f.name),
          title: String(f.title || f.name).replace(/\.[^.]+$/, ''),
          duration: Number(f.length) || 0,
          streamUrl: `/api/archive/play/${encodeURIComponent(identifier)}?file=${encodeURIComponent(
            String(f.name)
          )}`,
        })),
      };
      setCache(cacheKey, resolved, 15 * 60 * 1000);
    }

    res.json(resolved);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Archive resolve failed',
    });
  }
});

app.get('/api/archive/play/:identifier', async (req, res) => {
  try {
    const identifier = req.params.identifier;
    if (!parseArchiveIdentifier(identifier)) {
      res.status(400).send('Invalid archive identifier');
      return;
    }

    let fileName = typeof req.query.file === 'string' ? req.query.file : '';
    if (!fileName) {
      const metaRes = await fetch(
        `https://archive.org/metadata/${encodeURIComponent(identifier)}`,
        { signal: AbortSignal.timeout(9000) }
      );
      if (!metaRes.ok) {
        res.status(502).send('Unable to inspect archive item');
        return;
      }
      const meta = (await metaRes.json()) as { files?: Record<string, any>[] };
      const playable = (meta.files || []).filter((f) => {
        const name = String(f.name || '').toLowerCase();
        return (
          (name.endsWith('.mp3') || name.endsWith('.ogg')) &&
          f.private !== 'true' &&
          f.private !== true
        );
      });
      playable.sort((a, b) => {
        const aMp3 = String(a.name).toLowerCase().endsWith('.mp3') ? 0 : 1;
        const bMp3 = String(b.name).toLowerCase().endsWith('.mp3') ? 0 : 1;
        return aMp3 - bMp3;
      });
      fileName = playable[0]?.name ? String(playable[0].name) : '';
    }

    if (!fileName || fileName.includes('..')) {
      res.status(404).send('No playable audio file found in this archive item.');
      return;
    }

    const encodedFile = fileName.split('/').map(encodeURIComponent).join('/');
    const targetUrl = `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedFile}`;
    const headers: Record<string, string> = {};
    if (typeof req.headers.range === 'string') headers.Range = req.headers.range;

    const upstream = await fetch(targetUrl, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
    });

    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).send('Internet Archive audio unavailable');
      return;
    }

    res.status(upstream.status);
    res.setHeader('Access-Control-Allow-Origin', '*');
    for (const h of ['content-type', 'content-length', 'accept-ranges', 'content-range']) {
      const v = upstream.headers.get(h);
      if (v) res.setHeader(h, v);
    }

    if (!upstream.body) {
      res.end();
      return;
    }

    const reader = upstream.body.getReader();
    req.on('close', () => reader.cancel().catch(() => {}));
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) res.write(Buffer.from(value));
    }
    res.end();
  } catch {
    if (!res.headersSent) res.status(502).send('Archive stream error');
    else res.end();
  }
});

// ---------- JAMENDO OFFICIAL FULL-TRACK CC API ----------

app.get('/api/jamendo/search', async (req, res) => {
  try {
    const clientId =
      (typeof req.query.clientId === 'string' && req.query.clientId.trim()) ||
      process.env.JAMENDO_CLIENT_ID ||
      '';
    if (!clientId) {
      res.json({
        configured: false,
        tracks: [],
        message: 'Add your free Jamendo Client ID in Settings > Providers to stream full-length Creative Commons songs.',
      });
      return;
    }
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const tags = typeof req.query.tags === 'string' ? req.query.tags.trim() : '';
    const order = typeof req.query.order === 'string' ? req.query.order : 'popularity_total';
    const limit = Math.min(Math.max(Number(req.query.limit) || 18, 1), 40);
    const cacheKey = `jamendo_${q.toLowerCase()}_${tags}_${order}_${limit}_${clientId.slice(0, 6)}`;
    const cached = getCache<{ configured: boolean; tracks: NormalizedTrack[] }>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const params = new URLSearchParams({
      client_id: clientId,
      format: 'json',
      limit: String(limit),
      include: 'musicinfo+licenses',
      audioformat: 'mp32',
      order,
    });
    if (q) params.set('search', q);
    if (tags) params.set('tags', tags);
    const upstream = await fetch(`https://api.jamendo.com/v3.0/tracks/?${params.toString()}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) {
      res.status(502).json({ configured: true, error: 'Jamendo API unavailable', tracks: [] });
      return;
    }
    const json = (await upstream.json()) as {
      headers?: { status?: string; error_message?: string };
      results?: Record<string, any>[];
    };
    if (json.headers?.status === 'failed') {
      res.status(400).json({
        configured: false,
        error: json.headers.error_message || 'Invalid Jamendo Client ID',
        tracks: [],
      });
      return;
    }

    const tracks: NormalizedTrack[] = (json.results || []).map((item) => {
      const licUrl = item.license_ccurl ? String(item.license_ccurl) : 'https://creativecommons.org/licenses/';
      return {
        id: `jamendo_${item.id}`,
        title: String(item.name || 'Untitled'),
        artist: String(item.artist_name || 'Jamendo Artist'),
        album: String(item.album_name || 'Single'),
        genre: String(item.musicinfo?.tags?.genres?.[0] || 'Indie'),
        language: item.musicinfo?.lang ? String(item.musicinfo.lang).toUpperCase() : undefined,
        duration: Number(item.duration) || 0,
        artwork: String(item.album_image || item.image || ''),
        streamUrl: String(item.audio || ''),
        provider: 'jamendo',
        playbackType: 'full',
        adStatus: 'ad-free',
        licenseStatus: item.audio ? 'permitted-full' : 'restricted',
        licenseName: 'Jamendo Creative Commons',
        licenseUrl: licUrl,
        permalink: item.shareurl ? String(item.shareurl) : undefined,
        releaseYear: item.releasedate ? String(item.releasedate).slice(0, 4) : undefined,
        downloadable: Boolean(item.audiodownload_allowed && item.audiodownload),
        downloadUrl: item.audiodownload_allowed ? String(item.audiodownload) : undefined,
      };
    });

    const payload = { configured: true, tracks };
    setCache(cacheKey, payload);
    res.json(payload);
  } catch (err) {
    res.status(502).json({
      configured: true,
      error: err instanceof Error ? err.message : 'Jamendo error',
      tracks: [],
    });
  }
});

// ---------- ITUNES CATALOG (EXPLICITLY 30s PREVIEWS ONLY) ----------

app.get('/api/catalog/search', async (req, res) => {
  try {
    const term = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const country =
      typeof req.query.country === 'string' && /^[A-Z]{2}$/.test(req.query.country)
        ? req.query.country
        : 'IN';
    const limit = Math.min(Math.max(Number(req.query.limit) || 14, 1), 30);
    if (!term) {
      res.json({ tracks: [] });
      return;
    }
    const cacheKey = `itunes_${term.toLowerCase()}_${country}_${limit}`;
    const cached = getCache<{ tracks: NormalizedTrack[] }>(cacheKey);
    if (cached) {
      res.json({ ...cached, provider: 'itunes', cached: true });
      return;
    }

    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}&country=${country}`;
    const upstream = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!upstream.ok) {
      res.status(502).json({ error: 'Catalog search unavailable', tracks: [] });
      return;
    }
    const json = (await upstream.json()) as { results?: Record<string, any>[] };
    const tracks = (json.results || [])
      .map(mapItunesTrack)
      .filter((t): t is NormalizedTrack => Boolean(t));
    setCache(cacheKey, { tracks });
    res.json({ tracks, provider: 'itunes' });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Catalog error', tracks: [] });
  }
});

// ---------- YOUTUBE OFFICIAL DATA API v3 SEARCH (OFFICIAL EMBEDS ONLY) ----------

function parseIsoDurationToSeconds(iso?: string): number {
  if (!iso || typeof iso !== 'string') return 0;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  const hours = Number(match[1]) || 0;
  const minutes = Number(match[2]) || 0;
  const seconds = Number(match[3]) || 0;
  return hours * 3600 + minutes * 60 + seconds;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function formatYouTubeApiError(status: number, body: any): { code: string; message: string } {
  const reason = body?.error?.errors?.[0]?.reason || '';
  const apiMessage = body?.error?.message || '';
  if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
    return {
      code: 'quotaExceeded',
      message:
        'YouTube Data API daily quota has been reached. Try again after the daily reset or browse cached categories.',
    };
  }
  if (reason === 'keyInvalid' || apiMessage.toLowerCase().includes('api key not valid')) {
    return {
      code: 'keyInvalid',
      message:
        'The configured YouTube Data API v3 key is invalid or restricted. Verify it in your environment secrets.',
    };
  }
  if (status === 403 || reason === 'accessNotConfigured') {
    return {
      code: 'forbidden',
      message:
        'YouTube Data API v3 access was denied. Check API key restrictions and ensure YouTube Data API v3 is enabled.',
    };
  }
  return {
    code: 'upstreamError',
    message: apiMessage || 'YouTube Data API request failed. Please try again.',
  };
}

interface YouTubeSearchOptions {
  apiKey: string;
  query: string;
  maxResults?: number;
  pageToken?: string;
  regionCode?: string;
  relevanceLanguage?: string;
  videoDuration?: 'any' | 'short' | 'medium' | 'long';
  publishedAfter?: string;
  order?: 'relevance' | 'date' | 'viewCount';
  includeDetails?: boolean;
}

async function searchYouTubeWithDetails(opts: YouTubeSearchOptions): Promise<{
  tracks: NormalizedTrack[];
  nextPageToken?: string;
  prevPageToken?: string;
  totalResults?: number;
  cached?: boolean;
}> {
  const maxResults = Math.min(Math.max(Number(opts.maxResults) || 25, 1), 25);
  const regionCode =
    opts.regionCode && /^[A-Z]{2}$/.test(opts.regionCode) ? opts.regionCode : 'IN';
  const relevanceLanguage =
    opts.relevanceLanguage && /^[a-z]{2}$/.test(opts.relevanceLanguage)
      ? opts.relevanceLanguage
      : 'hi';
  const pageToken = opts.pageToken?.trim() || '';
  const videoDuration =
    opts.videoDuration && ['short', 'medium', 'long'].includes(opts.videoDuration)
      ? opts.videoDuration
      : 'any';
  const publishedAfter =
    opts.publishedAfter && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(opts.publishedAfter)
      ? opts.publishedAfter
      : '';
  const order =
    opts.order && ['relevance', 'date', 'viewCount'].includes(opts.order)
      ? opts.order
      : 'relevance';

  const cacheKey = `yt_search_${opts.query.toLowerCase()}_${maxResults}_${regionCode}_${relevanceLanguage}_${videoDuration}_${publishedAfter.slice(0, 10)}_${order}_${pageToken}`;
  const cached = getCache<{
    tracks: NormalizedTrack[];
    nextPageToken?: string;
    prevPageToken?: string;
    totalResults?: number;
  }>(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoCategoryId: '10', // Music
    videoEmbeddable: 'true',
    regionCode,
    relevanceLanguage,
    maxResults: String(maxResults),
    q: opts.query,
    key: opts.apiKey,
  });
  if (videoDuration !== 'any') params.set('videoDuration', videoDuration);
  if (publishedAfter) params.set('publishedAfter', publishedAfter);
  if (order !== 'relevance') params.set('order', order);
  if (pageToken) params.set('pageToken', pageToken);

  const upstream = await fetch(
    `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
    { signal: AbortSignal.timeout(9000) }
  );
  if (!upstream.ok) {
    const errBody = await upstream.json().catch(() => ({}));
    const formatted = formatYouTubeApiError(upstream.status, errBody);
    const err = new Error(formatted.message) as Error & { code?: string; status?: number };
    err.code = formatted.code;
    err.status = upstream.status;
    throw err;
  }

  const json = (await upstream.json()) as {
    items?: Record<string, any>[];
    nextPageToken?: string;
    prevPageToken?: string;
    pageInfo?: { totalResults?: number };
  };

  // Deduplicate video IDs from search results
  const seenRawIds = new Set<string>();
  const rawItems = (json.items || []).filter((item) => {
    const vid = String(item.id?.videoId || '');
    if (!vid || !/^[a-zA-Z0-9_-]{11}$/.test(vid)) return false;
    if (seenRawIds.has(vid)) return false;
    seenRawIds.add(vid);
    return true;
  });
  const videoIds = rawItems.map((i) => String(i.id.videoId));

  // Fetch exact duration, metadata & verified embeddable status via videos.list
  const detailsMap = new Map<
    string,
    { duration: number; embeddable: boolean; title?: string; channelTitle?: string; artwork?: string; publishedAt?: string; definition?: string }
  >();

  if (opts.includeDetails !== false && videoIds.length > 0) {
    try {
      const vp = new URLSearchParams({
        part: 'snippet,contentDetails,status',
        id: videoIds.join(','),
        key: opts.apiKey,
      });
      const vRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?${vp.toString()}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (vRes.ok) {
        const vJson = (await vRes.json()) as { items?: Record<string, any>[] };
        for (const v of vJson.items || []) {
          const vid = String(v.id || '');
          if (!vid) continue;
          const thumbs = v.snippet?.thumbnails || {};
          detailsMap.set(vid, {
            duration: parseIsoDurationToSeconds(v.contentDetails?.duration),
            embeddable: v.status?.embeddable !== false,
            title: v.snippet?.title ? decodeHtmlEntities(String(v.snippet.title)) : undefined,
            channelTitle: v.snippet?.channelTitle ? String(v.snippet.channelTitle) : undefined,
            artwork:
              thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || undefined,
            publishedAt: v.snippet?.publishedAt ? String(v.snippet.publishedAt) : undefined,
            definition: v.contentDetails?.definition
              ? String(v.contentDetails.definition).toUpperCase()
              : undefined,
          });
        }
      }
    } catch {
      // Proceed gracefully with search snippet metadata if details call fails
    }
  }

  const tracks: NormalizedTrack[] = [];
  const emittedIds = new Set<string>();
  for (const item of rawItems) {
    const videoId = String(item.id.videoId);
    const trackId = `youtube_${videoId}`;
    if (emittedIds.has(trackId)) continue;
    const sn = item.snippet || {};
    const det = detailsMap.get(videoId);
    // Honor verified embeddable status from videos.list
    if (det && !det.embeddable) continue;
    const thumbs = sn.thumbnails || {};
    const title = det?.title || decodeHtmlEntities(String(sn.title || 'YouTube Music Video'));
    const channelTitle = det?.channelTitle || String(sn.channelTitle || 'YouTube Channel');
    const publishedAt = det?.publishedAt || (sn.publishedAt ? String(sn.publishedAt) : undefined);

    emittedIds.add(trackId);
    tracks.push({
      id: trackId,
      title,
      artist: channelTitle,
      album: det?.definition ? `YouTube Music · ${det.definition}` : 'YouTube Music Video',
      genre: 'Bollywood / Music',
      duration: det?.duration || 0,
      artwork:
        det?.artwork || thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || '',
      streamUrl: '',
      embedUrl: `https://www.youtube.com/embed/${videoId}?enablejsapi=1&rel=0&playsinline=1`,
      provider: 'youtube',
      playbackType: 'embed',
      adStatus: 'may-contain-ads',
      licenseStatus: 'permitted-embed',
      licenseName: 'Official YouTube Embed (Original Ads Preserved)',
      licenseUrl: 'https://www.youtube.com/t/terms',
      permalink: `https://www.youtube.com/watch?v=${videoId}`,
      releaseYear: publishedAt ? publishedAt.slice(0, 4) : undefined,
      publishedAt,
    });
  }

  const result = {
    tracks,
    nextPageToken: json.nextPageToken,
    prevPageToken: json.prevPageToken,
    totalResults: json.pageInfo?.totalResults,
  };
  // Cache for 20 minutes to protect daily YouTube Data API quota
  setCache(cacheKey, result, 20 * 60 * 1000);
  return result;
}

app.get('/api/youtube/search', async (req, res) => {
  try {
    const apiKey =
      process.env.YOUTUBE_API_KEY ||
      (typeof req.query.apiKey === 'string' && req.query.apiKey.trim()) ||
      '';
    if (!apiKey) {
      res.json({
        configured: false,
        tracks: [],
        message: 'YouTube Data API v3 key is not configured on the server.',
      });
      return;
    }
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      res.json({ configured: true, tracks: [] });
      return;
    }
    const maxResults = Math.min(Math.max(Number(req.query.limit) || 25, 1), 25);
    const pageToken = typeof req.query.pageToken === 'string' ? req.query.pageToken : '';
    const regionCode = typeof req.query.regionCode === 'string' ? req.query.regionCode : 'IN';
    const relevanceLanguage =
      typeof req.query.relevanceLanguage === 'string' ? req.query.relevanceLanguage : 'hi';
    const rawDuration = typeof req.query.videoDuration === 'string' ? req.query.videoDuration : 'any';
    const videoDuration = (['short', 'medium', 'long'].includes(rawDuration) ? rawDuration : 'any') as
      | 'any'
      | 'short'
      | 'medium'
      | 'long';
    const publishedAfter =
      typeof req.query.publishedAfter === 'string' ? req.query.publishedAfter.trim() : '';
    const rawOrder = typeof req.query.order === 'string' ? req.query.order : 'relevance';
    const order = (['relevance', 'date', 'viewCount'].includes(rawOrder) ? rawOrder : 'relevance') as
      | 'relevance'
      | 'date'
      | 'viewCount';

    const result = await searchYouTubeWithDetails({
      apiKey,
      query: q,
      maxResults,
      pageToken,
      regionCode,
      relevanceLanguage,
      videoDuration,
      publishedAfter,
      order,
      includeDetails: true,
    });

    res.json({
      configured: true,
      tracks: result.tracks,
      nextPageToken: result.nextPageToken,
      prevPageToken: result.prevPageToken,
      totalResults: result.totalResults,
      cached: Boolean(result.cached),
    });
  } catch (err: any) {
    const status = err?.code === 'quotaExceeded' ? 429 : err?.status === 403 ? 403 : 502;
    res.status(status).json({
      configured: true,
      errorCode: err?.code || 'upstreamError',
      error: err instanceof Error ? err.message : 'YouTube search error',
      tracks: [],
    });
  }
});

// Lookup verified details (duration, embeddable status, artwork) for saved YouTube video IDs
app.get('/api/youtube/videos', async (req, res) => {
  try {
    const apiKey =
      process.env.YOUTUBE_API_KEY ||
      (typeof req.query.apiKey === 'string' && req.query.apiKey.trim()) ||
      '';
    if (!apiKey) {
      res.json({ configured: false, videos: [] });
      return;
    }
    const rawIds = typeof req.query.ids === 'string' ? req.query.ids : '';
    const ids = rawIds
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[a-zA-Z0-9_-]{11}$/.test(s))
      .slice(0, 25);
    if (ids.length === 0) {
      res.json({ configured: true, videos: [] });
      return;
    }
    const cacheKey = `yt_videos_${ids.join(',')}`;
    const cached = getCache<NormalizedTrack[]>(cacheKey);
    if (cached) {
      res.json({ configured: true, videos: cached, cached: true });
      return;
    }
    const vp = new URLSearchParams({
      part: 'snippet,contentDetails,status',
      id: ids.join(','),
      key: apiKey,
    });
    const upstream = await fetch(`https://www.googleapis.com/youtube/v3/videos?${vp.toString()}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) {
      const errBody = await upstream.json().catch(() => ({}));
      const formatted = formatYouTubeApiError(upstream.status, errBody);
      res.status(upstream.status === 403 ? 403 : 502).json({
        configured: true,
        errorCode: formatted.code,
        error: formatted.message,
        videos: [],
      });
      return;
    }
    const json = (await upstream.json()) as { items?: Record<string, any>[] };
    const videos: NormalizedTrack[] = (json.items || []).map((v) => {
      const vid = String(v.id);
      const sn = v.snippet || {};
      const embeddable = v.status?.embeddable !== false;
      const thumbs = sn.thumbnails || {};
      return {
        id: `youtube_${vid}`,
        title: decodeHtmlEntities(String(sn.title || 'YouTube Video')),
        artist: String(sn.channelTitle || 'YouTube Channel'),
        album: 'YouTube Music Video',
        genre: 'Music Video',
        duration: parseIsoDurationToSeconds(v.contentDetails?.duration),
        artwork: thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || '',
        streamUrl: '',
        embedUrl: `https://www.youtube.com/embed/${vid}?enablejsapi=1&rel=0&playsinline=1`,
        provider: 'youtube',
        playbackType: 'embed',
        adStatus: 'may-contain-ads',
        licenseStatus: embeddable ? 'permitted-embed' : 'restricted',
        licenseName: embeddable
          ? 'Official YouTube Embed (Original Ads Preserved)'
          : 'Embedding Disabled by Uploader',
        licenseUrl: 'https://www.youtube.com/t/terms',
        permalink: `https://www.youtube.com/watch?v=${vid}`,
        releaseYear: sn.publishedAt ? String(sn.publishedAt).slice(0, 4) : undefined,
        restrictionReason: embeddable
          ? undefined
          : 'The video owner has disabled embedded playback. Open it directly on YouTube.',
      };
    });
    setCache(cacheKey, videos, 20 * 60 * 1000);
    res.json({ configured: true, videos });
  } catch (err) {
    res.status(502).json({
      configured: true,
      error: err instanceof Error ? err.message : 'Unable to load video details',
      videos: [],
    });
  }
});

// ---------- UNIFIED MULTI-SOURCE SEARCH ENGINE ----------

app.get('/api/sources/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const language = typeof req.query.language === 'string' ? req.query.language.trim() : '';
    const genre = typeof req.query.genre === 'string' ? req.query.genre.trim() : '';
    const sourceFilter = typeof req.query.source === 'string' ? req.query.source.trim() : 'all';
    const creds = getEffectiveCredentials();
    const jamendoClientId =
      (typeof req.query.jamendoClientId === 'string' && req.query.jamendoClientId.trim()) ||
      creds.jamendo ||
      '';
    const youtubeApiKey =
      (typeof req.query.youtubeApiKey === 'string' && req.query.youtubeApiKey.trim()) ||
      creds.youtube ||
      '';
    const hasSpotify = Boolean(creds.spotifyId && creds.spotifySecret);

    const combinedQuery = [q, language !== 'All' ? language : '', genre !== 'All' ? genre : '']
      .filter(Boolean)
      .join(' ')
      .trim();

    if (!combinedQuery) {
      res.json({
        audiusTracks: [],
        archiveTracks: [],
        jamendoTracks: [],
        itunesTracks: [],
        spotifyTracks: [],
        youtubeTracks: [],
        artists: [],
        playlists: [],
        statuses: {},
      });
      return;
    }

    const host = await getAudiusHost();
    const shouldFetch = (id: string) =>
      sourceFilter === 'all' || sourceFilter === 'full' || sourceFilter === id;

    const tasks: Record<string, Promise<any>> = {};

    if (shouldFetch('audius')) {
      tasks.audius = Promise.all([
        fetch(
          `${host}/v1/tracks/search?query=${encodeURIComponent(combinedQuery)}&app_name=${AUDIUS_APP_NAME}&limit=16`,
          { signal: AbortSignal.timeout(8000) }
        ),
        fetch(
          `${host}/v1/users/search?query=${encodeURIComponent(q || combinedQuery)}&app_name=${AUDIUS_APP_NAME}&limit=6`,
          { signal: AbortSignal.timeout(8000) }
        ),
        fetch(
          `${host}/v1/playlists/search?query=${encodeURIComponent(q || combinedQuery)}&app_name=${AUDIUS_APP_NAME}&limit=6`,
          { signal: AbortSignal.timeout(8000) }
        ),
      ]).then(async ([tr, us, pl]) => ({
        tracks: tr.ok
          ? (((await tr.json()) as { data?: any[] }).data || [])
              .map((i) => mapAudiusTrack(i, host))
              .filter(Boolean)
          : [],
        artists: us.ok
          ? (((await us.json()) as { data?: any[] }).data || []).map((u) => ({
              id: `audius_user_${u.id}`,
              name: String(u.name || u.handle || 'Artist'),
              handle: String(u.handle || ''),
              avatar: u.profile_picture?.['480x480'] || u.profile_picture?.['150x150'] || '',
              followers: Number(u.follower_count) || 0,
              trackCount: Number(u.track_count) || 0,
              provider: 'audius',
              verified: Boolean(u.is_verified),
            }))
          : [],
        playlists: pl.ok
          ? (((await pl.json()) as { data?: any[] }).data || []).map((p) => ({
              id: `audius_pl_${p.id}`,
              rawId: String(p.id),
              title: String(p.playlist_name || 'Playlist'),
              creator: String(p.user?.name || 'Audius Curator'),
              artwork: p.artwork?.['480x480'] || p.artwork?.['150x150'] || '',
              trackCount: Number(p.track_count) || 0,
              provider: 'audius',
              permalink: p.permalink ? `https://audius.co${p.permalink}` : undefined,
            }))
          : [],
      }));
    }

    if (shouldFetch('archive')) {
      const safeTerm = combinedQuery.replace(/[()":]/g, ' ').trim();
      const params = new URLSearchParams({
        q: `mediatype:audio AND (collection:etree OR collection:audio_music OR collection:jamendo OR collection:opensource_audio) AND (${safeTerm})`,
        output: 'json',
        rows: '12',
        page: '1',
      });
      ['identifier', 'title', 'creator', 'subject', 'year', 'licenseurl', 'downloads', 'collection'].forEach(
        (fl) => params.append('fl[]', fl)
      );
      params.append('sort[]', 'downloads desc');
      tasks.archive = fetch(`https://archive.org/advancedsearch.php?${params.toString()}`, {
        signal: AbortSignal.timeout(9000),
      }).then(async (r) => {
        if (!r.ok) return [];
        const j = (await r.json()) as { response?: { docs?: any[] } };
        return (j.response?.docs || [])
          .filter((doc) => doc.identifier && parseArchiveIdentifier(String(doc.identifier)))
          .map((doc) => {
            const id = String(doc.identifier);
            const licUrl = Array.isArray(doc.licenseurl) ? doc.licenseurl[0] : doc.licenseurl;
            const lic = describeArchiveLicense(licUrl);
            const isLive = Array.isArray(doc.collection)
              ? doc.collection.includes('etree')
              : doc.collection === 'etree';
            return {
              id: `archive_${id}`,
              archiveIdentifier: id,
              title: String(Array.isArray(doc.title) ? doc.title[0] : doc.title || id),
              artist: String(Array.isArray(doc.creator) ? doc.creator[0] : doc.creator || 'Archive Artist'),
              album: isLive ? 'Live Concert Archive' : 'Internet Archive Audio',
              genre: String(Array.isArray(doc.subject) ? doc.subject[0] : doc.subject || 'Archived Audio'),
              duration: 0,
              artwork: `https://archive.org/services/img/${encodeURIComponent(id)}`,
              streamUrl: `/api/archive/play/${encodeURIComponent(id)}`,
              provider: 'archive',
              playbackType: 'full',
              adStatus: 'ad-free',
              licenseStatus: lic.allowed ? 'permitted-full' : 'restricted',
              licenseName: lic.name,
              licenseUrl: licUrl || `https://archive.org/details/${encodeURIComponent(id)}`,
              permalink: `https://archive.org/details/${encodeURIComponent(id)}`,
              releaseYear: doc.year ? String(doc.year).slice(0, 4) : undefined,
              playCount: Number(doc.downloads) || undefined,
              downloadable: lic.allowed,
              downloadUrl: lic.allowed ? `/api/archive/play/${encodeURIComponent(id)}` : undefined,
            };
          });
      });
    }

    if (shouldFetch('jamendo') && jamendoClientId) {
      const jp = new URLSearchParams({
        client_id: jamendoClientId,
        format: 'json',
        limit: '14',
        include: 'musicinfo+licenses',
        audioformat: 'mp32',
        search: combinedQuery,
      });
      tasks.jamendo = fetch(`https://api.jamendo.com/v3.0/tracks/?${jp.toString()}`, {
        signal: AbortSignal.timeout(8000),
      }).then(async (r) => {
        if (!r.ok) return [];
        const j = (await r.json()) as { results?: any[] };
        return (j.results || []).map((item) => ({
          id: `jamendo_${item.id}`,
          title: String(item.name || 'Untitled'),
          artist: String(item.artist_name || 'Jamendo Artist'),
          album: String(item.album_name || 'Single'),
          genre: String(item.musicinfo?.tags?.genres?.[0] || 'Indie'),
          duration: Number(item.duration) || 0,
          artwork: String(item.album_image || item.image || ''),
          streamUrl: String(item.audio || ''),
          provider: 'jamendo',
          playbackType: 'full',
          adStatus: 'ad-free',
          licenseStatus: item.audio ? 'permitted-full' : 'restricted',
          licenseName: 'Jamendo Creative Commons',
          licenseUrl: item.license_ccurl ? String(item.license_ccurl) : 'https://creativecommons.org/licenses/',
          permalink: item.shareurl ? String(item.shareurl) : undefined,
          releaseYear: item.releasedate ? String(item.releasedate).slice(0, 4) : undefined,
          downloadable: Boolean(item.audiodownload_allowed && item.audiodownload),
          downloadUrl: item.audiodownload_allowed ? String(item.audiodownload) : undefined,
        }));
      });
    }

    if (sourceFilter === 'all' || sourceFilter === 'itunes') {
      const country = language === 'English' || language === 'International' ? 'US' : 'IN';
      tasks.itunes = fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(combinedQuery)}&media=music&entity=song&limit=14&country=${country}`,
        { signal: AbortSignal.timeout(8000) }
      ).then(async (r) => {
        if (!r.ok) return [];
        const j = (await r.json()) as { results?: any[] };
        return (j.results || []).map(mapItunesTrack).filter(Boolean);
      });
    }

    if ((sourceFilter === 'all' || sourceFilter === 'spotify') && hasSpotify) {
      tasks.spotify = searchSpotifyOfficial(combinedQuery, sourceFilter === 'spotify' ? 20 : 10);
    }

    if ((sourceFilter === 'all' || sourceFilter === 'youtube') && youtubeApiKey) {
      const isEnglish = language === 'English' || language === 'International';
      tasks.youtube = searchYouTubeWithDetails({
        apiKey: youtubeApiKey,
        query: combinedQuery,
        maxResults: sourceFilter === 'youtube' ? 25 : 12,
        regionCode: 'IN',
        relevanceLanguage: isEnglish ? 'en' : 'hi',
        includeDetails: true,
      }).then((r) => r.tracks);
    }

    const keys = Object.keys(tasks);
    const results = await Promise.allSettled(keys.map((k) => tasks[k]));
    const out: Record<string, any> = {};
    const statuses: Record<string, string> = {};

    keys.forEach((k, i) => {
      const r = results[i];
      if (r.status === 'fulfilled') {
        out[k] = r.value;
        statuses[k] = 'ok';
      } else {
        out[k] = k === 'audius' || k === 'spotify' ? { tracks: [], artists: [], playlists: [] } : [];
        statuses[k] = 'error';
      }
    });

    if (!jamendoClientId) statuses.jamendo = 'needs-key';
    if (!hasSpotify) statuses.spotify = 'optional';
    if (!youtubeApiKey) statuses.youtube = 'needs-key';

    res.json({
      audiusTracks: out.audius?.tracks || [],
      artists: [...(out.audius?.artists || []), ...(out.spotify?.artists || [])],
      playlists: out.audius?.playlists || [],
      archiveTracks: out.archive || [],
      jamendoTracks: out.jamendo || [],
      itunesTracks: out.itunes || [],
      spotifyTracks: out.spotify?.tracks || [],
      youtubeTracks: out.youtube || [],
      statuses,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unified search failed',
      audiusTracks: [],
      archiveTracks: [],
      jamendoTracks: [],
      itunesTracks: [],
      spotifyTracks: [],
      youtubeTracks: [],
      artists: [],
      playlists: [],
      statuses: {},
    });
  }
});

// ---------- LRCLIB OFFICIAL OPEN LYRICS (EXACT GET + SEARCH FALLBACK + RETRY) ----------

function cleanLyricQueryTitle(raw: string): string {
  return raw
    .replace(/\([^)]*(official|video|audio|lyrics|hd|4k|full song|mv)[^)]*\)/gi, '')
    .replace(/\[[^\]]*(official|video|audio|lyrics|hd|4k|full song|mv)[^\]]*\]/gi, '')
    .replace(/\|.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

app.get('/api/lyrics', async (req, res) => {
  try {
    const rawTitle = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim() : '';
    const album = typeof req.query.album === 'string' ? req.query.album.trim() : '';
    const duration = Number(req.query.duration) || 0;
    const title = cleanLyricQueryTitle(rawTitle) || rawTitle;
    if (!title) {
      res.json({ syncedLyrics: null, plainLyrics: null });
      return;
    }

    const cacheKey = `lyrics_${title.toLowerCase()}_${artist.toLowerCase()}_${Math.round(duration)}`;
    const cached = getCache<any>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    // 1. Try exact LRCLIB /api/get when artist & duration are known
    if (artist && duration > 15) {
      try {
        const gp = new URLSearchParams({
          track_name: title,
          artist_name: artist,
          duration: String(Math.round(duration)),
        });
        if (album) gp.set('album_name', album);
        const exactRes = await fetchWithRetry(
          `https://lrclib.net/api/get?${gp.toString()}`,
          { headers: { 'User-Agent': 'PREMBEATS/1.3 (Music Beyond Boundaries)' } },
          { retries: 1, timeoutMs: 6500 }
        );
        if (exactRes.ok) {
          const item = (await exactRes.json()) as Record<string, any>;
          if (item && (item.syncedLyrics || item.plainLyrics)) {
            const payload = {
              syncedLyrics: item.syncedLyrics || null,
              plainLyrics: item.plainLyrics || null,
              trackName: item.trackName || title,
              artistName: item.artistName || artist,
              albumName: item.albumName || album,
              duration: Number(item.duration) || duration,
              source: 'LRCLIB (Exact Match)',
            };
            setCache(cacheKey, payload, 15 * 60 * 1000);
            res.json(payload);
            return;
          }
        }
      } catch {
        // Fall back to /api/search cleanly
      }
    }

    // 2. Fallback to LRCLIB /api/search
    const sp = new URLSearchParams({ track_name: title });
    if (artist && artist !== 'Local Audio File') sp.set('artist_name', artist);
    const upstream = await fetchWithRetry(
      `https://lrclib.net/api/search?${sp.toString()}`,
      { headers: { 'User-Agent': 'PREMBEATS/1.3 (Music Beyond Boundaries)' } },
      { retries: 1, timeoutMs: 7000 }
    );
    if (!upstream.ok) {
      res.json({ syncedLyrics: null, plainLyrics: null });
      return;
    }
    const list = (await upstream.json()) as Record<string, any>[];
    if (!Array.isArray(list) || list.length === 0) {
      res.json({ syncedLyrics: null, plainLyrics: null });
      return;
    }
    const best =
      list.find((item) => item.syncedLyrics) || list.find((item) => item.plainLyrics) || list[0];
    const payload = {
      syncedLyrics: best?.syncedLyrics || null,
      plainLyrics: best?.plainLyrics || null,
      trackName: best?.trackName || title,
      artistName: best?.artistName || artist,
      albumName: best?.albumName || '',
      duration: Number(best?.duration) || 0,
      source: 'LRCLIB',
    };
    setCache(cacheKey, payload, 15 * 60 * 1000);
    res.json(payload);
  } catch {
    res.json({ syncedLyrics: null, plainLyrics: null });
  }
});

app.get('/api/lyrics/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      res.json({ results: [] });
      return;
    }
    const upstream = await fetchWithRetry(
      `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
      { headers: { 'User-Agent': 'PREMBEATS/1.3 (Music Beyond Boundaries)' } },
      { retries: 1, timeoutMs: 7000 }
    );
    if (!upstream.ok) {
      res.json({ results: [] });
      return;
    }
    const list = (await upstream.json()) as Record<string, any>[];
    const results = (Array.isArray(list) ? list : [])
      .filter((i) => i && (i.syncedLyrics || i.plainLyrics))
      .slice(0, 12)
      .map((i) => ({
        id: Number(i.id) || 0,
        trackName: String(i.trackName || ''),
        artistName: String(i.artistName || ''),
        albumName: i.albumName ? String(i.albumName) : '',
        duration: Number(i.duration) || 0,
        syncedLyrics: i.syncedLyrics ? String(i.syncedLyrics) : null,
        plainLyrics: i.plainLyrics ? String(i.plainLyrics) : null,
      }));
    res.json({ results });
  } catch {
    res.json({ results: [] });
  }
});

// ---------- SPONSORBLOCK (USER-SUBMITTED NON-AD VIDEO SEGMENTS ONLY) ----------

const ALLOWED_SPONSORBLOCK_CATEGORIES = new Set([
  'music_offtopic',
  'intro',
  'outro',
  'preview',
  'interaction',
]);

app.get('/api/sponsorblock/:videoId', async (req, res) => {
  try {
    const videoId = req.params.videoId.trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      res.status(400).json({ error: 'Invalid YouTube video ID.', segments: [] });
      return;
    }
    const rawCats = typeof req.query.categories === 'string' ? req.query.categories : '';
    const categories = rawCats
      .split(',')
      .map((c) => c.trim())
      .filter((c) => ALLOWED_SPONSORBLOCK_CATEGORIES.has(c));
    const finalCats =
      categories.length > 0 ? categories : ['music_offtopic', 'intro', 'outro'];

    const cacheKey = `sb_${videoId}_${finalCats.sort().join(',')}`;
    const cached = getCache<{ segments: any[] }>(cacheKey);
    if (cached) {
      res.json({ ...cached, cached: true });
      return;
    }

    const params = new URLSearchParams({
      videoID: videoId,
      categories: JSON.stringify(finalCats),
    });
    const upstream = await fetchWithRetry(
      `https://sponsor.ajay.app/api/skipSegments?${params.toString()}`,
      { headers: { 'User-Agent': 'PREMBEATS/1.3' } },
      { retries: 1, timeoutMs: 5500 }
    );
    if (upstream.status === 404) {
      setCache(cacheKey, { segments: [] }, 15 * 60 * 1000);
      res.json({ segments: [] });
      return;
    }
    if (!upstream.ok) {
      res.json({ segments: [] });
      return;
    }
    const list = (await upstream.json()) as Record<string, any>[];
    const segments = (Array.isArray(list) ? list : [])
      .filter(
        (s) =>
          s &&
          Array.isArray(s.segment) &&
          s.segment.length === 2 &&
          ALLOWED_SPONSORBLOCK_CATEGORIES.has(String(s.category || ''))
      )
      .map((s) => ({
        UUID: String(s.UUID || `${s.category}_${s.segment[0]}`),
        segment: [Number(s.segment[0]) || 0, Number(s.segment[1]) || 0] as [number, number],
        category: String(s.category),
        videoDuration: Number(s.videoDuration) || undefined,
      }));
    setCache(cacheKey, { segments }, 15 * 60 * 1000);
    res.json({ segments });
  } catch {
    res.json({ segments: [] });
  }
});

// ---------- SPOTIFY OFFICIAL WEB API (CLIENT CREDENTIALS) ----------

app.get('/api/spotify/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = Math.min(Math.max(Number(req.query.limit) || 14, 1), 25);
    if (!q) {
      res.json({ configured: getCredentialsStatus().spotify, tracks: [], artists: [] });
      return;
    }
    const result = await searchSpotifyOfficial(q, limit);
    res.json({ ...result, optional: true });
  } catch (err) {
    res.status(502).json({
      configured: getCredentialsStatus().spotify,
      error: err instanceof Error ? err.message : 'Spotify search failed',
      tracks: [],
      artists: [],
    });
  }
});

app.get('/api/spotify/artist/:id', async (req, res) => {
  try {
    const id = req.params.id.replace(/^spotify_artist_/, '').trim();
    if (!/^[a-zA-Z0-9]+$/.test(id)) {
      res.status(400).json({ error: 'Invalid Spotify artist ID.' });
      return;
    }
    const token = await getSpotifyAccessToken();
    if (!token) {
      res.status(401).json({ configured: false, error: 'Spotify API credentials are not configured.' });
      return;
    }
    const [artistRes, topRes] = await Promise.all([
      fetchWithRetry(`https://api.spotify.com/v1/artists/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      fetchWithRetry(`https://api.spotify.com/v1/artists/${id}/top-tracks?market=IN`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ]);
    if (!artistRes.ok) {
      res.status(artistRes.status).json({ error: 'Unable to fetch Spotify artist details.' });
      return;
    }
    const artist = (await artistRes.json()) as Record<string, any>;
    const topJson = topRes.ok ? ((await topRes.json()) as { tracks?: any[] }) : { tracks: [] };
    res.json({
      configured: true,
      artist: {
        id: `spotify_artist_${artist.id}`,
        name: String(artist.name || ''),
        avatar: artist.images?.[0]?.url || '',
        followers: Number(artist.followers?.total) || 0,
        genres: Array.isArray(artist.genres) ? artist.genres : [],
        popularity: Number(artist.popularity) || 0,
        permalink: artist.external_urls?.spotify || '',
      },
      topTracks: (topJson.tracks || []).slice(0, 10).map((t: any) => ({
        id: `spotify_${t.id}`,
        title: String(t.name || ''),
        artist: String(artist.name || ''),
        album: String(t.album?.name || ''),
        genre: 'Spotify',
        duration: t.preview_url ? 30 : Math.round((Number(t.duration_ms) || 0) / 1000),
        artwork: t.album?.images?.[0]?.url || '',
        streamUrl: t.preview_url ? String(t.preview_url) : '',
        embedUrl: `https://open.spotify.com/embed/track/${encodeURIComponent(t.id)}?utm_source=generator&theme=0`,
        provider: 'spotify',
        playbackType: t.preview_url ? 'preview' : 'embed',
        adStatus: t.preview_url ? 'ad-free' : 'may-contain-ads',
        licenseStatus: t.preview_url ? 'permitted-preview' : 'permitted-embed',
        licenseName: t.preview_url
          ? 'Spotify Official 30s Preview'
          : 'Spotify Official Embed',
        permalink: t.external_urls?.spotify || '',
      })),
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Spotify artist lookup failed' });
  }
});

// ---------- SECURE CREDENTIAL VAULT (ENV FIRST + IN-MEMORY SESSION OVERRIDE) ----------

app.get('/api/credentials/status', (_req, res) => {
  res.json(getCredentialsStatus());
});

app.post('/api/credentials/session', (req, res) => {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const requestedWith = String(req.headers['x-requested-with'] || '');
  const sameOrigin = Boolean(origin && host && origin.includes(String(host)));
  if (requestedWith !== 'PREMBEATS' && !sameOrigin) {
    res.status(403).json({ error: 'Cross-origin credential update rejected.' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const openRouterKey =
    typeof body.openRouterApiKey === 'string'
      ? body.openRouterApiKey
      : typeof body.openrouterApiKey === 'string'
      ? body.openrouterApiKey
      : undefined;
  if (typeof openRouterKey === 'string') {
    sessionVault.openrouterApiKey = openRouterKey.trim() || undefined;
  }
  if (typeof body.spotifyClientId === 'string') {
    sessionVault.spotifyClientId = body.spotifyClientId.trim() || undefined;
    spotifyTokenCache = null;
  }
  if (typeof body.spotifyClientSecret === 'string') {
    sessionVault.spotifyClientSecret = body.spotifyClientSecret.trim() || undefined;
    spotifyTokenCache = null;
  }
  if (typeof body.jamendoClientId === 'string') {
    sessionVault.jamendoClientId = body.jamendoClientId.trim() || undefined;
  }
  if (typeof body.youtubeApiKey === 'string') {
    sessionVault.youtubeApiKey = body.youtubeApiKey.trim() || undefined;
  }

  res.json({ ok: true, status: getCredentialsStatus() });
});

app.delete('/api/credentials/session/:provider', (req, res) => {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const requestedWith = String(req.headers['x-requested-with'] || '');
  const sameOrigin = Boolean(origin && host && origin.includes(String(host)));
  if (requestedWith !== 'PREMBEATS' && !sameOrigin) {
    res.status(403).json({ error: 'Cross-origin credential deletion rejected.' });
    return;
  }

  const p = req.params.provider.toLowerCase();
  if (p === 'openrouter') sessionVault.openrouterApiKey = undefined;
  if (p === 'spotify') {
    sessionVault.spotifyClientId = undefined;
    sessionVault.spotifyClientSecret = undefined;
    spotifyTokenCache = null;
  }
  if (p === 'jamendo') sessionVault.jamendoClientId = undefined;
  if (p === 'youtube') sessionVault.youtubeApiKey = undefined;
  res.json({ ok: true, status: getCredentialsStatus() });
});

// ---------- OPENROUTER AI MUSIC ASSISTANT & REAL-TRACK PLAYLIST GENERATOR ----------

app.get('/api/openrouter/models', async (_req, res) => {
  try {
    const cacheKey = 'openrouter_models_v1';
    const cached = getCache<{ models: any[] }>(cacheKey);
    if (cached) {
      res.json({ ...cached, configured: getCredentialsStatus().openrouter, cached: true });
      return;
    }

    const apiKey = getEffectiveCredentials().openrouter;
    const headers: Record<string, string> = {};
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const upstream = await fetchWithRetry(
      'https://openrouter.ai/api/v1/models',
      { headers },
      { retries: 1, timeoutMs: 9000 }
    );
    if (!upstream.ok) {
      res.status(502).json({
        configured: Boolean(apiKey),
        error: 'Unable to fetch live model catalog from OpenRouter.',
        models: [],
      });
      return;
    }
    const json = (await upstream.json()) as { data?: Record<string, any>[] };
    const all = (json.data || [])
      .filter((m) => m && typeof m.id === 'string' && m.name)
      .map((m) => {
        const promptPrice = Number(m.pricing?.prompt ?? 1);
        const completionPrice = Number(m.pricing?.completion ?? 1);
        const isFree =
          m.id === 'openrouter/free' ||
          m.id.endsWith(':free') ||
          (promptPrice === 0 && completionPrice === 0);
        return {
          id: String(m.id),
          name: String(m.name),
          contextLength: Number(m.context_length) || undefined,
          pricingPrompt: m.pricing?.prompt ? String(m.pricing.prompt) : undefined,
          isFree,
        };
      });

    // Put free & popular models first so users can start instantly
    all.sort((a, b) => {
      if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    const models = [
      { id: 'openrouter/free', name: 'OpenRouter Auto Free Router', isFree: true },
      ...all.filter((m) => m.id !== 'openrouter/free').slice(0, 60),
    ];
    setCache(cacheKey, { models }, 60 * 60 * 1000);
    res.json({ models, configured: Boolean(apiKey) });
  } catch (err) {
    res.status(502).json({
      configured: getCredentialsStatus().openrouter,
      error: err instanceof Error ? err.message : 'OpenRouter model list unavailable',
      models: [],
    });
  }
});

app.post('/api/ai/chat', aiRateLimiter, async (req, res) => {
  try {
    const apiKey = getEffectiveCredentials().openrouter;
    if (!apiKey) {
      res.status(401).json({
        errorCode: 'needs-key',
        error: 'Add your OpenRouter API key in Settings > AI & Providers to chat with the AI Music Assistant.',
      });
      return;
    }

    const body = (req.body || {}) as {
      model?: string;
      messages?: { role: string; content: string }[];
      context?: { currentTrack?: string; likedSummary?: string; historySummary?: string };
    };
    const model =
      typeof body.model === 'string' && body.model.trim()
        ? body.model.trim().slice(0, 120)
        : 'openrouter/free';
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const safeMessages = rawMessages
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-12)
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content.slice(0, 2000),
      }));
    if (safeMessages.length === 0) {
      res.status(400).json({ error: 'Please enter a message.' });
      return;
    }

    const ctxLines: string[] = [];
    if (body.context?.currentTrack) ctxLines.push(`Currently playing: ${body.context.currentTrack}`);
    if (body.context?.likedSummary) ctxLines.push(`Liked songs sample: ${body.context.likedSummary}`);
    if (body.context?.historySummary) ctxLines.push(`Recent listening taste: ${body.context.historySummary}`);

    const systemPrompt = [
      'You are the PREMBEATS AI Music Assistant inside a desktop music player built by Prem Sangam.',
      'Give concise, knowledgeable, honest music recommendations, trivia, mood pairings, and EQ/listening suggestions.',
      'Never invent fake URLs, fake download links, or claim to stream songs directly.',
      ctxLines.length > 0 ? `User Context:\n${ctxLines.join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const upstream = await fetchWithRetry(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
          'X-Title': 'PREMBEATS',
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: systemPrompt }, ...safeMessages],
          max_tokens: 700,
          temperature: 0.7,
        }),
      },
      { retries: 1, timeoutMs: 25000 }
    );

    if (!upstream.ok) {
      const errBody = await upstream.json().catch(() => ({})) as any;
      res.status(upstream.status === 401 ? 401 : upstream.status === 429 ? 429 : 502).json({
        error:
          errBody?.error?.message ||
          `OpenRouter returned HTTP ${upstream.status}. Verify your API key and selected model.`,
      });
      return;
    }

    const json = (await upstream.json()) as {
      choices?: { message?: { content?: string } }[];
      model?: string;
    };
    const reply = json.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      res.status(502).json({ error: 'OpenRouter returned an empty response. Try another model.' });
      return;
    }
    res.json({ reply, model: json.model || model });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'AI Music Assistant request failed.',
    });
  }
});

// Helper to resolve an AI-suggested song query against REAL connected providers only (never fabricates!)
async function resolveRealTrackSuggestion(
  query: string,
  preferFullAudio: boolean
): Promise<NormalizedTrack | null> {
  const creds = getEffectiveCredentials();
  const q = query.trim();
  if (!q) return null;

  // 1. Try Audius (full-length ad-free streams)
  try {
    const host = await getAudiusHost();
    const audRes = await fetch(
      `${host}/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=${AUDIUS_APP_NAME}&limit=3`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (audRes.ok) {
      const j = (await audRes.json()) as { data?: any[] };
      const hit = (j.data || [])
        .map((item) => mapAudiusTrack(item, host))
        .find((t): t is NormalizedTrack => Boolean(t && t.licenseStatus === 'permitted-full'));
      if (hit && preferFullAudio) return hit;
    }
  } catch {
    // continue to next real provider
  }

  // 2. Try YouTube official embed search if key configured
  if (creds.youtube && !preferFullAudio) {
    try {
      const yt = await searchYouTubeWithDetails({
        apiKey: creds.youtube,
        query: q,
        maxResults: 3,
        includeDetails: true,
      });
      if (yt.tracks[0]) return yt.tracks[0];
    } catch {
      // continue to next real provider
    }
  }

  // 3. Try Spotify official Web API if configured
  if (creds.spotifyId && creds.spotifySecret) {
    try {
      const sp = await searchSpotifyOfficial(q, 2);
      if (sp.tracks[0]) return sp.tracks[0];
    } catch {
      // continue
    }
  }

  // 4. Fallback to iTunes official 30s catalog preview (clearly labeled PREVIEW · 30s)
  try {
    const itRes = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=2&country=IN`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (itRes.ok) {
      const j = (await itRes.json()) as { results?: any[] };
      const hit = (j.results || []).map(mapItunesTrack).find(Boolean);
      if (hit) return hit;
    }
  } catch {
    // no match
  }

  return null;
}

app.post('/api/ai/playlist', aiRateLimiter, async (req, res) => {
  try {
    const apiKey = getEffectiveCredentials().openrouter;
    if (!apiKey) {
      res.status(401).json({
        errorCode: 'needs-key',
        error: 'Add your OpenRouter API key in Settings to generate AI playlists.',
      });
      return;
    }

    const body = (req.body || {}) as {
      model?: string;
      mood?: string;
      genre?: string;
      artist?: string;
      language?: string;
      count?: number;
      preferFullAudio?: boolean;
      historySummary?: string;
    };
    const model =
      typeof body.model === 'string' && body.model.trim()
        ? body.model.trim().slice(0, 120)
        : 'openrouter/free';
    const count = Math.min(Math.max(Number(body.count) || 8, 3), 12);
    const mood = String(body.mood || 'Chill').slice(0, 60);
    const genre = String(body.genre || 'Any').slice(0, 60);
    const artist = String(body.artist || '').slice(0, 80);
    const language = String(body.language || 'Any').slice(0, 40);
    const historySummary = String(body.historySummary || '').slice(0, 500);

    const prompt = [
      `Create a real music playlist of exactly ${count} real, well-known songs matching:`,
      `- Mood: ${mood}`,
      `- Genre: ${genre}`,
      artist ? `- Seed artist / vibe: ${artist}` : '',
      `- Language: ${language}`,
      historySummary ? `- Listener history hints: ${historySummary}` : '',
      'Respond with ONLY valid JSON in this exact shape (no markdown fences, no prose):',
      '{"name":"Playlist Title","description":"1-sentence description","songs":[{"title":"Song Title","artist":"Artist Name"}]}',
    ]
      .filter(Boolean)
      .join('\n');

    const upstream = await fetchWithRetry(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
          'X-Title': 'PREMBEATS',
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content:
                'You are a music curator. Output strictly valid JSON with real released songs only. Never invent fake songs.',
            },
            { role: 'user', content: prompt },
          ],
          max_tokens: 700,
          temperature: 0.75,
        }),
      },
      { retries: 1, timeoutMs: 25000 }
    );

    if (!upstream.ok) {
      const errBody = (await upstream.json().catch(() => ({}))) as any;
      res.status(upstream.status === 401 ? 401 : upstream.status === 429 ? 429 : 502).json({
        error:
          errBody?.error?.message ||
          `OpenRouter returned HTTP ${upstream.status}. Verify your key and model.`,
      });
      return;
    }

    const json = (await upstream.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const raw = json.choices?.[0]?.message?.content?.trim() || '';
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      res.status(502).json({ error: 'The selected AI model did not return structured JSON. Try another model.' });
      return;
    }

    let parsed: { name?: string; description?: string; songs?: { title?: string; artist?: string }[] };
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch {
      res.status(502).json({ error: 'Unable to parse AI playlist response. Please try again.' });
      return;
    }

    const suggested = (Array.isArray(parsed.songs) ? parsed.songs : [])
      .filter((s) => s && typeof s.title === 'string' && s.title.trim())
      .slice(0, count);

    // Resolve EVERY suggestion against real connected music providers (skip unmatched — zero fake tracks!)
    const resolvedAll = await Promise.all(
      suggested.map((s) =>
        resolveRealTrackSuggestion(
          `${s.title} ${s.artist || ''}`.trim(),
          Boolean(body.preferFullAudio)
        )
      )
    );

    const seenIds = new Set<string>();
    const tracks: NormalizedTrack[] = [];
    for (const t of resolvedAll) {
      if (t && !seenIds.has(t.id)) {
        seenIds.add(t.id);
        tracks.push(t);
      }
    }

    res.json({
      name: String(parsed.name || `${mood} ${genre !== 'Any' ? genre : ''} Mix`).trim(),
      description: String(
        parsed.description || `Curated from real available providers for ${mood.toLowerCase()} vibes.`
      ).trim(),
      tracks,
      suggestedCount: suggested.length,
      matchedCount: tracks.length,
      unmatchedCount: Math.max(0, suggested.length - tracks.length),
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'AI playlist generation failed.',
    });
  }
});

// ---------- SAFE ALLOW-LISTED OFFLINE DOWNLOAD PROXY ----------

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '::1' || h === '0.0.0.0' || h.endsWith('.local')) return true;
  if (/^127\./.test(h)) return true;
  if (/^10\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  return false;
}

function isAllowedHostSuffix(hostname: string, suffixes: string[]): boolean {
  const h = hostname.toLowerCase();
  if (isPrivateOrLoopbackHost(h)) return false;
  return suffixes.some((s) => h === s || h.endsWith(`.${s}`));
}

const JAMENDO_AUDIO_HOSTS = ['jamendo.com', 'jamendo.net'];
const ARTWORK_ALLOWED_HOSTS = [
  'archive.org',
  'jamendo.com',
  'jamendo.net',
  'audius.co',
  'audius.org',
  'theblueprint.xyz',
  'ipfs.io',
  'arweave.net',
];

function sanitizeDownloadFilename(raw: string): string {
  const clean = raw
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\.{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return clean || 'PREMBEATS-Track';
}

app.get('/api/download/proxy', async (req, res) => {
  try {
    const provider = typeof req.query.provider === 'string' ? req.query.provider.trim().toLowerCase() : '';
    const trackId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const fileParam = typeof req.query.file === 'string' ? req.query.file.trim() : '';
    const filename = sanitizeDownloadFilename(
      typeof req.query.filename === 'string' ? req.query.filename : 'PREMBEATS-Track'
    );

    // Strictly reject non-downloadable sources
    if (provider === 'youtube' || provider === 'spotify' || provider === 'itunes' || provider === 'local') {
      res.status(403).json({
        error: 'Offline downloads are not authorized for this source.',
      });
      return;
    }

    let targetUrl = '';
    const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : undefined;

    if (provider === 'audius') {
      const cleanId = trackId.replace(/^audius_/, '');
      if (!/^[a-zA-Z0-9_-]+$/.test(cleanId)) {
        res.status(400).json({ error: 'Invalid Audius track ID.' });
        return;
      }
      const host = await getAudiusHost();
      // Verify Audius track still permits downloads before proxying
      const permCacheKey = `audius_dl_perm_${cleanId}`;
      let perm = getCache<{ allowed: boolean; reason?: string }>(permCacheKey);
      if (!perm) {
        const metaRes = await fetch(`${host}/v1/tracks/${encodeURIComponent(cleanId)}?app_name=${AUDIUS_APP_NAME}`, {
          signal: AbortSignal.timeout(8000),
        });
        if (!metaRes.ok) {
          res.status(502).json({ error: 'Unable to verify Audius download permissions.' });
          return;
        }
        const metaJson = (await metaRes.json()) as { data?: Record<string, any> };
        const data = metaJson.data;
        const allowed = Boolean(data && data.is_downloadable && data.is_streamable !== false && !data.is_unlisted);
        perm = {
          allowed,
          reason: allowed ? undefined : 'The artist has not authorized downloads for this Audius track.',
        };
        setCache(permCacheKey, perm, 5 * 60 * 1000);
      }
      if (!perm.allowed) {
        res.status(403).json({ error: perm.reason || 'Downloads disabled for this track.' });
        return;
      }
      targetUrl = `${host}/v1/tracks/${encodeURIComponent(cleanId)}/stream?app_name=${AUDIUS_APP_NAME}`;
    } else if (provider === 'archive') {
      const identifier = trackId.replace(/^archive_/, '');
      if (!parseArchiveIdentifier(identifier)) {
        res.status(400).json({ error: 'Invalid Internet Archive identifier.' });
        return;
      }
      const metaCacheKey = `archive_dl_meta_${identifier}`;
      let resolvedFile = getCache<{ fileName: string; allowed: boolean }>(metaCacheKey);
      if (!resolvedFile) {
        const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
          signal: AbortSignal.timeout(9000),
        });
        if (!metaRes.ok) {
          res.status(502).json({ error: 'Unable to inspect Internet Archive license metadata.' });
          return;
        }
        const meta = (await metaRes.json()) as {
          metadata?: Record<string, any>;
          files?: Record<string, any>[];
        };
        const licUrl =
          (Array.isArray(meta.metadata?.licenseurl)
            ? meta.metadata?.licenseurl[0]
            : meta.metadata?.licenseurl) || '';
        const lic = describeArchiveLicense(licUrl);
        if (!lic.allowed) {
          resolvedFile = { fileName: '', allowed: false };
          setCache(metaCacheKey, resolvedFile, 10 * 60 * 1000);
        } else {
          const playable = (meta.files || []).filter((f) => {
            const n = String(f.name || '').toLowerCase();
            return (
              (n.endsWith('.mp3') || n.endsWith('.ogg') || n.endsWith('.flac')) &&
              f.private !== 'true' &&
              f.private !== true
            );
          });
          playable.sort((a, b) => {
            const aMp3 = String(a.name).toLowerCase().endsWith('.mp3') ? 0 : 1;
            const bMp3 = String(b.name).toLowerCase().endsWith('.mp3') ? 0 : 1;
            return aMp3 - bMp3;
          });
          const picked =
            fileParam && !fileParam.includes('..')
              ? playable.find((f) => String(f.name) === fileParam) || playable[0]
              : playable[0];
          resolvedFile = { fileName: picked ? String(picked.name) : '', allowed: true };
          setCache(metaCacheKey, resolvedFile, 15 * 60 * 1000);
        }
      }
      if (!resolvedFile.allowed) {
        res.status(403).json({ error: 'This Internet Archive item is rights-restricted.' });
        return;
      }
      if (!resolvedFile.fileName || resolvedFile.fileName.includes('..')) {
        res.status(404).json({ error: 'No downloadable MP3/OGG/FLAC audio file found in this archive item.' });
        return;
      }
      const encodedFile = resolvedFile.fileName.split('/').map(encodeURIComponent).join('/');
      targetUrl = `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedFile}`;
    } else if (provider === 'jamendo') {
      if (!rawUrl) {
        res.status(400).json({ error: 'Missing authorized Jamendo download URL.' });
        return;
      }
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        res.status(400).json({ error: 'Invalid Jamendo URL.' });
        return;
      }
      if (parsed.protocol !== 'https:' || !isAllowedHostSuffix(parsed.hostname, JAMENDO_AUDIO_HOSTS)) {
        res.status(403).json({ error: 'Blocked unauthorized download host.' });
        return;
      }
      targetUrl = parsed.toString();
    } else {
      res.status(403).json({ error: 'Unsupported or restricted download provider.' });
      return;
    }

    const upstreamHeaders: Record<string, string> = {};
    if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
      upstreamHeaders.Range = rangeHeader;
    }

    const upstream = await fetch(targetUrl, {
      headers: upstreamHeaders,
      redirect: 'follow',
      signal: AbortSignal.timeout(30000),
    });

    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status === 416 ? 416 : 502).json({
        error: `Source server returned HTTP ${upstream.status}`,
      });
      return;
    }

    // Double-check final redirected URL never hits loopback/private addresses
    if (upstream.url) {
      try {
        const finalUrl = new URL(upstream.url);
        if (
          (finalUrl.protocol !== 'https:' && finalUrl.protocol !== 'http:') ||
          isPrivateOrLoopbackHost(finalUrl.hostname)
        ) {
          res.status(403).json({ error: 'Redirect target rejected.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid redirect target.' });
        return;
      }
    }

    res.status(upstream.status);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/"/g, '')}"`);
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    for (const h of ['content-type', 'content-length', 'content-range']) {
      const v = upstream.headers.get(h);
      if (v) res.setHeader(h, v);
    }

    if (!upstream.body) {
      res.end();
      return;
    }

    const reader = upstream.body.getReader();
    req.on('close', () => reader.cancel().catch(() => {}));
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) res.write(Buffer.from(value));
    }
    res.end();
  } catch (err) {
    if (!res.headersSent) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Download proxy failed' });
    } else {
      res.end();
    }
  }
});

app.get('/api/download/artwork', async (req, res) => {
  try {
    const provider = typeof req.query.provider === 'string' ? req.query.provider.trim().toLowerCase() : '';
    const trackId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';

    // Strictly block YouTube/Spotify/iTunes artwork caching
    if (provider === 'youtube' || provider === 'spotify' || provider === 'itunes' || provider === 'local') {
      res.status(403).send('Artwork caching not permitted for this source');
      return;
    }

    let parsed: URL | null = null;
    if (provider === 'audius' && trackId) {
      const cleanId = trackId.replace(/^audius_/, '');
      if (!/^[a-zA-Z0-9_-]+$/.test(cleanId)) {
        res.status(400).send('Invalid Audius track ID');
        return;
      }
      const host = await getAudiusHost();
      const metaRes = await fetch(`${host}/v1/tracks/${encodeURIComponent(cleanId)}?app_name=${AUDIUS_APP_NAME}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!metaRes.ok) {
        res.status(502).send('Unable to verify Audius artwork');
        return;
      }
      const metaJson = (await metaRes.json()) as { data?: Record<string, any> };
      const data = metaJson.data;
      if (!data || !data.is_downloadable) {
        res.status(403).send('Artwork download not authorized for this Audius track');
        return;
      }
      const artCandidate =
        data.artwork?.['480x480'] || data.artwork?.['1000x1000'] || data.artwork?.['150x150'] || '';
      if (typeof artCandidate !== 'string' || !artCandidate) {
        res.status(404).send('No artwork available');
        return;
      }
      try {
        const u = new URL(artCandidate);
        if (
          u.protocol === 'https:' &&
          !isPrivateOrLoopbackHost(u.hostname) &&
          !u.hostname.includes('ytimg') &&
          !u.hostname.includes('youtube') &&
          !u.hostname.includes('scdn.co')
        ) {
          parsed = u;
        }
      } catch {
        parsed = null;
      }
      if (!parsed) {
        res.status(403).send('Artwork host rejected');
        return;
      }
    } else {
      if (!rawUrl) {
        res.status(400).send('Missing URL');
        return;
      }
      try {
        parsed = new URL(rawUrl);
      } catch {
        res.status(400).send('Invalid URL');
        return;
      }
      // Strictly block YouTube/Spotify thumbnails and non-HTTPS/private hosts
      if (
        parsed.protocol !== 'https:' ||
        isPrivateOrLoopbackHost(parsed.hostname) ||
        parsed.hostname.includes('ytimg') ||
        parsed.hostname.includes('youtube') ||
        parsed.hostname.includes('scdn.co') ||
        !isAllowedHostSuffix(parsed.hostname, ARTWORK_ALLOWED_HOSTS)
      ) {
        const isAudiusCdn =
          parsed.protocol === 'https:' &&
          !isPrivateOrLoopbackHost(parsed.hostname) &&
          /(^|\.)((audius|audius-content|creatornode)[a-z0-9-]*\.(co|org|net|xyz|io))$/i.test(
            parsed.hostname
          );
        if (!isAudiusCdn) {
          res.status(403).send('Artwork host not allow-listed');
          return;
        }
      }
    }

    const upstream = await fetch(parsed.toString(), {
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) {
      res.status(upstream.status).send('Artwork unavailable');
      return;
    }
    if (upstream.url) {
      try {
        const finalUrl = new URL(upstream.url);
        if (
          finalUrl.protocol !== 'https:' ||
          isPrivateOrLoopbackHost(finalUrl.hostname) ||
          finalUrl.hostname.includes('ytimg') ||
          finalUrl.hostname.includes('youtube') ||
          finalUrl.hostname.includes('scdn.co')
        ) {
          res.status(403).send('Artwork redirect rejected');
          return;
        }
      } catch {
        res.status(403).send('Invalid artwork redirect');
        return;
      }
    }
    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      res.status(415).send('Not an image');
      return;
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.byteLength > 5 * 1024 * 1024) {
      res.status(413).send('Artwork too large');
      return;
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buf);
  } catch {
    res.status(502).send('Artwork fetch failed');
  }
});

// Health / Environment Info
app.get('/api/health', (_req, res) => {
  const creds = getCredentialsStatus();
  res.json({
    app: 'PREMBEATS',
    version: '1.3.0',
    developer: 'Prem Sangam',
    jamendoServerConfigured: creds.jamendo,
    youtubeServerConfigured: creds.youtube,
    spotifyServerConfigured: creds.spotify,
    openRouterServerConfigured: creds.openrouter,
    sources: ['audius', 'archive', 'jamendo', 'itunes', 'youtube', 'spotify', 'local'],
  });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const candidates = [
      process.env.PREMBEATS_DIST_DIR,
      path.resolve(currentDir, 'dist'),
      path.resolve(currentDir, '../dist'),
    ].filter((p): p is string => Boolean(p));
    const distPath = candidates.find((p) => fs.existsSync(path.join(p, 'index.html')));
    if (distPath) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, HOST, () => {
    const addr = httpServer.address();
    const actualPort = typeof addr === 'object' && addr ? addr.port : PORT;
    console.log(`PREMBEATS server running on http://${HOST}:${actualPort}`);
    console.log(`PREMBEATS_READY:${actualPort}`);
  });
}

startServer();
