import type { AudioMeterData } from '../types';

export interface AudioEngineCallbacks {
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onEnded?: () => void;
  onPlayStateChange?: (isPlaying: boolean) => void;
  onError?: (message: string) => void;
}

class AudioEngine {
  private webAudio: HTMLAudioElement;
  private directAudio: HTMLAudioElement;
  private lockscreenDirectMode = false;

  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private trackGainNode: GainNode | null = null;
  private playlistGainNode: GainNode | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private analyserNode: AnalyserNode | null = null;

  private currentTrackGain = 1.0;
  private currentTrackMuted = false;
  private currentPlaylistGain = 1.0;

  private freqBins: Uint8Array = new Uint8Array(64);
  private timeDomainData: Float32Array = new Float32Array(256);
  private currentObjectUrl: string | null = null;
  private callbacks: AudioEngineCallbacks = {};

  constructor() {
    this.webAudio = this.createAudioElement(false);
    this.directAudio = this.createAudioElement(true);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (
          !this.lockscreenDirectMode &&
          document.visibilityState === 'visible' &&
          this.ctx &&
          this.ctx.state === 'suspended' &&
          !this.webAudio.paused
        ) {
          void this.ctx.resume().catch(() => {});
        }
      });
    }
  }

  private createAudioElement(isDirect: boolean): HTMLAudioElement {
    const el = new Audio();
    el.preload = 'metadata';
    el.crossOrigin = 'anonymous';
    el.setAttribute('playsinline', 'true');

    const isActive = () => this.lockscreenDirectMode === isDirect;

    el.addEventListener('timeupdate', () => {
      if (!isActive()) return;
      const cur = el.currentTime || 0;
      const dur = el.duration || 0;
      this.callbacks.onTimeUpdate?.(cur, dur);
      this.updateMediaSessionPosition(cur, dur);
    });
    el.addEventListener('loadedmetadata', () => {
      if (!isActive()) return;
      const cur = el.currentTime || 0;
      const dur = el.duration || 0;
      this.callbacks.onTimeUpdate?.(cur, dur);
      this.updateMediaSessionPosition(cur, dur);
    });
    el.addEventListener('ended', () => {
      if (!isActive()) return;
      this.callbacks.onEnded?.();
    });
    el.addEventListener('play', () => {
      if (!isActive()) return;
      this.callbacks.onPlayStateChange?.(true);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
    });
    el.addEventListener('pause', () => {
      if (!isActive()) return;
      this.callbacks.onPlayStateChange?.(false);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'paused';
      }
    });
    el.addEventListener('error', () => {
      if (!isActive()) return;
      this.callbacks.onError?.('無法解碼或播放此音頻檔案，請確認格式或重新授權資料夾。');
    });

    return el;
  }

  private get activeAudio(): HTMLAudioElement {
    return this.lockscreenDirectMode ? this.directAudio : this.webAudio;
  }

  public setCallbacks(callbacks: AudioEngineCallbacks): void {
    this.callbacks = callbacks;
  }

  public async setLockscreenDirectMode(enabled: boolean): Promise<void> {
    if (this.lockscreenDirectMode === enabled) return;
    const prev = this.activeAudio;
    const wasPlaying = !prev.paused;
    const prevTime = prev.currentTime || 0;
    const prevSrc = prev.src;
    prev.pause();

    this.lockscreenDirectMode = enabled;
    const next = this.activeAudio;

    if (prevSrc) {
      next.src = prevSrc;
      next.currentTime = prevTime;
      this.applyVolumes();
      if (wasPlaying) {
        if (!enabled) {
          this.ensureGraph();
          if (this.ctx && this.ctx.state === 'suspended') {
            await this.ctx.resume().catch(() => {});
          }
        }
        await next.play().catch(() => {});
      }
    }
  }

  private ensureGraph(): void {
    if (this.lockscreenDirectMode) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.sourceNode = this.ctx.createMediaElementSource(this.webAudio);
      this.trackGainNode = this.ctx.createGain();
      this.playlistGainNode = this.ctx.createGain();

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
      void this.ctx.resume().catch(() => {});
    }
  }

  private applyVolumes(): void {
    if (this.lockscreenDirectMode) {
      const effective = this.currentTrackMuted
        ? 0
        : Math.max(0, Math.min(1, this.currentTrackGain * this.currentPlaylistGain));
      this.directAudio.volume = effective;
      this.directAudio.muted = this.currentTrackMuted;
      return;
    }

    if (this.trackGainNode && this.ctx) {
      const target = this.currentTrackMuted
        ? 0
        : Math.max(0, Math.min(this.currentTrackGain, 2.5));
      this.trackGainNode.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    }
    if (this.playlistGainNode && this.ctx) {
      const target = Math.max(0.05, Math.min(this.currentPlaylistGain, 4.0));
      this.playlistGainNode.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
    }
  }

  public async loadAndPlay(
    file: File,
    trackGain: number,
    muted: boolean,
    playlistGain: number
  ): Promise<void> {
    if (!this.lockscreenDirectMode) {
      this.ensureGraph();
    }

    this.webAudio.pause();
    this.directAudio.pause();

    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }

    const url = URL.createObjectURL(file);
    this.currentObjectUrl = url;
    const el = this.activeAudio;
    el.src = url;

    this.currentTrackGain = trackGain;
    this.currentTrackMuted = muted;
    this.currentPlaylistGain = playlistGain;
    this.applyVolumes();

    if (!this.lockscreenDirectMode && this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    await el.play();
  }

  public async togglePlayPause(): Promise<void> {
    if (!this.lockscreenDirectMode) {
      this.ensureGraph();
    }
    const el = this.activeAudio;
    if (el.paused) {
      if (!this.lockscreenDirectMode && this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume().catch(() => {});
      }
      await el.play();
    } else {
      el.pause();
    }
  }

  public pause(): void {
    this.webAudio.pause();
    this.directAudio.pause();
  }

  public seek(seconds: number): void {
    if (!Number.isFinite(seconds)) return;
    const el = this.activeAudio;
    const duration = el.duration || 0;
    el.currentTime = Math.max(0, Math.min(seconds, duration));
  }

  public setTrackVolume(gain: number, muted: boolean): void {
    this.currentTrackGain = gain;
    this.currentTrackMuted = muted;
    this.applyVolumes();
  }

  public setPlaylistGain(gain: number): void {
    this.currentPlaylistGain = gain;
    this.applyVolumes();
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
        playbackRate: this.activeAudio.playbackRate || 1,
        position: Math.min(currentTime, duration),
      });
    } catch {
      // Ignore invalid position state
    }
  }

  public getMeterData(): AudioMeterData {
    if (this.lockscreenDirectMode || !this.analyserNode) {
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
