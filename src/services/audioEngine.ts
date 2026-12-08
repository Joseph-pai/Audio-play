import { EQ_BANDS, normalizeEqBands, type AudioMeterData } from '../types';

export interface AudioEngineCallbacks {
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onEnded?: () => void;
  onPlayStateChange?: (isPlaying: boolean) => void;
  onError?: (message: string) => void;
}

const MAX_ENVELOPE_FILE_BYTES = 25 * 1024 * 1024; // 25 MB limit to prevent mobile OOM
const MAX_PRELOAD_AUTO_BYTES = 80 * 1024 * 1024; // Preload full buffer up to 80 MB for reliable iOS lockscreen playback

class AudioEngine {
  private webAudio: HTMLAudioElement;
  private directAudio: HTMLAudioElement;
  private lockscreenDirectMode = false;

  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private trackGainNode: GainNode | null = null;
  private playlistGainNode: GainNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private compressorNode: DynamicsCompressorNode | null = null;
  private analyserNode: AnalyserNode | null = null;

  private currentTrackGain = 1.0;
  private currentTrackMuted = false;
  private currentPlaylistGain = 1.0;
  private currentEqBands: number[] = normalizeEqBands();
  private currentEqEnabled = true;

  private freqBins: Uint8Array = new Uint8Array(64);
  private timeDomainData: Float32Array = new Float32Array(256);
  private currentObjectUrl: string | null = null;
  private directEnvelope: Float32Array | null = null;
  private directEnvelopeRate = 10; // slices per second
  private envelopeToken = 0;
  private lastValidTime = 0;
  private lastProgressAt = 0;
  private isBuffering = false;
  private initialDuration = 0;
  private recoveryAttempts = 0;
  private manualSeekLockUntil = 0;
  private callbacks: AudioEngineCallbacks = {};
  private mediaHandlers: {
    onPlay: () => void;
    onPause: () => void;
    onPrev: () => void;
    onNext: () => void;
  } | null = null;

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
    if (!isDirect) {
      el.crossOrigin = 'anonymous';
    }
    el.setAttribute('playsinline', 'true');
    el.setAttribute('webkit-playsinline', 'true');
    el.style.display = 'none';
    if (typeof document !== 'undefined') {
      if (document.body) {
        document.body.appendChild(el);
      } else {
        document.addEventListener(
          'DOMContentLoaded',
          () => {
            document.body?.appendChild(el);
          },
          { once: true }
        );
      }
    }

    const isActive = () => this.lockscreenDirectMode === isDirect;

