export type PlaybackMode = 'sequence' | 'repeat-one' | 'shuffle';

export type ThemeId = 'morandi-blue' | 'morandi-rose' | 'morandi-oat' | 'morandi-sage';

export const EQ_BANDS = [
  { freq: 20, label: '20Hz' },
  { freq: 60, label: '60Hz' },
  { freq: 120, label: '120Hz' },
  { freq: 250, label: '250Hz' },
  { freq: 500, label: '500Hz' },
  { freq: 800, label: '800Hz' },
  { freq: 1000, label: '1K' },
  { freq: 2000, label: '2K' },
  { freq: 3500, label: '3.5K' },
  { freq: 6000, label: '6K' },
  { freq: 8000, label: '8K' },
  { freq: 10000, label: '10K' },
  { freq: 12000, label: '12K' },
  { freq: 15000, label: '15K' },
  { freq: 20000, label: '20K' },
] as const;

export const EQ_MIN_DB = -12;
export const EQ_MAX_DB = 12;

export function normalizeEqBands(bands?: number[]): number[] {
  return EQ_BANDS.map((_, idx) => {
    const val = bands?.[idx];
    if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
    return Math.max(EQ_MIN_DB, Math.min(EQ_MAX_DB, Math.round(val * 10) / 10));
  });
}

export function isEqModified(bands?: number[], enabled = true): boolean {
  if (!enabled || !bands) return false;
  return bands.some((v) => Math.abs(v) >= 0.1);
}

export interface Track {
  id: string;
  originalName: string;
  parsedTitle: string;
  customTitle: string | null;
  relativePath: string;
  size: number;
  mimeType: string;
  duration: number | null;
  volumeGain: number; // 0.0 to 2.0 (1.0 = 100%)
  muted: boolean;
  loudnessDb: number | null; // Integrated/RMS loudness in dBFS
  peakDb: number | null;
  analyzed: boolean;
  addedAt: number;
  inLibrary?: boolean; // false when cleared from "All Library" while still kept in playlists
  eqBands?: number[]; // 15-band EQ gains (-12 to +12 dB)
  eqEnabled?: boolean;
}

export interface PlaylistFolder {
  id: string;
  name: string;
  parentId: string | null;
  trackIds: string[];
  normalizeEnabled: boolean;
  volumeOffsetDb: number; // -12 to +12 dB
  createdAt: number;
  updatedAt: number;
}

export interface BackupTrackMeta {
  id: string;
  originalName: string;
  relativePath: string;
  size: number;
  customTitle: string | null;
  volumeGain: number;
  muted: boolean;
  loudnessDb: number | null;
  peakDb: number | null;
  eqBands?: number[];
  eqEnabled?: boolean;
}

export interface GlobalEqConfig {
  bands: number[];
  enabled: boolean;
}

export interface BackupData {
  version: 1;
  app: 'PulseDeck';
  exportedAt: string;
  tracks: BackupTrackMeta[];
  folders: PlaylistFolder[];
  globalEq?: GlobalEqConfig;
}

export interface AudioMeterData {
  rmsLevel: number; // 0..1
  peakLevel: number; // 0..1
  db: number; // -60..0
  bins: Uint8Array;
}

export const ALL_LIBRARY_ID = '__all_library__';
export const PLAY_QUEUE_ID = '__play_queue__';
