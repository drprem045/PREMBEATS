import React, { useState } from 'react';
import {
  Moon,
  MoonStar,
  Plus,
  Sparkles,
  SunMoon,
  Volume1,
  X,
} from 'lucide-react';
import { SleepTimerMode } from '../hooks/useSleepTimer';

interface SleepTimerModalProps {
  open: boolean;
  onClose: () => void;
  mode: SleepTimerMode;
  isActive: boolean;
  remainingSeconds: number;
  progress: number;
  isFading: boolean;
  countdownLabel: string;
  fadeOut: boolean;
  fadeDurationSeconds: number;
  dimScreen: boolean;
  onStartDuration: (minutes: number) => void;
  onStartEndOfTrack: () => void;
  onExtend: (minutes: number) => void;
  onCancel: () => void;
  onUpdatePrefs: (patch: {
    fadeOut?: boolean;
    fadeDurationSeconds?: number;
    dimScreen?: boolean;
  }) => void;
  onStartRelaxMix?: (kind: 'chill' | 'romantic') => void;
}

const PRESETS = [
  { mins: 5, label: '5 min' },
  { mins: 10, label: '10 min' },
  { mins: 15, label: '15 min' },
  { mins: 30, label: '30 min' },
  { mins: 45, label: '45 min' },
  { mins: 60, label: '1 hr' },
  { mins: 90, label: '1.5 hr' },
];

