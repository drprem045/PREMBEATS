import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Info,
  ListMusic,
  Loader2,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AiChatMessage,
  CredentialsStatus,
  DownloadTask,
  ListeningEvent,
  OpenRouterModel,
  Track,
} from '../types';
import {
  fetchOpenRouterModels,
  generateAiPlaylist,
  sendAiChat,
} from '../services/musicApi';
import { TrackRow } from './TrackRow';

interface AiAssistantViewProps {
  selectedModel: string;
  onModelChange: (modelId: string) => void;
  credentialsStatus: CredentialsStatus | null;
  currentTrack: Track | null;
  isPlaying: boolean;
  likedTracks: Track[];
  likedIds: Set<string>;
  listeningHistory: ListeningEvent[];
  downloadedIds?: Set<string>;
  activeDownloadMap?: Map<string, DownloadTask>;
  showProviderLabels: boolean;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onDownloadTrack?: (track: Track) => void;
  onSaveGeneratedPlaylist: (name: string, description: string, tracks: Track[]) => void;
  onOpenSettings: () => void;
}

const QUICK_PROMPTS = [
  'Suggest 5 songs like my current track',
  'Best 10-band EQ curve for late-night Hindi vocals',
  'Build a chill rainy-evening listening arc',
  'Recommend live acoustic concerts to explore',
];

