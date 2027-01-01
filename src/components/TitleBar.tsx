import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  MoonStar,
  Search,
  Square,
  Sun,
  X,
} from 'lucide-react';
import { ASSETS } from '../constants';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: (q: string) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  isFullscreen: boolean;
  onMinimizeToIsland: () => void;
  onToggleMaximize: () => void;
  onGoBack: () => void;
  onGoForward: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onTogglePremIsland: () => void;
  premIslandVisible: boolean;
  downloadCount?: number;
  activeDownloadCount?: number;
  onOpenDownloads?: () => void;
  sleepTimerActive?: boolean;
  sleepTimerLabel?: string;
  onOpenSleepTimer?: () => void;
  onStandby: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  theme,
  onToggleTheme,
  isFullscreen,
  onMinimizeToIsland,
  onToggleMaximize,
  onGoBack,
  onGoForward,
  canGoBack,
  canGoForward,
  onTogglePremIsland,
  premIslandVisible,
  downloadCount = 0,
  activeDownloadCount = 0,
  onOpenDownloads,
  sleepTimerActive = false,
  sleepTimerLabel = '',
  onOpenSleepTimer,
  onStandby,
}) => {
  const electronApi = (window as any).prembeatsElectron;

  const handleMinimize = () => {
    if (electronApi?.minimize) electronApi.minimize();
    else onMinimizeToIsland();
  };

  const handleMaximize = () => {
    if (electronApi?.maximize) electronApi.maximize();
    else onToggleMaximize();
  };

  const handleClose = () => {
    if (electronApi?.close) electronApi.close();
    else onStandby();
  };

  return (
    <header
      className="h-12 shrink-0 flex items-center justify-between gap-4 px-4 border-b border-slate-900/8 dark:border-white/8 select-none z-30 bg-white/55 dark:bg-[#09090f]/65 backdrop-blur-2xl"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      {/* Left: Brand & history nav */}
      <div
        className="flex items-center gap-3 min-w-0 shrink-0"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src={ASSETS.appIcon}
            alt="PREMBEATS"
            className="w-6 h-6 rounded-lg object-cover"
          />
          <span className="font-display font-semibold tracking-tight text-[15px] text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            PREMBEATS
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-0.5 ml-2">
          <button
            onClick={onGoBack}
            disabled={!canGoBack}
            aria-label="Go back"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-900/6 dark:hover:bg-white/8 disabled:opacity-30 cursor-pointer disabled:cursor-default"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={onGoForward}
            disabled={!canGoForward}
            aria-label="Go forward"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-900/6 dark:hover:bg-white/8 disabled:opacity-30 cursor-pointer disabled:cursor-default"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center: Quick Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSearchSubmit(searchQuery);
        }}
        className="flex-1 max-w-md hidden sm:flex items-center relative"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <Search className="w-3.5 h-3.5 absolute left-3 text-slate-500 dark:text-slate-400 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search songs, artists, albums, moods..."
          className="w-full h-8 pl-9 pr-3 text-[13px] rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.06] border border-slate-900/8 dark:border-white/8 text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/50 transition-colors"
        />
      </form>

      {/* Right: Window & Display controls */}
      <div
        className="flex items-center gap-1 shrink-0"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        {onOpenDownloads && (
          <button
            onClick={onOpenDownloads}
            title="Open My Downloads & Offline Library"
            aria-label="Open My Downloads"
            className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 text-slate-700 dark:text-slate-200 hover:bg-slate-900/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Download className={`w-3.5 h-3.5 ${activeDownloadCount > 0 ? 'text-rose-500 animate-pulse' : 'text-emerald-500'}`} />
            <span className="hidden sm:inline">Downloads</span>
            {activeDownloadCount > 0 ? (
              <span className="text-[10.5px] font-mono tabular-nums px-1.5 rounded bg-rose-500/20 text-rose-500">
                {activeDownloadCount}
              </span>
            ) : downloadCount > 0 ? (
              <span className="text-[10.5px] font-mono tabular-nums px-1.5 rounded bg-emerald-500/18 text-emerald-600 dark:text-emerald-400">
                {downloadCount}
              </span>
            ) : null}
          </button>
        )}

        <PWAInstallButton variant="compact" />

        {onOpenSleepTimer && (
          <button
            onClick={onOpenSleepTimer}
            title="PREMBEATS Sleep Timer — Listen, Relax & Sleep (Shortcut: T)"
            aria-label="Open Sleep Timer"
            className={`inline-flex items-center gap-1 px-2 h-7 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              sleepTimerActive
                ? 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-200 border border-indigo-400/35'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/6 dark:hover:bg-white/10'
            }`}
          >
            <MoonStar className={`w-3.5 h-3.5 shrink-0 ${sleepTimerActive ? 'text-indigo-400' : ''}`} />
            {sleepTimerActive && sleepTimerLabel ? (
              <span className="font-mono text-[10.5px] tabular-nums">{sleepTimerLabel}</span>
            ) : (
              <span className="hidden lg:inline">Sleep</span>
            )}
          </button>
        )}

        <button
          onClick={onTogglePremIsland}
          className={`hidden md:inline-flex items-center px-2.5 h-7 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            premIslandVisible
              ? 'bg-rose-500/14 text-rose-600 dark:text-rose-300'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/6 dark:hover:bg-white/8'
          }`}
        >
          Prem Island
        </button>

        <button
          onClick={onToggleTheme}
          aria-label="Toggle light and dark theme"
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="w-8 h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <div className="h-4 w-px bg-slate-900/10 dark:bg-white/10 mx-1" />

        <button
          onClick={handleMinimize}
          aria-label="Minimize to Prem Island"
          title="Minimize to Prem Island"
          className="w-9 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/10 cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleMaximize}
          aria-label={isFullscreen ? 'Restore window' : 'Maximize window'}
          title={isFullscreen ? 'Restore window' : 'Fullscreen / Maximize'}
          className="w-9 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/10 cursor-pointer"
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <Square className="w-3 h-3" />
          )}
        </button>
        <button
          onClick={handleClose}
          aria-label="Close to mini standby"
          title="Standby mode"
          className="w-9 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
