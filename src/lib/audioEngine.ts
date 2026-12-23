import type { EqPresetId, EqSettings } from '../types/audio';

export const EQ_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_FREQ_LABELS = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'] as const;

/** Indices into the 10-band array shown when using compact 5-band mode */
export const FIVE_BAND_INDICES = [1, 3, 5, 7, 9] as const;

export const EQ_PRESETS: Record<
  Exclude<EqPresetId, 'custom'>,
  { label: string; bands: number[]; bassBoost: number }
> = {
  flat: {
    label: 'Flat',
    bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bassBoost: 0,
  },
  bass: {
    label: 'Bass',
    bands: [5.5, 5, 3.5, 1.5, 0, -0.5, 0, 1, 1.5, 1],
    bassBoost: 62,
  },
  vocal: {
    label: 'Vocal',
    bands: [-2, -1.5, -0.5, 1, 3, 3.5, 2.5, 1, 0, -1],
    bassBoost: 0,
  },
  rock: {
    label: 'Rock',
    bands: [4, 3, 1.5, -0.5, -1, 0.5, 2.5, 3.5, 4, 3],
    bassBoost: 28,
  },
  pop: {
    label: 'Pop',
    bands: [-1, 1.5, 3, 2, 0.5, -0.5, 1, 2.5, 3, 2],
    bassBoost: 18,
  },
  jazz: {
    label: 'Jazz',
    bands: [3, 2, 1, 1.5, -1, -1, 0, 1.5, 2.5, 3],
    bassBoost: 12,
  },
  classical: {
    label: 'Classical',
    bands: [3.5, 2.5, 1.5, 0, -1, -1, 0, 2, 3, 4],
    bassBoost: 0,
  },
  hiphop: {
    label: 'Hip-hop',
    bands: [5.5, 5, 2.5, 0.5, -1.5, -1, 1, 2, 2.5, 2],
    bassBoost: 55,
  },
};

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

/**
 * Unified Web Audio pipeline connecting both primary & crossfade decks through:
 *   deckGain (fade/crossfade) -> levellingGain (ReplayGain / RMS) -> bassShelf -> 10-band EQ -> limiter -> destination
 * Adjusts strictly player gain (never tablet/system volume) and limits peaks to prevent distortion.
 */
class WebAudioEqEngine {
  private ctx: AudioContext | null = null;
  private sources = new WeakMap<HTMLAudioElement, { source: MediaElementAudioSourceNode; deckGain: GainNode }>();
  private filters: BiquadFilterNode[] = [];
  private bassNode: BiquadFilterNode | null = null;
  private levelNode: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private surroundWetGain: GainNode | null = null;
  private surroundSupported = true;
  private limiter: DynamicsCompressorNode | null = null;
  private latestSettings: EqSettings | null = null;
  private latestLevelDb = 0;
  private levellingEnabled = false;

