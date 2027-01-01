import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DownloadedTrack,
  DownloadSettings,
  DownloadTask,
  Track,
} from '../types';
import {
  deleteOfflineTrack,
  deletePartialDownload,
  getAllOfflineTracks,
  getOfflineArtworkBlob,
  getOfflineBlob,
  getOfflineStorageEstimate,
  getPartialDownload,
  hasOfflineBlob,
  saveOfflineTrack,
  savePartialDownload,
  updateOfflineTrackMeta,
} from '../services/offlineDb';
import {
  canDownloadTrack,
  inferAudioExtension,
  sanitizeFileSegment,
} from '../utils/format';

const TASKS_STORAGE_KEY = 'prembeats_download_tasks_v1';
const SETTINGS_STORAGE_KEY = 'prembeats_download_settings_v1';
const DEFAULT_DESKTOP_FOLDER = 'Documents/PREMBEATS/Music/';

interface ElectronDownloadBridge {
  isDesktop?: boolean;
  getDownloadConfig?: () => Promise<{ folderPath: string; defaultFolderPath: string }>;
  selectDownloadFolder?: () => Promise<{ folderPath?: string; canceled?: boolean }>;
  openDownloadFolder?: (targetPath?: string) => Promise<{ ok: boolean; error?: string }>;
  saveDownloadedFile?: (payload: {
    relativePath: string;
    bytes: Uint8Array | ArrayBuffer;
  }) => Promise<{ ok: boolean; localPath?: string; size?: number; error?: string }>;
  deleteDownloadedFile?: (localPath: string) => Promise<{ ok: boolean }>;
  checkFileExists?: (localPath: string) => Promise<{ exists: boolean; size?: number }>;
  readDownloadedFile?: (localPath: string) => Promise<ArrayBuffer | null>;
  getFolderStats?: () => Promise<{ bytes: number; fileCount: number; folderPath: string }>;
}

function getElectronBridge(): ElectronDownloadBridge | undefined {
  return (window as any).prembeatsElectron as ElectronDownloadBridge | undefined;
}

function loadSavedSettings(): DownloadSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        folderPath:
          typeof parsed.folderPath === 'string' && parsed.folderPath.trim()
            ? parsed.folderPath
            : DEFAULT_DESKTOP_FOLDER,
        organizeByArtistAlbum: parsed.organizeByArtistAlbum !== false,
        downloadArtwork: parsed.downloadArtwork !== false,
        maxConcurrent:
          typeof parsed.maxConcurrent === 'number'
            ? Math.max(1, Math.min(3, parsed.maxConcurrent))
            : 2,
      };
    }
  } catch {
    // ignore corrupted settings
  }
  return {
    folderPath: DEFAULT_DESKTOP_FOLDER,
    organizeByArtistAlbum: true,
    downloadArtwork: true,
    maxConcurrent: 2,
  };
}

function loadSavedTasks(): DownloadTask[] {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Any in-flight download interrupted by app restart transitions cleanly to paused/resumable
    return parsed.map((t: DownloadTask) => {
      if (t.status === 'downloading') {
        return {
          ...t,
          status: 'paused',
          speedBps: 0,
          error: 'Interrupted when PREMBEATS closed — click Resume to continue.',
          updatedAt: Date.now(),
        };
      }
      return { ...t, speedBps: 0 };
    });
  } catch {
    return [];
  }
}

function buildRelativePath(
  track: Track,
  ext: string,
  organizeByArtistAlbum: boolean
): string {
  const safeTitle = sanitizeFileSegment(track.title, 'Track');
  if (!organizeByArtistAlbum) {
    return `${safeTitle}.${ext}`;
  }
  const safeArtist = sanitizeFileSegment(track.artist, 'Unknown Artist');
  const safeAlbum = sanitizeFileSegment(track.album || 'Singles', 'Singles');
  return `${safeArtist}/${safeAlbum}/${safeTitle}.${ext}`;
}

