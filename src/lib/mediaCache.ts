export interface CachedMediaRecord {
  messageId: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  savedAt: number;
}

export interface LocalMediaCacheStats {
  fileCount: number;
  totalBytes: number;
}

const DB_NAME = 'verdechat_media_cache';
const STORE_NAME = 'files';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function openCacheDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'messageId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open media cache'));
    };
  });
  return dbPromise;
}

// Keep object URLs alive per messageId for zero-flicker re-renders
const objectUrlCache = new Map<string, string>();

export function getCachedObjectUrl(messageId: string): string | null {
  return objectUrlCache.get(messageId) || null;
}

function registerObjectUrl(messageId: string, blob: Blob): string {
  const existing = objectUrlCache.get(messageId);
  if (existing) return existing;
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(messageId, url);
  return url;
}

export async function saveLocalMedia(record: CachedMediaRecord): Promise<string> {
  const url = registerObjectUrl(record.messageId, record.blob);
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback silently to in-memory object URL if IndexedDB quota is exceeded
  }
  return url;
}

export async function getLocalMedia(
  messageId: string,
): Promise<{ record: CachedMediaRecord; url: string } | null> {
  try {
    const db = await openCacheDb();
    const record = await new Promise<CachedMediaRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(messageId);
      req.onsuccess = () => resolve(req.result as CachedMediaRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record || !record.blob) return null;
    const url = registerObjectUrl(messageId, record.blob);
    return { record, url };
  } catch {
    return null;
  }
}

export async function deleteLocalMedia(messageId: string): Promise<void> {
  const existingUrl = objectUrlCache.get(messageId);
  if (existingUrl) {
    URL.revokeObjectURL(existingUrl);
    objectUrlCache.delete(messageId);
  }
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(messageId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function getLocalMediaStats(): Promise<LocalMediaCacheStats> {
  try {
    const db = await openCacheDb();
    return await new Promise<LocalMediaCacheStats>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as CachedMediaRecord[];
        const totalBytes = rows.reduce((sum, r) => sum + (r.sizeBytes || r.blob?.size || 0), 0);
        resolve({ fileCount: rows.length, totalBytes });
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return { fileCount: 0, totalBytes: 0 };
  }
}

export async function clearLocalMediaCache(): Promise<number> {
  const stats = await getLocalMediaStats();
  for (const url of objectUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  objectUrlCache.clear();
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
  return stats.totalBytes;
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64.replace(/\s+/g, ''));
  const len = binary.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}
