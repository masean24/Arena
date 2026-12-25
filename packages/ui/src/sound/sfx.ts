const MUTE_KEY = 'arenaverse_sfx_muted';

class ArcadeSfxEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private loaded = false;

  private ensurePref(): void {
    if (this.loaded || typeof window === 'undefined') return;
    this.loaded = true;
    try {
      this.muted = window.localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    this.ensurePref();
    if (this.muted) return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  isMuted(): boolean {
    this.ensurePref();
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    this.loaded = true;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUTE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage restrictions
      }
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.isMuted());
    if (!this.muted) this.click();
    return this.muted;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08,
    delaySec = 0,
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  click(): void {
    this.tone(520, 320, 0.06, 'triangle', 0.075);
  }

  hover(): void {
    this.tone(660, 740, 0.035, 'sine', 0.025);
  }

  join(): void {
    this.tone(440, 554, 0.09, 'triangle', 0.07, 0);
    this.tone(659, 880, 0.14, 'triangle', 0.075, 0.07);
  }

  leave(): void {
    this.tone(440, 260, 0.12, 'triangle', 0.06);
  }

  emote(): void {
    this.tone(587, 987, 0.09, 'sine', 0.065);
  }

  countdown(go = false): void {
    if (go) {
      this.tone(587, 880, 0.16, 'triangle', 0.1);
      this.tone(880, 1174, 0.22, 'triangle', 0.08, 0.06);
    } else {
      this.tone(440, 440, 0.09, 'sine', 0.07);
    }
  }

  hit(bonus = false): void {
    if (bonus) {
      this.tone(587, 880, 0.09, 'triangle', 0.1, 0);
      this.tone(880, 1318, 0.16, 'sine', 0.09, 0.06);
    } else {
      this.tone(520, 780, 0.075, 'triangle', 0.085);
    }
  }

  error(): void {
    this.tone(210, 140, 0.16, 'sawtooth', 0.055);
  }

  victory(): void {
    this.tone(523, 523, 0.12, 'triangle', 0.08, 0);
    this.tone(659, 659, 0.12, 'triangle', 0.08, 0.09);
    this.tone(784, 784, 0.14, 'triangle', 0.08, 0.18);
    this.tone(1046, 1046, 0.34, 'triangle', 0.1, 0.28);
  }

  capture(): void {
    this.tone(360, 560, 0.075, 'square', 0.055, 0);
    this.tone(560, 880, 0.11, 'triangle', 0.08, 0.06);
  }

  sink(): void {
    this.tone(420, 260, 0.06, 'sine', 0.08, 0);
    this.tone(660, 990, 0.12, 'triangle', 0.08, 0.07);
    this.tone(990, 1320, 0.22, 'sine', 0.08, 0.14);
  }

  splash(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.28);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(280, ctx.currentTime + 0.26);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
  }

  dash(): void {
    this.tone(240, 740, 0.11, 'sawtooth', 0.045, 0);
    this.tone(620, 320, 0.09, 'triangle', 0.05, 0.05);
  }

  correct(): void {
    this.tone(523, 523, 0.09, 'triangle', 0.08, 0);
    this.tone(659, 659, 0.09, 'triangle', 0.08, 0.06);
    this.tone(784, 987, 0.18, 'sine', 0.09, 0.12);
  }

  wrong(): void {
    this.tone(220, 170, 0.14, 'sawtooth', 0.045, 0);
    this.tone(175, 130, 0.18, 'triangle', 0.05, 0.09);
  }

  tick(): void {
    this.tone(880, 760, 0.035, 'sine', 0.055);
  }
}

export const sfx = new ArcadeSfxEngine();
