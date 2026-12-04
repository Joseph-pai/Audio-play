import type { Track } from '../types';

export interface LoudnessAnalysisResult {
  loudnessDb: number;
  peakDb: number;
  duration: number;
}

const MIN_DB = -60;

export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

export function gainToDb(gain: number): number {
  if (gain <= 0.0001) return -60;
  return 20 * Math.log10(gain);
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export async function analyzeTrackLoudness(
  file: File,
  sharedCtx?: AudioContext
): Promise<LoudnessAnalysisResult> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = sharedCtx ?? new AudioCtx();
  const shouldClose = !sharedCtx;
  try {
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);

    const numChannels = audioBuffer.numberOfChannels;
    const length = audioBuffer.length;
    const step = Math.max(1, Math.floor(length / 200000)); // Sample evenly for fast analysis on long tracks

    let sumSquares = 0;
    let sampleCount = 0;
    let peak = 0;

    for (let ch = 0; ch < numChannels; ch++) {
      const data = audioBuffer.getChannelData(ch);
      for (let i = 0; i < length; i += step) {
        const v = Math.abs(data[i]);
        if (v > peak) peak = v;
        sumSquares += data[i] * data[i];
        sampleCount++;
      }
    }

    const rms = sampleCount > 0 ? Math.sqrt(sumSquares / sampleCount) : 0;
    const loudnessDb = rms > 0.00001 ? clamp(20 * Math.log10(rms), MIN_DB, 0) : MIN_DB;
    const peakDb = peak > 0.00001 ? clamp(20 * Math.log10(peak), MIN_DB, 0) : MIN_DB;

    return {
      loudnessDb: Number(loudnessDb.toFixed(2)),
      peakDb: Number(peakDb.toFixed(2)),
      duration: audioBuffer.duration,
    };
  } finally {
    if (shouldClose) {
      await ctx.close().catch(() => {});
    }
  }
}

export function getPlaylistAverageLoudnessDb(tracks: Track[]): number | null {
  const analyzed = tracks.filter((t) => t.analyzed && t.loudnessDb !== null);
  if (analyzed.length === 0) return null;
  const sum = analyzed.reduce((acc, t) => acc + (t.loudnessDb ?? -18), 0);
  return Number((sum / analyzed.length).toFixed(2));
}

export function computePlaylistGainMultiplier(
  track: Track | null,
  playlistTracks: Track[],
  normalizeEnabled: boolean,
  volumeOffsetDb: number
): number {
  let totalDb = clamp(volumeOffsetDb, -15, 15);

  if (normalizeEnabled && track && track.analyzed && track.loudnessDb !== null) {
    const avgDb = getPlaylistAverageLoudnessDb(playlistTracks);
    if (avgDb !== null) {
      // Shift track loudness toward playlist average, clamped to avoid extreme noise floor boost
      const diffDb = clamp(avgDb - track.loudnessDb, -12, 12);
      totalDb += diffDb;
    }
  }

  return clamp(dbToGain(totalDb), 0.1, 4.0);
}