    el.addEventListener('timeupdate', () => {
      if (!isActive()) return;
      const cur = el.currentTime || 0;
      const dur = this.getStableDuration(el);

      // Guard against unexpected mobile browser jump-back to 0:00 mid-playback
      if (
        Date.now() > this.manualSeekLockUntil &&
        this.lastValidTime > 12 &&
        cur < 2 &&
        !el.paused
      ) {
        el.currentTime = this.lastValidTime;
        return;
      }

      if (cur > 0 && Date.now() > this.manualSeekLockUntil) {
        if (cur > this.lastValidTime + 5) {
          this.recoveryAttempts = 0;
        }
        if (Math.abs(cur - this.lastValidTime) > 0.05) {
          this.lastProgressAt = Date.now();
          this.isBuffering = false;
        }
        this.lastValidTime = cur;
      } else if (cur > 0) {
        this.lastProgressAt = Date.now();
        this.isBuffering = false;
        this.lastValidTime = cur;
      }

      this.callbacks.onTimeUpdate?.(cur, dur);
      this.updateMediaSessionPosition(cur, dur);
    });
    el.addEventListener('waiting', () => {
      if (!isActive()) return;
      this.isBuffering = true;
    });
    el.addEventListener('stalled', () => {
      if (!isActive()) return;
      this.isBuffering = true;
    });
    el.addEventListener('playing', () => {
      if (!isActive()) return;
      this.isBuffering = false;
      this.lastProgressAt = Date.now();
    });
    el.addEventListener('loadedmetadata', () => {
      if (!isActive()) return;
      const cur = el.currentTime || 0;
      const dur = this.getStableDuration(el);
      this.callbacks.onTimeUpdate?.(cur, dur);
      this.updateMediaSessionPosition(cur, dur);
    });
    el.addEventListener('durationchange', () => {
      if (!isActive()) return;
      const cur = el.currentTime || 0;
      const dur = this.getStableDuration(el);
      this.callbacks.onTimeUpdate?.(cur, dur);
      this.updateMediaSessionPosition(cur, dur);
    });
    el.addEventListener('ended', () => {
      if (!isActive()) return;
      const cur = el.currentTime || 0;
      const knownDuration = this.getStableDuration(el);

      // Guard against premature 'ended' fired mid-track only on long audio files (>= 10 min)
      if (
        knownDuration >= 600 &&
        this.lastValidTime > 10 &&
        this.lastValidTime < knownDuration - 15 &&
        cur < knownDuration - 15
      ) {
        if (this.recoveryAttempts < 2) {
          this.recoveryAttempts++;
          const resumeAt = Math.min(this.lastValidTime + 0.5, knownDuration - 1);
          this.manualSeekLockUntil = Date.now() + 1500;
          el.currentTime = resumeAt;
          void el.play().catch(() => {
            this.callbacks.onPlayStateChange?.(false);
            this.callbacks.onError?.(
              '大音頻檔讀取中斷，已保留目前進度（請點擊播放繼續）。'
            );
          });
          return;
        }

        // Do not skip to next track on premature interruption
        this.callbacks.onPlayStateChange?.(false);
        this.callbacks.onError?.(
          '大音頻檔讀取中斷，已暫停於目前進度（請點擊播放繼續）。'
        );
        return;
      }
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
      const err = el.error;
      const detail =
        err?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
          ? '音頻格式不支援或檔案已失效，請重新選取檔案。'
          : err?.code === MediaError.MEDIA_ERR_DECODE
            ? '音頻解碼失敗，檔案可能損毀或編碼不相容。'
            : '無法讀取或播放此音頻檔案，請確認格式或重新授權資料夾。';
      this.callbacks.onError?.(detail);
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

      this.eqFilters = EQ_BANDS.map((band, idx) => {
        const filter = this.ctx!.createBiquadFilter();
        if (idx === 0) {
          filter.type = 'lowshelf';
        } else if (idx === EQ_BANDS.length - 1) {
          filter.type = 'highshelf';
        } else {
          filter.type = 'peaking';
          filter.Q.value = 1.4;
        }
        filter.frequency.value = band.freq;
        filter.gain.value = 0;
        return filter;
      });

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

      let chain: AudioNode = this.sourceNode
        .connect(this.trackGainNode)
        .connect(this.playlistGainNode);
      for (const filter of this.eqFilters) {
        chain = chain.connect(filter);
      }
      chain
        .connect(this.compressorNode)
        .connect(this.analyserNode)
        .connect(this.ctx.destination);

      this.applyEq();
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

  private applyEq(): void {
    if (!this.ctx || this.eqFilters.length === 0) return;
    const now = this.ctx.currentTime;
    this.eqFilters.forEach((filter, idx) => {
      const targetGain = this.currentEqEnabled ? (this.currentEqBands[idx] ?? 0) : 0;
      filter.gain.setTargetAtTime(targetGain, now, 0.02);
    });
  }

  public setTrackEq(bands?: number[], enabled = true): void {
    this.currentEqBands = normalizeEqBands(bands);
    this.currentEqEnabled = enabled;
    this.applyEq();
  }

  private getStableDuration(el: HTMLAudioElement): number {
    const raw = el.duration;
    if (Number.isFinite(raw) && raw > this.initialDuration) {
      this.initialDuration = raw;
    }
    return this.initialDuration > 0
      ? this.initialDuration
      : Number.isFinite(raw) && raw > 0
        ? raw
        : 0;
  }

  public async loadAndPlay(
    file: File,
    trackGain: number,
    muted: boolean,
    playlistGain: number,
    eqBands?: number[],
    eqEnabled = true,
    knownDuration?: number | null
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
    this.lastValidTime = 0;
    this.lastProgressAt = 0;
    this.isBuffering = false;
    this.initialDuration =
      knownDuration && Number.isFinite(knownDuration) && knownDuration > 0
        ? knownDuration
        : 0;
    this.recoveryAttempts = 0;
    this.manualSeekLockUntil = 0;
    const el = this.activeAudio;
    el.preload = file.size <= MAX_PRELOAD_AUTO_BYTES ? 'auto' : 'metadata';
    el.src = url;

    this.currentTrackGain = trackGain;
    this.currentTrackMuted = muted;
    this.currentPlaylistGain = playlistGain;
    this.applyVolumes();
    this.setTrackEq(eqBands, eqEnabled);

    if (!this.lockscreenDirectMode && this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    if (this.lockscreenDirectMode) {
      this.envelopeToken++;
      this.directEnvelope = null;
    } else {
      this.extractDirectEnvelope(file);
    }
    await el.play();
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'playing';
    }
    this.applyMediaSessionHandlers();
    this.updateMediaSessionPosition(el.currentTime || 0, this.getStableDuration(el));
  }

  private extractDirectEnvelope(file: File): void {
    const token = ++this.envelopeToken;
    this.directEnvelope = null;

    // Skip full-file PCM decoding on large audio files to avoid mobile browser OOM crashes
    if (file.size > MAX_ENVELOPE_FILE_BYTES) {
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    void (async () => {
      const ctx = new AudioCtx();
      try {
        const buf = await file.arrayBuffer();
        if (token !== this.envelopeToken) return;
        const decoded = await ctx.decodeAudioData(buf);
        if (token !== this.envelopeToken) return;

        const rate = this.directEnvelopeRate;
        const totalSlices = Math.max(1, Math.ceil(decoded.duration * rate));
        const envelope = new Float32Array(totalSlices);
        const ch0 = decoded.getChannelData(0);
        const samplesPerSlice = Math.max(1, Math.floor(decoded.sampleRate / rate));
        const step = Math.max(1, Math.floor(samplesPerSlice / 64));

        for (let s = 0; s < totalSlices; s++) {
          const start = s * samplesPerSlice;
          const end = Math.min(ch0.length, start + samplesPerSlice);
          let sumSq = 0;
          let count = 0;
          for (let i = start; i < end; i += step) {
            sumSq += ch0[i] * ch0[i];
            count++;
          }
          envelope[s] = count > 0 ? Math.sqrt(sumSq / count) : 0;
        }
        if (token === this.envelopeToken) {
          this.directEnvelope = envelope;
        }
      } catch {
        // Ignore envelope decode errors; fallback pulse remains active
      } finally {
        await ctx.close().catch(() => {});
      }
    })();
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
    const duration = this.getStableDuration(el);
    const target = Math.max(0, Math.min(seconds, duration));
    this.manualSeekLockUntil = Date.now() + 1000;
    this.lastValidTime = target;
    el.currentTime = target;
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

  public setMediaSessionMetadata(title: string, album: string, artist = 'Audio Play'): void {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist,
      album,
    });
  }

  public setMediaSessionHandlers(handlers: {
    onPlay: () => void;
    onPause: () => void;
    onPrev: () => void;
    onNext: () => void;
  }): void {
    this.mediaHandlers = handlers;
    this.applyMediaSessionHandlers();
  }

  private applyMediaSessionHandlers(): void {
    if (!('mediaSession' in navigator) || !this.mediaHandlers) return;
    const ms = navigator.mediaSession;
    const handlers = this.mediaHandlers;

    // Clear 10s skip handlers so iOS Lock Screen shows Previous / Next track buttons
    try {
      ms.setActionHandler('seekbackward', null);
    } catch {
      // Ignore if unsupported
    }
    try {
      ms.setActionHandler('seekforward', null);
    } catch {
      // Ignore if unsupported
    }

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
    if (this.lockscreenDirectMode) {
      const stalled =
        this.directAudio.paused ||
        this.isBuffering ||
        this.lastProgressAt === 0 ||
        Date.now() - this.lastProgressAt > 1500;
      if (stalled) {
        this.freqBins.fill(0);
        return { rmsLevel: 0, peakLevel: 0, db: -60, bins: this.freqBins };
      }

      const cur = this.directAudio.currentTime || 0;
      const vol = this.directAudio.muted ? 0 : this.directAudio.volume;
      let rms = 0;
      if (this.directEnvelope && this.directEnvelope.length > 0) {
        const idx = Math.min(
          this.directEnvelope.length - 1,
          Math.max(0, Math.floor(cur * this.directEnvelopeRate))
        );
        rms = this.directEnvelope[idx] * vol;
      } else {
        // Gentle fallback pulse while envelope is decoding
        rms = (0.14 + 0.08 * Math.sin(cur * 6)) * vol;
      }

      const db = rms > 0.0001 ? Math.max(-60, Math.min(0, 20 * Math.log10(rms))) : -60;
      const base = Math.min(1, rms * 2.6);
      const t = performance.now() * 0.006;

      for (let i = 0; i < this.freqBins.length; i++) {
        const bandTilt = 1 - (i / this.freqBins.length) * 0.45;
        const wave = 0.72 + 0.28 * Math.sin(t + i * 0.65);
        this.freqBins[i] = Math.max(4, Math.min(255, Math.round(base * bandTilt * wave * 255)));
      }

      return {
        rmsLevel: Math.min(1, rms * 2.2),
        peakLevel: Math.min(1, rms * 2.5),
        db,
        bins: this.freqBins,
      };
    }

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