function buildProxyUrl(track: Track, ext: string): string {
  const params = new URLSearchParams({
    provider: track.provider,
    id: track.id,
    filename: `${sanitizeFileSegment(track.artist)} - ${sanitizeFileSegment(track.title)}.${ext}`,
  });
  if (track.provider === 'jamendo' && track.downloadUrl) {
    params.set('url', track.downloadUrl);
  }
  return `/api/download/proxy?${params.toString()}`;
}

export function useDownloadManager(options: {
  onNotify?: (msg: string) => void;
  onSyncComplete?: (record: DownloadedTrack) => void;
  onSyncRemove?: (id: string, reason: 'removed' | 'missing') => void;
}) {
  const { onNotify, onSyncComplete, onSyncRemove } = options;
  const isElectron = Boolean(getElectronBridge()?.saveDownloadedFile);

  const [settings, setSettings] = useState<DownloadSettings>(loadSavedSettings);
  const [tasks, setTasks] = useState<DownloadTask[]>(loadSavedTasks);
  const [offlineTracks, setOfflineTracks] = useState<DownloadedTrack[]>([]);
  const [storageStats, setStorageStats] = useState<{
    tracksBytes: number;
    fileCount: number;
    browserQuota?: number;
    browserUsage?: number;
  }>({ tracksBytes: 0, fileCount: 0 });
  const [initialized, setInitialized] = useState(false);

  const tasksRef = useRef<DownloadTask[]>(tasks);
  tasksRef.current = tasks;
  const settingsRef = useRef<DownloadSettings>(settings);
  settingsRef.current = settings;
  const offlineTracksRef = useRef<DownloadedTrack[]>(offlineTracks);
  offlineTracksRef.current = offlineTracks;

  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const pauseIntentRef = useRef<Set<string>>(new Set());
  const cancelIntentRef = useRef<Set<string>>(new Set());
  const objectUrlCacheRef = useRef<Map<string, { audioUrl: string; artworkUrl?: string }>>(
    new Map()
  );
  const [offlineArtworkUrls, setOfflineArtworkUrls] = useState<Record<string, string>>({});
  const artworkUrlsRef = useRef<Record<string, string>>({});
  artworkUrlsRef.current = offlineArtworkUrls;

  // Persist tasks (stripped of transient speed)
  useEffect(() => {
    try {
      const serializable = tasks.slice(0, 120).map((t) => ({ ...t, speedBps: 0 }));
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // ignore quota errors
    }
  }, [tasks]);

  // Persist settings
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    const cache = objectUrlCacheRef.current;
    return () => {
      cache.forEach((entry) => {
        if (entry.audioUrl) URL.revokeObjectURL(entry.audioUrl);
        if (entry.artworkUrl) URL.revokeObjectURL(entry.artworkUrl);
      });
      cache.clear();
      Object.values(artworkUrlsRef.current).forEach((u) => {
        if (u) URL.revokeObjectURL(u);
      });
    };
  }, []);

  const refreshStorageStats = useCallback(async (currentList?: DownloadedTrack[]) => {
    const list = currentList || offlineTracksRef.current;
    const bridge = getElectronBridge();
    if (bridge?.getFolderStats) {
      try {
        const stats = await bridge.getFolderStats();
        setStorageStats({
          tracksBytes: stats.bytes,
          fileCount: list.filter((t) => !t.fileMissing).length,
        });
        return;
      } catch {
        // fall through to IndexedDB estimate
      }
    }
    const est = await getOfflineStorageEstimate();
    setStorageStats({
      tracksBytes: est.tracksBytes,
      fileCount: list.filter((t) => !t.fileMissing).length,
      browserQuota: est.browserQuota,
      browserUsage: est.browserUsage,
    });
  }, []);

  const verifyFiles = useCallback(async () => {
    const records = await getAllOfflineTracks();
    const bridge = getElectronBridge();
    let changed = false;
    const updated: DownloadedTrack[] = [];

    for (const rec of records) {
      let missing = false;
      if (rec.storageMode === 'electron-disk' && rec.localPath && bridge?.checkFileExists) {
        const check = await bridge.checkFileExists(rec.localPath);
        missing = !check.exists;
      } else {
        const exists = await hasOfflineBlob(rec.id);
        missing = !exists;
      }
      if (Boolean(rec.fileMissing) !== missing) {
        changed = true;
        const nextRec = { ...rec, fileMissing: missing };
        await updateOfflineTrackMeta(nextRec);
        updated.push(nextRec);
        if (missing) onSyncRemove?.(rec.id, 'missing');
      } else {
        updated.push(rec);
      }
    }

    offlineTracksRef.current = updated;
    setOfflineTracks(updated);

    // Hydrate cached offline artwork blobs so covers render even with no internet
    const artEntries: Record<string, string> = {};
    for (const rec of updated) {
      if (rec.artworkStored && !rec.fileMissing) {
        if (artworkUrlsRef.current[rec.id]) {
          artEntries[rec.id] = artworkUrlsRef.current[rec.id];
        } else {
          const artBlob = await getOfflineArtworkBlob(rec.id);
          if (artBlob && artBlob.size > 0) {
            artEntries[rec.id] = URL.createObjectURL(artBlob);
          }
        }
      }
    }
    if (Object.keys(artEntries).length > 0) {
      setOfflineArtworkUrls((prev) => ({ ...prev, ...artEntries }));
    }

    await refreshStorageStats(updated);
    if (changed) {
      onNotify?.('Some offline files are missing — you can re-download or remove them.');
    }
    return updated;
  }, [onNotify, onSyncRemove, refreshStorageStats]);

  // Initial load from IndexedDB + Electron config
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const bridge = getElectronBridge();
        if (bridge?.getDownloadConfig) {
          try {
            const cfg = await bridge.getDownloadConfig();
            if (active && cfg.folderPath) {
              setSettings((prev) => ({ ...prev, folderPath: cfg.folderPath }));
            }
          } catch {
            // ignore config lookup error
          }
        }
        const verified = await verifyFiles();
        if (active) {
          setOfflineTracks(verified);
        }
      } catch {
        // Ensure download queue pump still unlocks even if storage inspection fails
      } finally {
        if (active) {
          setInitialized(true);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [verifyFiles]);

  const updateTask = useCallback((id: string, patch: Partial<DownloadTask>) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: Date.now() } : t))
    );
  }, []);

  const runDownloadWorker = useCallback(
    async (taskId: string) => {
      const task = tasksRef.current.find((t) => t.id === taskId);
      if (!task) return;
      if (!canDownloadTrack(task.track)) {
        updateTask(taskId, {
          status: 'failed',
          speedBps: 0,
          error: 'This source does not authorize offline downloads.',
        });
        return;
      }

      pauseIntentRef.current.delete(taskId);
      cancelIntentRef.current.delete(taskId);
      const controller = new AbortController();
      controllersRef.current.set(taskId, controller);

      let partial = await getPartialDownload(taskId);
      let existingBytes = partial?.blob.size || 0;
      let mimeType = partial?.mimeType || 'audio/mpeg';
      let expectedTotal = partial?.totalBytes || 0;

      updateTask(taskId, {
        status: 'downloading',
        error: undefined,
        downloadedBytes: existingBytes,
        totalBytes: expectedTotal,
        progress: expectedTotal > 0 ? Math.min(99, Math.round((existingBytes / expectedTotal) * 100)) : task.progress,
        speedBps: 0,
      });

      const initialExt = inferAudioExtension(mimeType, task.track.downloadUrl || task.track.streamUrl);
      const proxyUrl = buildProxyUrl(task.track, initialExt);

      const attemptFetch = async (offset: number): Promise<Response> => {
        const headers: Record<string, string> = {};
        if (offset > 0) headers.Range = `bytes=${offset}-`;
        return fetch(proxyUrl, { headers, signal: controller.signal });
      };

      try {
        let res = await attemptFetch(existingBytes);

        // If server rejects Range (e.g. offset past EOF), restart cleanly from 0
        if (res.status === 416 && existingBytes > 0) {
          await deletePartialDownload(taskId);
          partial = null;
          existingBytes = 0;
          res = await attemptFetch(0);
        }

        if (!res.ok && res.status !== 206) {
          let errMsg = `Download failed (HTTP ${res.status})`;
          try {
            const j = await res.json();
            if (j?.error) errMsg = String(j.error);
          } catch {
            // keep generic HTTP message
          }
          throw new Error(errMsg);
        }

        const ct = res.headers.get('content-type') || '';
        if (ct && !ct.includes('application/json')) mimeType = ct.split(';')[0].trim();

        const supportsResume =
          res.status === 206 || (res.headers.get('accept-ranges') || '').includes('bytes');

        const contentRange = res.headers.get('content-range');
        const contentLength = Number(res.headers.get('content-length')) || 0;
        let chunks: BlobPart[] = [];

        if (res.status === 206 && partial && existingBytes > 0) {
          chunks.push(partial.blob);
          const match = contentRange?.match(/\/(\d+)$/);
          expectedTotal = match ? Number(match[1]) : existingBytes + contentLength;
        } else {
          // Fresh full response (200) — reset partial buffer safely
          existingBytes = 0;
          expectedTotal = contentLength;
        }

        const ext = inferAudioExtension(mimeType, task.track.downloadUrl || task.track.streamUrl);
        updateTask(taskId, {
          supportsResume,
          mimeType,
          ext,
          totalBytes: expectedTotal,
        });

        const reader = res.body?.getReader();
        if (!reader) {
          throw new Error('Streaming response body unavailable.');
        }

        let receivedBytes = existingBytes;
        let lastTick = performance.now();
        let lastBytes = receivedBytes;
        let lastPersistBytes = receivedBytes;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            chunks.push(value);
            receivedBytes += value.byteLength;
            const now = performance.now();
            const dt = (now - lastTick) / 1000;
            if (dt >= 0.35) {
              const speedBps = (receivedBytes - lastBytes) / dt;
              const pct =
                expectedTotal > 0
                  ? Math.min(99, Math.round((receivedBytes / expectedTotal) * 100))
                  : 0;
              updateTask(taskId, {
                downloadedBytes: receivedBytes,
                totalBytes: expectedTotal,
                progress: pct,
                speedBps,
              });
              lastTick = now;
              lastBytes = receivedBytes;
            }
            // Periodically checkpoint partial blob (~768 KB) for crash/restart resume
            if (supportsResume && receivedBytes - lastPersistBytes >= 768 * 1024) {
              const snapBlob = new Blob(chunks, { type: mimeType });
              await savePartialDownload(taskId, {
                blob: snapBlob,
                totalBytes: expectedTotal,
                mimeType,
                updatedAt: Date.now(),
              });
              lastPersistBytes = receivedBytes;
            }
          }
        }

        if (pauseIntentRef.current.has(taskId)) {
          const partialBlob = new Blob(chunks, { type: mimeType });
          await savePartialDownload(taskId, {
            blob: partialBlob,
            totalBytes: expectedTotal,
            mimeType,
            updatedAt: Date.now(),
          });
          updateTask(taskId, {
            status: 'paused',
            downloadedBytes: partialBlob.size,
            speedBps: 0,
            progress:
              expectedTotal > 0
                ? Math.min(99, Math.round((partialBlob.size / expectedTotal) * 100))
                : 0,
          });
          return;
        }

        if (cancelIntentRef.current.has(taskId)) {
          await deletePartialDownload(taskId);
          updateTask(taskId, {
            status: 'cancelled',
            downloadedBytes: 0,
            progress: 0,
            speedBps: 0,
          });
          return;
        }

        const finalBlob = new Blob(chunks, { type: mimeType });
        if (finalBlob.size === 0) {
          throw new Error('Downloaded file was empty. Please retry.');
        }

        // Fetch permitted artwork non-blockingly
        let artworkBlob: Blob | null = null;
        if (settingsRef.current.downloadArtwork && task.track.artwork) {
          try {
            const artRes = await fetch(
              `/api/download/artwork?provider=${encodeURIComponent(task.track.provider)}&id=${encodeURIComponent(task.track.id)}&url=${encodeURIComponent(task.track.artwork)}`,
              { signal: AbortSignal.timeout(6000) }
            );
            if (artRes.ok) {
              const b = await artRes.blob();
              if (b.type.startsWith('image/') && b.size > 0) artworkBlob = b;
            }
          } catch {
            // Audio download still succeeds cleanly if artwork isn't available
          }
        }

        const finalExt = inferAudioExtension(mimeType, task.track.downloadUrl || task.track.streamUrl);
        const relativePath = buildRelativePath(
          task.track,
          finalExt,
          settingsRef.current.organizeByArtistAlbum
        );

        let localPath: string | undefined;
        let storageMode: 'electron-disk' | 'indexeddb' = 'indexeddb';
        const bridge = getElectronBridge();

        if (bridge?.saveDownloadedFile) {
          const buf = await finalBlob.arrayBuffer();
          const saved = await bridge.saveDownloadedFile({
            relativePath,
            bytes: new Uint8Array(buf),
          });
          if (!saved.ok || !saved.localPath) {
            throw new Error(saved.error || 'Could not save audio file to the selected desktop folder.');
          }
          localPath = saved.localPath;
          storageMode = 'electron-disk';
        }

        const completedAt = Date.now();
        const syncedTrack: Track = {
          ...task.track,
          offlineAvailable: true,
          fileMissing: false,
          downloadedAt: completedAt,
          downloadedSize: finalBlob.size,
        };

        const record: DownloadedTrack = {
          id: task.id,
          track: syncedTrack,
          downloadedAt: completedAt,
          fileSize: finalBlob.size,
          mimeType,
          ext: finalExt,
          relativePath,
          localPath,
          hasBlob: storageMode === 'indexeddb',
          artworkStored: Boolean(artworkBlob),
          fileMissing: false,
          storageMode,
        };

        await saveOfflineTrack(
          record,
          storageMode === 'indexeddb' ? finalBlob : null,
          artworkBlob
        );
        await deletePartialDownload(taskId);

        if (artworkBlob && artworkBlob.size > 0) {
          const artUrl = URL.createObjectURL(artworkBlob);
          setOfflineArtworkUrls((prev) => ({ ...prev, [record.id]: artUrl }));
        }

        setOfflineTracks((prev) => {
          const next = [record, ...prev.filter((r) => r.id !== record.id)];
          offlineTracksRef.current = next;
          void refreshStorageStats(next);
          return next;
        });

        updateTask(taskId, {
          status: 'completed',
          progress: 100,
          downloadedBytes: finalBlob.size,
          totalBytes: finalBlob.size,
          speedBps: 0,
          completedAt,
          relativePath,
          localPath,
          mimeType,
          ext: finalExt,
          error: undefined,
        });

        onSyncComplete?.(record);
        onNotify?.(`Downloaded "${task.track.title}" for offline playback`);
      } catch (err: any) {
        if (pauseIntentRef.current.has(taskId)) {
          // Best-effort save partial state already persisted during loop
          const savedPartial = await getPartialDownload(taskId);
          updateTask(taskId, {
            status: 'paused',
            speedBps: 0,
            downloadedBytes: savedPartial?.blob.size ?? existingBytes,
            error: undefined,
          });
        } else if (cancelIntentRef.current.has(taskId)) {
          await deletePartialDownload(taskId);
          updateTask(taskId, {
            status: 'cancelled',
            progress: 0,
            downloadedBytes: 0,
            speedBps: 0,
            error: undefined,
          });
        } else if (err?.name === 'AbortError') {
          updateTask(taskId, {
            status: 'paused',
            speedBps: 0,
          });
        } else {
          updateTask(taskId, {
            status: 'failed',
            speedBps: 0,
            error: err instanceof Error ? err.message : 'Download interrupted.',
          });
          onNotify?.(`Download failed for "${task.track.title}"`);
        }
      } finally {
        controllersRef.current.delete(taskId);
        pauseIntentRef.current.delete(taskId);
        cancelIntentRef.current.delete(taskId);
      }
    },
    [onNotify, onSyncComplete, refreshStorageStats, updateTask]
  );

  // Queue pump loop
  useEffect(() => {
    if (!initialized) return;
    const activeCount = tasks.filter((t) => t.status === 'downloading').length;
    const availableSlots = settings.maxConcurrent - activeCount;
    if (availableSlots <= 0) return;

    const queued = tasks
      .filter((t) => t.status === 'queued' && !controllersRef.current.has(t.id))
      .slice(0, availableSlots);

    queued.forEach((t) => {
      void runDownloadWorker(t.id);
    });
  }, [initialized, runDownloadWorker, settings.maxConcurrent, tasks]);

  const enqueueDownload = useCallback(
    (track: Track) => {
      if (!canDownloadTrack(track)) {
        onNotify?.('Downloads are not permitted for this source (e.g. YouTube, Spotify, or 30s previews).');
        return false;
      }

      // Duplicate prevention: check existing completed non-missing download
      const existingOffline = offlineTracksRef.current.find((r) => r.id === track.id);
      if (existingOffline && !existingOffline.fileMissing) {
        onNotify?.(`"${track.title}" is already downloaded for offline playback.`);
        return false;
      }

      // Duplicate prevention: check active queue
      const existingTask = tasksRef.current.find((t) => t.id === track.id);
      if (existingTask) {
        if (existingTask.status === 'queued' || existingTask.status === 'downloading') {
          onNotify?.(`"${track.title}" is already in your Download Queue.`);
          return false;
        }
        if (existingTask.status === 'paused' || existingTask.status === 'failed' || existingTask.status === 'cancelled') {
          updateTask(existingTask.id, { status: 'queued', error: undefined });
          onNotify?.(`Resuming "${track.title}" in Download Queue.`);
          return true;
        }
      }

      const now = Date.now();
      const newTask: DownloadTask = {
        id: track.id,
        track,
        status: 'queued',
        progress: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        speedBps: 0,
        supportsResume: true,
        createdAt: now,
        updatedAt: now,
      };
      setTasks((prev) => [newTask, ...prev.filter((t) => t.id !== track.id)]);
      onNotify?.(`Added "${track.title}" to Download Queue`);
      return true;
    },
    [onNotify, updateTask]
  );

  const pauseDownload = useCallback(
    (id: string) => {
      const task = tasksRef.current.find((t) => t.id === id);
      if (!task) return;
      if (task.status === 'queued') {
        updateTask(id, { status: 'paused', speedBps: 0 });
        return;
      }
      if (task.status === 'downloading') {
        pauseIntentRef.current.add(id);
        controllersRef.current.get(id)?.abort();
      }
    },
    [updateTask]
  );

  const resumeDownload = useCallback(
    (id: string) => {
      const task = tasksRef.current.find((t) => t.id === id);
      if (!task) return;
      if (task.status === 'paused' || task.status === 'failed' || task.status === 'cancelled') {
        updateTask(id, { status: 'queued', error: undefined });
      }
    },
    [updateTask]
  );

  const cancelDownload = useCallback(
    async (id: string) => {
      const task = tasksRef.current.find((t) => t.id === id);
      if (!task) return;
      if (task.status === 'downloading') {
        cancelIntentRef.current.add(id);
        controllersRef.current.get(id)?.abort();
      } else {
        await deletePartialDownload(id);
        updateTask(id, {
          status: 'cancelled',
          progress: 0,
          downloadedBytes: 0,
          speedBps: 0,
          error: undefined,
        });
      }
    },
    [updateTask]
  );

  const retryDownload = useCallback(
    async (id: string) => {
      await deletePartialDownload(id);
      updateTask(id, {
        status: 'queued',
        progress: 0,
        downloadedBytes: 0,
        speedBps: 0,
        error: undefined,
      });
    },
    [updateTask]
  );

  const removeTask = useCallback(async (id: string) => {
    const task = tasksRef.current.find((t) => t.id === id);
    if (task?.status === 'downloading') {
      cancelIntentRef.current.add(id);
      controllersRef.current.get(id)?.abort();
    }
    await deletePartialDownload(id);
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pauseAll = useCallback(() => {
    tasksRef.current.forEach((t) => {
      if (t.status === 'queued' || t.status === 'downloading') {
        pauseDownload(t.id);
      }
    });
    onNotify?.('Paused all active downloads');
  }, [onNotify, pauseDownload]);

  const resumeAll = useCallback(() => {
    let count = 0;
    setTasks((prev) =>
      prev.map((t) => {
        if (t.status === 'paused' || t.status === 'failed') {
          count++;
          return { ...t, status: 'queued', error: undefined, updatedAt: Date.now() };
        }
        return t;
      })
    );
    if (count > 0) onNotify?.(`Resumed ${count} download${count > 1 ? 's' : ''}`);
  }, [onNotify]);

  const clearCompleted = useCallback(() => {
    setTasks((prev) =>
      prev.filter((t) => t.status !== 'completed' && t.status !== 'cancelled')
    );
    onNotify?.('Cleared completed and cancelled entries');
  }, [onNotify]);

  const removeDownloaded = useCallback(
    async (id: string) => {
      const rec = offlineTracksRef.current.find((r) => r.id === id);
      const cached = objectUrlCacheRef.current.get(id);
      if (cached) {
        if (cached.audioUrl) URL.revokeObjectURL(cached.audioUrl);
        if (cached.artworkUrl) URL.revokeObjectURL(cached.artworkUrl);
        objectUrlCacheRef.current.delete(id);
      }
      if (artworkUrlsRef.current[id]) {
        URL.revokeObjectURL(artworkUrlsRef.current[id]);
        setOfflineArtworkUrls((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
      if (rec?.localPath) {
        try {
          await getElectronBridge()?.deleteDownloadedFile?.(rec.localPath);
        } catch {
          // ignore disk removal errors
        }
      }
      await deleteOfflineTrack(id);
      setOfflineTracks((prev) => {
        const next = prev.filter((r) => r.id !== id);
        offlineTracksRef.current = next;
        void refreshStorageStats(next);
        return next;
      });
      setTasks((prev) => prev.filter((t) => !(t.id === id && t.status === 'completed')));
      onSyncRemove?.(id, 'removed');
      onNotify?.(`Removed offline copy${rec ? ` of "${rec.track.title}"` : ''}`);
    },
    [onNotify, onSyncRemove, refreshStorageStats]
  );

  const redownloadTrack = useCallback(
    async (record: DownloadedTrack) => {
      await removeDownloaded(record.id);
      enqueueDownload(record.track);
    },
    [enqueueDownload, removeDownloaded]
  );

  const selectStorageFolder = useCallback(async () => {
    const bridge = getElectronBridge();
    if (!bridge?.selectDownloadFolder) {
      onNotify?.('Folder selection is available in the PREMBEATS Windows Desktop app. Web preview uses persistent browser offline storage.');
      return;
    }
    const res = await bridge.selectDownloadFolder();
    if (res?.folderPath && !res.canceled) {
      setSettings((prev) => ({ ...prev, folderPath: res.folderPath! }));
      await refreshStorageStats();
      onNotify?.(`Download folder updated to ${res.folderPath}`);
    }
  }, [onNotify, refreshStorageStats]);

  const openStorageFolder = useCallback(
    async (targetPath?: string) => {
      const bridge = getElectronBridge();
      if (!bridge?.openDownloadFolder) {
        onNotify?.('Opening local folders is available in the PREMBEATS Windows Desktop app.');
        return;
      }
      const res = await bridge.openDownloadFolder(targetPath);
      if (!res?.ok) {
        onNotify?.(res?.error || 'Unable to open download folder.');
      }
    },
    [onNotify]
  );

  const updateSettings = useCallback((patch: Partial<DownloadSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  /**
   * Resolves a genuine offline playable Track (with blob: audio & optional artwork URLs)
   * if the track is downloaded and its local blob/file still exists.
   */
  const resolveOfflineTrack = useCallback(
    async (trackId: string): Promise<{ track: Track | null; missing: boolean }> => {
      const rec = offlineTracksRef.current.find((r) => r.id === trackId);
      if (!rec) return { track: null, missing: false };

      const cached = objectUrlCacheRef.current.get(trackId);
      if (cached && !rec.fileMissing) {
        return {
          track: {
            ...rec.track,
            streamUrl: cached.audioUrl,
            artwork: cached.artworkUrl || rec.track.artwork,
            playbackType: 'local',
            offlineAvailable: true,
            fileMissing: false,
          },
          missing: false,
        };
      }

      let audioBlob: Blob | null = null;
      const bridge = getElectronBridge();
      if (rec.storageMode === 'electron-disk' && rec.localPath && bridge?.readDownloadedFile) {
        const bytes = await bridge.readDownloadedFile(rec.localPath);
        if (bytes && bytes.byteLength > 0) {
          audioBlob = new Blob([bytes], { type: rec.mimeType || 'audio/mpeg' });
        }
      } else {
        audioBlob = await getOfflineBlob(trackId);
      }

      if (!audioBlob || audioBlob.size === 0) {
        const nextRec = { ...rec, fileMissing: true };
        await updateOfflineTrackMeta(nextRec);
        setOfflineTracks((prev) => prev.map((r) => (r.id === trackId ? nextRec : r)));
        return { track: null, missing: true };
      }

      const audioUrl = URL.createObjectURL(audioBlob);
      let artworkUrl: string | undefined;
      if (rec.artworkStored) {
        const artBlob = await getOfflineArtworkBlob(trackId);
        if (artBlob) artworkUrl = URL.createObjectURL(artBlob);
      }

      objectUrlCacheRef.current.set(trackId, { audioUrl, artworkUrl });
      return {
        track: {
          ...rec.track,
          streamUrl: audioUrl,
          artwork: artworkUrl || rec.track.artwork,
          playbackType: 'local',
          offlineAvailable: true,
          fileMissing: false,
        },
        missing: false,
      };
    },
    []
  );

  const downloadedIds = useMemo(
    () => new Set(offlineTracks.filter((r) => !r.fileMissing).map((r) => r.id)),
    [offlineTracks]
  );

  const missingIds = useMemo(
    () => new Set(offlineTracks.filter((r) => r.fileMissing).map((r) => r.id)),
    [offlineTracks]
  );

  const activeTaskMap = useMemo(() => {
    const map = new Map<string, DownloadTask>();
    tasks.forEach((t) => {
      if (t.status === 'queued' || t.status === 'downloading' || t.status === 'paused' || t.status === 'failed') {
        map.set(t.id, t);
      }
    });
    return map;
  }, [tasks]);

  const activeCount = useMemo(
    () => tasks.filter((t) => t.status === 'downloading' || t.status === 'queued').length,
    [tasks]
  );

  return {
    isElectron,
    settings,
    updateSettings,
    tasks,
    offlineTracks,
    storageStats,
    offlineArtworkUrls,
    downloadedIds,
    missingIds,
    activeTaskMap,
    activeCount,
    enqueueDownload,
    pauseDownload,
    resumeDownload,
    cancelDownload,
    retryDownload,
    removeTask,
    pauseAll,
    resumeAll,
    clearCompleted,
    removeDownloaded,
    redownloadTrack,
    verifyFiles,
    selectStorageFolder,
    openStorageFolder,
    resolveOfflineTrack,
  };
}
