const DB_NAME = 'reelflow_videos_db';
const DB_VERSION = 1;
const VIDEO_STORE = 'videos';
const HANDLE_STORE = 'handles';
const FOLDER_KEY = 'local_folder';

export interface StoredVideoRecord {
  cardId: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: number;
}

export interface StorageUsageInfo {
  videoCount: number;
  videoBytes: number;
  quotaBytes: number;
  usageBytes: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(VIDEO_STORE)) {
        db.createObjectStore(VIDEO_STORE, { keyPath: 'cardId' });
      }
      if (!db.objectStoreNames.contains(HANDLE_STORE)) {
        db.createObjectStore(HANDLE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

export async function saveVideoBlob(record: StoredVideoRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VIDEO_STORE, 'readwrite');
    tx.objectStore(VIDEO_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to store video'));
  });
}

export async function getVideoBlob(cardId: string): Promise<StoredVideoRecord | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VIDEO_STORE, 'readonly');
    const req = tx.objectStore(VIDEO_STORE).get(cardId);
    req.onsuccess = () => resolve((req.result as StoredVideoRecord) || null);
    req.onerror = () => reject(req.error || new Error('Failed to read video'));
  });
}

export async function deleteVideoBlob(cardId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VIDEO_STORE, 'readwrite');
    tx.objectStore(VIDEO_STORE).delete(cardId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete video'));
  });
}

export async function getStorageUsageInfo(): Promise<StorageUsageInfo> {
  let videoCount = 0;
  let videoBytes = 0;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(VIDEO_STORE, 'readonly');
      const req = tx.objectStore(VIDEO_STORE).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const val = cursor.value as StoredVideoRecord;
          videoCount += 1;
          videoBytes += val?.sizeBytes || val?.blob?.size || 0;
          cursor.continue();
        } else {
          resolve();
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback quietly if IndexedDB cursor fails
  }

  let quotaBytes = 0;
  let usageBytes = videoBytes;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      quotaBytes = estimate.quota || 0;
      usageBytes = estimate.usage || videoBytes;
    } catch {
      // ignore
    }
  }

  return { videoCount, videoBytes, quotaBytes, usageBytes };
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  const val = bytes / Math.pow(k, i);
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(val >= 10 ? 1 : 2)} ${sizes[i]}`;
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

export async function saveDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HANDLE_STORE, 'readwrite');
    tx.objectStore(HANDLE_STORE).put(handle, FOLDER_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(HANDLE_STORE, 'readonly');
      const req = tx.objectStore(HANDLE_STORE).get(FOLDER_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearDirectoryHandle(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HANDLE_STORE, 'readwrite');
    tx.objectStore(HANDLE_STORE).delete(FOLDER_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function ensureFolderPermission(
  handle: FileSystemDirectoryHandle,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<boolean> {
  try {
    const h = handle as FileSystemDirectoryHandle & {
      queryPermission?: (opts: { mode: string }) => Promise<PermissionState>;
      requestPermission?: (opts: { mode: string }) => Promise<PermissionState>;
    };
    if (!h.queryPermission) return true;
    const current = await h.queryPermission({ mode });
    if (current === 'granted') return true;
    if (h.requestPermission) {
      const next = await h.requestPermission({ mode });
      return next === 'granted';
    }
    return false;
  } catch {
    return false;
  }
}

function sanitizeSafeFileName(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-').slice(0, 120);
}

export async function writeVideoToLinkedFolder(
  handle: FileSystemDirectoryHandle,
  fileName: string,
  blob: Blob
): Promise<string> {
  const ok = await ensureFolderPermission(handle, 'readwrite');
  if (!ok) {
    throw new Error('Write permission to the linked folder was declined.');
  }
  const safeName = sanitizeSafeFileName(fileName);
  const fileHandle = await handle.getFileHandle(safeName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
  return safeName;
}

export async function readVideoFromLinkedFolder(
  handle: FileSystemDirectoryHandle,
  fileName: string
): Promise<File | null> {
  try {
    const ok = await ensureFolderPermission(handle, 'read');
    if (!ok) return null;
    const safeName = sanitizeSafeFileName(fileName);
    const fileHandle = await handle.getFileHandle(safeName, { create: false });
    return await fileHandle.getFile();
  } catch {
    return null;
  }
}
