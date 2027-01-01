import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ExternalLink,
  Headphones,
  Info,
  Loader2,
  Mic2,
  Play,
  Radio,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  EQ_LABELS,
  EQ_PRESETS,
  MOODS,
  PREM_RADIO_MOOD_STATIONS,
  RADIO_STATIONS,
} from '../constants';
import {
  AudioPalette,
  ListeningEvent,
  LyricLine,
  LyricsCandidate,
  MoodId,
  Track,
  VisualizerStyle,
} from '../types';
import { searchLyricsCandidates } from '../services/musicApi';
import { formatTime } from '../utils/format';
import { Artwork } from './Artwork';
import { TrackRow } from './TrackRow';
import { VisualizerCanvas } from './VisualizerCanvas';

/* ---- PREM RADIO ---- */
export const RadioView: React.FC<{
  activeStationId: string | null;
  loadingStationId: string | null;
  onStartStation: (stationId: string) => void;
  onStartMoodRadio?: (stationId: string) => void;
}> = ({ activeStationId, loadingStationId, onStartStation, onStartMoodRadio }) => (
  <div className="px-5 sm:px-8 pt-6 pb-12 space-y-8 max-w-[1320px] mx-auto">
    <div className="space-y-3">
      <div>
        <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
          Prem Radio
        </h1>
        <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-1">
          Mood-based video discovery playlists and open-stream radio stations.
        </p>
      </div>

      {/* Explicit transparency disclosure */}
      <div className="rounded-2xl bg-sky-500/10 border border-sky-500/25 px-4 py-3 flex items-start gap-2.5 text-[12.5px] text-sky-800 dark:text-sky-200">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-500" />
        <p>
          Mood channels below are <strong>search-based playlists of discoverable YouTube videos</strong> played through the official YouTube IFrame Player (with original ads and controls preserved) — <strong>not guaranteed licensed radio stations</strong>. Availability and embed permissions depend on each video owner.
        </p>
      </div>
    </div>

    {/* 8 Mood-Based Discovery Stations */}
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          Mood Discovery Channels
        </h2>
        <span className="text-[12px] text-slate-500 dark:text-slate-400">
          8 YouTube search-based playlists
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {PREM_RADIO_MOOD_STATIONS.map((station) => {
          const isActive = activeStationId === station.id;
          const isLoading = loadingStationId === station.id;
          return (
            <div
              key={station.id}
              className="relative overflow-hidden rounded-3xl p-5 flex flex-col justify-between min-h-[180px] border border-slate-900/10 dark:border-white/10"
              style={{
                background: `linear-gradient(135deg, ${station.accent}38 0%, ${station.secondary}32 100%)`,
              }}
            >
              <div className="space-y-1.5 relative z-10">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono text-slate-700 dark:text-white/75">
                    DISCOVERABLE PLAYLIST
                  </span>
                  <Radio
                    className={`w-4 h-4 ${
                      isActive ? 'text-rose-500' : 'text-slate-500 dark:text-white/60'
                    }`}
                  />
                </div>
                <h3 className="font-display text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
                  {station.name}
                </h3>
                <p className="text-[12.5px] text-slate-700 dark:text-white/75 leading-snug">
                  {station.tagline}
                </p>
              </div>

              <div className="pt-4 relative z-10">
                <button
                  onClick={() => onStartMoodRadio?.(station.id)}
                  disabled={isLoading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[12.5px] font-semibold text-white cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: station.accent }}
                >
                  {isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  {isActive ? 'Playing Playlist' : 'Start Channel'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>

    {/* Existing Open-Stream Audio Stations */}
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          Open-Stream Audio Stations
        </h2>
        <span className="text-[12px] text-slate-500 dark:text-slate-400">
          Audius full streams &amp; catalog previews
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {RADIO_STATIONS.map((station) => {
          const isActive = activeStationId === station.id;
          const isLoading = loadingStationId === station.id;
          return (
            <div
              key={station.id}
              className="relative overflow-hidden rounded-3xl p-6 flex flex-col justify-between min-h-[190px] border border-slate-900/10 dark:border-white/10"
              style={{
                background: `linear-gradient(135deg, ${station.accent}35 0%, ${station.secondary}30 100%)`,
              }}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-slate-700 dark:text-white/75">
                    {station.genre} ·{' '}
                    {station.source === 'itunes' ? 'Catalog Previews' : 'Full Stream · Ad-Free'}
                  </span>
                  <Radio
                    className={`w-4 h-4 ${
                      isActive ? 'text-rose-500' : 'text-slate-500 dark:text-white/50'
                    }`}
                  />
                </div>
                <h3 className="font-display text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
                  {station.name}
                </h3>
                <p className="text-[13px] text-slate-700 dark:text-white/70">{station.tagline}</p>
              </div>

              <div className="pt-5">
                <button
                  onClick={() => onStartStation(station.id)}
                  disabled={isLoading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-semibold text-white cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: station.accent }}
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                  {isActive ? 'Playing Station' : 'Tune In'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  </div>
);

/* ---- PREM MOOD ---- */
export const MoodView: React.FC<{
  selectedMood: MoodId;
  moodTracks: Track[];
  loading: boolean;
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  downloadedIds?: Set<string>;
  activeDownloadMap?: Map<string, import('../types').DownloadTask>;
  showProviderLabels: boolean;
  onSelectMood: (mood: MoodId) => void;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onDownloadTrack?: (track: Track) => void;
  onPauseDownload?: (id: string) => void;
  onCancelDownload?: (id: string) => void;
}> = ({
  selectedMood,
  moodTracks,
  loading,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds,
  activeDownloadMap,
  showProviderLabels,
  onSelectMood,
  onPlayTrack,
  onToggleLike,
  onAddToQueue,
  onDownloadTrack,
  onPauseDownload,
  onCancelDownload,
}) => {
  const activeMood = MOODS.find((m) => m.id === selectedMood) || MOODS[0];

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-7 max-w-[1320px] mx-auto">
      <div>
        <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
          <Sparkles className="w-6 h-6 text-rose-500" />
          Prem Mood
        </h1>
        <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-1">
          Pick your vibe and PREMBEATS builds a real playable session matched to your mood.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {MOODS.map((m) => {
          const active = m.id === selectedMood;
          return (
            <button
              key={m.id}
              onClick={() => onSelectMood(m.id)}
              className={`rounded-2xl p-4 text-left transition-all cursor-pointer border ${
                active
                  ? 'border-rose-500/70 scale-[1.02] shadow-lg'
                  : 'border-slate-900/10 dark:border-white/10 opacity-85 hover:opacity-100'
              }`}
              style={{
                background: `linear-gradient(135deg, ${m.accent}${active ? '45' : '22'} 0%, ${m.secondary}${active ? '40' : '1d'} 100%)`,
              }}
            >
              <p className="font-display text-[15px] font-semibold text-slate-900 dark:text-white">
                {m.label}
              </p>
              <p className="text-[11px] text-slate-700 dark:text-white/70 mt-1 line-clamp-2">
                {m.description}
              </p>
            </button>
          );
        })}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              {activeMood.label} Session
            </h2>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
              {activeMood.description}
            </p>
          </div>
          {moodTracks.length > 0 && (
            <button
              onClick={() => onPlayTrack(moodTracks[0], moodTracks)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-semibold text-white cursor-pointer"
              style={{ backgroundColor: activeMood.accent }}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Play Mood
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-14 rounded-xl bg-slate-900/5 dark:bg-white/[0.04] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="divide-y divide-slate-900/5 dark:divide-white/[0.05]">
            {moodTracks.map((t, idx) => (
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
                onPlay={(tr) => onPlayTrack(tr, moodTracks)}
                onToggleLike={onToggleLike}
                onAddToQueue={onAddToQueue}
                onDownloadTrack={onDownloadTrack}
                onPauseDownload={onPauseDownload}
                onCancelDownload={onCancelDownload}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---- PREM EQ ---- */
export const EqView: React.FC<{
  presetId: string;
  gains: number[];
  webAudioActive: boolean;
  onSelectPreset: (id: string, gains: number[]) => void;
  onChangeBand: (index: number, value: number) => void;
}> = ({ presetId, gains, webAudioActive, onSelectPreset, onChangeBand }) => (
  <div className="px-5 sm:px-8 pt-6 pb-12 space-y-7 max-w-[1100px] mx-auto">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
          Prem EQ
        </h1>
        <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-1">
          Real 10-band Web Audio API equalizer. Applies live to Audius full streams and imported local audio files.
        </p>
      </div>
      <button
        onClick={() => onSelectPreset('flat', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0])}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-medium bg-slate-900/6 dark:bg-white/8 hover:bg-slate-900/12 dark:hover:bg-white/14 cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Reset Flat
      </button>
    </div>

    <div className="flex flex-wrap gap-2">
      {EQ_PRESETS.map((p) => (
        <button
          key={p.id}
          onClick={() => onSelectPreset(p.id, p.gains)}
          className={`px-4 py-2 rounded-xl text-[13px] font-medium cursor-pointer transition-colors ${
            presetId === p.id
              ? 'text-white shadow-md'
              : 'bg-slate-900/6 dark:bg-white/8 text-slate-700 dark:text-slate-300 hover:bg-slate-900/12 dark:hover:bg-white/14'
          }`}
          style={presetId === p.id ? { backgroundColor: 'var(--prem-accent)' } : undefined}
        >
          {p.name}
        </button>
      ))}
      {presetId === 'custom' && (
        <span className="px-4 py-2 rounded-xl text-[13px] font-medium bg-violet-500/18 text-violet-600 dark:text-violet-300">
          Custom
        </span>
      )}
    </div>

    <div className="prem-glass rounded-3xl p-6 sm:p-8 space-y-6">
      <div className="grid grid-cols-5 sm:grid-cols-10 gap-3 items-end">
        {EQ_LABELS.map((label, idx) => {
          const val = gains[idx] ?? 0;
          return (
            <div key={label} className="flex flex-col items-center gap-3">
              <span className="text-[11.5px] font-mono tabular-nums text-slate-700 dark:text-slate-200">
                {val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1)}
              </span>
              <div className="h-44 flex items-center justify-center">
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={val}
                  onChange={(e) => onChangeBand(idx, Number(e.target.value))}
                  aria-label={`${label} Hz gain`}
                  className="w-36 -rotate-90 accent-rose-500 cursor-pointer"
                />
              </div>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {label} Hz
              </span>
            </div>
          );
        })}
      </div>

      <p className="text-[12.5px] text-slate-500 dark:text-slate-400 border-t border-slate-900/8 dark:border-white/8 pt-4">
        {webAudioActive
          ? 'Audio graph active: 10 biquad filters are shaping your live playback right now.'
          : 'Start playing an Audius stream or local audio file to activate real-time EQ filtering.'}
      </p>
    </div>
  </div>
);

/* ---- PREM VISUALS ---- */
export const VisualsView: React.FC<{
  track: Track | null;
  isPlaying: boolean;
  palette: AudioPalette;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
}> = ({ track, isPlaying, palette, analyserRef }) => {
  const [styleMode, setStyleMode] = useState<VisualizerStyle>('bars');

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-6 max-w-[1360px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Prem Visuals
          </h1>
          <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-1">
            {track
              ? `Reacting to ${track.title} · ${track.artist}`
              : 'Real-time reactive audio visualizer tuned for smooth GPU-light performance.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-900/[0.06] dark:bg-white/[0.07]">
          {(['bars', 'wave', 'radial', 'aurora'] as VisualizerStyle[]).map((m) => (
            <button
              key={m}
              onClick={() => setStyleMode(m)}
              className={`px-3.5 py-1.5 rounded-xl text-[12.5px] font-medium capitalize cursor-pointer ${
                styleMode === m
                  ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="prem-glass rounded-3xl p-6 sm:p-10 relative overflow-hidden min-h-[440px] flex flex-col justify-center">
        <VisualizerCanvas
          analyserRef={analyserRef}
          isPlaying={isPlaying}
          styleMode={styleMode}
          accentColor={palette.primary}
          secondaryColor={palette.secondary}
          tertiaryColor={palette.tertiary}
          className="w-full h-[380px]"
        />
        {track && (
          <div className="flex items-center gap-3.5 pt-4 border-t border-slate-900/8 dark:border-white/8 mt-4">
            <Artwork
              src={track.artwork}
              alt={track.title}
              className="w-12 h-12"
              roundedClass="rounded-xl"
              seed={track.id}
            />
            <div>
              <p className="font-display font-semibold text-slate-900 dark:text-white">
                {track.title}
              </p>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400">{track.artist}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ---- PREM LYRICS ---- */
export const LyricsView: React.FC<{
  track: Track | null;
  syncedLyrics: LyricLine[];
  plainLyrics: string | null;
  lyricsSource?: string;
  loading: boolean;
  currentTime: number;
  onSeek: (time: number) => void;
  onSelectCandidate?: (candidate: LyricsCandidate) => void;
}> = ({
  track,
  syncedLyrics,
  plainLyrics,
  lyricsSource,
  loading,
  currentTime,
  onSeek,
  onSelectCandidate,
}) => {
  const [manualQuery, setManualQuery] = useState('');
  const [searchingManual, setSearchingManual] = useState(false);
  const [candidates, setCandidates] = useState<LyricsCandidate[]>([]);
  const [manualSearched, setManualSearched] = useState(false);

  useEffect(() => {
    setCandidates([]);
    setManualSearched(false);
    setManualQuery(track ? `${track.title} ${track.artist !== 'Local Audio File' ? track.artist : ''}`.trim() : '');
  }, [track?.id]);

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQuery.trim()) return;
    setSearchingManual(true);
    setManualSearched(true);
    try {
      const results = await searchLyricsCandidates(manualQuery.trim());
      setCandidates(results);
    } finally {
      setSearchingManual(false);
    }
  };

  let activeIdx = -1;
  for (let i = 0; i < syncedLyrics.length; i++) {
    if (currentTime >= syncedLyrics[i].time) activeIdx = i;
    else break;
  }

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-6 max-w-[920px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {track ? (
            <>
              <Artwork
                src={track.artwork}
                alt={track.title}
                className="w-16 h-16 shrink-0"
                roundedClass="rounded-2xl"
                seed={track.id}
              />
              <div className="min-w-0">
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white truncate">
                  {track.title}
                </h1>
                <p className="text-[14px] text-slate-600 dark:text-slate-400 truncate">
                  {track.artist} · Prem Lyrics{' '}
                  {syncedLyrics.length > 0
                    ? `(Synchronized · ${lyricsSource || 'LRCLIB'})`
                    : plainLyrics
                    ? `(${lyricsSource || 'LRCLIB'})`
                    : ''}
                </p>
              </div>
            </>
          ) : (
            <div>
              <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white">
                Prem Lyrics
              </h1>
              <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-1">
                Play any audio track or YouTube video for synchronized lyrics — or search LRCLIB manually below.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Manual LRCLIB Search Picker */}
      <form onSubmit={handleManualSearch} className="prem-glass-subtle rounded-2xl p-3 flex gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={manualQuery}
            onChange={(e) => setManualQuery(e.target.value)}
            placeholder="Search LRCLIB manually (song title, singer, or movie)..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px] focus:outline-none focus:ring-2 focus:ring-rose-500/40"
          />
        </div>
        <button
          type="submit"
          disabled={searchingManual}
          className="h-9 px-4 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
          style={{ backgroundColor: 'var(--prem-accent)' }}
        >
          {searchingManual ? 'Searching...' : 'Find Lyrics'}
        </button>
      </form>

      {candidates.length > 0 && (
        <div className="prem-glass-subtle rounded-2xl p-4 space-y-2">
          <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
            Select a match from LRCLIB ({candidates.length})
          </p>
          <div className="max-h-56 overflow-y-auto prem-scroll space-y-1.5">
            {candidates.map((cand) => (
              <button
                key={cand.id}
                onClick={() => {
                  onSelectCandidate?.(cand);
                  setCandidates([]);
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.05] hover:bg-rose-500/15 transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-slate-900 dark:text-white truncate">
                    {cand.trackName} — {cand.artistName}
                  </p>
                  {cand.albumName && (
                    <p className="text-[11.5px] text-slate-500 truncate">{cand.albumName}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums">
                  {cand.duration ? (
                    <span className="text-slate-500">{formatTime(cand.duration)}</span>
                  ) : null}
                  <span
                    className={`px-2 py-0.5 rounded-md ${
                      cand.syncedLyrics
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cand.syncedLyrics ? 'Synced' : 'Plain'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {manualSearched && !searchingManual && candidates.length === 0 && (
        <p className="text-[12.5px] text-slate-500 px-1">
          No LRCLIB matches found for that search. Try removing words like &ldquo;Official Video&rdquo; or &ldquo;Full Song&rdquo;.
        </p>
      )}

      <div className="prem-glass rounded-3xl p-6 sm:p-10 min-h-[380px]">
        {loading ? (
          <div className="flex items-center justify-center h-64 gap-2 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Searching synchronized lyrics...</span>
          </div>
        ) : syncedLyrics.length > 0 ? (
          <div className="space-y-4">
            {syncedLyrics.map((line, i) => (
              <button
                key={`${line.time}_${i}`}
                onClick={() => onSeek(line.time)}
                className={`block w-full text-left font-display text-xl sm:text-2xl leading-snug transition-all duration-200 cursor-pointer ${
                  i === activeIdx
                    ? 'text-rose-500 dark:text-white font-semibold'
                    : 'text-slate-500 dark:text-white/40 hover:text-slate-900 dark:hover:text-white/80'
                }`}
              >
                <span className="text-[11px] font-mono tabular-nums opacity-45 mr-3">
                  {formatTime(line.time)}
                </span>
                {line.text}
              </button>
            ))}
          </div>
        ) : plainLyrics ? (
          <p className="whitespace-pre-line font-display text-lg leading-relaxed text-slate-800 dark:text-slate-200">
            {plainLyrics}
          </p>
        ) : (
          <div className="text-center py-20 space-y-2 text-slate-500 dark:text-slate-400">
            <Mic2 className="w-8 h-8 mx-auto opacity-60" />
            <p className="font-display text-lg text-slate-800 dark:text-white">
              {track ? 'Lyrics unavailable for this release' : 'No song currently playing'}
            </p>
            <p className="text-[13px]">
              Independent uploads and instrumentals may not have published LRCLIB lyrics. Use the search bar above to pick a match manually.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

/* ---- PREM RECAP ---- */
export const RecapView: React.FC<{
  history: ListeningEvent[];
  likedCount: number;
  playlistCount: number;
  onClearHistory: () => void;
}> = ({ history, likedCount, playlistCount, onClearHistory }) => {
  const stats = useMemo(() => {
    const totalSeconds = history.reduce((sum, e) => sum + e.seconds, 0);
    const artistMap = new Map<string, number>();
    const trackMap = new Map<string, { title: string; artist: string; artwork: string; seconds: number }>();
    const genreMap = new Map<string, number>();

    for (const e of history) {
      artistMap.set(e.artist, (artistMap.get(e.artist) || 0) + e.seconds);
      genreMap.set(e.genre || 'Music', (genreMap.get(e.genre || 'Music') || 0) + e.seconds);
      const existing = trackMap.get(e.trackId);
      if (existing) existing.seconds += e.seconds;
      else
        trackMap.set(e.trackId, {
          title: e.title,
          artist: e.artist,
          artwork: e.artwork,
          seconds: e.seconds,
        });
    }

    const topArtists = [...artistMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const topTracks = [...trackMap.values()].sort((a, b) => b.seconds - a.seconds).slice(0, 6);
    const topGenres = [...genreMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

    return { totalSeconds, topArtists, topTracks, topGenres };
  }, [history]);

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-7 max-w-[1280px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 text-rose-500" />
            Prem Recap
          </h1>
          <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-1">
            Real listening history recorded privately on this device.
          </p>
        </div>
        {history.length > 0 && (
          <button
            onClick={onClearHistory}
            className="px-3.5 py-2 rounded-xl text-[12.5px] text-slate-600 dark:text-slate-300 bg-slate-900/6 dark:bg-white/8 hover:text-rose-500 cursor-pointer"
          >
            Clear history
          </button>
        )}
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Listening Time',
            value: `${Math.floor(stats.totalSeconds / 60)}m ${stats.totalSeconds % 60}s`,
          },
          { label: 'Unique Songs Played', value: String(history.length) },
          { label: 'Liked Songs', value: String(likedCount) },
          { label: 'Playlists Created', value: String(playlistCount) },
        ].map((item) => (
          <div key={item.label} className="prem-glass-subtle rounded-2xl p-5">
            <p className="text-[12px] text-slate-500 dark:text-slate-400">{item.label}</p>
            <p className="font-display text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {stats.topTracks.length === 0 ? (
        <div className="prem-glass-subtle rounded-3xl p-10 text-center space-y-2">
          <p className="font-display text-lg font-medium text-slate-900 dark:text-white">
            Start listening to build your Prem Recap
          </p>
          <p className="text-[13px] text-slate-500 dark:text-slate-400">
            Your top artists, favourite songs, and listening duration update live as you play music.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="prem-glass rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Favourite Songs
            </h2>
            <div className="space-y-2.5">
              {stats.topTracks.map((t, idx) => (
                <div key={`${t.title}_${idx}`} className="flex items-center gap-3">
                  <span className="w-5 text-xs font-mono tabular-nums text-slate-500">
                    {idx + 1}
                  </span>
                  <Artwork
                    src={t.artwork}
                    alt={t.title}
                    className="w-10 h-10"
                    roundedClass="rounded-lg"
                    seed={t.title}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-medium text-slate-900 dark:text-white truncate">
                      {t.title}
                    </p>
                    <p className="text-[12px] text-slate-500 truncate">{t.artist}</p>
                  </div>
                  <span className="text-[12px] font-mono tabular-nums text-slate-500">
                    {formatTime(t.seconds)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="prem-glass rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Top Artists
            </h2>
            <div className="space-y-3">
              {stats.topArtists.map(([artist, secs]) => {
                const pct = stats.totalSeconds > 0 ? Math.max(8, (secs / stats.totalSeconds) * 100) : 0;
                return (
                  <div key={artist} className="space-y-1">
                    <div className="flex justify-between text-[13px]">
                      <span className="text-slate-900 dark:text-white font-medium truncate">
                        {artist}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {formatTime(secs)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-900/8 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: 'var(--prem-accent)' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---- PREM CONNECT ---- */
export const ConnectView: React.FC<{
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
}> = ({ selectedDeviceId, onSelectDevice }) => {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const loadDevices = async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) {
        setMsg('Audio output enumeration is not supported in this browser.');
        return;
      }
      const list = await navigator.mediaDevices.enumerateDevices();
      const outputs = list.filter((d) => d.kind === 'audiooutput');
      setDevices(outputs);
      if (outputs.length === 0) {
        setMsg('No alternate audio output devices were reported. System default is active.');
      } else {
        setMsg(null);
      }
    } catch {
      setMsg('Unable to query audio outputs. Your system default speaker or headphones will be used.');
    }
  };

  useEffect(() => {
    loadDevices();
  }, []);

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-6 max-w-[960px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Headphones className="w-6 h-6 text-rose-500" />
            Prem Connect
          </h1>
          <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-1">
            Route PREMBEATS audio to authorized speakers, Bluetooth headphones, or DAC outputs.
          </p>
        </div>
        <button
          onClick={loadDevices}
          className="px-4 py-2 rounded-xl text-[13px] font-medium bg-slate-900/6 dark:bg-white/8 hover:bg-slate-900/12 dark:hover:bg-white/14 cursor-pointer"
        >
          Refresh Outputs
        </button>
      </div>

      <div className="prem-glass rounded-3xl p-6 space-y-3">
        <button
          onClick={() => onSelectDevice('default')}
          className={`w-full flex items-center justify-between gap-4 p-4 rounded-2xl border text-left cursor-pointer ${
            selectedDeviceId === 'default'
              ? 'border-rose-500/50 bg-rose-500/10'
              : 'border-slate-900/8 dark:border-white/8 hover:bg-slate-900/5 dark:hover:bg-white/[0.04]'
          }`}
        >
          <div className="flex items-center gap-3">
            <Volume2 className="w-5 h-5 text-rose-500" />
            <div>
              <p className="text-[14px] font-semibold text-slate-900 dark:text-white">
                System Default Output
              </p>
              <p className="text-[12px] text-slate-500 dark:text-slate-400">
                Follows Windows 10/11 Sound output selection
              </p>
            </div>
          </div>
          {selectedDeviceId === 'default' && (
            <span className="text-[12px] font-medium text-rose-500">Active</span>
          )}
        </button>

        {devices
          .filter((d) => d.deviceId !== 'default')
          .map((d, i) => {
            const active = selectedDeviceId === d.deviceId;
            return (
              <button
                key={d.deviceId || i}
                onClick={() => onSelectDevice(d.deviceId)}
                className={`w-full flex items-center justify-between gap-4 p-4 rounded-2xl border text-left cursor-pointer ${
                  active
                    ? 'border-rose-500/50 bg-rose-500/10'
                    : 'border-slate-900/8 dark:border-white/8 hover:bg-slate-900/5 dark:hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Headphones className="w-5 h-5 text-slate-500" />
                  <p className="text-[14px] font-medium text-slate-900 dark:text-white">
                    {d.label || `Audio Output ${i + 1}`}
                  </p>
                </div>
                {active && <span className="text-[12px] font-medium text-rose-500">Active</span>}
              </button>
            );
          })}

        {msg && <p className="text-[12.5px] text-slate-500 dark:text-slate-400 pt-2">{msg}</p>}
      </div>

      {/* Optional Spotify Connect / Official Launcher (Free Account Friendly) */}
      <section className="prem-glass-subtle rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-lg">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Spotify Connect (Optional)
          </h2>
          <p className="text-[13px] text-slate-600 dark:text-slate-400">
            No Spotify Developer API Client ID needed for Free accounts. Open the official Spotify desktop app or website anytime, or paste any Spotify URL in Search for official embeds.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="https://open.spotify.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold bg-[#1DB954] text-black hover:brightness-105 transition whitespace-nowrap"
          >
            <ExternalLink className="w-4 h-4" />
            Open Spotify
          </a>
          <a
            href="spotify:"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-medium bg-slate-900/7 dark:bg-white/10 text-slate-900 dark:text-white hover:bg-slate-900/12 dark:hover:bg-white/16 transition whitespace-nowrap"
          >
            Open Desktop App
          </a>
        </div>
      </section>
    </div>
  );
};