  private ensureContext() {
    if (this.ctx) return this.ctx;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();

      const levelNode = ctx.createGain();
      levelNode.gain.value = 1;

      const bass = ctx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 90;
      bass.gain.value = 0;

      const filters = EQ_FREQUENCIES.map((freq) => {
        const node = ctx.createBiquadFilter();
        node.type = 'peaking';
        node.frequency.value = freq;
        node.Q.value = 1.4;
        node.gain.value = 0;
        return node;
      });

      const masterGain = ctx.createGain();
      masterGain.gain.value = 1;

      // Soft brickwall-style peak limiter prevents distortion when boosting EQ or ReplayGain
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.5;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.12;

      let cursor: AudioNode = levelNode;
      cursor.connect(bass);
      cursor = bass;
      for (const f of filters) {
        cursor.connect(f);
        cursor = f;
      }
      cursor.connect(masterGain);

      // Subtle virtual surround stereo widener (Haas short cross-delay, off by default)
      const maxCh = ctx.destination.maxChannelCount || 2;
      this.surroundSupported = maxCh >= 2 && typeof ctx.createDelay === 'function';
      if (this.surroundSupported) {
        try {
          const splitter = ctx.createChannelSplitter(2);
          const merger = ctx.createChannelMerger(2);
          const delayL = ctx.createDelay(0.05);
          const delayR = ctx.createDelay(0.05);
          delayL.delayTime.value = 0.011;
          delayR.delayTime.value = 0.017;
          const invertL = ctx.createGain();
          invertL.gain.value = -0.35;
          const invertR = ctx.createGain();
          invertR.gain.value = -0.35;
          const wetGain = ctx.createGain();
          wetGain.gain.value = 0;

          masterGain.connect(splitter);
          splitter.connect(delayL, 1);
          splitter.connect(delayR, 0);
          delayL.connect(invertL);
          delayR.connect(invertR);
          invertL.connect(merger, 0, 0);
          invertR.connect(merger, 0, 1);
          merger.connect(wetGain);
          wetGain.connect(limiter);
          this.surroundWetGain = wetGain;
        } catch {
          this.surroundSupported = false;
          this.surroundWetGain = null;
        }
      }

      masterGain.connect(limiter);
      limiter.connect(ctx.destination);

      this.ctx = ctx;
      this.levelNode = levelNode;
      this.bassNode = bass;
      this.filters = filters;
      this.masterGain = masterGain;
      this.limiter = limiter;

      if (this.latestSettings) {
        this.applySettings(this.latestSettings);
      }
      this.applyVolumeLevelling(this.levellingEnabled, this.latestLevelDb);
      return ctx;
    } catch {
      return null;
    }
  }

  public ensureConnected(audioEl: HTMLAudioElement | null): GainNode | null {
    if (!audioEl) return null;
    const existing = this.sources.get(audioEl);
    if (existing) return existing.deckGain;

    const ctx = this.ensureContext();
    if (!ctx || !this.levelNode) return null;

    try {
      const source = ctx.createMediaElementSource(audioEl);
      const deckGain = ctx.createGain();
      deckGain.gain.value = 1;
      source.connect(deckGain);
      deckGain.connect(this.levelNode);
      this.sources.set(audioEl, { source, deckGain });
      return deckGain;
    } catch {
      return null;
    }
  }

  public resumeIfNeeded() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public applySettings(settings: EqSettings) {
    this.latestSettings = settings;
    if (!this.ctx || !this.bassNode || this.filters.length === 0) return;

    const now = this.ctx.currentTime;
    if (!settings.enabled) {
      this.bassNode.gain.setTargetAtTime(0, now, 0.04);
      for (const f of this.filters) {
        f.gain.setTargetAtTime(0, now, 0.04);
      }
      if (this.surroundWetGain) {
        this.surroundWetGain.gain.setTargetAtTime(0, now, 0.05);
      }
      return;
    }

    const boostDb = (settings.bassBoost / 100) * 8; // 0..+8 dB
    this.bassNode.gain.setTargetAtTime(boostDb, now, 0.04);

    for (let i = 0; i < this.filters.length; i++) {
      const gain = settings.bands[i] ?? 0;
      this.filters[i].gain.setTargetAtTime(gain, now, 0.04);
    }

    if (this.surroundWetGain) {
      const wet = settings.virtualSurround && this.surroundSupported ? 0.42 : 0;
      this.surroundWetGain.gain.setTargetAtTime(wet, now, 0.05);
    }
  }

  public supportsVirtualSurround(): boolean {
    if (this.ctx) return this.surroundSupported;
    return typeof window !== 'undefined' && Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
  }

  public ensureFullGain(): void {
    this.resumeIfNeeded();
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(1, now, 0.03);
    }
  }

  /** Adjust strictly the player's GainNode for ReplayGain / RMS volume levelling (-12..+6 dB clamp). */
  public applyVolumeLevelling(enabled: boolean, gainDb: number) {
    this.levellingEnabled = enabled;
    this.latestLevelDb = gainDb;
    if (!this.ctx || !this.levelNode) return;
    const clampedDb = Math.max(-12, Math.min(6, gainDb));
    const targetLinear = enabled ? dbToLinear(clampedDb) : 1;
    this.levelNode.gain.setTargetAtTime(targetLinear, this.ctx.currentTime, 0.06);
  }

  /** Smooth master fade for play/pause (300 ms) or sleep timer (5000 ms). */
  public rampMasterGain(target: number, durationMs: number): Promise<void> {
    if (!this.ctx || !this.masterGain) return Promise.resolve();
    const g = this.masterGain.gain;
    const now = this.ctx.currentTime;
    const sec = Math.max(0.01, durationMs / 1000);
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(Math.max(0.0001, Math.min(1, target)), now + sec);
    return new Promise((resolve) => window.setTimeout(resolve, durationMs));
  }

  public setMasterGainImmediate(target: number) {
    if (!this.ctx || !this.masterGain) return;
    const g = this.masterGain.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, Math.min(1, target)), now);
  }

  public rampDeckGain(audioEl: HTMLAudioElement | null, target: number, durationMs: number) {
    if (!audioEl) return;
    const entry = this.sources.get(audioEl);
    if (!entry || !this.ctx) {
      audioEl.volume = Math.max(0, Math.min(1, target));
      return;
    }
    const g = entry.deckGain.gain;
    const now = this.ctx.currentTime;
    const sec = Math.max(0.01, durationMs / 1000);
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(Math.max(0, Math.min(1, target)), now + sec);
  }

  public setDeckGainImmediate(audioEl: HTMLAudioElement | null, target: number) {
    if (!audioEl) return;
    const entry = this.sources.get(audioEl);
    if (!entry || !this.ctx) {
      audioEl.volume = Math.max(0, Math.min(1, target));
      return;
    }
    const g = entry.deckGain.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0, Math.min(1, target)), now);
  }

  /**
   * Measures approximate RMS loudness (target -18 dBFS) once in the background
   * for any track lacking ReplayGain tags, clamped safely to [-12, +6] dB.
   */
  public async measureTrackGainDb(audioUrl: string): Promise<number | null> {
    try {
      const res = await fetch(audioUrl);
      const buf = await res.arrayBuffer();
      const ctx = this.ensureContext();
      if (!ctx) return null;
      const decoded = await ctx.decodeAudioData(buf.slice(0));
      const ch = decoded.getChannelData(0);
      if (ch.length === 0) return null;
      // Strided RMS sample for fast low-end tablet processing
      const step = Math.max(1, Math.floor(ch.length / 80000));
      let sumSq = 0;
      let count = 0;
      for (let i = 0; i < ch.length; i += step) {
        const s = ch[i];
        sumSq += s * s;
        count++;
      }
      const rms = Math.sqrt(sumSq / Math.max(1, count));
      if (rms < 1e-5) return 0;
      const dbfs = 20 * Math.log10(rms);
      const targetDbfs = -18;
      return Math.max(-12, Math.min(6, Number((targetDbfs - dbfs).toFixed(2))));
    } catch {
      return null;
    }
  }

  public isLimiterReady(): boolean {
    return Boolean(this.limiter);
  }
}

export const eqEngine = new WebAudioEqEngine();
