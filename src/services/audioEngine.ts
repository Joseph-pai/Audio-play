import type { AudioMeterData } from '../types';

export interface AudioEngineCallbacks {
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onEnded?: () => void;
  onPlayStateChange?: (isPlaying: boolean) => void;
  onError?: (message: string) => void;
}

class AudioEngine {
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private trackGainNode: GainNode | null = null;
  private playlistGainNode: GainNode | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private analyserNode: AnalyserNode | null = null;

  private freqBins: Uint8Array = new Uint8Array(64);
  private timeDomainData: Float32Array = new Float32Array(256);
  private currentObjectUrl: string | null = null;
  private callbacks: AudioEngineCallbacks = {};

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.crossOrigin = 'anonymous';
    // iOS Safari inline playback attribute
    this.audio.setAttribute('playsinline', 'true');

    this.audio.addEventListener('timeupdate', () => {
      const cur = this.audio.currentTime || 0;
      const dur = this.audio.duration || 0;
      this.callbacks.onTimeUpdate?.(cur, dur);
      this.updateMediaSessionPosition(cur, dur);
    });
    this.audio.addEventListener('loadedmetadata', () => {
      const cur = this.audio.currentTime || 0;
      const dur = this.audio.duration || 0;
      this.callbacks.onTimeUpdate?.(cur, dur);
      this.updateMediaSessionPosition(cur, dur);
    });
    this.audio.addEventListener('ended', () => {
      this.callbacks.onEnded?.();
    });
    this.audio.addEventListener('play', () => {
      this.callbacks.onPlayStateChange?.(true);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
    });
    this.audio.addEventListener('pause', () => {
      this.callbacks.onPlayStateChange?.(false);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'paused';
      }
    });
    this.audio.addEventListener('error', () => {
      this.callbacks.onError?.('無法解碼或播放此音頻檔案，請確認格式或重新授權資料夾。');
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.ctx && this.ctx.state === 'suspended' && !this.audio.paused) {
          void this.ctx.resume().catch(() => {});
        }
      });
    }
  }

  public setCallbacks(callbacks: AudioEngineCallbacks): void {
    this.callbacks = callbacks;
  }

  private ensureGraph(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.sourceNode = this.ctx.createMediaElementSource(this.audio);
      this.trackGainNode = this.ctx.createGain();
      this.playlistGainNode = this.ctx.createGain();

      // DynamicsCompressorNode prevents clipping when boosting track/playlist gain
      this.compressorNode = this.ctx.createDynamicsCompressor();
      this.compressorNode.threshold.value = -3;
      this.compressorNode.knee.value = 6;
      this.compressorNode.ratio.value = 12;
      this.compressorNode.attack.value = 0.003;
      this.compressorNode.release.value = 0.15;

      this.analyserNode = this.ctx.createAnalyser();
      this.analyserNode.fftSize = 128;
      this.analyserNode.smoothingTimeConstant = 0.78;

      this.freqBins = new Uint8Array(this.analyserNode.frequencyBinCount);
      this.timeDomainData = new Float32Array(this.analyserNode.fftSize);

      this.sourceNode
        .connect(this.trackGainNode)
        .connect(this.playlistGainNode)
        .connect(this.compressorNode)
        .connect(this.analyserNode)
        .connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public async loadAndPlay(
    file: File,
    trackGain: number,
    muted: boolean,
    playlistGain: number
  ): Promise<void> {
    this.ensureGraph();

    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }

    const url = URL.createObjectURL(file);
    this.currentObjectUrl = url;
    this.audio.src = url;
    this.setTrackVolume(trackGain, muted);
    this.setPlaylistGain(playlistGain);

    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    await this.audio.play();
  }

  public async togglePlayPause(): Promise<void> {
    this.ensureGraph();
    if (this.audio.paused) {
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume().catch(() => {});
      }
      await this.audio.play();
    } else {
      this.audio.pause();
    }
  }

  public setMediaSessionMetadata(title: string, album: string): void {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist: 'Audio Play 本地音樂',
      album,
    });
  }

  public setMediaSessionHandlers(handlers: {
    onPlay: () => void;
    onPause: () => void;
    onPrev: () => void;
    onNext: () => void;
  }): void {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', handlers.onPlay);
    ms.setActionHandler('pause', handlers.onPause);
    ms.setActionHandler('previoustrack', handlers.onPrev);
    ms.setActionHandler('nexttrack', handlers.onNext);
    try {
      ms.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          this.seek(details.seekTime);
        }
      });
    } catch {
      // seekto may not be supported in all browsers
    }
  }

  private updateMediaSessionPosition(currentTime: number, duration: number): void {
    if (!('mediaSession' in navigator) || !('setPositionState' in navigator.mediaSession)) return;
    if (!Number.isFinite(duration) || duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: this.audio.playbackRate || 1,
        position: Math.min(currentTime, duration),
      });
    } catch {
      // Ignore invalid position state
    }
  }

  public pause(): void {
    this.audio.pause();
  }

  public seek(seconds: number): void {
    if (!Number.isFinite(seconds)) return;
    const duration = this.audio.duration || 0;
    this.audio.currentTime = Math.max(0, Math.min(seconds, duration));
  }

  public setTrackVolume(gain: number, muted: boolean): void {
    if (!this.trackGainNode || !this.ctx) return;
    const target = muted ? 0 : Math.max(0, Math.min(gain, 2.5));
    this.trackGainNode.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
  }

  public setPlaylistGain(gain: number): void {
    if (!this.playlistGainNode || !this.ctx) return;
    const target = Math.max(0.05, Math.min(gain, 4.0));
    this.playlistGainNode.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  public getMeterData(): AudioMeterData {
    if (!this.analyserNode) {
      return {
        rmsLevel: 0,
        peakLevel: 0,
        db: -60,
        bins: this.freqBins,
      };
    }

    this.analyserNode.getByteFrequencyData(this.freqBins);
    this.analyserNode.getFloatTimeDomainData(this.timeDomainData);

    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < this.timeDomainData.length; i++) {
      const v = Math.abs(this.timeDomainData[i]);
      if (v > peak) peak = v;
      sumSq += v * v;
    }

    const rms = Math.sqrt(sumSq / this.timeDomainData.length);
    const db = rms > 0.0001 ? Math.max(-60, Math.min(0, 20 * Math.log10(rms))) : -60;

    return {
      rmsLevel: Math.min(1, rms * 2.2),
      peakLevel: Math.min(1, peak),
      db,
      bins: this.freqBins,
    };
  }
}

export const audioEngine = new AudioEngine();
