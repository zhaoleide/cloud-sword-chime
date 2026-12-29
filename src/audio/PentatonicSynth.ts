import type { SchoolId, StageId } from "../types";

/**
 * Pentatonic Web Audio synthesizer with:
 * - Pre-computed Karplus-Strong plucked silk-string buffers for authentic guqin resonance
 * - 4 stage-specific pentatonic scales (Gong / Yu / Shang / Crystal) & ambient coloration
 * - Dual-layer crisp combat hit transients (15ms bamboo-cleave / bronze-clink / thunder snap)
 *   + subtle modal harmonic tail, throttled over a 48ms window so mass clears stay musical
 * - Lowpass stillness hush (1400Hz) while meditating
 */
const STAGE_SCALES: Record<StageId, { hz: number[]; windFreq: number; windGain: number; droneHz: number }> = {
  // 凡间界
  terrace: {
    hz: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5], // 宫调
    windFreq: 380,
    windGain: 0.055,
    droneHz: 0,
  },
  bamboo: {
    hz: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0], // 羽调
    windFreq: 760,
    windGain: 0.072,
    droneHz: 0,
  },
  sword_tomb: {
    hz: [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66], // 商调
    windFreq: 310,
    windGain: 0.052,
    droneHz: 146.83,
  },
  // 魔渊界（低沉骨箫/暗涌共鸣）
  lava_hell: {
    hz: [164.81, 196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25],
    windFreq: 210,
    windGain: 0.068,
    droneHz: 82.41,
  },
  blood_sea: {
    hz: [174.61, 196.0, 233.08, 261.63, 311.13, 349.23, 392.0, 466.16, 523.25, 622.25, 698.46],
    windFreq: 260,
    windGain: 0.064,
    droneHz: 98.0,
  },
  demon_abyss: {
    hz: [185.0, 220.0, 246.94, 277.18, 329.63, 369.99, 440.0, 493.88, 554.37, 659.25, 739.99],
    windFreq: 290,
    windGain: 0.058,
    droneHz: 110.0,
  },
  // 仙灵界（清脆玉磬）
  frost_abyss: {
    hz: [329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0, 987.77, 1174.66, 1318.51],
    windFreq: 1240,
    windGain: 0.048,
    droneHz: 0,
  },
  jade_lotus: {
    hz: [349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99, 880.0, 1046.5, 1174.66, 1396.91],
    windFreq: 980,
    windGain: 0.045,
    droneHz: 0,
  },
  rosy_palace: {
    hz: [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66],
    windFreq: 680,
    windGain: 0.042,
    droneHz: 196.0,
  },
  // 太虚神界（宏大钟磬五度泛音）
  star_altar: {
    hz: [261.63, 329.63, 392.0, 493.88, 523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98],
    windFreq: 520,
    windGain: 0.044,
    droneHz: 130.81,
  },
  thunder_court: {
    hz: [246.94, 293.66, 369.99, 440.0, 493.88, 587.33, 739.99, 880.0, 987.77, 1174.66, 1479.98],
    windFreq: 440,
    windGain: 0.056,
    droneHz: 123.47,
  },
  primordial_chaos: {
    hz: [220.0, 293.66, 329.63, 440.0, 523.25, 587.33, 659.25, 880.0, 1046.5, 1174.66, 1318.51],
    windFreq: 350,
    windGain: 0.052,
    droneHz: 110.0,
  },
};

