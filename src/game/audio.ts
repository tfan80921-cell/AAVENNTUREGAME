export type VehicleType = 'car' | 'moto' | 'donkey';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private soundEnabled = true;
  private musicEnabled = true;

  // Rich multi-oscillator vehicle engine synthesis (audible on all speakers!)
  private engOscMain: OscillatorNode | null = null;
  private engOscDetune: OscillatorNode | null = null;
  private engOscHarm: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;
  private currentGear = 1;
  private shiftDipUntil = 0;

  // Brake tire-skid noise + brake disc squeal
  private brakeSource: AudioBufferSourceNode | null = null;
  private brakeFilter: BiquadFilterNode | null = null;
  private brakeGain: GainNode | null = null;
  private brakeSquealOsc1: OscillatorNode | null = null;
  private brakeSquealOsc2: OscillatorNode | null = null;
  private brakeSquealGain: GainNode | null = null;
  private lastBrakeActive = false;

  // Cheerful procedural music sequencer
  private musicTimer: number | null = null;
  private musicStep = 0;

  private streak = 0;
  private lastCoinTime = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.soundEnabled ? 0.92 : 0;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 1.0;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.2 : 0;
      this.musicGain.connect(this.masterGain);

      this.setupEngineRig();
      this.setupBrakeRig();
      this.startMusicLoop();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          this.triggerMusicStep();
        })
        .catch(() => {});
    }
  }

  public setSoundEnabled(on: boolean): void {
    this.soundEnabled = on;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(on ? 0.92 : 0, this.ctx.currentTime, 0.05);
    }
  }

  public setMusicEnabled(on: boolean): void {
    this.musicEnabled = on;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(on ? 0.2 : 0, this.ctx.currentTime, 0.06);
    }
  }

  public isSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  private setupEngineRig(): void {
    if (!this.ctx || !this.sfxGain) return;

    const main = this.ctx.createOscillator();
    const detune = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();

    const detuneGain = this.ctx.createGain();
    const harmGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    main.type = 'sawtooth';
    main.frequency.value = 88;

    detune.type = 'sawtooth';
    detune.frequency.value = 90.5;
    detuneGain.gain.value = 0.65;

    harm.type = 'triangle';
    harm.frequency.value = 176;
    harmGain.gain.value = 0.55;

    filter.type = 'lowpass';
    filter.frequency.value = 380;
    filter.Q.value = 2.1;

    gain.gain.value = 0;

    main.connect(filter);
    detune.connect(detuneGain);
    detuneGain.connect(filter);
    harm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    main.start();
    detune.start();
    harm.start();

    this.engOscMain = main;
    this.engOscDetune = detune;
    this.engOscHarm = harm;
    this.engFilter = filter;
    this.engGain = gain;
  }

  private setupBrakeRig(): void {
    if (!this.ctx || !this.sfxGain) return;

    // 2 seconds of looped smooth textured noise for tire friction / skid sound
    const length = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.14 * white) / 1.14;
      data[i] = Math.max(-1, Math.min(1, lastOut * 2.8));
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start();

    this.brakeSource = src;
    this.brakeFilter = filter;
    this.brakeGain = gain;

    // Gentle dual-tone brake pad squeal (active only during firm braking at speed)
    const sq1 = this.ctx.createOscillator();
    const sq2 = this.ctx.createOscillator();
    const sqGain = this.ctx.createGain();
    const sqFilter = this.ctx.createBiquadFilter();

    sq1.type = 'sine';
    sq1.frequency.value = 1160;
    sq2.type = 'triangle';
    sq2.frequency.value = 1640;

    sqFilter.type = 'bandpass';
    sqFilter.frequency.value = 1350;
    sqFilter.Q.value = 2.0;

    sqGain.gain.value = 0;

    sq1.connect(sqFilter);
    sq2.connect(sqFilter);
    sqFilter.connect(sqGain);
    sqGain.connect(this.sfxGain);

    sq1.start();
    sq2.start();

    this.brakeSquealOsc1 = sq1;
    this.brakeSquealOsc2 = sq2;
    this.brakeSquealGain = sqGain;
  }

  public updateVehicleAudio(
    speed: number,
    maxSpeed: number,
    vehicle: VehicleType,
    isGas: boolean,
    isBraking: boolean,
    isGrounded: boolean,
    isNitro = false
  ): number {
    if (
      !this.ctx ||
      !this.engOscMain ||
      !this.engOscDetune ||
      !this.engOscHarm ||
      !this.engFilter ||
      !this.engGain
    ) {
      return this.currentGear;
    }

    const now = this.ctx.currentTime;
    if (!this.soundEnabled || this.ctx.state !== 'running') {
      this.engGain.gain.setTargetAtTime(0, now, 0.06);
      if (this.brakeGain) this.brakeGain.gain.setTargetAtTime(0, now, 0.05);
      if (this.brakeSquealGain) this.brakeSquealGain.gain.setTargetAtTime(0, now, 0.05);
      return this.currentGear;
    }

    const absSpeed = Math.abs(speed);
    const ratio = Math.min(1.45, absSpeed / Math.max(1, maxSpeed));

    // Smooth 12-speed automatic gearbox (1 -> 12) with crisp audible downshifts when decelerating!
    const upshift = [0, 0.075, 0.15, 0.23, 0.315, 0.40, 0.49, 0.58, 0.67, 0.76, 0.85, 0.94, 1.55];
    const downshift = [0, 0.0, 0.06, 0.135, 0.215, 0.295, 0.38, 0.47, 0.56, 0.65, 0.74, 0.83, 0.91];

    let shiftedDown = false;
    if (absSpeed < 0.4 || speed < -0.2) {
      this.currentGear = 1;
    } else {
      while (this.currentGear < 12 && ratio >= upshift[this.currentGear]) {
        this.currentGear++;
        this.shiftDipUntil = now + 0.13;
        this.playGearShiftBlip(vehicle, true);
      }
      if (this.currentGear > 1 && ratio < downshift[this.currentGear]) {
        // Step down cleanly so rapid braking or coasting produces distinct sequential downshifts
        while (this.currentGear > 1 && ratio < downshift[this.currentGear]) {
          this.currentGear--;
        }
        shiftedDown = true;
        this.shiftDipUntil = now + 0.12;
        this.playGearShiftBlip(vehicle, false);
      }
    }

    const gearLow = this.currentGear === 1 ? 0 : upshift[this.currentGear - 1] * 0.92;
    const gearHigh = upshift[this.currentGear];
    const inGearProgress = Math.max(0, Math.min(1, (ratio - gearLow) / Math.max(0.055, gearHigh - gearLow)));
    const rpmMin = this.currentGear === 1 ? 0.05 : 0.18;
    const gearRpm = rpmMin + inGearProgress * (1.0 - rpmMin);

    // 12-gear tall overdrive ratio scaling: 1ª-6ª rev punchily, 7ª-12ª pull smoothly into high overdrive!
    const gearToneScale = [
      0, 1.04, 1.01, 0.98, 0.95, 0.91, 0.86, 0.80, 0.74, 0.68, 0.62, 0.57, 0.52,
    ][this.currentGear];
    const idleFreq = vehicle === 'moto' ? 80 : 62;
    const revSpan = vehicle === 'moto' ? 215 : 155;
    const throttleBoost = isGas || isNitro ? (vehicle === 'moto' ? 14 : 11) * gearToneScale : 0;
    const nitroLift = isNitro ? (vehicle === 'moto' ? 28 : 22) : 0;
    const isShifting = now < this.shiftDipUntil;
    const decelBlipLift = shiftedDown || (isShifting && !isGas && absSpeed > 1.8) ? 26 : 0;
    const engineBrakeDrop = isBraking && speed > 2 && !isShifting ? -5 : 0;

    const targetFreq = Math.max(
      52,
      idleFreq + gearRpm * revSpan * gearToneScale + throttleBoost + nitroLift + decelBlipLift + engineBrakeDrop
    );

    this.engOscMain.type = 'sawtooth';
    this.engOscDetune.type = vehicle === 'moto' ? 'square' : 'sawtooth';
    this.engOscHarm.type = 'triangle';

    // Snap frequency cleanly on both upshifts and downshifts!
    const tau = isShifting ? 0.015 : 0.036;
    this.engOscMain.frequency.setTargetAtTime(targetFreq, now, tau);
    this.engOscDetune.frequency.setTargetAtTime(
      targetFreq * (vehicle === 'moto' ? 1.016 : 1.02),
      now,
      tau
    );
    this.engOscHarm.frequency.setTargetAtTime(targetFreq * 2.0, now, tau);

    const cutoffBase = vehicle === 'moto' ? 280 : 220;
    const cutoffSpan = vehicle === 'moto' ? 920 : 680;
    const gasFilterBoost = isGas ? 240 * gearToneScale : isNitro ? 420 : 0;
    const brakeFilterGrowl = !isGas && absSpeed > 2 ? 170 : 0;
    const shiftCutoffScale = isShifting ? (isGas || isNitro ? 0.45 : 1.15) : 1.0;
    this.engFilter.frequency.setTargetAtTime(
      (cutoffBase + gearRpm * cutoffSpan * gearToneScale + gasFilterBoost + brakeFilterGrowl) * shiftCutoffScale,
      now,
      isShifting ? 0.02 : 0.038
    );

    // Soft, gentle idle & cruise hum so animal and bird sounds shine through
    const baseIdleVol = 0.032;
    const speedVol = gearRpm * 0.052 * gearToneScale;
    const gasVolBoost = isNitro ? 0.068 : isGas ? 0.042 : absSpeed > 1.8 ? 0.028 : 0;
    const brakeEngineVol = isBraking && speed > 2 ? 0.028 : 0;
    const shiftVolScale = isShifting ? (isGas || isNitro ? 0.3 : 1.1) : 1.0;
    const vol = Math.min(0.155, (baseIdleVol + speedVol + gasVolBoost + brakeEngineVol) * shiftVolScale);
    this.engGain.gain.setTargetAtTime(vol, now, isShifting ? 0.018 : 0.034);

    // Brake tire skid + squeal sound when braking while rolling forward on the ground
    const activelyBraking = isGrounded && isBraking && speed > 2.2;
    if (this.brakeGain && this.brakeFilter && this.brakeSquealGain && this.brakeSquealOsc1 && this.brakeSquealOsc2) {
      if (activelyBraking) {
        const brakeIntensity = Math.min(1, speed / 20);
        this.brakeFilter.frequency.setTargetAtTime(950 + brakeIntensity * 850, now, 0.04);
        this.brakeGain.gain.setTargetAtTime(0.04 + brakeIntensity * 0.12, now, 0.035);

        const squealFactor = Math.max(0, Math.min(1, (speed - 4.5) / 16));
        this.brakeSquealOsc1.frequency.setTargetAtTime(1080 + squealFactor * 260, now, 0.06);
        this.brakeSquealOsc2.frequency.setTargetAtTime(1520 + squealFactor * 340, now, 0.06);
        this.brakeSquealGain.gain.setTargetAtTime(squealFactor * 0.038, now, 0.04);

        if (!this.lastBrakeActive) {
          this.playBrakePadBlip();
        }
      } else {
        this.brakeGain.gain.setTargetAtTime(0, now, 0.06);
        this.brakeSquealGain.gain.setTargetAtTime(0, now, 0.05);
      }
    }
    this.lastBrakeActive = activelyBraking;
    return this.currentGear;
  }

  private playGearShiftBlip(vehicle: VehicleType, upshift: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const startF = upshift ? (vehicle === 'moto' ? 235 : 175) : (vehicle === 'moto' ? 145 : 108);
    const endF = upshift ? (vehicle === 'moto' ? 105 : 78) : (vehicle === 'moto' ? 285 : 210);
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(endF, now + 0.11);
    gain.gain.setValueAtTime(upshift ? 0.055 : 0.072, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.135);
  }

  public playNitro(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(190, now);
    osc1.frequency.exponentialRampToValueAtTime(640, now + 0.28);
    osc1.frequency.exponentialRampToValueAtTime(380, now + 0.72);
    osc2.frequency.setValueAtTime(285, now);
    osc2.frequency.exponentialRampToValueAtTime(920, now + 0.26);
    osc2.frequency.exponentialRampToValueAtTime(520, now + 0.72);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1350, now);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.045);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.74);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.76);
    osc2.stop(now + 0.76);
  }

  private playBrakePadBlip(): void {
    if (!this.ctx || !this.sfxGain || !this.soundEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.14);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  private melody = [
    523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 523.25,
    440.0, 0, 523.25, 659.25, 587.33, 0, 523.25, 0,
    349.23, 0, 440.0, 523.25, 659.25, 0, 587.33, 523.25,
    587.33, 0, 659.25, 783.99, 659.25, 587.33, 523.25, 0,
  ];

  private bass = [
    196.0, 0, 261.63, 0, 196.0, 0, 261.63, 0,
    164.81, 0, 220.0, 0, 164.81, 0, 220.0, 0,
    174.61, 0, 261.63, 0, 174.61, 0, 261.63, 0,
    196.0, 0, 293.66, 0, 196.0, 0, 246.94, 0,
  ];

  private triggerMusicStep(): void {
    if (!this.ctx || !this.musicGain) return;
    if (this.ctx.state === 'running' && this.soundEnabled && this.musicEnabled) {
      const now = this.ctx.currentTime + 0.015;
      const idx = this.musicStep % this.melody.length;

      const mFreq = this.melody[idx];
      if (mFreq > 0) {
        this.playMusicNote(mFreq, now, 0.24, 'triangle', 0.25);
        this.playMusicNote(mFreq * 2, now, 0.14, 'sine', 0.08);
      }

      const bFreq = this.bass[idx];
      if (bFreq > 0) {
        this.playMusicNote(bFreq, now, 0.34, 'triangle', 0.22);
      }
    }
    this.musicStep = (this.musicStep + 1) % this.melody.length;
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const stepMs = 270;
    this.musicTimer = window.setInterval(() => {
      this.triggerMusicStep();
    }, stepMs);
  }

  private playMusicNote(
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  public playCoin(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    this.streak = now - this.lastCoinTime < 2.2 ? Math.min(this.streak + 1, 7) : 0;
    this.lastCoinTime = now;

    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const base = pentatonic[this.streak];
    this.playSfxTone(base, now, 0.14, 'sine', 0.24);
    this.playSfxTone(base * 1.5, now + 0.06, 0.2, 'triangle', 0.16);
  }

  public playArch(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      this.playSfxTone(freq, now + i * 0.055, 0.25, 'triangle', 0.18);
    });
  }

  public playBalloon(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Crisp playful balloon "pop!"
    const popOsc = this.ctx.createOscillator();
    const popGain = this.ctx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(360, now);
    popOsc.frequency.exponentialRampToValueAtTime(95, now + 0.075);
    popGain.gain.setValueAtTime(0.28, now);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    popOsc.connect(popGain);
    popGain.connect(this.sfxGain);
    popOsc.start(now);
    popOsc.stop(now + 0.095);

    // Bright bonus sparkle chime right after the pop
    const notes = [659.25, 880.0, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      this.playSfxTone(freq, now + 0.04 + i * 0.045, 0.22, 'triangle', 0.17);
    });
  }

  public playJump(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.24);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playBoing(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.22);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playSwitch(vehicle: VehicleType): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    if (vehicle === 'donkey') {
      this.playSfxTone(349.23, now, 0.12, 'triangle', 0.18);
      this.playSfxTone(392, now + 0.08, 0.18, 'triangle', 0.18);
    } else if (vehicle === 'moto') {
      this.playSfxTone(440, now, 0.1, 'triangle', 0.18);
      this.playSfxTone(659.25, now + 0.07, 0.16, 'triangle', 0.18);
    } else {
      this.playSfxTone(392, now, 0.1, 'triangle', 0.18);
      this.playSfxTone(523.25, now + 0.07, 0.16, 'triangle', 0.18);
    }
  }

  public playReset(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.playSfxTone(587.33, now, 0.1, 'sine', 0.16);
    this.playSfxTone(440, now + 0.07, 0.1, 'sine', 0.15);
    this.playSfxTone(659.25, now + 0.14, 0.16, 'sine', 0.16);
  }

  public playCowMoo(): void {
    if (!this.soundEnabled) return;
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    const base = 118 + Math.random() * 14;
    osc1.frequency.setValueAtTime(base, now);
    osc1.frequency.linearRampToValueAtTime(base * 1.24, now + 0.22);
    osc1.frequency.linearRampToValueAtTime(base * 0.92, now + 0.84);

    osc2.frequency.setValueAtTime(base * 0.5, now);
    osc2.frequency.linearRampToValueAtTime(base * 0.62, now + 0.22);
    osc2.frequency.linearRampToValueAtTime(base * 0.46, now + 0.84);

    filter.type = 'lowpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.linearRampToValueAtTime(640, now + 0.24);
    filter.frequency.linearRampToValueAtTime(310, now + 0.84);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.36, now + 0.09);
    gain.gain.setValueAtTime(0.32, now + 0.56);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.88);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.9);
    osc2.stop(now + 0.9);
  }

  public playGoatBleat(): void {
    if (!this.soundEnabled) return;
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    const base = 275 + Math.random() * 35;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 1.15, now + 0.14);
    osc.frequency.linearRampToValueAtTime(base * 0.94, now + 0.54);

    // Classic rapid goat vibrato ("be-e-e-e")
    lfo.type = 'sine';
    lfo.frequency.value = 21;
    lfoGain.gain.value = 24;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1020, now);
    filter.Q.value = 1.9;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.34, now + 0.045);
    gain.gain.setValueAtTime(0.28, now + 0.36);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.58);
    lfo.stop(now + 0.58);
  }

  public playSeagull(): void {
    if (!this.soundEnabled) return;
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 2 expressive coastal seagull calls ("kii-aa! kii-aaa!")
    const calls = [
      { offset: 0, dur: 0.24, peak: 1720 },
      { offset: 0.28, dur: 0.32, peak: 1580 },
    ];
    for (const c of calls) {
      const t = now + c.offset;
      const osc = this.ctx.createOscillator();
      const harm = this.ctx.createOscillator();
      const harmGain = this.ctx.createGain();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(c.peak * 0.68, t);
      osc.frequency.exponentialRampToValueAtTime(c.peak, t + 0.055);
      osc.frequency.exponentialRampToValueAtTime(c.peak * 0.56, t + c.dur);

      harm.type = 'sine';
      harm.frequency.setValueAtTime(c.peak * 1.35, t);
      harm.frequency.exponentialRampToValueAtTime(c.peak * 0.9, t + c.dur);
      harmGain.gain.value = 0.35;

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.26, t + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, t + c.dur);

      osc.connect(gain);
      harm.connect(harmGain);
      harmGain.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(t);
      harm.start(t);
      osc.stop(t + c.dur + 0.03);
      harm.stop(t + c.dur + 0.03);
    }
  }

  public playChickenCluck(): void {
    if (!this.soundEnabled) return;
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [740, 880, 780];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.08;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.82, t + 0.07);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.08);
    });
  }

  public playHorseNeigh(): void {
    if (!this.soundEnabled) return;
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.linearRampToValueAtTime(680, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.58);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.frequency.linearRampToValueAtTime(820, now + 0.58);
    filter.Q.value = 2.4;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.05);
    gain.gain.setValueAtTime(0.18, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.65);
  }

  public playBirdChirp(): void {
    if (!this.soundEnabled) return;
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const notes = [1950 + Math.random() * 240, 2420 + Math.random() * 260];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.095;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.85, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, t + 0.045);
      osc.frequency.exponentialRampToValueAtTime(f * 0.95, t + 0.085);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.19, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  private playSfxTone(
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      this.engOscMain?.stop();
      this.engOscDetune?.stop();
      this.engOscHarm?.stop();
      this.brakeSource?.stop();
      this.brakeSquealOsc1?.stop();
      this.brakeSquealOsc2?.stop();
      this.ctx?.close();
    } catch {
      // ignore close errors
    }
    this.ctx = null;
  }
}
