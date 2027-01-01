import React, { useRef, useState } from 'react';
import {
  Captions,
  Film,
  Maximize2,
  PictureInPicture2,
  Sun,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { LocalVideoItem } from '../types';
import {
  cleanFileTitle,
  convertSrtToVttUrl,
  formatBytes,
} from '../utils/format';

export const VideoTheatreView: React.FC = () => {
  const [videos, setVideos] = useState<LocalVideoItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [brightness, setBrightness] = useState(100);
  const [volume, setVolume] = useState(0.9);
  const [videoError, setVideoError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);

  const activeVideo = videos.find((v) => v.id === activeId) || videos[0] || null;

  const handleVideoFiles = (files: FileList | null) => {
    if (!files) return;
    setVideoError(null);
    const added: LocalVideoItem[] = [];
    Array.from(files).forEach((file) => {
      if (!/\.(mp4|webm|mov|mkv|m4v|ogv)$/i.test(file.name) && !file.type.startsWith('video/')) {
        return;
      }
      added.push({
        id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        title: cleanFileTitle(file.name),
        fileName: file.name,
        url: URL.createObjectURL(file),
        size: file.size,
        mimeType: file.type || 'video/mp4',
        addedAt: Date.now(),
      });
    });
    if (added.length > 0) {
      setVideos((prev) => [...prev, ...added]);
      if (!activeId) setActiveId(added[0].id);
    }
  };

  const handleSubtitleFile = async (files: FileList | null) => {
    if (!files?.[0] || !activeVideo) return;
    const file = files[0];
    const text = await file.text();
    const subtitleUrl = convertSrtToVttUrl(text);
    setVideos((prev) =>
      prev.map((v) =>
        v.id === activeVideo.id ? { ...v, subtitleUrl, subtitleName: file.name } : v
      )
    );
  };

  const handlePiP = async () => {
    const el = videoRef.current;
    if (!el || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await el.requestPictureInPicture();
    } catch {
      // ignore if unsupported
    }
  };

  const handleFullscreen = () => {
    const el = videoRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen?.().catch(() => {});
  };

  return (
    <div className="px-5 sm:px-8 pt-6 pb-12 space-y-6 max-w-[1400px] mx-auto">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".mp4,.webm,.mov,.mkv,video/*"
        className="hidden"
        onChange={(e) => {
          handleVideoFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={subInputRef}
        type="file"
        accept=".srt,.vtt"
        className="hidden"
        onChange={(e) => {
          handleSubtitleFile(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Prem Theatre
          </h1>
          <p className="text-[13.5px] text-slate-600 dark:text-slate-400 mt-1">
            Local video playback for MP4, WebM, MOV, and supported MKV files with SRT/VTT subtitles.
          </p>
        </div>

        <button
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white cursor-pointer"
          style={{ backgroundColor: 'var(--prem-accent)' }}
        >
          <Upload className="w-4 h-4" />
          Open Video Files
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
        {/* Stage */}
        <div className="space-y-4">
          <div className="rounded-3xl overflow-hidden bg-black border border-white/10 aspect-video flex items-center justify-center relative">
            {activeVideo ? (
              <video
                ref={videoRef}
                key={activeVideo.id}
                src={activeVideo.url}
                controls
                playsInline
                onLoadedMetadata={(e) => {
                  const el = e.currentTarget;
                  el.playbackRate = speed;
                  el.volume = volume;
                }}
                onError={() =>
                  setVideoError(
                    'This codec or container (such as some MKV audio tracks) may not be natively decoded by the browser. MP4 and WebM play best.'
                  )
                }
                style={{ filter: `brightness(${brightness}%)` }}
                className="w-full h-full object-contain"
              >
                {activeVideo.subtitleUrl && (
                  <track
                    kind="subtitles"
                    src={activeVideo.subtitleUrl}
                    srcLang="en"
                    label={activeVideo.subtitleName || 'Subtitles'}
                    default
                  />
                )}
              </video>
            ) : (
              <div className="text-center p-8 space-y-3">
                <Film className="w-12 h-12 text-white/30 mx-auto" />
                <p className="font-display text-lg font-medium text-white">
                  Drop or import a video to start Prem Theatre
                </p>
                <p className="text-[13px] text-white/55 max-w-md mx-auto">
                  Supports local MP4, WebM, MOV, and compatible MKV files with speed control, brightness adjustment, Picture-in-Picture, and subtitles.
                </p>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-1 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13px] font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--prem-accent)' }}
                >
                  <Upload className="w-4 h-4" />
                  Select Video File
                </button>
              </div>
            )}
          </div>

          {videoError && (
            <div className="rounded-xl bg-amber-500/12 border border-amber-500/30 px-4 py-3 text-[13px] text-amber-600 dark:text-amber-300">
              {videoError}
            </div>
          )}

          {/* Theatre Controls */}
          {activeVideo && (
            <div className="prem-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-display text-[16px] font-semibold text-slate-900 dark:text-white truncate">
                  {activeVideo.title}
                </p>
                <p className="text-[12px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {formatBytes(activeVideo.size)}
                  {activeVideo.subtitleName ? ` · Subtitles: ${activeVideo.subtitleName}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <Sun className="w-4 h-4 text-slate-500" />
                  <input
                    type="range"
                    min={50}
                    max={140}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    aria-label="Video brightness"
                    className="w-20 accent-rose-500"
                  />
                  <span className="text-[11.5px] font-mono tabular-nums text-slate-500 w-9">
                    {brightness}%
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-slate-500" />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setVolume(v);
                      if (videoRef.current) videoRef.current.volume = v;
                    }}
                    aria-label="Video volume"
                    className="w-20 accent-rose-500"
                  />
                </div>

                <select
                  value={speed}
                  onChange={(e) => {
                    const s = Number(e.target.value);
                    setSpeed(s);
                    if (videoRef.current) videoRef.current.playbackRate = s;
                  }}
                  aria-label="Video playback speed"
                  className="h-8 px-2.5 rounded-lg bg-slate-900/6 dark:bg-[#141420] border border-slate-900/10 dark:border-white/10 text-[12px] font-mono"
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                    <option key={s} value={s}>
                      {s}x
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => subInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-slate-900/6 dark:bg-white/8 text-[12px] font-medium hover:bg-slate-900/12 dark:hover:bg-white/14 cursor-pointer"
                >
                  <Captions className="w-3.5 h-3.5" />
                  Subtitles
                </button>
                <button
                  onClick={handlePiP}
                  aria-label="Picture in picture mini-player"
                  title="Mini-player (Picture-in-Picture)"
                  className="w-8 h-8 rounded-lg flex items-center justify-center bg-slate-900/6 dark:bg-white/8 hover:bg-slate-900/12 dark:hover:bg-white/14 cursor-pointer"
                >
                  <PictureInPicture2 className="w-4 h-4" />
                </button>
                <button
                  onClick={handleFullscreen}
                  aria-label="Fullscreen video"
                  className="w-8 h-8 rounded-lg flex items-center justify-center bg-slate-900/6 dark:bg-white/8 hover:bg-slate-900/12 dark:hover:bg-white/14 cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Playlist */}
        <div className="prem-glass rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold text-slate-900 dark:text-white">
              Video Playlist
            </h2>
            <span className="text-[12px] font-mono tabular-nums text-slate-500">
              {videos.length}
            </span>
          </div>

          {videos.length === 0 ? (
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 py-4">
              Imported videos will be listed here for continuous playback.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-[420px] overflow-y-auto prem-scroll">
              {videos.map((v) => {
                const selected = activeVideo?.id === v.id;
                return (
                  <div
                    key={v.id}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl transition-colors ${
                      selected
                        ? 'bg-rose-500/14 text-rose-600 dark:text-rose-300'
                        : 'hover:bg-slate-900/5 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <button
                      onClick={() => {
                        setVideoError(null);
                        setActiveId(v.id);
                      }}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p className="text-[13px] font-medium truncate">{v.title}</p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {formatBytes(v.size)}
                      </p>
                    </button>
                    <button
                      onClick={() => {
                        URL.revokeObjectURL(v.url);
                        setVideos((prev) => prev.filter((item) => item.id !== v.id));
                      }}
                      aria-label="Remove video"
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
