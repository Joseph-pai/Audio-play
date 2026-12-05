import type { Track } from '../types';

const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.wav',
  '.ogg',
  '.flac',
  '.m4a',
  '.aac',
  '.opus',
  '.webm',
  '.aiff',
  '.aif',
]);

export interface ScannedAudioItem {
  id: string;
  originalName: string;
  parsedTitle: string;
  relativePath: string;
  size: number;
  mimeType: string;
  file?: File;
  fileHandle?: FileSystemFileHandle;
}

export function isAudioFileName(name: string, mimeType = ''): boolean {
  if (mimeType.startsWith('audio/')) return true;
  const dot = name.lastIndexOf('.');
  if (dot === -1) return false;
  return AUDIO_EXTENSIONS.has(name.slice(dot).toLowerCase());
}

export function stripExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.slice(0, dot) : filename;
}

export function buildTrackId(relativePath: string, originalName: string, size: number): string {
  const normalizedPath = relativePath.trim().toLowerCase();
  if (normalizedPath) {
    return `path::${normalizedPath}`;
  }
  return `file::${originalName.toLowerCase()}::${size}`;
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

type DirHandleWithEntries = FileSystemDirectoryHandle & {
  entries: () => AsyncIterableIterator<[string, FileSystemHandle]>;
};

async function walkDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  prefix: string,
  results: ScannedAudioItem[]
): Promise<void> {
  for await (const [name, entry] of (dirHandle as DirHandleWithEntries).entries()) {
    if (name.startsWith('.')) continue;
    const relPath = prefix ? `${prefix}/${name}` : name;
    if (entry.kind === 'directory') {
      await walkDirectoryHandle(entry as FileSystemDirectoryHandle, relPath, results);
    } else if (entry.kind === 'file') {
      const fileHandle = entry as FileSystemFileHandle;
      const file = await fileHandle.getFile();
      if (!isAudioFileName(file.name, file.type)) continue;
      results.push({
        id: buildTrackId(relPath, file.name, file.size),
        originalName: file.name,
        parsedTitle: stripExtension(file.name),
        relativePath: relPath,
        size: file.size,
        mimeType: file.type || 'audio/mpeg',
        file,
        fileHandle,
      });
    }
  }
}

export async function pickAndScanDirectory(): Promise<{
  rootHandle: FileSystemDirectoryHandle;
  items: ScannedAudioItem[];
}> {
  const picker = (window as unknown as {
    showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
  }).showDirectoryPicker;

  const rootHandle = await picker({ mode: 'read' });
  const items: ScannedAudioItem[] = [];
  await walkDirectoryHandle(rootHandle, rootHandle.name, items);
  return { rootHandle, items };
}

export async function scanExistingDirectoryHandle(
  rootHandle: FileSystemDirectoryHandle,
  requestIfNeeded: boolean
): Promise<{ granted: boolean; items: ScannedAudioItem[] }> {
  type PermHandle = FileSystemDirectoryHandle & {
    queryPermission: (desc: { mode: 'read' }) => Promise<PermissionState>;
    requestPermission: (desc: { mode: 'read' }) => Promise<PermissionState>;
  };
  const permHandle = rootHandle as PermHandle;

  let state = await permHandle.queryPermission({ mode: 'read' });
  if (state !== 'granted' && requestIfNeeded) {
    state = await permHandle.requestPermission({ mode: 'read' });
  }
  if (state !== 'granted') {
    return { granted: false, items: [] };
  }

  const items: ScannedAudioItem[] = [];
  await walkDirectoryHandle(rootHandle, rootHandle.name, items);
  return { granted: true, items };
}

export function scanFileList(fileList: FileList): ScannedAudioItem[] {
  const items: ScannedAudioItem[] = [];
  for (let i = 0; i < fileList.length; i++) {
    const file = fileList[i];
    if (!isAudioFileName(file.name, file.type)) continue;
    const relPath =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    items.push({
      id: buildTrackId(relPath, file.name, file.size),
      originalName: file.name,
      parsedTitle: stripExtension(file.name),
      relativePath: relPath,
      size: file.size,
      mimeType: file.type || 'audio/mpeg',
      file,
    });
  }
  return items;
}

export function extractRootFolderName(items: ScannedAudioItem[]): string | null {
  for (const item of items) {
    const slash = item.relativePath.indexOf('/');
    if (slash > 0) {
      return item.relativePath.slice(0, slash);
    }
  }
  return null;
}

export function mergeScannedTracks(
  existingTracks: Track[],
  scanned: ScannedAudioItem[]
): {
  mergedTracks: Track[];
  runtimeFiles: Map<string, File>;
  resolvedTrackIds: string[];
} {
  const byId = new Map<string, Track>();
  const byNameSize = new Map<string, Track>();

  for (const t of existingTracks) {
    byId.set(t.id, t);
    byNameSize.set(`${t.originalName.toLowerCase()}::${t.size}`, t);
  }

  const runtimeFiles = new Map<string, File>();
  const resolvedTrackIds: string[] = [];
  const now = Date.now();

  for (const item of scanned) {
    let matched = byId.get(item.id);
    if (!matched) {
      matched = byNameSize.get(`${item.originalName.toLowerCase()}::${item.size}`);
    }

    if (matched) {
      if (item.file) {
        runtimeFiles.set(matched.id, item.file);
      }
      const keepExistingFolderPath =
        matched.relativePath.includes('/') && !item.relativePath.includes('/');
      byId.set(matched.id, {
        ...matched,
        relativePath: keepExistingFolderPath
          ? matched.relativePath
          : item.relativePath || matched.relativePath,
        mimeType: item.mimeType || matched.mimeType,
        inLibrary: true,
      });
      resolvedTrackIds.push(matched.id);
    } else {
      const newTrack: Track = {
        id: item.id,
        originalName: item.originalName,
        parsedTitle: item.parsedTitle,
        customTitle: null,
        relativePath: item.relativePath,
        size: item.size,
        mimeType: item.mimeType,
        duration: null,
        volumeGain: 1.0,
        muted: false,
        loudnessDb: null,
        peakDb: null,
        analyzed: false,
        addedAt: now,
        inLibrary: true,
      };
      byId.set(newTrack.id, newTrack);
      if (item.file) {
        runtimeFiles.set(newTrack.id, item.file);
      }
      resolvedTrackIds.push(newTrack.id);
    }
  }

  const mergedTracks = Array.from(byId.values()).sort((a, b) =>
    (a.customTitle ?? a.parsedTitle).localeCompare(b.customTitle ?? b.parsedTitle, 'zh-Hant')
  );

  return { mergedTracks, runtimeFiles, resolvedTrackIds };
}
