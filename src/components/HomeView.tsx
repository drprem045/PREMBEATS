import React from 'react';
import { ChevronRight, Download, Play, RefreshCw, Sparkles } from 'lucide-react';
import { ASSETS, HOME_SECTIONS, MOODS } from '../constants';
import { DownloadTask, MoodId, NavView, Track } from '../types';
import { getGreeting } from '../utils/format';
import { TrackCard } from './TrackCard';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  accountName: string;
  sectionTracks: Record<string, Track[]>;
  sectionLoading: Record<string, boolean>;
  sectionErrors: Record<string, string>;
  recentTracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  downloadedIds?: Set<string>;
  activeDownloadMap?: Map<string, DownloadTask>;
  showProviderLabels: boolean;
  onlyAdFree: boolean;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onDownloadTrack?: (track: Track) => void;
  onPauseDownload?: (id: string) => void;
  onCancelDownload?: (id: string) => void;
  onRetrySection: (sectionId: string) => void;
  onSelectMood: (mood: MoodId) => void;
  onSelectLanguage?: (language: string) => void;
  onNavigate: (view: NavView) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  accountName,
  sectionTracks,
  sectionLoading,
  sectionErrors,
  recentTracks,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds,
  activeDownloadMap,
  showProviderLabels,
  onlyAdFree,
  onPlayTrack,
  onToggleLike,
  onAddToQueue,
  onDownloadTrack,
  onPauseDownload,
  onCancelDownload,
  onRetrySection,
  onSelectMood,
  onSelectLanguage,
  onNavigate,
}) => {
  const trending = sectionTracks['trending'] || [];
  const featuredTrack = trending[0] || recentTracks[0] || null;
  const languages = ['Hindi', 'Bollywood', 'Bhojpuri', 'Punjabi', 'English', 'International'];

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-10 max-w-[1440px] mx-auto">
      {/* Greeting & Hero Stage */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[clamp(1.85rem,3vw,2.65rem)] font-semibold tracking-tight text-slate-900 dark:text-white leading-tight">
              {getGreeting()}, {accountName.split(' ')[0] || 'Listener'}
            </h1>
            <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-1">
              Music Beyond Boundaries · Audius, Internet Archive, Jamendo, Official Embeds & Local Lossless.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton variant="hero" />
            <button
              onClick={() => onNavigate('downloads')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold text-white transition-transform hover:scale-[1.02] cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: 'var(--prem-accent)' }}
            >
              <Download className="w-3.5 h-3.5" />
              Offline Library{downloadedIds && downloadedIds.size > 0 ? ` (${downloadedIds.size})` : ''}
            </button>
            <button
              onClick={() => onNavigate('bollywood')}
              className="px-4 py-2 rounded-xl text-[13px] font-medium bg-slate-900/6 dark:bg-white/8 text-slate-800 dark:text-slate-100 hover:bg-slate-900/10 dark:hover:bg-white/14 transition-colors cursor-pointer whitespace-nowrap"
            >
              YouTube Bollywood
            </button>
            <button
              onClick={() => onNavigate('radio')}
              className="px-4 py-2 rounded-xl text-[13px] font-medium bg-slate-900/6 dark:bg-white/8 text-slate-800 dark:text-slate-100 hover:bg-slate-900/10 dark:hover:bg-white/14 transition-colors cursor-pointer whitespace-nowrap"
            >
              Prem Radio
            </button>
            <button
              onClick={() => onNavigate('theatre')}
              className="px-4 py-2 rounded-xl text-[13px] font-medium bg-slate-900/6 dark:bg-white/8 text-slate-800 dark:text-slate-100 hover:bg-slate-900/10 dark:hover:bg-white/14 transition-colors cursor-pointer whitespace-nowrap"
            >
              Prem Theatre
            </button>
          </div>
        </div>

        {/* Language & Regional Discovery Strip */}
        {onSelectLanguage && (
          <div className="flex flex-wrap items-center gap-2">
            {languages.map((lang) => (
              <button
                key={lang}
                onClick={() => onSelectLanguage(lang)}
                className="px-3.5 py-1.5 rounded-xl text-[12.5px] font-medium prem-glass-subtle text-slate-700 dark:text-slate-200 hover:bg-slate-900/8 dark:hover:bg-white/12 transition-colors cursor-pointer whitespace-nowrap"
              >
                {lang}
              </button>
            ))}
          </div>
        )}

        {/* Cinematic Featured Banner */}
        <div className="relative rounded-3xl overflow-hidden min-h-[220px] sm:min-h-[250px] flex items-end border border-white/12">
          <img
            src={ASSETS.heroStage}
            alt="PREMBEATS spatial glass acoustic stage"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/25" />
          <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="max-w-xl">
              <p className="text-[12px] font-medium text-rose-300 tracking-wide mb-2">
                {featuredTrack ? 'Featured Full Stream · Audius' : 'Live Open Audio'}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight text-balance">
                {featuredTrack ? featuredTrack.title : 'Discover Uninterrupted Sound'}
              </h2>
              <p className="text-[14px] text-white/75 mt-1.5 line-clamp-2">
                {featuredTrack
                  ? `${featuredTrack.artist} · ${featuredTrack.genre} · Ad-free streaming ready with 10-band Prem EQ and real-time visuals.`
                  : 'Stream independent full-length tracks from Audius, explore Bollywood & global charts, or import your personal FLAC, MP3, and MP4 library.'}
              </p>
              <div className="flex flex-wrap items-center gap-3 mt-5">
                <button
                  onClick={() => {
                    if (featuredTrack) {
                      onPlayTrack(featuredTrack, trending.length ? trending : [featuredTrack]);
                    } else {
                      onRetrySection('trending');
                    }
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13.5px] font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: 'var(--prem-accent)' }}
                >
                  <Play className="w-4 h-4 fill-current" />
                  {featuredTrack ? 'Play Now' : 'Load Trending'}
                </button>
                <button
                  onClick={() => onNavigate('visuals')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-[13px] font-medium text-white bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Open Visualizer
                </button>
              </div>
            </div>

            {featuredTrack && (
              <div className="hidden md:flex flex-col items-end text-right text-white/80 shrink-0">
                <span className="text-[12px] text-white/60">In the queue</span>
                <span className="font-mono text-lg font-semibold tabular-nums text-white mt-0.5">
                  {trending.length} tracks
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Mood Quick Launch */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-rose-500" />
            Prem Mood
          </h2>
          <button
            onClick={() => onNavigate('mood')}
            className="text-[12.5px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-0.5 cursor-pointer"
          >
            Explore moods <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {MOODS.map((m) => (
            <button
              key={m.id}
              onClick={() => onSelectMood(m.id)}
              className="group relative h-20 rounded-2xl overflow-hidden text-left p-3.5 border border-slate-900/8 dark:border-white/10 transition-transform hover:-translate-y-0.5 cursor-pointer"
              style={{
                background: `linear-gradient(135deg, ${m.accent}28 0%, ${m.secondary}28 100%)`,
              }}
            >
              {m.cover && (
                <img
                  src={m.cover}
                  alt={m.label}
                  className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:opacity-50 transition-opacity"
                />
              )}
              <div className="relative z-10 flex flex-col justify-end h-full">
                <span className="font-display text-[14.5px] font-semibold text-slate-900 dark:text-white drop-shadow-sm">
                  {m.label}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Recently Played */}
      {recentTracks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Recently Played
              </h2>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                Pick up right where you left off
              </p>
            </div>
            <button
              onClick={() => onNavigate('library')}
              className="text-[12.5px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-0.5 cursor-pointer"
            >
              View library <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 prem-scroll">
            {recentTracks.slice(0, 12).map((t) => (
              <TrackCard
                key={`recent_${t.id}`}
                track={t}
                isActive={currentTrack?.id === t.id}
                isPlaying={isPlaying}
                isLiked={likedIds.has(t.id)}
                isDownloaded={downloadedIds?.has(t.id)}
                downloadTask={activeDownloadMap?.get(t.id)}
                showProviderLabel={showProviderLabels}
                onPlay={(tr) => onPlayTrack(tr, recentTracks)}
                onToggleLike={onToggleLike}
                onAddToQueue={onAddToQueue}
                onDownloadTrack={onDownloadTrack}
                onPauseDownload={onPauseDownload}
                onCancelDownload={onCancelDownload}
              />
            ))}
          </div>
        </section>
      )}

      {/* Curated Real-API Sections */}
      {HOME_SECTIONS.map((sec) => {
        const rawTracks = sectionTracks[sec.id] || [];
        const tracks = onlyAdFree
          ? rawTracks.filter((t) => t.adStatus === 'ad-free')
          : rawTracks;
        const loading = Boolean(sectionLoading[sec.id]);
        const err = sectionErrors[sec.id];

        return (
          <section key={sec.id} className="space-y-3">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  {sec.title}
                </h2>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                  {sec.subtitle}
                </p>
              </div>
              {err && (
                <button
                  onClick={() => onRetrySection(sec.id)}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-rose-500 hover:text-rose-400 cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </button>
              )}
            </div>

            {loading && tracks.length === 0 ? (
              <div className="flex gap-3 overflow-hidden">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="w-[184px] sm:w-[196px] shrink-0 p-2.5 rounded-2xl animate-pulse"
                  >
                    <div className="aspect-square w-full rounded-xl bg-slate-900/8 dark:bg-white/6 mb-3" />
                    <div className="h-3.5 w-3/4 rounded bg-slate-900/8 dark:bg-white/6 mb-2" />
                    <div className="h-3 w-1/2 rounded bg-slate-900/6 dark:bg-white/4" />
                  </div>
                ))}
              </div>
            ) : tracks.length > 0 ? (
              <div className="flex gap-3 overflow-x-auto pb-2 prem-scroll">
                {tracks.map((track) => (
                  <TrackCard
                    key={`${sec.id}_${track.id}`}
                    track={track}
                    isActive={currentTrack?.id === track.id}
                    isPlaying={isPlaying}
                    isLiked={likedIds.has(track.id)}
                    isDownloaded={downloadedIds?.has(track.id)}
                    downloadTask={activeDownloadMap?.get(track.id)}
                    showProviderLabel={showProviderLabels}
                    onPlay={(tr) => onPlayTrack(tr, tracks)}
                    onToggleLike={onToggleLike}
                    onAddToQueue={onAddToQueue}
                    onDownloadTrack={onDownloadTrack}
                    onPauseDownload={onPauseDownload}
                    onCancelDownload={onCancelDownload}
                  />
                ))}
              </div>
            ) : (
              <div className="prem-glass-subtle rounded-2xl px-5 py-6 flex items-center justify-between gap-4">
                <p className="text-[13px] text-slate-600 dark:text-slate-400">
                  {err || 'No tracks loaded yet for this collection.'}
                </p>
                <button
                  onClick={() => onRetrySection(sec.id)}
                  className="px-3.5 py-1.5 rounded-xl text-[12.5px] font-medium bg-slate-900/8 dark:bg-white/10 text-slate-900 dark:text-white hover:bg-slate-900/14 dark:hover:bg-white/15 cursor-pointer shrink-0"
                >
                  Load tracks
                </button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
