export type PlaybackMode = 'sequence' | 'repeat-one' | 'shuffle';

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
}

export interface BackupData {
  version: 1;
  app: 'PulseDeck';
  exportedAt: string;
  tracks: BackupTrackMeta[];
  folders: PlaylistFolder[];
}

export interface AudioMeterData {
  rmsLevel: number; // 0..1
  peakLevel: number; // 0..1
  db: number; // -60..0
  bins: Uint8Array;
}

export const ALL_LIBRARY_ID = '__all_library__';
