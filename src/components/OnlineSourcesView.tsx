import React from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { AppSettings, CredentialsStatus } from '../types';

interface OnlineSourcesViewProps {
  settings: AppSettings;
  credentialsStatus: CredentialsStatus | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenSettings: () => void;
}

interface ProviderCard {
  key: 'local' | 'audius' | 'archive' | 'jamendo' | 'itunes' | 'spotify' | 'youtube' | 'lrclib' | 'sponsorblock' | 'openrouter';
  name: string;
  defaultStatus: string;
  playback: string;
  ads: string;
  auth: string;
  details: string;
  href?: string;
}

const PROVIDERS: ProviderCard[] = [
  {
    key: 'local',
    name: 'Local Music & Video Files',
    defaultStatus: 'Active · Full Playback',
    playback: 'Full-length (MP3, WAV, FLAC, AAC, M4A, OGG, MP4, WebM, MOV, MKV*)',
    ads: '100% Ad-Free',
    auth: 'No account required',
    details: 'Runs completely offline on your device with full 10-band Prem EQ, visualizer, and subtitle support.',
  },
  {
    key: 'audius',
    name: 'Audius Open API',
    defaultStatus: 'Active · Full Tracks',
    playback: 'Full-length streaming, discovery & permitted offline downloads',
    ads: '100% Ad-Free',
    auth: 'No account required',
    details: 'Connected via official Audius discovery gateway. Supports full Web Audio API equalizer and live visualizer.',
    href: 'https://audius.co',
  },
  {
    key: 'archive',
    name: 'Internet Archive Audio & Concerts',
    defaultStatus: 'Active · Full Tracks',
    playback: 'Full-length legal live concerts, folk, classical & CC / Public Domain audio',
    ads: '100% Ad-Free',
    auth: 'No account required',
    details: 'Resolves licence metadata and playable MP3/OGG streams directly from archive.org collections.',
    href: 'https://archive.org/details/audio',
  },
  {
    key: 'itunes',
    name: 'iTunes Search Catalog',
    defaultStatus: 'Active · 30s Previews Only',
    playback: 'Official 30-second AAC previews & high-resolution artwork',
    ads: 'Ad-Free Previews',
    auth: 'No account required',
    details: 'Hindi, Bollywood, Bhojpuri, Punjabi, English, International & Devotional discovery — strictly labeled PREVIEW · 30s.',
    href: 'https://www.apple.com/itunes/',
  },
  {
    key: 'lrclib',
    name: 'LRCLIB Synchronized Lyrics',
    defaultStatus: 'Active · Free Lyrics',
    playback: 'Exact match + search fallback for timestamped LRC & plain lyrics',
    ads: '100% Ad-Free',
    auth: 'No account required',
    details: 'Powers live synced lyrics for local files, online streams, and YouTube videos, including a manual lyric match picker.',
    href: 'https://lrclib.net',
  },
  {
    key: 'sponsorblock',
    name: 'SponsorBlock (Non-Music Segments)',
    defaultStatus: 'Active · User Segments Only',
    playback: 'Optional skipping of intros, outros, previews & non-music skits',
    ads: 'Never blocks platform ads',
    auth: 'No account required',
    details: 'Queries community-submitted non-music segment timestamps for YouTube videos while preserving all YouTube platform ads.',
    href: 'https://sponsor.ajay.app',
  },
  {
    key: 'youtube',
    name: 'YouTube Official Embedded Player',
    defaultStatus: 'Active via Official Embed',
    playback: 'Data API v3 Bollywood/global search + official IFrame video player',
    ads: 'May contain YouTube ads',
    auth: 'Data API v3 key (server env or vault)',
    details: 'In strict compliance with YouTube Terms of Service, PREMBEATS does not extract audio streams, allow downloads, or block/skip ads.',
    href: 'https://music.youtube.com',
  },
  {
    key: 'spotify',
    name: 'Spotify (Optional · Free Friendly)',
    defaultStatus: 'Optional · No API Key Needed',
    playback: 'Open official Spotify app/web player anytime, or paste any Spotify track/playlist URL in Search for official embeds',
    ads: 'Follows your Spotify Free/Premium tier',
    auth: 'No Developer API Client ID required',
    details: 'Spotify API integration is completely optional so Spotify Free accounts work seamlessly. PREMBEATS never uses unofficial Spotify APIs or extracts audio streams.',
    href: 'https://open.spotify.com',
  },
  {
    key: 'jamendo',
    name: 'Jamendo Music API',
    defaultStatus: 'Optional · Client ID',
    playback: 'Full-length Creative Commons streaming & permitted downloads',
    ads: 'Ad-Free',
    auth: 'Free Jamendo Client ID in Vault',
    details: 'Add a free Jamendo Client ID in Settings to activate full-length CC search and licensed downloads.',
    href: 'https://developer.jamendo.com',
  },
  {
    key: 'openrouter',
    name: 'OpenRouter AI Music Assistant',
    defaultStatus: 'Optional · API Key',
    playback: 'AI Music Assistant chat & real-provider-matched AI Playlist Studio',
    ads: '100% Ad-Free',
    auth: 'OpenRouter API key in Vault',
    details: 'Supports free and standard models including openrouter/free. Every playlist suggestion is matched against real connected music sources.',
    href: 'https://openrouter.ai',
  },
];