export const SleepTimerModal: React.FC<SleepTimerModalProps> = ({
  open,
  onClose,
  mode,
  isActive,
  progress,
  isFading,
  countdownLabel,
  fadeOut,
  fadeDurationSeconds,
  dimScreen,
  onStartDuration,
  onStartEndOfTrack,
  onExtend,
  onCancel,
  onUpdatePrefs,
  onStartRelaxMix,
}) => {
  const [customMinutes, setCustomMinutes] = useState('25');

  if (!open) return null;

  const ringRadius = 56;
  const circumference = 2 * Math.PI * ringRadius;
  const strokeOffset =
    mode === 'duration' ? circumference * (1 - progress) : 0;

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(customMinutes);
    if (!Number.isFinite(num) || num < 1) return;
    onStartDuration(Math.min(360, Math.round(num)));
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="PREMBEATS Sleep Timer"
    >
      <div
        className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto prem-scroll rounded-t-[28px] sm:rounded-[28px] p-5 sm:p-6 bg-[#0a0a16]/95 border border-indigo-400/20 text-white shadow-[0_24px_70px_rgba(0,0,0,0.65),0_0_40px_rgba(99,102,241,0.18)] space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500/30 via-purple-500/30 to-rose-500/25 border border-indigo-300/25 flex items-center justify-center shadow-inner">
              <MoonStar className="w-5 h-5 text-indigo-200" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold leading-tight tracking-tight">
                PREMBEATS Sleep Timer
              </h2>
              <p className="text-[12px] text-indigo-200/75 mt-0.5">
                Listen, Relax &amp; Sleep
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Sleep Timer"
            className="w-8 h-8 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Countdown Dial */}
        {isActive && (
          <div className="rounded-2xl bg-gradient-to-b from-indigo-500/14 to-purple-500/10 border border-indigo-400/25 p-5 flex flex-col items-center gap-4">
            <div className="relative w-32 h-32 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 132 132">
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="7"
                />
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#sleepRingGrad)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                  className="transition-[stroke-dashoffset] duration-300"
                />
                <defs>
                  <linearGradient id="sleepRingGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#818cf8" />
                    <stop offset="55%" stopColor="#a855f7" />
                    <stop offset="100%" stopColor="#f43f5e" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-white">
                  {mode === 'end-of-track' ? 'Track' : countdownLabel}
                </span>
                <span className="text-[10.5px] text-indigo-200/80 mt-0.5">
                  {mode === 'end-of-track'
                    ? 'Stops after song'
                    : isFading
                    ? 'Fading out...'
                    : 'remaining'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 w-full">
              {mode === 'duration' && (
                <>
                  <button
                    onClick={() => onExtend(5)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-medium bg-white/10 hover:bg-white/18 text-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 5 min
                  </button>
                  <button
                    onClick={() => onExtend(10)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-medium bg-white/10 hover:bg-white/18 text-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 10 min
                  </button>
                </>
              )}
              <button
                onClick={() => onCancel()}
                className="px-3.5 py-1.5 rounded-xl text-[12px] font-semibold bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-400/30 cursor-pointer"
              >
                Turn Off Timer
              </button>
            </div>
          </div>
        )}

        {/* Preset Grid */}
        <div className="space-y-2.5">
          <p className="text-[12px] font-medium text-white/65">
            Quick presets
          </p>
          <div className="grid grid-cols-4 gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.mins}
                onClick={() => onStartDuration(p.mins)}
                className="h-11 rounded-xl text-[12.5px] font-semibold bg-white/[0.06] hover:bg-indigo-500/30 border border-white/10 hover:border-indigo-400/45 text-white/90 transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
            <button
              onClick={onStartEndOfTrack}
              className={`h-11 rounded-xl text-[11.5px] font-semibold border transition-colors cursor-pointer px-1 leading-tight ${
                mode === 'end-of-track'
                  ? 'bg-indigo-500/35 border-indigo-400 text-white'
                  : 'bg-white/[0.06] hover:bg-indigo-500/30 border-white/10 hover:border-indigo-400/45 text-indigo-100'
              }`}
            >
              End of Track
            </button>
          </div>
        </div>

        {/* Custom Minutes */}
        <form onSubmit={handleCustomSubmit} className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={360}
            value={customMinutes}
            onChange={(e) => setCustomMinutes(e.target.value)}
            aria-label="Custom sleep timer minutes"
            className="flex-1 h-10 px-3.5 rounded-xl bg-white/[0.06] border border-white/12 text-[13px] text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-indigo-400/60"
            placeholder="Custom minutes (1–360)"
          />
          <button
            type="submit"
            className="h-10 px-4 rounded-xl text-[13px] font-semibold bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white shadow-lg shadow-indigo-500/20 cursor-pointer shrink-0"
          >
            Start
          </button>
        </form>

        {/* Relax & Comfort Controls */}
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <Volume1 className="w-4 h-4 text-indigo-300 shrink-0" />
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-white">Smooth Volume Fade-Out</p>
                <p className="text-[11px] text-white/50">Gently lowers volume before pausing</p>
              </div>
            </div>
            <button
              onClick={() => onUpdatePrefs({ fadeOut: !fadeOut })}
              role="switch"
              aria-checked={fadeOut}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                fadeOut ? 'bg-indigo-500' : 'bg-white/18'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  fadeOut ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {fadeOut && (
            <div className="flex items-center gap-1.5 pl-6">
              {[10, 15, 20, 30].map((sec) => (
                <button
                  key={sec}
                  onClick={() => onUpdatePrefs({ fadeDurationSeconds: sec })}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer border ${
                    fadeDurationSeconds === sec
                      ? 'bg-indigo-500/30 border-indigo-400/60 text-indigo-100'
                      : 'bg-white/[0.04] border-white/10 text-white/60 hover:text-white'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <SunMoon className="w-4 h-4 text-purple-300 shrink-0" />
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-white">Night Dim Screen</p>
                <p className="text-[11px] text-white/50">Soft dark tint while timer runs</p>
              </div>
            </div>
            <button
              onClick={() => onUpdatePrefs({ dimScreen: !dimScreen })}
              role="switch"
              aria-checked={dimScreen}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                dimScreen ? 'bg-purple-500' : 'bg-white/18'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  dimScreen ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Relaxing Mood Quick Launch */}
        {onStartRelaxMix && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <p className="text-[11.5px] font-medium text-white/55 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-rose-400" />
              Relax &amp; sleep mixes
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  onStartRelaxMix('chill');
                  onClose();
                }}
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-[12.5px] font-medium bg-white/[0.06] hover:bg-purple-500/25 border border-white/10 text-white cursor-pointer"
              >
                <Moon className="w-3.5 h-3.5 text-indigo-300" />
                Calm &amp; Chill
              </button>
              <button
                onClick={() => {
                  onStartRelaxMix('romantic');
                  onClose();
                }}
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-[12.5px] font-medium bg-white/[0.06] hover:bg-rose-500/25 border border-white/10 text-white cursor-pointer"
              >
                <MoonStar className="w-3.5 h-3.5 text-rose-300" />
                Late Night Romantic
              </button>
            </div>
          </div>
        )}

        <p className="text-center text-[11px] text-white/40">
          Works on Mobile Phone &amp; PC · Shortcut: Press <span className="font-mono text-white/65">T</span>
        </p>
      </div>
    </div>
  );
};
