import type { IMediaService, MediaUploadOptions, MediaUploadResult } from '../contracts';

/**
 * Local Demonstration Media Service using IndexedDB.
 * Note: Media uploaded here is stored locally in this browser's IndexedDB only,
 * NOT uploaded to Hostinger. Production Laravel will upload to server storage.
 */
const DB_NAME = 'yoginee_demo_media';
const STORE_NAME = 'files';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export class MockMediaService implements IMediaService {
  async uploadDetailed(file: File, options?: MediaUploadOptions): Promise<MediaUploadResult> {
    options?.onProgress?.(40);
    const url = await this.upload(file);
    options?.onProgress?.(100);
    return {
      url,
      path: url,
      mimeType: file.type,
      sizeBytes: file.size,
    };
  }

  async upload(file: File): Promise<string> {
    const dataUrl = await readFileAsDataUrl(file);
    try {
      const db = await openDB();
      const id = `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(dataUrl, id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // IndexedDB unavailable (e.g. restricted browsing); data URL still works in memory/storage
    }
    return dataUrl;
  }

  async delete(_url: string): Promise<void> {
    // No-op for inline data URLs in demo mode
  }
}