const MOOD_PRESETS = [
  'Late Night Drive',
  'Romantic Bollywood',
  'Deep Focus',
  'Gym Energy',
  'Heartbreak Acoustic',
  'Monsoon Lo-Fi',
  'Sunday Morning Classic',
  'Road Trip Party',
];

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({
  selectedModel,
  onModelChange,
  credentialsStatus,
  currentTrack,
  isPlaying,
  likedTracks,
  likedIds,
  listeningHistory,
  downloadedIds,
  activeDownloadMap,
  showProviderLabels,
  onPlayTrack,
  onToggleLike,
  onAddToQueue,
  onAddToPlaylist,
  onDownloadTrack,
  onSaveGeneratedPlaylist,
  onOpenSettings,
}) => {
  const [tab, setTab] = useState<'chat' | 'playlist'>('chat');
  const [models, setModels] = useState<OpenRouterModel[]>([
    { id: 'openrouter/free', name: 'OpenRouter Free Router (Auto)', isFree: true },
  ]);
  const [loadingModels, setLoadingModels] = useState(false);

  // Chat state
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [includeContext, setIncludeContext] = useState(true);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Playlist Generator state
  const [mood, setMood] = useState('Late Night Drive');
  const [genre, setGenre] = useState('');
  const [artistHint, setArtistHint] = useState('');
  const [language, setLanguage] = useState('Hindi & English');
  const [trackCount, setTrackCount] = useState(8);
  const [preferFullLength, setPreferFullLength] = useState(true);
  const [includeHistory, setIncludeHistory] = useState(true);
  const [playlistLoading, setPlaylistLoading] = useState(false);
  const [playlistError, setPlaylistError] = useState<string | null>(null);
  const [generatedPlaylist, setGeneratedPlaylist] = useState<{
    title: string;
    description: string;
    tracks: Track[];
    requestedCount: number;
    matchedCount: number;
    unmatchedSuggestions: { title: string; artist: string }[];
    model: string;
  } | null>(null);

  const isOpenRouterReady = Boolean(credentialsStatus?.openrouter);

  const loadModels = async () => {
    setLoadingModels(true);
    try {
      const res = await fetchOpenRouterModels();
      if (res.models.length > 0) setModels(res.models);
    } finally {
      setLoadingModels(false);
    }
  };

  useEffect(() => {
    void loadModels();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatLoading]);

  const { freeModels, paidModels } = useMemo(() => {
    return {
      freeModels: models.filter((m) => m.isFree),
      paidModels: models.filter((m) => !m.isFree),
    };
  }, [models]);

  const historySummary = useMemo(
    () =>
      listeningHistory
        .slice(0, 12)
        .map((h) => `${h.title} — ${h.artist}${h.genre ? ` (${h.genre})` : ''}`),
    [listeningHistory]
  );

  const likedSummary = useMemo(
    () => likedTracks.slice(0, 12).map((t) => `${t.title} — ${t.artist}`),
    [likedTracks]
  );

  const handleSendChat = async (overrideText?: string) => {
    const content = (overrideText ?? chatInput).trim();
    if (!content || chatLoading) return;
    setChatError(null);

    const userMsg: AiChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content,
      timestamp: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await sendAiChat({
        messages: nextHistory.slice(-12).map((m) => ({ role: m.role, content: m.content })),
        model: selectedModel,
        currentTrack:
          includeContext && currentTrack
            ? {
                title: currentTrack.title,
                artist: currentTrack.artist,
                genre: currentTrack.genre,
                provider: currentTrack.provider,
              }
            : null,
        likedSummary: includeContext ? likedSummary : undefined,
        historySummary: includeContext ? historySummary : undefined,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          model: res.model,
          timestamp: Date.now(),
        },
      ]);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Unable to reach OpenRouter AI Assistant.'
      );
    } finally {
      setChatLoading(false);
    }
  };

  const handleGeneratePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mood.trim() || playlistLoading) return;
    setPlaylistError(null);
    setPlaylistLoading(true);
    try {
      const result = await generateAiPlaylist({
        mood: mood.trim(),
        genre: genre.trim() || undefined,
        artist: artistHint.trim() || undefined,
        language: language.trim() || undefined,
        count: trackCount,
        preferFullLength,
        model: selectedModel,
        historySummary: includeHistory ? historySummary : undefined,
      });
      setGeneratedPlaylist(result);
    } catch (err) {
      setPlaylistError(
        err instanceof Error ? err.message : 'Could not generate AI playlist.'
      );
    } finally {
      setPlaylistLoading(false);
    }
  };

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-6 max-w-[1160px] mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-rose-500" />
            Prem AI Studio
          </h1>
          <p className="text-[13.5px] text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Powered by OpenRouter. Chat with your AI Music Assistant or generate real playlists matched exclusively against connected legal sources.
          </p>
        </div>

        {/* Model Picker */}
        <div className="flex items-center gap-2">
          <select
            value={selectedModel}
            onChange={(e) => onModelChange(e.target.value)}
            aria-label="OpenRouter AI model"
            className="h-9 max-w-[260px] px-3 rounded-xl prem-glass-subtle bg-transparent dark:bg-[#13131d] text-[12.5px] font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-rose-500/40"
          >
            {freeModels.length > 0 && (
              <optgroup label="Free Models">
                {freeModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (Free)
                  </option>
                ))}
              </optgroup>
            )}
            {paidModels.length > 0 && (
              <optgroup label="Standard Models">
                {paidModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <button
            onClick={() => void loadModels()}
            disabled={loadingModels}
            title="Refresh OpenRouter models"
            aria-label="Refresh OpenRouter models"
            className="w-9 h-9 rounded-xl prem-glass-subtle flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-rose-500 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loadingModels ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Honest API Key Status Notice */}
      {!isOpenRouterReady && (
        <div className="prem-glass-subtle rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 border border-amber-500/25">
          <span className="flex items-start gap-2.5 text-[13px] text-slate-700 dark:text-slate-200">
            <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              <strong>OpenRouter API key required.</strong> Add your key in the Secure API Key Vault inside Settings (never stored in browser localStorage). Free models like <code className="font-mono text-[12px]">openrouter/free</code> work with a free OpenRouter account.
            </span>
          </span>
          <button
            onClick={onOpenSettings}
            className="px-4 py-1.5 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'var(--prem-accent)' }}
          >
            Open Secure Vault
          </button>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-slate-900/6 dark:bg-white/[0.06] gap-1">
          <button
            onClick={() => setTab('chat')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-medium cursor-pointer transition-colors ${
              tab === 'chat'
                ? 'bg-white dark:bg-white/14 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Bot className="w-4 h-4" />
            AI Music Assistant
          </button>
          <button
            onClick={() => setTab('playlist')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-medium cursor-pointer transition-colors ${
              tab === 'playlist'
                ? 'bg-white dark:bg-white/14 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ListMusic className="w-4 h-4" />
            AI Playlist Studio
          </button>
        </div>

        {tab === 'chat' && (
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={includeContext}
                onChange={(e) => setIncludeContext(e.target.checked)}
                className="w-3.5 h-3.5 accent-rose-500"
              />
              Share current track &amp; likes context
            </label>
            {messages.length > 0 && (
              <button
                onClick={() => {
                  setMessages([]);
                  setChatError(null);
                }}
                className="inline-flex items-center gap-1.5 text-[12px] text-slate-500 hover:text-rose-500 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: AI MUSIC ASSISTANT */}
      {tab === 'chat' && (
        <div className="prem-glass rounded-3xl overflow-hidden flex flex-col min-h-[500px] max-h-[68vh]">
          <div className="flex-1 overflow-y-auto prem-scroll p-5 sm:p-6 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10 space-y-5">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
                  <Bot className="w-6 h-6" />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                    Ask anything about music, moods, or sound
                  </h2>
                  <p className="text-[13px] text-slate-500 dark:text-slate-400">
                    Get tailored song recommendations, EQ tuning advice, discovery paths across Bollywood &amp; global genres, or story-driven listening arcs.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 max-w-xl">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => void handleSendChat(prompt)}
                      className="px-3.5 py-2 rounded-xl text-[12.5px] bg-slate-900/5 dark:bg-white/[0.06] hover:bg-rose-500/15 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'text-white'
                          : 'bg-slate-900/[0.05] dark:bg-white/[0.07] text-slate-900 dark:text-slate-100'
                      }`}
                      style={
                        m.role === 'user' ? { backgroundColor: 'var(--prem-accent)' } : undefined
                      }
                    >
                      {m.content}
                      {m.role === 'assistant' && m.model && (
                        <p className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-2">
                          {m.model}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl px-4 py-3 bg-slate-900/[0.05] dark:bg-white/[0.07] inline-flex items-center gap-2 text-[13px] text-slate-500 dark:text-slate-400">
                      <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                      Thinking with {selectedModel}...
                    </div>
                  </div>
                )}
              </>
            )}
            <div ref={chatEndRef} />
          </div>

          {chatError && (
            <div className="mx-5 mb-2 rounded-xl bg-rose-500/12 border border-rose-500/25 px-3.5 py-2 flex items-center gap-2 text-[12.5px] text-rose-600 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{chatError}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendChat();
            }}
            className="p-4 border-t border-slate-900/8 dark:border-white/8 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask for song ideas, EQ advice, mood journeys..."
              className="flex-1 h-11 px-4 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13.5px] focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
            <button
              type="submit"
              disabled={chatLoading || !chatInput.trim()}
              aria-label="Send message"
              className="h-11 px-5 rounded-xl text-[13.5px] font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--prem-accent)' }}
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: AI PLAYLIST STUDIO */}
      {tab === 'playlist' && (
        <div className="space-y-6">
          <form onSubmit={handleGeneratePlaylist} className="prem-glass rounded-3xl p-6 space-y-5">
            <div className="space-y-2">
              <p className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300">
                Quick Mood Presets
              </p>
              <div className="flex flex-wrap gap-2">
                {MOOD_PRESETS.map((preset) => (
                  <button
                    type="button"
                    key={preset}
                    onClick={() => setMood(preset)}
                    className={`px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer transition-colors ${
                      mood === preset
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'bg-slate-900/5 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/12'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="space-y-1.5">
                <span className="text-[12px] text-slate-500">Mood / Vibe</span>
                <input
                  type="text"
                  value={mood}
                  onChange={(e) => setMood(e.target.value)}
                  placeholder="e.g., Rainy night acoustic"
                  required
                  className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[12px] text-slate-500">Genre (optional)</span>
                <input
                  type="text"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  placeholder="e.g., Lo-Fi, Bollywood, Synth"
                  className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[12px] text-slate-500">Artist / Reference (optional)</span>
                <input
                  type="text"
                  value={artistHint}
                  onChange={(e) => setArtistHint(e.target.value)}
                  placeholder="e.g., Arijit Singh, AR Rahman"
                  className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[12px] text-slate-500">Language</span>
                <input
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  placeholder="e.g., Hindi, Punjabi, English"
                  className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-900/8 dark:border-white/8">
              <div className="flex flex-wrap items-center gap-4 text-[12.5px] text-slate-600 dark:text-slate-300">
                <label className="inline-flex items-center gap-2">
                  <span>Tracks:</span>
                  <input
                    type="number"
                    min={3}
                    max={12}
                    value={trackCount}
                    onChange={(e) =>
                      setTrackCount(Math.max(3, Math.min(12, Number(e.target.value) || 8)))
                    }
                    className="w-16 h-8 px-2 rounded-lg bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 font-mono tabular-nums text-center"
                  />
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferFullLength}
                    onChange={(e) => setPreferFullLength(e.target.checked)}
                    className="w-3.5 h-3.5 accent-rose-500"
                  />
                  Prefer full-length ad-free streams
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeHistory}
                    onChange={(e) => setIncludeHistory(e.target.checked)}
                    className="w-3.5 h-3.5 accent-rose-500"
                  />
                  Use my listening history ({listeningHistory.length})
                </label>
              </div>

              <button
                type="submit"
                disabled={playlistLoading}
                className="h-10 px-6 rounded-xl text-[13.5px] font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--prem-accent)' }}
              >
                {playlistLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Curating &amp; Matching Real Tracks...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Generate Real Playlist
                  </>
                )}
              </button>
            </div>

            {playlistError && (
              <div className="rounded-xl bg-rose-500/12 border border-rose-500/25 px-3.5 py-2.5 flex items-center gap-2 text-[12.5px] text-rose-600 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{playlistError}</span>
              </div>
            )}
          </form>

          {generatedPlaylist && (
            <section className="prem-glass rounded-3xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
                    {generatedPlaylist.title}
                  </h2>
                  {generatedPlaylist.description && (
                    <p className="text-[13.5px] text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
                      {generatedPlaylist.description}
                    </p>
                  )}
                  <p className="text-[12px] text-emerald-600 dark:text-emerald-400 mt-1.5 font-mono">
                    Matched {generatedPlaylist.matchedCount} of {generatedPlaylist.requestedCount} suggestions against real connected providers · Model: {generatedPlaylist.model}
                  </p>
                </div>

                {generatedPlaylist.tracks.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        onPlayTrack(generatedPlaylist.tracks[0], generatedPlaylist.tracks)
                      }
                      className="h-9 px-4 rounded-xl text-[13px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      style={{ backgroundColor: 'var(--prem-accent)' }}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Play All
                    </button>
                    <button
                      onClick={() =>
                        onSaveGeneratedPlaylist(
                          generatedPlaylist.title,
                          generatedPlaylist.description || 'AI curated from real connected sources',
                          generatedPlaylist.tracks
                        )
                      }
                      className="h-9 px-4 rounded-xl text-[13px] font-medium bg-slate-900/8 dark:bg-white/10 hover:bg-slate-900/14 dark:hover:bg-white/16 cursor-pointer"
                    >
                      Save as Playlist
                    </button>
                  </div>
                )}
              </div>

              {generatedPlaylist.tracks.length > 0 ? (
                <div className="divide-y divide-slate-900/5 dark:divide-white/[0.05]">
                  {generatedPlaylist.tracks.map((t, idx) => (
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
                      onPlay={(tr) => onPlayTrack(tr, generatedPlaylist.tracks)}
                      onToggleLike={onToggleLike}
                      onAddToQueue={onAddToQueue}
                      onAddToPlaylist={onAddToPlaylist}
                      onDownloadTrack={onDownloadTrack}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-slate-500 dark:text-slate-400">
                  No matching playable tracks were returned by the connected providers for this prompt. Try broadening the mood, genre, or enabling Spotify/Jamendo in Settings.
                </p>
              )}

              {generatedPlaylist.unmatchedSuggestions.length > 0 && (
                <div className="pt-3 border-t border-slate-900/8 dark:border-white/8 text-[12px] text-slate-500 dark:text-slate-400">
                  Skipped {generatedPlaylist.unmatchedSuggestions.length} unmatched suggestion(s) (never fabricated):{' '}
                  {generatedPlaylist.unmatchedSuggestions
                    .map((u) => `"${u.title}" by ${u.artist}`)
                    .join(', ')}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
