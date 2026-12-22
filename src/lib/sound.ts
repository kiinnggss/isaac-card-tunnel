const FOOTSTEP_URLS = [
  "./audio/footstep-0.mp3",
  "./audio/footstep-1.mp3",
  "./audio/footstep-2.mp3",
  "./audio/footstep-3.mp3",
  "./audio/footstep-4.mp3",
  "./audio/footstep-5.mp3",
] as const;

function trimLeadingSilence(ctx: AudioContext, buffer: AudioBuffer): AudioBuffer {
  const data = buffer.getChannelData(0);
  const threshold = 0.004;
  let firstActive = 0;
  for (let i = 0; i < data.length; i++) {
    if (Math.abs(data[i]) >= threshold) {
      firstActive = i;
      break;
    }
  }
  const leadSamples = Math.floor(buffer.sampleRate * 0.002);
  const start = Math.max(0, firstActive - leadSamples);
  if (start === 0 || start >= buffer.length - 64) return buffer;

  const length = buffer.length - start;
  const trimmed = ctx.createBuffer(buffer.numberOfChannels, length, buffer.sampleRate);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    trimmed.getChannelData(ch).set(buffer.getChannelData(ch).subarray(start));
  }
  return trimmed;
}

/** Synthesize a stereo empty stone-rotunda impulse response with prime-spaced alternating reflections and dual-band decay. */
function buildEmptyRoomImpulse(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const duration = 1.95;
  const length = Math.floor(sr * duration);
  const ir = ctx.createBuffer(2, length, sr);

  // Prime-ratio early reflections with alternating polarity avoid comb-filter ringing
  const tapsByChannel: [number, number][][] = [
    [
      [0.017, 0.46],
      [0.029, -0.38],
      [0.047, 0.31],
      [0.071, -0.26],
      [0.103, 0.21],
      [0.149, -0.15],
      [0.197, 0.11],
    ],
    [
      [0.019, -0.44],
      [0.037, 0.36],
      [0.059, -0.29],
      [0.083, 0.24],
      [0.113, -0.19],
      [0.163, 0.14],
      [0.211, -0.1],
    ],
  ];

  let seed = 0x51a7b3c9;
  const nextRand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(length);
    for (const [tSec, amp] of tapsByChannel[ch]) {
      const pos = Math.floor(tSec * sr);
      if (pos < length) raw[pos] += amp;
    }

    // Dual-band diffuse hall tail: mid frequencies absorb faster (0.32s) than warm stone lows (0.68s)
    const tailStart = Math.floor(0.024 * sr);
    let lpLow = 0;
    let lpMid = 0;
    for (let i = tailStart; i < length; i++) {
      const t = (i - tailStart) / sr;
      const onset = Math.min(1, t / 0.045);
      const sample = nextRand();
      lpLow = lpLow * 0.94 + sample * 0.06;
      lpMid = lpMid * 0.72 + sample * 0.28;
      const lowPart = lpLow * Math.exp(-t / 0.68) * 0.42;
      const midPart = (lpMid - lpLow) * Math.exp(-t / 0.32) * 0.26;
      raw[i] += onset * (lowPart + midPart);
    }

    // Gentle stone wall absorption
    const out = ir.getChannelData(ch);
    let prev = 0;
    let peak = 0;
    for (let i = 0; i < length; i++) {
      prev = prev * 0.45 + raw[i] * 0.55;
      out[i] = prev;
      const abs = Math.abs(prev);
      if (abs > peak) peak = abs;
    }
    const norm = peak > 0 ? 0.85 / peak : 1;
    for (let i = 0; i < length; i++) {
      out[i] *= norm;
    }
  }

  return ir;
}

class GallerySoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private roomReverb: ConvolverNode | null = null;
  private whooshGain: GainNode | null = null;
  private whooshFilter: BiquadFilterNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private foleyNoiseBuffer: AudioBuffer | null = null;
  private footstepBytesPromise: Promise<(ArrayBuffer | null)[]> | null = null;
  private footstepDecodeStarted = false;
  private leftStepBuffers: AudioBuffer[] = [];
  private rightStepBuffers: AudioBuffer[] = [];
  private leftStepCursor = 0;
  private rightStepCursor = 0;
  private lastScrollSoundMs = 0;
  private ambienceStarted = false;
  private enabled = true;
  private userMuted = false;

  constructor() {
    this.prefetchFootsteps();
  }

  /** Fetch real tunnel footstep recordings early so Web Audio decode is instant on first gesture. */
  private prefetchFootsteps(): Promise<(ArrayBuffer | null)[]> {
    if (this.footstepBytesPromise) return this.footstepBytesPromise;
    if (typeof window === "undefined" || typeof fetch !== "function") {
      this.footstepBytesPromise = Promise.resolve([]);
      return this.footstepBytesPromise;
    }
    this.footstepBytesPromise = Promise.all(
      FOOTSTEP_URLS.map((url) =>
        fetch(url)
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .catch(() => null)
      )
    );
    return this.footstepBytesPromise;
  }

  private decodeFootsteps(ctx: AudioContext): void {
    if (this.footstepDecodeStarted) return;
    this.footstepDecodeStarted = true;
    void this.prefetchFootsteps().then(async (rawList) => {
      const decoded = await Promise.all(
        rawList.map(async (bytes) => {
          if (!bytes) return null;
          try {
            const buf = await ctx.decodeAudioData(bytes.slice(0));
            return trimLeadingSilence(ctx, buf);
          } catch {
            return null;
          }
        })
      );
      const left: AudioBuffer[] = [];
      const right: AudioBuffer[] = [];
      decoded.forEach((buf, idx) => {
        if (!buf) return;
        if (idx % 2 === 0) left.push(buf);
        else right.push(buf);
      });
      this.leftStepBuffers = left;
      this.rightStepBuffers = right;
      if (left.length === 0 && right.length === 0) {
        this.footstepDecodeStarted = false;
      }
    });
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isUserMuted(): boolean {
    return this.userMuted;
  }

  public toggle(): boolean {
    if (this.enabled) {
      // If browser autoplay kept AudioContext suspended, clicking the Sound button wakes audio instead of muting silence.
      if (this.ctx && this.ctx.state !== "running") {
        this.userMuted = false;
        this.enable(true);
        return true;
      }
      this.userMuted = true;
      this.disable();
      return false;
    }
    this.userMuted = false;
    this.enable(true);
    return true;
  }

  /** Start or resume sound on the first user gesture unless the visitor explicitly muted it. */
  public unlockOnGesture(): boolean {
    if (this.userMuted) return false;
    if (!this.ctx || !this.ambienceStarted || !this.enabled || this.ctx.state !== "running") {
      this.enable(false);
    }
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 12;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.12;
      limiter.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(limiter);

      // Shared empty-room gallery echo bus for natural spatial footsteps
      const reverb = this.ctx.createConvolver();
      reverb.normalize = true;
      reverb.buffer = buildEmptyRoomImpulse(this.ctx);
      const reverbTone = this.ctx.createBiquadFilter();
      reverbTone.type = "lowpass";
      reverbTone.frequency.value = 1850;
      reverb.connect(reverbTone);
      reverbTone.connect(this.masterGain);
      this.roomReverb = reverb;
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    this.decodeFootsteps(this.ctx);
    return this.ctx;
  }

  private buildAmbience(ctx: AudioContext, dest: AudioNode): void {
    // 1. Warm breathing architectural pad (Dsus2: D2, A2, E3, A3)
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.value = 280;
    padFilter.Q.value = 0.65;
    this.padFilter = padFilter;

    const padGain = ctx.createGain();
    padGain.gain.value = 0.16;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.value = 0.09; // 11-second slow architectural breath
    lfoGain.gain.value = 95;
    lfo.connect(lfoGain);
    lfoGain.connect(padFilter.frequency);
    lfo.start();

    const voices: { freq: number; type: OscillatorType; gain: number; detune: number }[] = [
      { freq: 73.42, type: "sine", gain: 0.42, detune: 0 }, // D2
      { freq: 110.0, type: "triangle", gain: 0.22, detune: -4 }, // A2
      { freq: 146.83, type: "sine", gain: 0.16, detune: 3 }, // D3
      { freq: 164.81, type: "sine", gain: 0.11, detune: -2 }, // E3
      { freq: 220.0, type: "sine", gain: 0.07, detune: 5 }, // A3 shimmer
    ];

    voices.forEach((v) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = v.type;
      osc.frequency.value = v.freq;
      osc.detune.value = v.detune;
      g.gain.value = v.gain;
      osc.connect(g);
      g.connect(padFilter);
      osc.start();
    });

    padFilter.connect(padGain);
    padGain.connect(dest);

    // 2. Soft filtered pink-noise air rush driven by scroll velocity
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.18;
      b6 = white * 0.115926;
    }

    this.foleyNoiseBuffer = noiseBuffer;

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const whooshFilter = ctx.createBiquadFilter();
    whooshFilter.type = "bandpass";
    whooshFilter.frequency.value = 260;
    whooshFilter.Q.value = 1.2;
    this.whooshFilter = whooshFilter;

    const whooshGain = ctx.createGain();
    whooshGain.gain.value = 0.0001;
    this.whooshGain = whooshGain;

    noise.connect(whooshFilter);
    whooshFilter.connect(whooshGain);
    whooshGain.connect(dest);
    noise.start();
  }

  public enable(playConfirm = true): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.enabled = true;

    if (!this.ambienceStarted) {
      this.buildAmbience(ctx, this.masterGain);
      this.ambienceStarted = true;
    }

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.82, now, 0.22);

    if (playConfirm) {
      if (ctx.state === "running") {
        this.playTick(520);
      } else {
        void ctx.resume().then(() => {
          if (this.enabled) this.playTick(520);
        });
      }
    }
  }

  public disable(): void {
    this.enabled = false;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.18);
  }

  /** Modulate the subtle gallery air rush and filter brightness with scroll speed and camera depth. */
  public updateMotion(speed: number, descent: number): void {
    if (!this.enabled || !this.ctx || !this.whooshGain || !this.whooshFilter) return;
    const now = this.ctx.currentTime;
    const clampedSpeed = Math.min(1, Math.max(0, speed));
    const targetGain = 0.0001 + clampedSpeed * 0.24;
    const targetFreq = 220 + clampedSpeed * 580 + descent * 120;
    this.whooshGain.gain.setTargetAtTime(targetGain, now, 0.09);
    this.whooshFilter.frequency.setTargetAtTime(targetFreq, now, 0.1);
    if (this.padFilter) {
      this.padFilter.frequency.setTargetAtTime(240 + descent * 130, now, 0.25);
    }
  }

  public playTick(freq = 390): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== "running") return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    harm.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.68, now + 0.07);
    harm.frequency.setValueAtTime(freq * 1.5, now);
    harm.frequency.exponentialRampToValueAtTime(freq * 1.02, now + 0.055);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.46, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.22;

    osc.connect(gain);
    harm.connect(harmGain);
    harmGain.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    harm.start(now);
    osc.stop(now + 0.095);
    harm.stop(now + 0.095);
  }

  /**
   * Real recorded stone-tunnel footsteps with cinema distance recession, air absorption,
   * subtle gait asymmetry, and stereo empty-room reflections.
   * @param foot Left or right strike
   * @param depth Normalized walk-in depth from 0 (near camera) to 1 (deep in the gallery)
   * @param isSettling Softer weight-plant step when stopping to turn sideways
   */
  public playFootstep(foot: "left" | "right", depth = 0, isSettling = false): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== "running") return;
    const ctx = this.ctx;
    const isLeft = foot === "left";
    const d = Math.min(1, Math.max(0, depth));
    const bank = isLeft
      ? this.leftStepBuffers.length > 0
        ? this.leftStepBuffers
        : this.rightStepBuffers
      : this.rightStepBuffers.length > 0
        ? this.rightStepBuffers
        : this.leftStepBuffers;

    if (bank.length === 0) {
      this.decodeFootsteps(ctx);
      return;
    }

    const idx = isLeft
      ? this.leftStepCursor++ % bank.length
      : this.rightStepCursor++ % bank.length;
    const buffer = bank[idx];
    // Micro-timing variance (0..16ms) breaks up metronomic cadence
    const startAt = ctx.currentTime + (isSettling ? 0.015 : Math.random() * 0.016);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = isSettling
      ? 0.94 + Math.random() * 0.03
      : 0.97 + Math.random() * 0.06;

    // Subtle left/right gait weight contrast and distance attenuation as Isaac walks deeper in
    const gaitWeight = (isLeft ? 1.0 : 0.92) * (0.95 + Math.random() * 0.1);
    const settleScale = isSettling ? 0.68 : 1.0;

    // Direct path: air absorption rolls off highs and dry level recedes with depth
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = "lowpass";
    airFilter.frequency.setValueAtTime(3200 - 1550 * d, startAt);

    const dryGain = ctx.createGain();
    dryGain.gain.setValueAtTime(0.36 * (1 - 0.48 * d) * gaitWeight * settleScale, startAt);

    src.connect(airFilter);
    airFilter.connect(dryGain);
    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      // Stereo separation narrows slightly as the walker moves farther away
      const panAmount = (isLeft ? -0.1 : 0.1) * (1 - 0.55 * d);
      panner.pan.setValueAtTime(panAmount, startAt);
      dryGain.connect(panner);
      panner.connect(this.masterGain);
    } else {
      dryGain.connect(this.masterGain);
    }

    // Empty-room send recedes much slower than direct sound so the room opens up with distance
    if (this.roomReverb) {
      const wetSend = ctx.createGain();
      const wetSettle = isSettling ? 0.72 : 1.0;
      wetSend.gain.setValueAtTime(0.64 * (1 - 0.18 * d) * gaitWeight * wetSettle, startAt);
      src.connect(wetSend);
      wetSend.connect(this.roomReverb);
    }

    src.start(startAt);
  }

  /** Loud directional hand-swipe / floating-card glide sound synced to project floor scrolling. */
  public playCardScroll(direction: 1 | -1, intensity = 0.6): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== "running") return;
    const nowMs = performance.now();
    if (nowMs - this.lastScrollSoundMs < 90) return;
    this.lastScrollSoundMs = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const amp = Math.min(1, Math.max(0.45, intensity));

    // 1. Directional air-swipe whoosh matching hand gesture
    if (this.foleyNoiseBuffer) {
      const swipe = ctx.createBufferSource();
      swipe.buffer = this.foleyNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 1.6;
      if (direction > 0) {
        bp.frequency.setValueAtTime(360, now);
        bp.frequency.exponentialRampToValueAtTime(1150, now + 0.12);
      } else {
        bp.frequency.setValueAtTime(1080, now);
        bp.frequency.exponentialRampToValueAtTime(340, now + 0.12);
      }

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.95 * amp, now + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

      swipe.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      swipe.start(now, Math.random() * 1.2, 0.16);
    }

    // 2. Crisp tactile card-detent pulse
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = "triangle";
    const baseFreq = direction > 0 ? 340 : 285;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * (direction > 0 ? 1.22 : 0.82), now + 0.065);
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(0.42 * amp, now + 0.006);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Soft airy chime when Isaac turns to inspect the opposite side. */
  public playLookTurn(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== "running") return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.18); // E5

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playStepInside(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== "running") return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Warm D-major-9th rising chord swell matching the 520ms camera push-in
    const notes = [146.83, 293.66, 440.0, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? "triangle" : "sine";
      const t0 = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t0);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.2 : 0.14, t0 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.58);
    });
  }
}

export const gallerySound = new GallerySoundEngine();
