import type { MovementMode } from '../world/types';

export class CampusSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private breezeGain: GainNode | null = null;
  private scooterOsc: OscillatorNode | null = null;
  private scooterGain: GainNode | null = null;
  private stepAccum = 0;
  enabled = false;

  toggle(): boolean {
    if (!this.ctx) {
      this.initAudio();
    }
    this.enabled = !this.enabled;
    if (this.ctx && this.masterGain) {
      if (this.enabled && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.35 : 0, this.ctx.currentTime, 0.08);
    }
    return this.enabled;
  }

  private initAudio(): void {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0;
    this.masterGain.connect(this.ctx.destination);

    // Gentle La Jolla coastal ocean breeze (filtered pink-ish noise)
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const out = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      out[i] = (b0 + b1 + b2) * 0.25;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;

    this.breezeGain = this.ctx.createGain();
    this.breezeGain.gain.value = 0.22;

    noise.connect(filter);
    filter.connect(this.breezeGain);
    this.breezeGain.connect(this.masterGain);
    noise.start();

    // Subtle electric scooter hum
    this.scooterOsc = this.ctx.createOscillator();
    this.scooterOsc.type = 'triangle';
    this.scooterOsc.frequency.value = 110;
    this.scooterGain = this.ctx.createGain();
    this.scooterGain.gain.value = 0;
    this.scooterOsc.connect(this.scooterGain);
    this.scooterGain.connect(this.masterGain);
    this.scooterOsc.start();
  }

  update(dt: number, speed: number, mode: MovementMode, grounded: boolean): void {
    if (!this.enabled || !this.ctx || !this.scooterGain || !this.scooterOsc) return;

    if (mode === 'scooter' && speed > 0.5) {
      const targetFreq = 95 + speed * 7.5;
      this.scooterOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.06);
      this.scooterGain.gain.setTargetAtTime(0.06, this.ctx.currentTime, 0.06);
    } else {
      this.scooterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }

    if (mode === 'walk' && grounded && speed > 1.0) {
      this.stepAccum += dt * speed;
      if (this.stepAccum > 2.3) {
        this.stepAccum = 0;
        this.playFootstep();
      }
    }
  }

  private playFootstep(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.06);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playDiscoverChime(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = now + idx * 0.085;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.14, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.5);
    });
  }
}
