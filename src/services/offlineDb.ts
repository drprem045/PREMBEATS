import { DownloadedTrack } from '../types';

const DB_NAME = 'prembeats_offline_db_v1';
const DB_VERSION = 1;
const STORE_TRACKS = 'tracks';
const STORE_BLOBS = 'blobs';
const STORE_ARTWORK = 'artwork';
const STORE_PARTIALS = 'partials';

export interface PartialDownloadEntry {
  blob: Blob;
  totalBytes: number;
  mimeType: string;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openOfflineDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
      if (!db.objectStoreNames.contains(STORE_ARTWORK)) {
        db.createObjectStore(STORE_ARTWORK);
      }
      if (!db.objectStoreNames.contains(STORE_PARTIALS)) {
        db.createObjectStore(STORE_PARTIALS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open offline storage database.'));
    };
  });
  return dbPromise;
}

function wrapReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed.'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
  });
}

export async function saveOfflineTrack(
  record: DownloadedTrack,
  audioBlob?: Blob | null,
  artworkBlob?: Blob | null
): Promise<void> {
  const db = await openOfflineDb();
  const stores = [STORE_TRACKS];
  if (audioBlob) stores.push(STORE_BLOBS);
  if (artworkBlob) stores.push(STORE_ARTWORK);
  const tx = db.transaction(stores, 'readwrite');
  tx.objectStore(STORE_TRACKS).put(record);
  if (audioBlob) {
    tx.objectStore(STORE_BLOBS).put(audioBlob, record.id);
  }
  if (artworkBlob) {
    tx.objectStore(STORE_ARTWORK).put(artworkBlob, record.id);
  }
  await txDone(tx);
}

export async function updateOfflineTrackMeta(record: DownloadedTrack): Promise<void> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_TRACKS, 'readwrite');
  tx.objectStore(STORE_TRACKS).put(record);
  await txDone(tx);
}

export async function getAllOfflineTracks(): Promise<DownloadedTrack[]> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_TRACKS, 'readonly');
    const items = await wrapReq(tx.objectStore(STORE_TRACKS).getAll());
    return (items || []).sort(
      (a: DownloadedTrack, b: DownloadedTrack) => b.downloadedAt - a.downloadedAt
    );
  } catch {
    return [];
  }
}

export async function getOfflineBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const result = await wrapReq(tx.objectStore(STORE_BLOBS).get(id));
    return result instanceof Blob ? result : null;
  } catch {
    return null;
  }
}

export async function getOfflineArtworkBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_ARTWORK, 'readonly');
    const result = await wrapReq(tx.objectStore(STORE_ARTWORK).get(id));
    return result instanceof Blob ? result : null;
  } catch {
    return null;
  }
}

export async function hasOfflineBlob(id: string): Promise<boolean> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const key = await wrapReq(tx.objectStore(STORE_BLOBS).getKey(id));
    return key !== undefined;
  } catch {
    return false;
  }
}

export async function deleteOfflineTrack(id: string): Promise<void> {
  const db = await openOfflineDb();
  const tx = db.transaction([STORE_TRACKS, STORE_BLOBS, STORE_ARTWORK, STORE_PARTIALS], 'readwrite');
  tx.objectStore(STORE_TRACKS).delete(id);
  tx.objectStore(STORE_BLOBS).delete(id);
  tx.objectStore(STORE_ARTWORK).delete(id);
  tx.objectStore(STORE_PARTIALS).delete(id);
  await txDone(tx);
}

export async function savePartialDownload(
  id: string,
  entry: PartialDownloadEntry
): Promise<void> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_PARTIALS, 'readwrite');
  tx.objectStore(STORE_PARTIALS).put(entry, id);
  await txDone(tx);
}

export async function getPartialDownload(id: string): Promise<PartialDownloadEntry | null> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_PARTIALS, 'readonly');
    const res = await wrapReq(tx.objectStore(STORE_PARTIALS).get(id));
    if (res && res.blob instanceof Blob) {
      return res as PartialDownloadEntry;
    }
    return null;
  } catch {
    return null;
  }
}

export async function deletePartialDownload(id: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_PARTIALS, 'readwrite');
    tx.objectStore(STORE_PARTIALS).delete(id);
    await txDone(tx);
  } catch {
    // ignore cleanup failure
  }
}

export async function getOfflineStorageEstimate(): Promise<{
  tracksBytes: number;
  browserQuota?: number;
  browserUsage?: number;
}> {
  const records = await getAllOfflineTracks();
  const tracksBytes = records
    .filter((r) => !r.fileMissing)
    .reduce((sum, r) => sum + (r.fileSize || 0), 0);
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return {
        tracksBytes,
        browserQuota: est.quota,
        browserUsage: est.usage,
      };
    }
  } catch {
    // ignore quota estimate error
  }
  return { tracksBytes };
}
