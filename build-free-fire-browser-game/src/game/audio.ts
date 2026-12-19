import type { WeaponId } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private lastShotTime = 0;
  private lastHitTime = 0;
  private lastTpTime = 0;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.015);
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.14;

      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private ready(): boolean {
    return !this.muted && !!this.ctx && !!this.masterGain && !!this.noiseBuffer && this.ctx.state === 'running';
  }

  private playNoise(
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q = 1,
    delay = 0,
  ): void {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0001, volume), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.4, duration + 0.02);
  }

  private playTone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    delay = 0,
  ): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0001, volume), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public shoot(weaponId: WeaponId, distAtten = 1): void {
    if (!this.ready() || !this.ctx || distAtten < 0.04) return;
    const now = this.ctx.currentTime;
    // Slight guard against extreme multi-bot audio spam
    if (distAtten < 0.9 && now - this.lastShotTime < 0.032) return;
    this.lastShotTime = now;

    const v = Math.min(1, distAtten);
    const jitter = 0.94 + Math.random() * 0.12;

    switch (weaponId) {
      case 'mp40':
        this.playNoise(0.075, 0.34 * v, 'bandpass', 2400 * jitter, 700, 0.9);
        this.playTone('triangle', 220 * jitter, 68, 0.06, 0.3 * v);
        break;
      case 'm4a1':
        this.playNoise(0.095, 0.38 * v, 'bandpass', 2100 * jitter, 520, 0.8);
        this.playTone('triangle', 210 * jitter, 62, 0.075, 0.3 * v);
        this.playNoise(0.035, 0.22 * v, 'highpass', 3400, 1600, 0.85);
        break;
      case 'scar':
        this.playNoise(0.11, 0.42 * v, 'bandpass', 1800 * jitter, 420, 0.75);
        this.playTone('sawtooth', 190 * jitter, 55, 0.085, 0.32 * v);
        this.playNoise(0.04, 0.25 * v, 'highpass', 3200, 1400, 0.8);
        break;
      case 'ak47':
        this.playNoise(0.14, 0.5 * v, 'lowpass', 2200 * jitter, 280, 0.7);
        this.playTone('sawtooth', 165 * jitter, 42, 0.11, 0.4 * v);
        this.playNoise(0.05, 0.28 * v, 'bandpass', 2600, 900, 0.85);
        break;
      case 'groza':
        this.playNoise(0.105, 0.38 * v, 'lowpass', 2100 * jitter, 320, 1.1);
        this.playTone('triangle', 260 * jitter, 62, 0.085, 0.42 * v);
        this.playNoise(0.035, 0.2 * v, 'bandpass', 3600, 1800, 1.2);
        break;
      case 'm1887':
        this.playNoise(0.24, 0.65 * v, 'lowpass', 2600 * jitter, 180, 0.65);
        this.playTone('sine', 155 * jitter, 34, 0.19, 0.62 * v);
        this.playNoise(0.09, 0.38 * v, 'bandpass', 1500, 500, 0.7);
        break;
      case 'awm':
        this.playNoise(0.36, 0.72 * v, 'lowpass', 3800 * jitter, 160, 0.55);
        this.playTone('sawtooth', 310 * jitter, 38, 0.22, 0.48 * v);
        this.playTone('sine', 120, 28, 0.28, 0.55 * v);
        this.playNoise(0.18, 0.26 * v, 'bandpass', 1200, 380, 0.9, 0.04);
        break;
      case 'gatling':
        this.playNoise(0.08, 0.36 * v, 'bandpass', 1650 * jitter, 360, 0.85);
        this.playTone('sawtooth', 160 * jitter, 58, 0.065, 0.32 * v);
        this.playTone('square', 380 * jitter, 190, 0.03, 0.14 * v);
        break;
    }
  }

  public hitmarker(headshot: boolean): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitTime < 0.055) return;
    this.lastHitTime = now;
    if (headshot) {
      // Iconic sharp metallic headshot "dink!"
      this.playTone('triangle', 1650, 2450, 0.065, 0.34);
      this.playTone('sine', 2900, 1950, 0.11, 0.28, 0.018);
      this.playNoise(0.04, 0.18, 'highpass', 4200, 2600);
    } else {
      this.playTone('triangle', 980, 520, 0.045, 0.22);
      this.playNoise(0.025, 0.1, 'highpass', 3000, 1800);
    }
  }

  public killConfirm(streak: number): void {
    if (!this.ready()) return;
    const boost = Math.min(streak - 1, 5) * 95;
    this.playTone('triangle', 580 + boost, 880 + boost, 0.09, 0.28);
    this.playTone('sine', 880 + boost, 1320 + boost, 0.18, 0.3, 0.055);
    this.playTone('triangle', 1320 + boost, 1760 + boost, 0.14, 0.18, 0.11);
  }

  public hurt(): void {
    if (!this.ready()) return;
    this.playTone('sawtooth', 165, 62, 0.12, 0.25);
    this.playNoise(0.08, 0.2, 'lowpass', 900, 260);
  }

  public glooDeploy(distAtten = 1): void {
    if (!this.ready() || distAtten < 0.08) return;
    const v = Math.min(1, distAtten);
    this.playNoise(0.18, 0.36 * v, 'bandpass', 900, 3200, 1.3);
    this.playTone('sine', 420, 980, 0.11, 0.26 * v);
    this.playTone('triangle', 1480, 740, 0.14, 0.2 * v, 0.04);
  }

  public glooShatter(distAtten = 1): void {
    if (!this.ready() || distAtten < 0.08) return;
    const v = Math.min(1, distAtten);
    this.playNoise(0.22, 0.34 * v, 'highpass', 2400, 900, 1.1);
    this.playTone('triangle', 1900, 620, 0.12, 0.18 * v);
    this.playTone('sine', 2400, 1100, 0.1, 0.14 * v, 0.03);
  }

  public explosion(distAtten = 1): void {
    if (!this.ready() || distAtten < 0.05) return;
    const v = Math.min(1, distAtten);
    this.playNoise(0.62, 0.78 * v, 'lowpass', 1400, 85, 0.6);
    this.playTone('sine', 125, 24, 0.5, 0.72 * v);
    this.playTone('sawtooth', 90, 26, 0.36, 0.36 * v);
  }

  public dash(): void {
    if (!this.ready()) return;
    this.playNoise(0.16, 0.28, 'bandpass', 480, 1850, 0.9);
    this.playTone('sine', 210, 110, 0.12, 0.16);
  }

  public reloadStart(): void {
    if (!this.ready()) return;
    this.playTone('square', 460, 280, 0.045, 0.1);
    this.playNoise(0.05, 0.1, 'bandpass', 2200, 1200);
  }

  public reloadDone(): void {
    if (!this.ready()) return;
    this.playTone('square', 520, 760, 0.04, 0.11);
    this.playTone('triangle', 920, 1180, 0.05, 0.12, 0.05);
  }

  public pickup(special = false): void {
    if (!this.ready()) return;
    if (special) {
      this.playTone('triangle', 660, 990, 0.09, 0.22);
      this.playTone('sine', 990, 1480, 0.14, 0.24, 0.06);
    } else {
      this.playTone('sine', 540, 820, 0.075, 0.16);
    }
  }

  public healDone(): void {
    if (!this.ready()) return;
    this.playTone('sine', 523, 659, 0.12, 0.22);
    this.playTone('sine', 659, 784, 0.12, 0.22, 0.07);
    this.playTone('sine', 784, 1046, 0.2, 0.26, 0.14);
  }

  public land(): void {
    if (!this.ready()) return;
    this.playNoise(0.16, 0.32, 'lowpass', 720, 140);
    this.playTone('sine', 130, 42, 0.15, 0.38);
  }

  public crateBreak(distAtten = 1): void {
    if (!this.ready() || distAtten < 0.1) return;
    this.playNoise(0.18, 0.32 * distAtten, 'bandpass', 1200, 320, 0.8);
    this.playTone('triangle', 210, 75, 0.1, 0.22 * distAtten);
  }

  public zoneAlert(): void {
    if (!this.ready()) return;
    this.playTone('sine', 440, 440, 0.22, 0.16);
    this.playTone('sine', 330, 290, 0.32, 0.16, 0.24);
  }

  public airdropHorn(): void {
    if (!this.ready()) return;
    this.playNoise(1.0, 0.14, 'lowpass', 320, 140);
    this.playTone('triangle', 220, 196, 0.55, 0.12);
  }

  public booyah(): void {
    if (!this.ready()) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone('triangle', n, n * 1.005, 0.42, 0.24, i * 0.075);
      this.playTone('sawtooth', n * 0.5, n * 0.5, 0.45, 0.1, i * 0.075);
    });
    this.playTone('sine', 1318.5, 1567.98, 0.55, 0.22, 0.32);
  }

  public eliminated(): void {
    if (!this.ready()) return;
    this.playTone('sawtooth', 196, 65, 0.48, 0.26);
    this.playTone('sine', 110, 36, 0.62, 0.34, 0.06);
    this.playNoise(0.35, 0.22, 'lowpass', 800, 120, 0.7);
  }

  public jump(): void {
    if (!this.ready()) return;
    this.playTone('sine', 190, 420, 0.1, 0.16);
    this.playNoise(0.06, 0.1, 'highpass', 1400, 2600);
  }

  public devUnlock(): void {
    if (!this.ready()) return;
    this.playTone('triangle', 523.25, 659.25, 0.09, 0.2);
    this.playTone('triangle', 659.25, 783.99, 0.09, 0.22, 0.06);
    this.playTone('sine', 1046.5, 1318.5, 0.18, 0.24, 0.12);
  }

  public devError(): void {
    if (!this.ready()) return;
    this.playTone('sawtooth', 220, 140, 0.12, 0.2);
    this.playTone('sawtooth', 160, 110, 0.15, 0.2, 0.08);
  }

  public teleport(): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTpTime < 0.08) return;
    this.lastTpTime = now;
    this.playTone('sine', 240, 1480, 0.18, 0.24);
    this.playTone('triangle', 980, 320, 0.16, 0.18, 0.04);
    this.playNoise(0.18, 0.24, 'bandpass', 800, 3600, 1.4);
  }

  public chuteOpen(): void {
    if (!this.ready()) return;
    this.playNoise(0.32, 0.42, 'lowpass', 1600, 220, 0.7);
    this.playTone('sine', 160, 52, 0.22, 0.36);
  }

  public wheelTick(): void {
    if (!this.ready()) return;
    this.playTone('triangle', 980, 620, 0.025, 0.16);
  }

  public wheelWin(): void {
    if (!this.ready()) return;
    this.playTone('triangle', 587.3, 880, 0.12, 0.26);
    this.playTone('sine', 880, 1174.6, 0.18, 0.28, 0.07);
    this.playTone('triangle', 1174.6, 1760, 0.26, 0.24, 0.14);
  }

  public countdownBeep(final = false): void {
    if (!this.ready()) return;
    if (final) {
      this.playTone('triangle', 880, 1320, 0.24, 0.28);
      this.playTone('sine', 440, 660, 0.26, 0.2);
    } else {
      this.playTone('sine', 660, 660, 0.09, 0.18);
    }
  }

  public uiClick(): void {
    if (!this.ready()) return;
    this.playTone('triangle', 740, 960, 0.04, 0.14);
  }
}
