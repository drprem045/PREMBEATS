import React, { useState } from 'react';
import { Share, Smartphone, WifiOff, X } from 'lucide-react';
import { ASSETS } from '../constants';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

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

  // Hide when already installed as standalone app or running inside Electron desktop
  const isElectron =
    typeof window !== 'undefined' && Boolean((window as any).prembeatsElectron?.isDesktop);
  if (isInstalled || isElectron) return null;

  const handleClick = async () => {
    if (canInstall) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        onClick={handleClick}
        title="Install PREMBEATS on your phone"
        aria-label="Install Mobile App"
        className={
          variant === 'hero'
            ? `inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold bg-gradient-to-r from-rose-600/90 to-purple-600/90 hover:from-rose-500 hover:to-purple-500 text-white shadow-lg shadow-rose-500/20 border border-white/15 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer whitespace-nowrap ${className}`
            : `inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 bg-gradient-to-r from-rose-500/18 to-purple-500/18 hover:from-rose-500/28 hover:to-purple-500/28 text-rose-600 dark:text-rose-200 border border-rose-500/25 transition-colors cursor-pointer ${className}`
        }
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        <span>{variant === 'hero' ? 'Install Mobile App' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
          onClick={() => setShowGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Install PREMBEATS Mobile App"
        >
          <div
            className="w-full max-w-sm rounded-3xl p-6 bg-[#0d0d16]/95 border border-white/15 text-white shadow-2xl space-y-5"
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
                    Mobile App · Offline Ready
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

            {isIOS ? (
              <div className="space-y-3 text-[13px] text-white/85">
                <p className="text-white/70">
                  Add PREMBEATS directly to your iPhone or iPad home screen:
                </p>
                <ol className="space-y-2.5 bg-white/[0.04] rounded-2xl p-4 border border-white/8 list-decimal list-inside">
                  <li>
                    Tap the <Share className="inline w-3.5 h-3.5 mx-0.5 text-rose-400" />{' '}
                    <strong>Share</strong> button in Safari.
                  </li>
                  <li>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong>Add</strong> to launch PREMBEATS full-screen.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-[13px] text-white/85">
                <p className="text-white/70">
                  Install PREMBEATS on your Android phone directly from your browser:
                </p>
                <ol className="space-y-2.5 bg-white/[0.04] rounded-2xl p-4 border border-white/8 list-decimal list-inside">
                  <li>
                    Open this page in <strong>Google Chrome</strong> on your phone.
                  </li>
                  <li>
                    Tap the <strong>⋮ menu</strong> at the top-right corner.
                  </li>
                  <li>
                    Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </li>
                </ol>
                <p className="text-[11.5px] text-white/55">
                  Once installed, PREMBEATS opens full-screen with the new icon and supports My Offline Library downloads.
                </p>
              </div>
            )}

            <button
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl text-[13px] font-semibold bg-gradient-to-r from-rose-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 text-white cursor-pointer transition-colors"
            >
              Got it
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
