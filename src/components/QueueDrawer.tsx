import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  GripVertical,
  ListEnd,
  ListMusic,
  Play,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Track } from '../types';
import { formatTime } from '../utils/format';
import { Artwork } from './Artwork';

interface QueueDrawerProps {
  open: boolean;
  queue: Track[];
  smartSuggestions: Track[];
  currentTrack: Track | null;
  unavailableIds?: Set<string>;
  autoNext?: boolean;
  onToggleAutoNext?: () => void;
  onClose: () => void;
  onPlayTrack: (track: Track) => void;
  onRemoveFromQueue: (trackId: string) => void;
  onMoveItem: (fromIndex: number, toIndex: number) => void;
  onClearQueue: () => void;
  onAddSuggestion: (track: Track) => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({
  open,
  queue,
  smartSuggestions,
  currentTrack,
  unavailableIds,
  autoNext = true,
  onToggleAutoNext,
  onClose,
  onPlayTrack,
  onRemoveFromQueue,
  onMoveItem,
  onClearQueue,
  onAddSuggestion,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  if (!open) return null;

  return (
    <aside className="fixed right-0 top-12 bottom-[78px] w-[320px] sm:w-[356px] prem-glass-strong border-l border-slate-900/10 dark:border-white/10 z-[55] flex flex-col">
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-900/8 dark:border-white/8">
        <div className="flex items-center gap-2 min-w-0">
          <ListMusic className="w-4 h-4 text-rose-500 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-[15px] font-semibold text-slate-900 dark:text-white truncate">
              Smart Queue · {queue.length}
            </h2>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
              Saved locally · Drag or use arrows to reorder
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {queue.length > 1 && (
            <button
              onClick={onClearQueue}
              className="text-[11.5px] text-slate-500 hover:text-rose-500 px-2 py-1 rounded-lg cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            onClick={onClose}
            aria-label="Close queue"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {onToggleAutoNext && (
        <div className="px-4 py-2.5 border-b border-slate-900/8 dark:border-white/8 flex items-center justify-between gap-2 bg-slate-900/[0.02] dark:bg-white/[0.02]">
          <div className="flex items-center gap-2 min-w-0">
            <ListEnd className={`w-4 h-4 shrink-0 ${autoNext ? 'text-rose-500' : 'text-slate-400'}`} />
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 leading-tight">
                AutoNext Play
              </p>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                {autoNext ? 'Plays next song automatically when track ends' : 'Stops after current song ends'}
              </p>
            </div>
          </div>
          <button
            onClick={onToggleAutoNext}
            role="switch"
            aria-checked={autoNext}
            aria-label="Toggle AutoNext Play"
            className={`w-10 h-5.5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
              autoNext ? 'bg-rose-500' : 'bg-slate-400/40 dark:bg-white/20'
            }`}
          >
            <span
              className={`block w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                autoNext ? 'translate-x-4.5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto prem-scroll p-3 space-y-5">
        {/* Current Queue */}
        <div className="space-y-1">
          {queue.length === 0 ? (
            <p className="text-[13px] text-slate-500 dark:text-slate-400 px-2 py-6 text-center">
              Your queue is empty. Select any song or YouTube video to start playing.
            </p>
          ) : (
            queue.map((track, idx) => {
              const active = currentTrack?.id === track.id;
              const unavailable = Boolean(unavailableIds?.has(track.id));
              const isDropTarget = dragOverIndex === idx && dragIndex !== idx;
              return (
                <div
                  key={`${track.id}_${idx}`}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverIndex !== idx) setDragOverIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === idx) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null && dragIndex !== idx) {
                      onMoveItem(dragIndex, idx);
                    }
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`group flex items-center gap-1.5 p-2 rounded-xl transition-colors ${
                    isDropTarget
                      ? 'ring-2 ring-rose-500/70 bg-rose-500/10'
                      : active
                      ? 'bg-rose-500/14'
                      : unavailable
                      ? 'bg-amber-500/10 opacity-70'
                      : 'hover:bg-slate-900/5 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span
                    className="text-slate-400/70 cursor-grab active:cursor-grabbing shrink-0"
                    title="Drag to reorder"
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                  </span>

                  <button
                    onClick={() => onPlayTrack(track)}
                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <Artwork
                      src={track.artwork}
                      alt={track.title}
                      className="w-10 h-10"
                      roundedClass="rounded-lg"
                      seed={track.id}
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[12.5px] font-medium truncate ${
                          active
                            ? 'text-rose-500'
                            : unavailable
                            ? 'text-amber-600 dark:text-amber-300'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {track.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                        {unavailable && (
                          <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                        )}
                        <span className="truncate">
                          {unavailable ? 'Skipped (unavailable embed)' : track.artist}
                        </span>
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <span className="text-[10.5px] font-mono tabular-nums text-slate-500 mr-0.5 group-hover:hidden">
                      {track.duration > 0 ? formatTime(track.duration) : 'YT'}
                    </span>
                    <div className="hidden group-hover:flex items-center gap-0.5">
                      <button
                        onClick={() => onMoveItem(idx, idx - 1)}
                        disabled={idx === 0}
                        aria-label="Move track up"
                        title="Move up"
                        className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onMoveItem(idx, idx + 1)}
                        disabled={idx === queue.length - 1}
                        aria-label="Move track down"
                        title="Move down"
                        className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {!active && (
                        <button
                          onClick={() => onRemoveFromQueue(track.id)}
                          aria-label="Remove from queue"
                          title="Remove from queue"
                          className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Prem Smart Queue */}
        {smartSuggestions.length > 0 && (
          <div className="pt-3 border-t border-slate-900/8 dark:border-white/8 space-y-2">
            <div className="flex items-center gap-1.5 px-2">
              <Sparkles className="w-3.5 h-3.5 text-rose-500" />
              <h3 className="text-[12px] font-semibold text-slate-700 dark:text-slate-200">
                Prem Smart Queue
              </h3>
            </div>
            <div className="space-y-1">
              {smartSuggestions.slice(0, 6).map((t) => (
                <div
                  key={`smart_${t.id}`}
                  className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.05]"
                >
                  <Artwork
                    src={t.artwork}
                    alt={t.title}
                    className="w-9 h-9"
                    roundedClass="rounded-lg"
                    seed={t.id}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-medium text-slate-900 dark:text-white truncate">
                      {t.title}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{t.artist}</p>
                  </div>
                  <button
                    onClick={() => onAddSuggestion(t)}
                    aria-label="Add suggestion to queue"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
