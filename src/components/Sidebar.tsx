import React from 'react';
import {
  BarChart3,
  Bot,
  Download,
  Film,
  Flame,
  Globe,
  Headphones,
  Home,
  Library,
  Mic2,
  Radio,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Waves,
} from 'lucide-react';
import { NavView } from '../types';

interface SidebarProps {
  activeView: NavView;
  onNavigate: (view: NavView) => void;
  likedCount: number;
  playlistCount: number;
  downloadCount?: number;
  activeDownloadCount?: number;
}

const GROUPS: {
  label: string;
  items: { id: NavView; label: string; icon: React.ComponentType<{ className?: string }> }[];
}[] = [
  {
    label: 'Discover & Offline',
    items: [
      { id: 'home', label: 'Home', icon: Home },
      { id: 'bollywood', label: 'Bollywood', icon: Flame },
      { id: 'search', label: 'Search', icon: Search },
      { id: 'downloads', label: 'My Downloads', icon: Download },
      { id: 'radio', label: 'Prem Radio', icon: Radio },
      { id: 'mood', label: 'Prem Mood', icon: Sparkles },
      { id: 'sources', label: 'Online Sources', icon: Globe },
    ],
  },
  {
    label: 'Collection',
    items: [
      { id: 'library', label: 'Music Library', icon: Library },
      { id: 'theatre', label: 'Prem Theatre', icon: Film },
      { id: 'recap', label: 'Prem Recap', icon: BarChart3 },
    ],
  },
  {
    label: 'Studio',
    items: [
      { id: 'eq', label: 'Prem EQ', icon: SlidersHorizontal },
      { id: 'visuals', label: 'Prem Visuals', icon: Waves },
      { id: 'lyrics', label: 'Prem Lyrics', icon: Mic2 },
      { id: 'ai', label: 'Prem AI', icon: Bot },
      { id: 'connect', label: 'Prem Connect', icon: Headphones },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onNavigate,
  likedCount,
  playlistCount,
  downloadCount = 0,
  activeDownloadCount = 0,
}) => {
  return (
    <aside className="hidden lg:flex flex-col w-[228px] shrink-0 border-r border-slate-900/8 dark:border-white/8 bg-white/40 dark:bg-[#08080e]/50 backdrop-blur-xl py-4 px-3 overflow-y-auto prem-scroll">
      <nav className="flex flex-col gap-5 flex-1">
        {GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-1.5 text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-500">
              {group.label}
            </p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <li key={item.id}>
                    <button
                      onClick={() => onNavigate(item.id)}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13.5px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-slate-900/8 dark:bg-white/10 text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/[0.045] dark:hover:bg-white/[0.055] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-rose-500' : ''
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.id === 'library' && (likedCount > 0 || playlistCount > 0) && (
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-500">
                          {likedCount}
                        </span>
                      )}
                      {item.id === 'downloads' && activeDownloadCount > 0 && (
                        <span className="text-[10.5px] font-mono tabular-nums px-1.5 py-0.5 rounded-md bg-rose-500/20 text-rose-500">
                          {activeDownloadCount}
                        </span>
                      )}
                      {item.id === 'downloads' && activeDownloadCount === 0 && downloadCount > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          {downloadCount}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="pt-4 mt-4 border-t border-slate-900/8 dark:border-white/8 px-3">
        <p className="text-[12px] font-medium text-slate-700 dark:text-slate-300">
          Music Beyond Boundaries
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-500 mt-0.5">
          Developed by Prem Sangam
        </p>
      </div>
    </aside>
  );
};
