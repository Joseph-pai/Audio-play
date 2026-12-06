import type { PlaylistFolder, Track } from '../types';

const DB_NAME = 'pulsedeck-audio-db';
const DB_VERSION = 2;

const STORE_TRACKS = 'tracks';
const STORE_FOLDERS = 'folders';
const STORE_HANDLES = 'handles';
const STORE_SETTINGS = 'settings';
const STORE_AUDIO_FILES = 'audioFiles';

export interface CachedAudioFile {
  id: string;
  name: string;
  type: string;
  blob: Blob;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
        db.createObjectStore(STORE_FOLDERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO_FILES)) {
        db.createObjectStore(STORE_AUDIO_FILES, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function putManyInStore<T>(storeName: string, items: T[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function putInStore<T>(storeName: string, item: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: string, key: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export const db = {
  getAllTracks: () => getAllFromStore<Track>(STORE_TRACKS),
  saveTrack: (track: Track) => putInStore(STORE_TRACKS, track),
  saveTracks: (tracks: Track[]) => putManyInStore(STORE_TRACKS, tracks),
  deleteTrack: (id: string) => deleteFromStore(STORE_TRACKS, id),
  clearTracks: () => clearStore(STORE_TRACKS),

  getAllFolders: () => getAllFromStore<PlaylistFolder>(STORE_FOLDERS),
  saveFolder: (folder: PlaylistFolder) => putInStore(STORE_FOLDERS, folder),
  saveFolders: (folders: PlaylistFolder[]) => putManyInStore(STORE_FOLDERS, folders),
  deleteFolder: (id: string) => deleteFromStore(STORE_FOLDERS, id),
  clearFolders: () => clearStore(STORE_FOLDERS),

  async saveDirectoryHandle(id: string, handle: FileSystemDirectoryHandle): Promise<void> {
    await putInStore(STORE_HANDLES, { id, handle, savedAt: Date.now() });
  },

  async getDirectoryHandles(): Promise<Array<{ id: string; handle: FileSystemDirectoryHandle }>> {
    return getAllFromStore<{ id: string; handle: FileSystemDirectoryHandle }>(STORE_HANDLES);
  },

  async getSetting<T>(key: string): Promise<T | null> {
    const database = await openDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(STORE_SETTINGS, 'readonly');
      const req = tx.objectStore(STORE_SETTINGS).get(key);
      req.onsuccess = () => resolve(req.result ? (req.result.value as T) : null);
      req.onerror = () => reject(req.error);
    });
  },

  async saveSetting<T>(key: string, value: T): Promise<void> {
    await putInStore(STORE_SETTINGS, { key, value });
  },

  async saveAudioFiles(entries: Array<{ id: string; file: File }>): Promise<void> {
    if (entries.length === 0) return;
    const MAX_CACHED_AUDIO_BYTES = 150 * 1024 * 1024; // 150 MB per-file cache cap so large files remain available when screen locks
    for (const e of entries) {
      if (e.file.size > MAX_CACHED_AUDIO_BYTES) continue;
      try {
        const item: CachedAudioFile = {
          id: e.id,
          name: e.file.name,
          type: e.file.type || 'audio/mpeg',
          blob: e.file,
        };
        await putInStore(STORE_AUDIO_FILES, item);
      } catch {
        // Gracefully ignore storage quota errors on individual files
      }
    }
  },

  async getAllAudioFiles(): Promise<Map<string, File>> {
    try {
      const rows = await getAllFromStore<CachedAudioFile>(STORE_AUDIO_FILES);
      const map = new Map<string, File>();
      for (const row of rows) {
        const file =
          row.blob instanceof File
            ? row.blob
            : new File([row.blob], row.name, { type: row.type || 'audio/mpeg' });
        map.set(row.id, file);
      }
      return map;
    } catch {
      return new Map();
    }
  },

  async deleteAudioFile(id: string): Promise<void> {
    try {
      await deleteFromStore(STORE_AUDIO_FILES, id);
    } catch {
      // Ignore delete errors
    }
  },
};