export class PentatonicSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windSrc: AudioBufferSourceNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pluckCache = new Map<string, AudioBuffer>();

  private muted = false;
  private unlocked = false;
  private stageId: StageId = "terrace";

  // Aggregation / throttling windows
  private killAccum = 0;
  private killFlushTimer = 0;
  private lastKillSoundTime = 0;
  private lastChimeIndex = 0;
  private ambientPluckTimer = 3.2;

  private hitAccum = 0;
  private hitFlushTimer = 0;
  private lastHitSoundTime = 0;
  private hitSchool: SchoolId = "sword";
  private hitHeavy = false;

  constructor(muted = false) {
    this.muted = muted;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.44, this.ctx.currentTime, 0.08);
    }
  }

  setStageMode(stageId: StageId): void {
    this.stageId = stageId;
    if (this.ctx && this.droneOsc && this.droneGain) {
      const spec = STAGE_SCALES[stageId];
      const now = this.ctx.currentTime;
      if (spec.droneHz > 0) {
        this.droneOsc.frequency.setTargetAtTime(spec.droneHz, now, 0.4);
        this.droneGain.gain.setTargetAtTime(0.014, now, 0.5);
      } else {
        this.droneGain.gain.setTargetAtTime(0.0001, now, 0.4);
      }
    }
  }

  private getScaleHz(): number[] {
    return STAGE_SCALES[this.stageId].hz;
  }

  /** Pause the whole audio graph while the tab is hidden (saves CPU/battery), resume on return. */
  setBackgrounded(hidden: boolean): void {
    if (!this.ctx) return;
    if (hidden) {
      if (this.ctx.state === "running") void this.ctx.suspend().catch(() => {});
    } else if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
  }

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      const ctx = new AudioCtor();
      this.ctx = ctx;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 18000;
      filter.Q.value = 0.7;
      this.masterFilter = filter;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.44;
      this.masterGain = master;

      filter.connect(master);
      master.connect(ctx.destination);

      // Pink-ish noise buffer for bamboo wind, rain, silk-cut swipes & thunder
      const sampleRate = ctx.sampleRate;
      const length = sampleRate * 2;
      const buf = ctx.createBuffer(1, length, sampleRate);
      const out = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        out[i] = (b0 + b1 + b2 + white * 0.08) * 0.65;
      }
      this.noiseBuffer = buf;

      // Ambient wind / rain bed
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;
      this.windSrc = windSrc;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = "bandpass";
      windFilter.frequency.value = STAGE_SCALES[this.stageId].windFreq;
      windFilter.Q.value = 0.92;
      this.windFilter = windFilter;

      const windGain = ctx.createGain();
      windGain.gain.value = STAGE_SCALES[this.stageId].windGain;
      this.windGain = windGain;

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(filter);
      windSrc.start();

      // Subtle distant bronze-sword resonance drone (active only in sword_tomb)
      const droneOsc = ctx.createOscillator();
      droneOsc.type = "sine";
      droneOsc.frequency.value = 146.83;
      const droneGain = ctx.createGain();
      droneGain.gain.value = STAGE_SCALES[this.stageId].droneHz > 0 ? 0.014 : 0.0001;
      droneOsc.connect(droneGain);
      droneGain.connect(filter);
      droneOsc.start();
      this.droneOsc = droneOsc;
      this.droneGain = droneGain;

      this.unlocked = true;
    } catch {
      // Headless or blocked audio context: fail silently
    }
  }

  /**
   * Karplus-Strong physical plucked silk-string buffer synthesis (cached per pitch).
   */
  private getPluckBuffer(freq: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const key = freq.toFixed(1);
    const cached = this.pluckCache.get(key);
    if (cached) return cached;

    const sr = this.ctx.sampleRate;
    const dur = 2.4;
    const total = Math.floor(sr * dur);
    const delayLen = Math.max(12, Math.round(sr / Math.max(80, freq)));
    const buf = this.ctx.createBuffer(1, total, sr);
    const out = buf.getChannelData(0);

    // Excite with soft triangular silk-pluck noise burst (warmer than harsh white noise)
    const ring = new Float32Array(delayLen);
    let lp = 0;
    for (let i = 0; i < delayLen; i++) {
      const wn = Math.random() * 2 - 1;
      lp = lp * 0.55 + wn * 0.45;
      ring[i] = lp * (0.85 - Math.abs((i / delayLen) - 0.5) * 0.6);
    }

    let ptr = 0;
    const damping = freq > 700 ? 0.992 : 0.9955;
    let body = 0;
    for (let i = 0; i < total; i++) {
      const nextPtr = (ptr + 1) % delayLen;
      const cur = ring[ptr];
      const avg = 0.5 * (cur + ring[nextPtr]) * damping;
      ring[ptr] = avg;
      ptr = nextPtr;
      // Subtle guqin hollow wood body warmth
      body += (cur - body) * 0.24;
      out[i] = cur * 0.72 + body * 0.38;
    }

    if (this.pluckCache.size > 48) {
      const oldest = this.pluckCache.keys().next().value;
      if (oldest) this.pluckCache.delete(oldest);
    }
    this.pluckCache.set(key, buf);
    return buf;
  }

  update(dt: number, meditating: boolean, rainIntensity: number, playing: boolean): void {
    if (!this.ctx || !this.masterFilter || !this.windFilter || !this.windGain) return;
    const now = this.ctx.currentTime;
    const spec = STAGE_SCALES[this.stageId];

    // Stillness pulls high frequencies back into serene hush (1400Hz)
    const targetCutoff = meditating ? 1400 : 18000;
    this.masterFilter.frequency.setTargetAtTime(targetCutoff, now, 0.22);

    const targetWindFreq = spec.windFreq + rainIntensity * 950;
    const targetWindGain = playing
      ? (meditating ? spec.windGain * 0.75 : spec.windGain) + rainIntensity * 0.036
      : spec.windGain * 0.55;
    this.windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.4);
    this.windGain.gain.setTargetAtTime(targetWindGain, now, 0.35);

    // Flush throttled hit transients every 45ms
    if (this.hitAccum > 0) {
      this.hitFlushTimer += dt;
      if (this.hitFlushTimer >= 0.045) {
        this.flushHit(this.hitAccum, this.hitSchool, this.hitHeavy);
        this.hitAccum = 0;
        this.hitHeavy = false;
        this.hitFlushTimer = 0;
      }
    }

    // Aggregate kills within 70ms window into one serene harmonic pluck
    if (this.killAccum > 0) {
      this.killFlushTimer += dt;
      if (this.killFlushTimer >= 0.07) {
        this.flushKills(this.killAccum);
        this.killAccum = 0;
        this.killFlushTimer = 0;
      }
    }

    // Sparse ambient guqin pluck while playing or meditating
    this.ambientPluckTimer -= dt;
    if (playing && this.ambientPluckTimer <= 0) {
      this.ambientPluckTimer = meditating ? 2.6 + Math.random() * 1.4 : 4.6 + Math.random() * 3.0;
      const scale = this.getScaleHz();
      const idx = Math.floor(Math.random() * 6);
      this.playGuqin(scale[idx], meditating ? 0.095 : 0.055, meditating ? 2.8 : 2.1);
    }
  }

  registerHit(school: SchoolId, isHeavy = false): void {
    this.hitAccum += 1;
    this.hitSchool = school;
    if (isHeavy) this.hitHeavy = true;
  }

  registerKill(count = 1): void {
    this.killAccum += count;
  }

  private flushHit(count: number, school: SchoolId, isHeavy: boolean): void {
    if (!this.ctx || !this.masterFilter || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitSoundTime < 0.048) return;
    this.lastHitSoundTime = now;

    const scaleGain = Math.min(1.45, 0.85 + Math.log2(1 + count) * 0.22);

    // Layer 1 (0–18ms): Crisp physical impact transient (bamboo cut / bronze clink / thunder snap / ember pop)
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    const nFilter = this.ctx.createBiquadFilter();
    nFilter.type = "bandpass";
    nFilter.Q.value = school === "sword" ? 2.2 : isHeavy ? 2.8 : 1.5;

    const nGain = this.ctx.createGain();
    if (school === "sword") {
      nFilter.frequency.setValueAtTime(2600, now);
      nFilter.frequency.exponentialRampToValueAtTime(680, now + 0.032);
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.11 * scaleGain, now + 0.003);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    } else if (school === "thunder") {
      nFilter.frequency.setValueAtTime(3400, now);
      nFilter.frequency.exponentialRampToValueAtTime(520, now + 0.028);
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.13 * scaleGain, now + 0.002);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
    } else if (school === "fire") {
      nFilter.frequency.setValueAtTime(860, now);
      nFilter.frequency.exponentialRampToValueAtTime(190, now + 0.04);
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.12 * scaleGain, now + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
    } else {
      nFilter.frequency.setValueAtTime(1650, now);
      nFilter.frequency.exponentialRampToValueAtTime(420, now + 0.038);
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.1 * scaleGain, now + 0.003);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.046);
    }

    nSrc.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(this.masterFilter);
    nSrc.start(now, Math.random() * 1.4, 0.06);

    // Layer 1b: Tight sub-body thud for tactile weight (38ms)
    const body = this.ctx.createOscillator();
    body.type = "triangle";
    const startHz = isHeavy ? 132 : 162;
    const endHz = isHeavy ? 46 : 58;
    body.frequency.setValueAtTime(startHz, now);
    body.frequency.exponentialRampToValueAtTime(endHz, now + 0.042);

    const bGain = this.ctx.createGain();
    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.linearRampToValueAtTime((isHeavy ? 0.16 : 0.095) * scaleGain, now + 0.002);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

    body.connect(bGain);
    bGain.connect(this.masterFilter);
    body.start(now);
    body.stop(now + 0.055);

    // Heavy stone/armor clink (golem, elite warden, boss)
    if (isHeavy || school === "array") {
      [1420, 2180].forEach((f, idx) => {
        if (!this.ctx || !this.masterFilter) return;
        const cl = this.ctx.createOscillator();
        cl.type = "sine";
        cl.frequency.setValueAtTime(f + (Math.random() - 0.5) * 45, now);
        const cg = this.ctx.createGain();
        cg.gain.setValueAtTime(0.001, now);
        cg.gain.linearRampToValueAtTime((idx === 0 ? 0.045 : 0.025) * scaleGain, now + 0.002);
        cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
        cl.connect(cg);
        cg.connect(this.masterFilter);
        cl.start(now);
        cl.stop(now + 0.062);
      });
    }

    // Layer 2 (16–220ms): Quiet modal overtone tail aligned with current stage scale
    const scale = this.getScaleHz();
    const hz = scale[Math.min(scale.length - 1, 5 + Math.floor(Math.random() * 4))];
    this.playGuqin(hz, 0.032, 0.28);
  }

  private flushKills(count: number): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastKillSoundTime < 0.065) return;
    this.lastKillSoundTime = now;

    const scale = this.getScaleHz();
    const step = Math.random() < 0.6 ? 1 : -1;
    this.lastChimeIndex = Math.max(0, Math.min(scale.length - 1, this.lastChimeIndex + step));
    const hz = scale[this.lastChimeIndex];
    const volume = Math.min(0.19, 0.08 + Math.log2(1 + count) * 0.034);
    this.playGuqin(hz, volume, 0.95 + Math.min(0.65, count * 0.04));

    if (count >= 4) {
      this.playInkBrushWave(Math.min(0.13, 0.045 + count * 0.008));
    }
  }

  playGuqin(freq: number, gainAmount = 0.14, duration = 1.8): void {
    if (!this.ctx || !this.masterFilter || this.muted) return;
    const now = this.ctx.currentTime;

    const buf = this.getPluckBuffer(freq);
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(gainAmount * 1.15, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(2.35, duration));

      src.connect(env);
      env.connect(this.masterFilter);
      src.start(now);
      src.stop(now + Math.min(2.4, duration + 0.05));
      return;
    }

    // Fallback oscillator
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainAmount, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(env);
    env.connect(this.masterFilter);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  playArmorBreak(): void {
    if (!this.ctx || !this.masterFilter || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Deep temple-drum thump + resonant bronze shatter
    const drum = this.ctx.createOscillator();
    drum.type = "sine";
    drum.frequency.setValueAtTime(140, now);
    drum.frequency.exponentialRampToValueAtTime(38, now + 0.24);
    const dg = this.ctx.createGain();
    dg.gain.setValueAtTime(0.001, now);
    dg.gain.linearRampToValueAtTime(0.32, now + 0.004);
    dg.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    drum.connect(dg);
    dg.connect(this.masterFilter);
    drum.start(now);
    drum.stop(now + 0.36);

    [620, 932, 1396].forEach((f, idx) => {
      if (!this.ctx || !this.masterFilter) return;
      const o = this.ctx.createOscillator();
      o.type = idx === 0 ? "triangle" : "sine";
      o.frequency.setValueAtTime(f, now);
      o.frequency.exponentialRampToValueAtTime(f * 0.94, now + 0.45);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11 / (idx + 1), now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      o.connect(g);
      g.connect(this.masterFilter);
      o.start(now);
      o.stop(now + 0.5);
    });
  }

  playIntentFull(): void {
    if (!this.ctx || !this.masterFilter || this.muted) return;
    const scale = this.getScaleHz();
    this.playGuqin(scale[5], 0.19, 2.2);
    this.playGuqin(scale[8], 0.15, 2.6);
  }

  playUnsheathe(isFull: boolean): void {
    if (!this.ctx || !this.masterFilter || this.muted) return;
    const now = this.ctx.currentTime;
    this.masterFilter.frequency.cancelScheduledValues(now);
    this.masterFilter.frequency.setValueAtTime(18000, now);

    // Metallic jade ring + sharp bamboo snap transient
    const base = isFull ? 440 : 392;
    [1, 1.5, 2.52, 3.01].forEach((mult, idx) => {
      if (!this.ctx || !this.masterFilter) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(base * mult, now);
      osc.frequency.exponentialRampToValueAtTime(base * mult * 0.96, now + (isFull ? 1.5 : 0.85));

      const g = this.ctx.createGain();
      const peak = (isFull ? 0.15 : 0.09) / (idx + 1);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (isFull ? 1.6 : 0.9));

      osc.connect(g);
      g.connect(this.masterFilter);
      osc.start(now);
      osc.stop(now + 1.7);
    });

    if (isFull) {
      this.playArmorBreak();
    }
    this.playInkBrushWave(isFull ? 0.28 : 0.15);
  }

  playThunder(): void {
    if (!this.ctx || !this.masterFilter || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1180, now);
    filter.frequency.exponentialRampToValueAtTime(92, now + 1.15);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.38, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterFilter);
    src.start(now);
    src.stop(now + 1.35);
  }

  playBreakthrough(): void {
    if (!this.ctx || !this.masterFilter || this.muted) return;
    const scale = this.getScaleHz();
    [scale[0], scale[2], scale[3], scale[5]].forEach((hz, i) => {
      window.setTimeout(() => {
        this.playGuqin(hz, 0.17, 3.0);
      }, i * 160);
    });
  }

  playLevelUp(): void {
    if (!this.ctx || !this.masterFilter || this.muted) return;
    const scale = this.getScaleHz();
    this.playGuqin(scale[3], 0.14, 1.4);
    window.setTimeout(() => this.playGuqin(scale[5], 0.16, 1.8), 90);
  }

  playPickup(): void {
    if (!this.ctx || this.muted) return;
    const scale = this.getScaleHz();
    const idx = 5 + Math.floor(Math.random() * 4);
    this.playGuqin(scale[idx], 0.032, 0.35);
  }

  private playInkBrushWave(gainAmount: number): void {
    if (!this.ctx || !this.masterFilter || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1650, now);
    filter.frequency.exponentialRampToValueAtTime(210, now + 0.48);
    filter.Q.value = 1.25;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainAmount, now + 0.022);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterFilter);
    src.start(now);
    src.stop(now + 0.55);
  }

  dispose(): void {
    try {
      this.windSrc?.stop();
      this.droneOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.masterGain = null;
    this.masterFilter = null;
    this.windGain = null;
    this.windFilter = null;
    this.windSrc = null;
    this.droneOsc = null;
    this.droneGain = null;
    this.pluckCache.clear();
    this.unlocked = false;
  }
}
