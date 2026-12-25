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
}

export const sfx = new ArcadeSfxEngine();
