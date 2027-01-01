import { AudioPalette, LyricLine, PlaybackType, ProviderId, Track } from '../types';

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatNumberCompact(num?: number): string {
  if (!num || num <= 0) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function getProviderLabel(provider: ProviderId): string {
  switch (provider) {
    case 'audius':
      return 'Audius';
    case 'archive':
      return 'Internet Archive';
    case 'jamendo':
      return 'Jamendo';
    case 'itunes':
      return 'iTunes';
    case 'youtube':
      return 'YouTube';
    case 'spotify':
      return 'Spotify';
    case 'local':
      return 'Local File';
    default:
      return provider;
  }
}

export function getPlaybackBadgeText(playbackType: PlaybackType): string {
  switch (playbackType) {
    case 'full':
      return 'FULL TRACK';
    case 'local':
      return 'LOCAL FULL';
    case 'preview':
      return 'PREVIEW · 30s';
    case 'embed':
      return 'OFFICIAL EMBED';
  }
}

export function getPlaybackLabel(
  provider: ProviderId,
  playbackType: PlaybackType
): string {
  return `${getPlaybackBadgeText(playbackType)} · ${getProviderLabel(provider)}`;
}

/** Validates whether a track is licensed/permitted for direct audio playback or requires official embed */
export function checkTrackPlaybackLicence(track: Track): {
  allowedDirect: boolean;
  requiresEmbed: boolean;
  message?: string;
} {
  if (track.licenseStatus === 'restricted') {
    return {
      allowedDirect: false,
      requiresEmbed: false,
      message:
        track.restrictionReason ||
        `${getProviderLabel(track.provider)} does not permit direct full playback for this item.`,
    };
  }
  if (track.playbackType === 'embed' || track.provider === 'youtube' || track.provider === 'spotify') {
    if (!track.embedUrl) {
      return {
        allowedDirect: false,
        requiresEmbed: false,
        message: `${getProviderLabel(track.provider)} requires an official embed link to play.`,
      };
    }
    return {
      allowedDirect: false,
      requiresEmbed: true,
      message: `Opening official ${getProviderLabel(track.provider)} embedded player to honor licensing and ads.`,
    };
  }
  if (!track.streamUrl) {
    return {
      allowedDirect: false,
      requiresEmbed: false,
      message: `No licensed stream URL available from ${getProviderLabel(track.provider)} for this track.`,
    };
  }
  return { allowedDirect: true, requiresEmbed: false };
}

/** Safely parses a pasted YouTube or Spotify URL into an official embed Track */
export function parseOfficialEmbedUrl(raw: string): Track | null {
  const input = raw.trim();
  if (!input) return null;

  // YouTube / YouTube Music watch or share links
  const ytMatch = input.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|music\.youtube\.com\/watch\?v=|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/
  );
  if (ytMatch) {
    const vid = ytMatch[1];
    return {
      id: `youtube_${vid}`,
      title: `YouTube Track (${vid})`,
      artist: 'Official YouTube Embed',
      album: 'YouTube Music',
      genre: 'Video',
      duration: 0,
      artwork: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      streamUrl: '',
      embedUrl: `https://www.youtube.com/embed/${vid}?rel=0`,
      provider: 'youtube',
      playbackType: 'embed',
      adStatus: 'may-contain-ads',
      licenseStatus: 'permitted-embed',
      licenseName: 'Official YouTube Embed (Ads Preserved)',
      licenseUrl: 'https://www.youtube.com/t/terms',
      permalink: `https://www.youtube.com/watch?v=${vid}`,
    };
  }

  // Spotify official track / album / playlist links
  const spMatch = input.match(
    /open\.spotify\.com\/(track|album|playlist|episode)\/([a-zA-Z0-9]+)/
  );
  if (spMatch) {
    const type = spMatch[1];
    const id = spMatch[2];
    return {
      id: `spotify_${type}_${id}`,
      title: `Spotify ${type.charAt(0).toUpperCase() + type.slice(1)}`,
      artist: 'Official Spotify Embed',
      album: 'Subject to Spotify Account Eligibility',
      genre: 'Spotify',
      duration: 0,
      artwork: '',
      streamUrl: '',
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`,
      provider: 'spotify',
      playbackType: 'embed',
      adStatus: 'may-contain-ads',
      licenseStatus: 'permitted-embed',
      licenseName: 'Official Spotify Embedded Player',
      licenseUrl: 'https://www.spotify.com/legal/',
      permalink: `https://open.spotify.com/${type}/${id}`,
    };
  }

  return null;
}

