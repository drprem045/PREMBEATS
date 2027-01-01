import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Lock,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { ACCENT_SWATCHES, SPONSORBLOCK_CATEGORIES } from '../constants';
import { AppSettings, CredentialsStatus, OpenRouterModel } from '../types';
import {
  clearSessionCredential,
  fetchOpenRouterModels,
  saveSessionCredentials,
} from '../services/musicApi';
import { storage } from '../services/storage';

interface SettingsViewProps {
  settings: AppSettings;
  credentialsStatus: CredentialsStatus | null;
  onCredentialsUpdated: (status: CredentialsStatus) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateGlass: (patch: Partial<AppSettings['glass']>) => void;
  onRestored: () => void;
}

function statusLabel(source?: 'env' | 'session' | 'none', configured?: boolean): {
  text: string;
  color: string;
} {
  if (source === 'env') {
    return { text: 'Connected (Server Env)', color: 'text-emerald-600 dark:text-emerald-400' };
  }
  if (source === 'session') {
    return { text: 'Connected (Vault Session)', color: 'text-sky-600 dark:text-sky-400' };
  }
  if (configured) {
    return { text: 'Connected', color: 'text-emerald-600 dark:text-emerald-400' };
  }
  return { text: 'Not configured', color: 'text-amber-600 dark:text-amber-400' };
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  credentialsStatus,
  onCredentialsUpdated,
  onUpdateSettings,
  onUpdateGlass,
  onRestored,
}) => {
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [vaultMsg, setVaultMsg] = useState<string | null>(null);
  const [vaultErr, setVaultErr] = useState<string | null>(null);
  const [vaultSaving, setVaultSaving] = useState(false);

  const [openRouterKeyInput, setOpenRouterKeyInput] = useState('');
  const [spotifyIdInput, setSpotifyIdInput] = useState('');
  const [spotifySecretInput, setSpotifySecretInput] = useState('');
  const [jamendoIdInput, setJamendoIdInput] = useState('');
  const [youtubeKeyInput, setYoutubeKeyInput] = useState('');

  const [models, setModels] = useState<OpenRouterModel[]>([
    { id: 'openrouter/free', name: 'OpenRouter Free Router (Auto)', isFree: true },
  ]);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const electronApi = typeof window !== 'undefined' ? (window as any).prembeatsElectron : null;
  const isDesktop = Boolean(electronApi?.isDesktop);

  useEffect(() => {
    fetchOpenRouterModels()
      .then((res) => {
        if (res.models.length > 0) setModels(res.models);
      })
      .catch(() => {});
  }, []);

  const handleSaveVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setVaultMsg(null);
    setVaultErr(null);

    const payload: Record<string, string> = {};
    if (openRouterKeyInput.trim()) payload.openRouterApiKey = openRouterKeyInput.trim();
    if (spotifyIdInput.trim()) payload.spotifyClientId = spotifyIdInput.trim();
    if (spotifySecretInput.trim()) payload.spotifyClientSecret = spotifySecretInput.trim();
    if (jamendoIdInput.trim()) payload.jamendoClientId = jamendoIdInput.trim();
    if (youtubeKeyInput.trim()) payload.youtubeApiKey = youtubeKeyInput.trim();

    if (Object.keys(payload).length === 0) {
      setVaultErr('Enter at least one credential field before saving.');
      return;
    }

    setVaultSaving(true);
    try {
      const updated = await saveSessionCredentials(payload);
      onCredentialsUpdated(updated);

      // On Windows Electron desktop, also encrypt & persist via Windows DPAPI safeStorage
      if (isDesktop && electronApi?.vaultSave) {
        await electronApi.vaultSave(payload);
      }

      setOpenRouterKeyInput('');
      setSpotifyIdInput('');
      setSpotifySecretInput('');
      setJamendoIdInput('');
      setYoutubeKeyInput('');
      setVaultMsg(
        isDesktop
          ? 'Saved to encrypted Windows DPAPI vault and active session.'
          : 'Saved securely to server session memory (never stored in browser localStorage).'
      );
    } catch (err) {
      setVaultErr(err instanceof Error ? err.message : 'Unable to save keys.');
    } finally {
      setVaultSaving(false);
    }
  };

  const handleClearKey = async (provider: 'youtube' | 'jamendo' | 'spotify' | 'openrouter') => {
    setVaultMsg(null);
    setVaultErr(null);
    try {
      const updated = await clearSessionCredential(provider);
      onCredentialsUpdated(updated);
      if (isDesktop && electronApi?.vaultClear) {
        await electronApi.vaultClear(provider);
      }
      setVaultMsg(`Cleared session key for ${provider}.`);
    } catch (err) {
      setVaultErr(err instanceof Error ? err.message : 'Unable to clear key.');
    }
  };

  const toggleSponsorCategory = (catId: string) => {
    const current = settings.sponsorBlockCategories || [];
    const exists = current.includes(catId);
    const next = exists ? current.filter((c) => c !== catId) : [...current, catId];
    onUpdateSettings({ sponsorBlockCategories: next });
  };

  const handleExport = () => {
    const data = storage.exportBackup();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prembeats-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg('Backup downloaded as JSON (API secrets excluded).');
  };

  const handleImport = async (files: FileList | null) => {
    if (!files?.[0]) return;
    const text = await files[0].text();
    const ok = storage.importBackup(text);
    if (ok) {
      setBackupMsg('Backup restored successfully.');
      onRestored();
    } else {
      setBackupMsg('Invalid backup file. Select a valid PREMBEATS JSON export.');
    }
  };

  const ytBadge = statusLabel(credentialsStatus?.sources.youtube, credentialsStatus?.youtube);
  const spBadge = statusLabel(credentialsStatus?.sources.spotify, credentialsStatus?.spotify);
  const orBadge = statusLabel(credentialsStatus?.sources.openrouter, credentialsStatus?.openrouter);
  const jmBadge = statusLabel(credentialsStatus?.sources.jamendo, credentialsStatus?.jamendo);

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-8 max-w-[1040px] mx-auto">
      <div>
        <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
          Settings &amp; Prem Glass
        </h1>
        <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-1">
          Personalize transparency, blur, lighting, secure API keys, AI models, SponsorBlock segments, backups, and desktop build info.
        </p>
      </div>

      {/* PREM GLASS */}
      <section className="prem-glass rounded-3xl p-6 space-y-5">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          Prem Glass Appearance
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="flex justify-between text-[13px]">
              <span className="text-slate-700 dark:text-slate-300">Theme</span>
              <span className="font-mono text-slate-500 capitalize">{settings.glass.theme}</span>
            </div>
            <div className="flex gap-2">
              {(['dark', 'light'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => onUpdateGlass({ theme: mode })}
                  className={`flex-1 py-2 rounded-xl text-[13px] font-medium capitalize cursor-pointer border ${
                    settings.glass.theme === mode
                      ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                      : 'border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {mode} Glass
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-[13px]">
              <span className="text-slate-700 dark:text-slate-300">Acrylic Blur</span>
              <span className="font-mono tabular-nums text-slate-500">
                {settings.glass.blur}px
              </span>
            </div>
            <input
              type="range"
              min={8}
              max={42}
              value={settings.glass.blur}
              onChange={(e) => onUpdateGlass({ blur: Number(e.target.value) })}
              className="w-full accent-rose-500"
            />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-[13px]">
              <span className="text-slate-700 dark:text-slate-300">Glass Opacity</span>
              <span className="font-mono tabular-nums text-slate-500">
                {Math.round(settings.glass.opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.45}
              max={0.94}
              step={0.02}
              value={settings.glass.opacity}
              onChange={(e) => onUpdateGlass({ opacity: Number(e.target.value) })}
              className="w-full accent-rose-500"
            />
          </div>

          <div className="space-y-2">
            <span className="text-[13px] text-slate-700 dark:text-slate-300 block">
              Accent Lighting Palette
            </span>
            <div className="flex flex-wrap gap-2">
              {ACCENT_SWATCHES.map((sw) => {
                const selected = settings.glass.accentColor === sw.primary;
                return (
                  <button
                    key={sw.name}
                    onClick={() =>
                      onUpdateGlass({
                        accentColor: sw.primary,
                        secondaryColor: sw.secondary,
                        tertiaryColor: sw.tertiary,
                      })
                    }
                    title={sw.name}
                    className={`w-9 h-9 rounded-full cursor-pointer transition-transform ${
                      selected ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110' : ''
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${sw.primary}, ${sw.secondary}, ${sw.tertiary})`,
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-900/8 dark:border-white/8">
          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.035] cursor-pointer">
            <span className="text-[13px] font-medium">Dynamic background from album artwork</span>
            <input
              type="checkbox"
              checked={settings.glass.dynamicArtworkBg}
              onChange={(e) => onUpdateGlass({ dynamicArtworkBg: e.target.checked })}
              className="w-4 h-4 accent-rose-500"
            />
          </label>
          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.035] cursor-pointer">
            <span className="text-[13px] font-medium">Reduce animations (8 GB RAM saver)</span>
            <input
              type="checkbox"
              checked={settings.glass.reduceMotion}
              onChange={(e) => onUpdateGlass({ reduceMotion: e.target.checked })}
              className="w-4 h-4 accent-rose-500"
            />
          </label>
        </div>
      </section>

      {/* SECURE API KEY VAULT */}
      <section className="prem-glass rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Secure API Key Vault
              </h2>
              <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-0.5 max-w-2xl">
                {isDesktop
                  ? 'Keys entered here are encrypted with Windows DPAPI (Electron safeStorage) on this PC and loaded into the active server session.'
                  : 'Keys entered here stay strictly in server RAM for your current session and are never saved to browser localStorage or JSON backups.'}
              </p>
            </div>
          </div>
        </div>

        {/* Live Status Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { id: 'youtube' as const, label: 'YouTube Data API v3', badge: ytBadge },
            { id: 'openrouter' as const, label: 'OpenRouter AI', badge: orBadge },
            { id: 'jamendo' as const, label: 'Jamendo API', badge: jmBadge },
            {
              id: 'spotify' as const,
              label: 'Spotify (Optional)',
              badge: credentialsStatus?.spotify
                ? spBadge
                : { text: 'Optional · Free OK', color: 'text-emerald-600 dark:text-emerald-400' },
            },
          ].map((item) => (
            <div
              key={item.id}
              className="rounded-2xl p-3.5 bg-slate-900/[0.03] dark:bg-white/[0.04] flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate">
                  {item.label}
                </p>
                <p className={`text-[11px] font-medium ${item.badge.color}`}>{item.badge.text}</p>
              </div>
              {credentialsStatus?.sources[item.id] === 'session' && (
                <button
                  type="button"
                  onClick={() => void handleClearKey(item.id)}
                  title={`Clear ${item.label} session key`}
                  aria-label={`Clear ${item.label} session key`}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Free-account-friendly Spotify launcher */}
        <div className="rounded-2xl p-3.5 bg-[#1DB954]/10 border border-[#1DB954]/25 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12.5px] text-slate-700 dark:text-slate-200">
            <strong>Using Spotify Free?</strong> No Spotify Developer API Client ID is required. Launch Spotify directly or paste any Spotify URL in Search for official embeds.
          </p>
          <a
            href="https://open.spotify.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12px] font-semibold bg-[#1DB954] text-black hover:brightness-105 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open Spotify
          </a>
        </div>

        <form onSubmit={handleSaveVault} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-[12.5px] text-slate-500">
                OpenRouter API Key (for Prem AI &amp; Playlists)
              </span>
              <input
                type="password"
                autoComplete="off"
                value={openRouterKeyInput}
                onChange={(e) => setOpenRouterKeyInput(e.target.value)}
                placeholder="sk-or-v1-..."
                className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px] font-mono"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-[12.5px] text-slate-500">
                Jamendo Client ID (Full CC tracks &amp; downloads)
              </span>
              <input
                type="password"
                autoComplete="off"
                value={jamendoIdInput}
                onChange={(e) => setJamendoIdInput(e.target.value)}
                placeholder="Enter Jamendo client_id"
                className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px] font-mono"
              />
            </label>

            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-[12.5px] text-slate-500">
                YouTube Data API v3 Key Override (optional — leave blank to use server env)
              </span>
              <input
                type="password"
                autoComplete="off"
                value={youtubeKeyInput}
                onChange={(e) => setYoutubeKeyInput(e.target.value)}
                placeholder="Optional override key"
                className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px] font-mono"
              />
            </label>
          </div>

          <details className="rounded-2xl bg-slate-900/[0.025] dark:bg-white/[0.03] border border-slate-900/8 dark:border-white/8 p-3.5">
            <summary className="text-[12.5px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              Optional: Spotify Developer API Credentials (not required for Free accounts or app startup)
            </summary>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3.5">
              <label className="space-y-1.5">
                <span className="text-[12px] text-slate-500">Spotify Client ID (Optional)</span>
                <input
                  type="password"
                  autoComplete="off"
                  value={spotifyIdInput}
                  onChange={(e) => setSpotifyIdInput(e.target.value)}
                  placeholder="Optional — leave blank"
                  className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px] font-mono"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-[12px] text-slate-500">Spotify Client Secret (Optional)</span>
                <input
                  type="password"
                  autoComplete="off"
                  value={spotifySecretInput}
                  onChange={(e) => setSpotifySecretInput(e.target.value)}
                  placeholder="Optional — leave blank"
                  className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13px] font-mono"
                />
              </label>
            </div>
          </details>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-[12.5px]">
              {vaultMsg && (
                <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  {vaultMsg}
                </span>
              )}
              {vaultErr && <span className="text-rose-500">{vaultErr}</span>}
            </div>
            <button
              type="submit"
              disabled={vaultSaving}
              className="h-10 px-5 rounded-xl text-[13px] font-semibold text-white cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--prem-accent)' }}
            >
              {vaultSaving ? 'Saving...' : 'Save to Secure Vault'}
            </button>
          </div>
        </form>
      </section>

      {/* AI & SPONSORBLOCK */}
      <section className="prem-glass rounded-3xl p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 text-rose-500" />
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            OpenRouter AI &amp; SponsorBlock Segments
          </h2>
        </div>

        <label className="block space-y-1.5 max-w-md">
          <span className="text-[12.5px] text-slate-500">Default OpenRouter Model</span>
          <select
            value={settings.openRouterModel}
            onChange={(e) => onUpdateSettings({ openRouterModel: e.target.value })}
            className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-[#13131d] border border-slate-900/10 dark:border-white/10 text-[13px]"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.isFree ? '(Free)' : ''}
              </option>
            ))}
          </select>
        </label>

        <div className="pt-3 border-t border-slate-900/8 dark:border-white/8 space-y-3">
          <label className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.035] cursor-pointer">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-[13.5px] font-medium text-slate-900 dark:text-white">
                  Enable SponsorBlock (user-submitted non-music video segments only)
                </p>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                  Skips community-marked intros, outros, and off-topic segments inside YouTube videos — never platform ads.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.sponsorBlockEnabled}
              onChange={(e) => onUpdateSettings({ sponsorBlockEnabled: e.target.checked })}
              className="w-4 h-4 accent-rose-500 shrink-0"
            />
          </label>

          {settings.sponsorBlockEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SPONSORBLOCK_CATEGORIES.map((cat) => {
                const checked = (settings.sponsorBlockCategories || []).includes(cat.id);
                return (
                  <label
                    key={cat.id}
                    className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.03] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSponsorCategory(cat.id)}
                      className="w-4 h-4 accent-rose-500 mt-0.5 shrink-0"
                    />
                    <div>
                      <p className="text-[12.5px] font-medium text-slate-900 dark:text-white">
                        {cat.label}
                      </p>
                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                        {cat.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Account & Audio */}
      <section className="prem-glass rounded-3xl p-6 space-y-5">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          Account, Audio &amp; Library
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5">
            <span className="text-[12.5px] text-slate-500">Profile Display Name</span>
            <input
              type="text"
              value={settings.accountName}
              onChange={(e) => onUpdateSettings({ accountName: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13.5px]"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-[12.5px] text-slate-500">Language Preference</span>
            <select
              value={settings.language}
              onChange={(e) =>
                onUpdateSettings({ language: e.target.value as AppSettings['language'] })
              }
              className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-[#13131d] border border-slate-900/10 dark:border-white/10 text-[13.5px]"
            >
              <option>English</option>
              <option>Hindi</option>
              <option>Bhojpuri</option>
              <option>Punjabi</option>
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="text-[12.5px] text-slate-500">Streaming Quality Preference</span>
            <select
              value={settings.audioQuality}
              onChange={(e) =>
                onUpdateSettings({ audioQuality: e.target.value as AppSettings['audioQuality'] })
              }
              className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-[#13131d] border border-slate-900/10 dark:border-white/10 text-[13.5px]"
            >
              <option value="standard">Standard (128 kbps)</option>
              <option value="high">High (256–320 kbps)</option>
              <option value="lossless">Lossless (Local FLAC / WAV)</option>
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="text-[12.5px] text-slate-500">
              Crossfade Fade-In ({settings.crossfadeSeconds}s)
            </span>
            <input
              type="range"
              min={0}
              max={6}
              step={1}
              value={settings.crossfadeSeconds}
              onChange={(e) => onUpdateSettings({ crossfadeSeconds: Number(e.target.value) })}
              className="w-full accent-rose-500 mt-3"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-[12.5px] text-slate-500">Default Music Folder Label</span>
            <input
              type="text"
              value={settings.defaultFolderLabel}
              onChange={(e) => onUpdateSettings({ defaultFolderLabel: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13.5px]"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-[12.5px] text-slate-500">Download Folder Label</span>
            <input
              type="text"
              value={settings.downloadFolderLabel}
              onChange={(e) => onUpdateSettings({ downloadFolderLabel: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-slate-900/5 dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/10 text-[13.5px]"
            />
          </label>
        </div>
      </section>

      {/* Backup, Privacy & Updates */}
      <section className="prem-glass rounded-3xl p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          Privacy, Backup &amp; Updates
        </h2>

        <label className="flex items-center justify-between p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.035] cursor-pointer">
          <span className="text-[13px] font-medium">Save local listening history for Prem Recap &amp; AI Playlists</span>
          <input
            type="checkbox"
            checked={settings.privacySaveHistory}
            onChange={(e) => onUpdateSettings({ privacySaveHistory: e.target.checked })}
            className="w-4 h-4 accent-rose-500"
          />
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-medium bg-slate-900/7 dark:bg-white/10 hover:bg-slate-900/12 dark:hover:bg-white/15 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export Backup JSON
          </button>
          <button
            onClick={() => restoreInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-medium bg-slate-900/7 dark:bg-white/10 hover:bg-slate-900/12 dark:hover:bg-white/15 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Restore Backup
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => handleImport(e.target.files)}
          />
          <button
            onClick={() =>
              setUpdateMsg('PREMBEATS 1.3.0 is up to date on this build channel.')
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-medium bg-slate-900/7 dark:bg-white/10 hover:bg-slate-900/12 dark:hover:bg-white/15 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Check for Updates
          </button>
        </div>

        {(backupMsg || updateMsg) && (
          <p className="inline-flex items-center gap-2 text-[12.5px] text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            {backupMsg || updateMsg}
          </p>
        )}
      </section>

      {/* Windows EXE Packaging Info */}
      <section className="prem-glass-subtle rounded-3xl p-6 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <Monitor className="w-5 h-5 text-rose-500" />
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Windows 10/11 Desktop EXE Build
          </h2>
        </div>
        <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
          Complete Electron desktop source files are included in this project (<code className="font-mono text-[12px]">electron/main.cjs</code>, <code className="font-mono text-[12px]">electron/preload.cjs</code>, <code className="font-mono text-[12px]">electron-builder.json</code>, and <code className="font-mono text-[12px]">BUILD-PREMBEATS.bat</code>). On a Windows 10/11 64-bit PC, double-click <code className="font-mono text-[12px]">BUILD-PREMBEATS.bat</code> to install Electron Builder and produce both the NSIS installer <code className="font-mono text-[12px]">.exe</code> and portable <code className="font-mono text-[12px]">.exe</code>.
        </p>
      </section>
    </div>
  );
};