export const OnlineSourcesView: React.FC<OnlineSourcesViewProps> = ({
  settings,
  credentialsStatus,
  onUpdateSettings,
  onOpenSettings,
}) => {
  const resolveStatus = (p: ProviderCard): { text: string; active: boolean } => {
    if (p.key === 'youtube') {
      if (credentialsStatus?.youtube) {
        const via = credentialsStatus.sources.youtube === 'env' ? 'Server Env' : 'Vault Session';
        return { text: `Active · API Connected (${via})`, active: true };
      }
      return { text: 'Embed Active · Search Needs Key', active: true };
    }
    if (p.key === 'spotify') {
      if (credentialsStatus?.spotify) {
        const via = credentialsStatus.sources.spotify === 'env' ? 'Server Env' : 'Vault Session';
        return { text: `Optional API Connected (${via})`, active: true };
      }
      return { text: 'Optional · Open Spotify / Embeds Ready', active: true };
    }
    if (p.key === 'jamendo') {
      if (credentialsStatus?.jamendo) {
        const via = credentialsStatus.sources.jamendo === 'env' ? 'Server Env' : 'Vault Session';
        return { text: `Active · Full CC (${via})`, active: true };
      }
      return { text: 'Needs Client ID (Optional)', active: false };
    }
    if (p.key === 'openrouter') {
      if (credentialsStatus?.openrouter) {
        const via = credentialsStatus.sources.openrouter === 'env' ? 'Server Env' : 'Vault Session';
        return { text: `Active · Connected (${via})`, active: true };
      }
      return { text: 'Needs API Key (Optional)', active: false };
    }
    if (p.key === 'sponsorblock') {
      return {
        text: settings.sponsorBlockEnabled ? 'Active · Non-Music Segments' : 'Paused in Settings',
        active: settings.sponsorBlockEnabled,
      };
    }
    return { text: p.defaultStatus, active: true };
  };

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-8 max-w-[1280px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Online Sources &amp; Prem Ad Control
          </h1>
          <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Every provider shows its live connection status and supported playback method. No fake streams, no DRM bypasses, no PREMBEATS ads.
          </p>
        </div>
        <button
          onClick={onOpenSettings}
          className="px-4 py-2 rounded-xl text-[13px] font-medium bg-slate-900/6 dark:bg-white/8 text-slate-900 dark:text-white hover:bg-slate-900/12 dark:hover:bg-white/14 cursor-pointer"
        >
          Open Secure API Vault
        </button>
      </div>

      {/* PREM AD CONTROL */}
      <section className="prem-glass rounded-3xl p-6 space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Prem Ad Control
            </h2>
            <p className="text-[13.5px] text-slate-600 dark:text-slate-400 mt-0.5 max-w-2xl">
              PREMBEATS itself never inserts audio ads, pop-ups, or forced interruptions. Third-party platforms that display ads are clearly labeled — no unauthorized ad-blocking or circumvention is included.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-900/8 dark:border-white/8">
          <label className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.035] cursor-pointer">
            <div>
              <p className="text-[13.5px] font-medium text-slate-900 dark:text-white">
                Show provider playback labels
              </p>
              <p className="text-[12px] text-slate-500 dark:text-slate-400">
                Display Full · Ad-free or 30s Preview under each track
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.showProviderLabels}
              onChange={(e) => onUpdateSettings({ showProviderLabels: e.target.checked })}
              className="w-4 h-4 accent-rose-500 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.035] cursor-pointer">
            <div>
              <p className="text-[13.5px] font-medium text-slate-900 dark:text-white">
                Only ad-free sources in recommendations
              </p>
              <p className="text-[12px] text-slate-500 dark:text-slate-400">
                Keep home feed focused on local, Audius, Jamendo &amp; ad-free previews
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.onlyAdFreeQueue}
              onChange={(e) => onUpdateSettings({ onlyAdFreeQueue: e.target.checked })}
              className="w-4 h-4 accent-rose-500 cursor-pointer"
            />
          </label>
        </div>
      </section>

      {/* Provider Matrix */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PROVIDERS.map((p) => {
          const st = resolveStatus(p);
          return (
            <div
              key={p.name}
              className="prem-glass-subtle rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-[17px] font-semibold text-slate-900 dark:text-white">
                    {p.name}
                  </h3>
                  {p.href && (
                    <a
                      href={p.href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${p.name}`}
                      className="text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>

                <p
                  className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${
                    st.active
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {st.active ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <Info className="w-3.5 h-3.5" />
                  )}
                  {st.text}
                </p>

                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {p.details}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-900/6 dark:border-white/[0.06] space-y-2 text-[12px] text-slate-500 dark:text-slate-400">
                <div className="space-y-1">
                  <p>Playback: {p.playback}</p>
                  <p>
                    Advertising: {p.ads} · Auth: {p.auth}
                  </p>
                </div>
                {p.key === 'spotify' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href="https://open.spotify.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12px] font-semibold bg-[#1DB954] text-black hover:brightness-105 transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Spotify Web
                    </a>
                    <a
                      href="spotify:"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12px] font-medium bg-slate-900/7 dark:bg-white/10 text-slate-900 dark:text-white hover:bg-slate-900/12 dark:hover:bg-white/16 transition"
                    >
                      Launch Spotify App
                    </a>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
};