export function parseLrc(lrcText: string): LyricLine[] {
  const lines = lrcText.split(/\r?\n/);
  const result: LyricLine[] = [];
  const pattern = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const line of lines) {
    const matches = [...line.matchAll(pattern)];
    if (matches.length === 0) continue;
    const text = line.replace(pattern, '').trim();
    if (!text) continue;
    for (const m of matches) {
      const mins = Number(m[1]) || 0;
      const secs = Number(m[2]) || 0;
      const fracRaw = m[3] || '0';
      const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
      result.push({ time: mins * 60 + secs + frac, text });
    }
  }
  return result.sort((a, b) => a.time - b.time);
}

export function convertSrtToVttUrl(srtText: string): string {
  const vttBody = srtText
    .replace(/\r+/g, '')
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  const content = srtText.trim().startsWith('WEBVTT')
    ? srtText
    : `WEBVTT\n\n${vttBody}`;
  const blob = new Blob([content], { type: 'text/vtt' });
  return URL.createObjectURL(blob);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function getArtworkGradient(seed: string): string {
  const palettes = [
    'linear-gradient(135deg, #4c0519 0%, #3b0764 52%, #172554 100%)',
    'linear-gradient(135deg, #1e1b4b 0%, #4c1d95 55%, #831843 100%)',
    'linear-gradient(135deg, #0f172a 0%, #1d4ed8 55%, #7c3aed 100%)',
    'linear-gradient(135deg, #312e81 0%, #9f1239 55%, #0f172a 100%)',
    'linear-gradient(135deg, #111827 0%, #0e7490 52%, #4338ca 100%)',
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return palettes[Math.abs(hash) % palettes.length];
}

export function extractPaletteFromImage(url: string): Promise<AudioPalette | null> {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;
        let r1 = 0,
          g1 = 0,
          b1 = 0,
          c1 = 0;
        let r2 = 0,
          g2 = 0,
          b2 = 0,
          c2 = 0;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          if (max < 25 || min > 235) continue;
          if (i < data.length / 2) {
            r1 += r;
            g1 += g;
            b1 += b;
            c1++;
          } else {
            r2 += r;
            g2 += g;
            b2 += b;
            c2++;
          }
        }
        if (c1 === 0 && c2 === 0) {
          resolve(null);
          return;
        }
        const primary = c1
          ? `rgb(${Math.round(r1 / c1)}, ${Math.round(g1 / c1)}, ${Math.round(b1 / c1)})`
          : '#e11d48';
        const secondary = c2
          ? `rgb(${Math.round(r2 / c2)}, ${Math.round(g2 / c2)}, ${Math.round(b2 / c2)})`
          : '#7c3aed';
        resolve({ primary, secondary, tertiary: '#2563eb' });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function cleanFileTitle(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strictly checks whether a track is legally authorized for offline downloading.
 * NEVER permits YouTube, Spotify, iTunes 30-second previews, already-local files,
 * or restricted tracks.
 */
export function canDownloadTrack(track: Track | null | undefined): boolean {
  if (!track) return false;
  if (
    track.provider === 'youtube' ||
    track.provider === 'spotify' ||
    track.provider === 'itunes' ||
    track.provider === 'local'
  ) {
    return false;
  }
  if (track.playbackType === 'embed' || track.playbackType === 'preview') return false;
  if (track.licenseStatus === 'restricted') return false;
  return Boolean(track.downloadable && track.downloadUrl);
}

/** Sanitizes a path segment for safe cross-platform storage (prevents traversal & invalid chars) */
export function sanitizeFileSegment(raw: string, fallback = 'Unknown'): string {
  const cleaned = (raw || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\.{2,}/g, ' ')
    .replace(/^\.+|\.+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

export function inferAudioExtension(mimeType?: string, url?: string): string {
  const mime = (mimeType || '').toLowerCase();
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('flac')) return 'flac';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('mp4') || mime.includes('aac') || mime.includes('m4a')) return 'm4a';
  if (mime.includes('webm')) return 'webm';
  const cleanUrl = (url || '').split('?')[0].toLowerCase();
  if (cleanUrl.endsWith('.ogg')) return 'ogg';
  if (cleanUrl.endsWith('.flac')) return 'flac';
  if (cleanUrl.endsWith('.wav')) return 'wav';
  if (cleanUrl.endsWith('.m4a')) return 'm4a';
  return 'mp3';
}

export function formatSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '—';
  return `${formatBytes(bytesPerSec)}/s`;
}

