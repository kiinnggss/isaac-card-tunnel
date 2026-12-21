class GallerySoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private whooshGain: GainNode | null = null;
  private whooshFilter: BiquadFilterNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private foleyNoiseBuffer: AudioBuffer | null = null;
  private lastScrollSoundMs = 0;
  private ambienceStarted = false;
  private enabled = false;
  private userMuted = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isUserMuted(): boolean {
    return this.userMuted;
  }

  public toggle(): boolean {
    if (this.enabled) {
      this.userMuted = true;
      this.disable();
      return false;
    }
    this.userMuted = false;
    this.enable();
    return true;
  }

  /** Automatically start sound on the first user gesture unless the visitor explicitly muted it. */
  public unlockOnGesture(): boolean {
    if (this.userMuted || this.enabled) return this.enabled;
    this.enable(false);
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
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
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
      this.playTick(520);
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
    if (!this.enabled || !this.ctx || !this.masterGain) return;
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

  /** Loud, crisp sneaker-on-stone footstep synced to Isaac's left/right footstrike frames. */
  public playFootstep(foot: "left" | "right"): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const isLeft = foot === "left";

    // 1. Punchy heel impact thud on matte gallery slate
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = "triangle";
    thud.frequency.setValueAtTime(isLeft ? 132 : 148, now);
    thud.frequency.exponentialRampToValueAtTime(isLeft ? 48 : 54, now + 0.075);

    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(0.95, now + 0.005);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.115);

    const thudFilter = ctx.createBiquadFilter();
    thudFilter.type = "lowpass";
    thudFilter.frequency.value = 340;

    thud.connect(thudFilter);
    thudFilter.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.13);

    // 2. Audible mid-range stone tap click so footsteps cut clearly through phone speakers
    const tap = ctx.createOscillator();
    const tapGain = ctx.createGain();
    tap.type = "sine";
    tap.frequency.setValueAtTime(isLeft ? 340 : 385, now);
    tap.frequency.exponentialRampToValueAtTime(140, now + 0.032);
    tapGain.gain.setValueAtTime(0.0001, now);
    tapGain.gain.linearRampToValueAtTime(0.45, now + 0.003);
    tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
    tap.connect(tapGain);
    tapGain.connect(this.masterGain);
    tap.start(now);
    tap.stop(now + 0.05);

    // 3. Crisp rubber-sole-on-stone scuff transient
    if (this.foleyNoiseBuffer) {
      const scuff = ctx.createBufferSource();
      scuff.buffer = this.foleyNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(isLeft ? 980 : 1180, now + 0.008);
      bp.Q.value = 1.4;

      const scuffGain = ctx.createGain();
      scuffGain.gain.setValueAtTime(0.0001, now + 0.006);
      scuffGain.gain.linearRampToValueAtTime(0.92, now + 0.018);
      scuffGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

      scuff.connect(bp);
      bp.connect(scuffGain);
      scuffGain.connect(this.masterGain);
      scuff.start(now + 0.006, Math.random() * 1.2, 0.12);
    }
  }

  /** Loud directional hand-swipe / floating-card glide sound synced to project floor scrolling. */
  public playCardScroll(direction: 1 | -1, intensity = 0.6): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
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
    if (!this.enabled || !this.ctx || !this.masterGain) return;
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
    if (!this.enabled || !this.ctx || !this.masterGain) return;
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
