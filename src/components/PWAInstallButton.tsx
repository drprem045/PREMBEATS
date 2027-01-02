import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Monitor,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { ASSETS } from '../constants';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

const SHARED_APP_URL =
  'https://ais-pre-idswdabvp4c6og7m3hez6s-206694080297.asia-northeast1.run.app';

type DeviceTab = 'android' | 'windows' | 'ios';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'hero';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const { canInstall, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<DeviceTab>(() => {
    if (typeof navigator === 'undefined') return 'android';
    const ua = navigator.userAgent;
    if (/iPad|iPhone|iPod/.test(ua)) return 'ios';
    if (/Windows|Macintosh|Linux/.test(ua) && !/Android/.test(ua)) return 'windows';
    return 'android';
  });

  // Hide when already installed as standalone app or running inside Electron desktop
  const isElectron =
    typeof window !== 'undefined' && Boolean((window as any).prembeatsElectron?.isDesktop);
  if (isInstalled || isElectron) return null;

  const handleOpen = () => {
    setActiveTab(
      isIOS
        ? 'ios'
        : /Windows|Macintosh|Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent)
        ? 'windows'
        : 'android'
    );
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(SHARED_APP_URL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors in restricted iframes
    }
  };

  return (
    <>
      <button
        onClick={handleOpen}
        title="Install PREMBEATS on Android, Windows PC, or iPhone"
        aria-label="Install App"
        className={
          variant === 'hero'
            ? `inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold bg-gradient-to-r from-rose-600/90 to-purple-600/90 hover:from-rose-500 hover:to-purple-500 text-white shadow-lg shadow-rose-500/20 border border-white/15 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer whitespace-nowrap ${className}`
            : `inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 bg-gradient-to-r from-rose-500/18 to-purple-500/18 hover:from-rose-500/28 hover:to-purple-500/28 text-rose-600 dark:text-rose-200 border border-rose-500/25 transition-colors cursor-pointer ${className}`
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{variant === 'hero' ? 'Install App (Mobile & PC)' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md"
          onClick={() => setShowGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Install PREMBEATS App"
        >
          <div
            className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] p-5 sm:p-6 bg-[#0d0d16]/95 border border-white/15 text-white shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto prem-scroll"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={ASSETS.appIcon}
                  alt="PREMBEATS"
                  className="w-12 h-12 rounded-2xl object-cover shadow-lg border border-white/15"
                />
                <div>
                  <h3 className="font-display text-lg font-semibold leading-tight">
                    Install PREMBEATS
                  </h3>
                  <p className="text-[12px] text-white/60">
                    Direct Link Install · Android, Windows &amp; iPhone
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Instant 1-click install if browser supports beforeinstallprompt */}
            {canInstall && (
              <button
                onClick={async () => {
                  const ok = await install();
                  if (ok) setShowGuide(false);
                }}
                className="w-full py-3 rounded-xl text-[13.5px] font-semibold bg-gradient-to-r from-rose-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 text-white shadow-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Install Now (1-Click)
              </button>
            )}

            {/* Direct Link Box */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 space-y-2">
              <p className="text-[11px] font-medium text-white/55">
                Direct App Link (open on Phone or PC):
              </p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={SHARED_APP_URL}
                  aria-label="PREMBEATS direct install link"
                  className="flex-1 min-w-0 bg-black/35 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11.5px] font-mono text-white/85 truncate"
                />
                <button
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-semibold bg-white/12 hover:bg-white/20 text-white shrink-0 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Platform Tabs */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.06] border border-white/10">
              {[
                { id: 'android', label: 'Android', icon: Smartphone },
                { id: 'windows', label: 'Windows PC', icon: Monitor },
                { id: 'ios', label: 'iPhone', icon: Share },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id as DeviceTab)}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'bg-white text-slate-900'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {activeTab === 'android' && (
              <ol className="space-y-2.5 bg-white/[0.04] rounded-2xl p-4 border border-white/8 list-decimal list-inside text-[13px] text-white/85">
                <li>
                  Copy the link above and open it in <strong>Google Chrome</strong> on your phone.
                </li>
                <li>
                  Tap the <strong>⋮ menu</strong> (top-right corner).
                </li>
                <li>
                  Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
                </li>
              </ol>
            )}

            {activeTab === 'windows' && (
              <ol className="space-y-2.5 bg-white/[0.04] rounded-2xl p-4 border border-white/8 list-decimal list-inside text-[13px] text-white/85">
                <li>
                  Open the link above in <strong>Google Chrome</strong> or <strong>Microsoft Edge</strong> on your PC.
                </li>
                <li>
                  Click the <strong>Install icon</strong> (computer with arrow) on the right side of the address bar.
                </li>
                <li>
                  Click <strong>Install</strong> — PREMBEATS opens as its own desktop window with shortcut &amp; icon.
                </li>
              </ol>
            )}

            {activeTab === 'ios' && (
              <ol className="space-y-2.5 bg-white/[0.04] rounded-2xl p-4 border border-white/8 list-decimal list-inside text-[13px] text-white/85">
                <li>
                  Open the link above in <strong>Safari</strong> on your iPhone or iPad.
                </li>
                <li>
                  Tap the <Share className="inline w-3.5 h-3.5 mx-0.5 text-rose-400" />{' '}
                  <strong>Share</strong> button.
                </li>
                <li>
                  Tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.
                </li>
              </ol>
            )}

            <button
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl text-[13px] font-semibold bg-white/10 hover:bg-white/18 text-white cursor-pointer transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="shrink-0 z-40 px-4 py-1.5 bg-amber-500/18 border-b border-amber-500/30 text-amber-700 dark:text-amber-200 text-[12px] font-medium flex items-center justify-center gap-2 backdrop-blur-md"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode — downloaded songs in My Downloads still play without internet.</span>
    </div>
  );
};
