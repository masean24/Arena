const BGM_ENABLED_KEY = 'arenaverse_bgm_enabled';
const DEFAULT_VOLUME = 0.032;
const MAX_VOLUME = 0.2;
const STEP_MS = 288; // ~104 BPM eighth-note grid (32 steps = 4 bars)

interface BarPattern {
  chord: readonly number[];
  arp: readonly (number | null)[];
}

// Warm 4-bar C major pentatonic chill-arcade progression (Cmaj -> Am -> F -> Gsus/G6)
const LOOP_BARS: readonly BarPattern[] = [
  {
    chord: [261.63, 329.63, 392.0], // C4 E4 G4
    arp: [523.25, 392.0, 440.0, 329.63, 523.25, 587.33, 440.0, 392.0],
  },
  {
    chord: [220.0, 261.63, 329.63], // A3 C4 E4
    arp: [440.0, 329.63, 392.0, 261.63, 440.0, 523.25, 392.0, null],
  },
  {
    chord: [174.61, 220.0, 261.63], // F3 A3 C4
    arp: [392.0, 329.63, 440.0, 523.25, 440.0, 392.0, 329.63, 261.63],
  },
  {
    chord: [196.0, 293.66, 392.0], // G3 D4 G4
    arp: [392.0, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0, null],
  },
];

export class ArcadeBgmEngine {
  private ctx: AudioContext | null = null;
  private filter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private activeOscillators = new Set<OscillatorNode>();
  private stepIndex = 0;
  private enabled = false;
  private loaded = false;
  private volume = DEFAULT_VOLUME;

  private ensurePref(): void {
    if (this.loaded || typeof window === 'undefined') return;
    this.loaded = true;
    try {
      this.enabled = window.localStorage.getItem(BGM_ENABLED_KEY) === '1';
    } catch {
      this.enabled = false;
    }
  }

  private persistPref(next: boolean): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(BGM_ENABLED_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage restrictions
    }
  }

  private ensureAudioGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    if (!this.filter || !this.masterGain) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1150;
      filter.Q.value = 0.65;

      const masterGain = this.ctx.createGain();
      masterGain.gain.value = this.volume;

      filter.connect(masterGain);
      masterGain.connect(this.ctx.destination);

      this.filter = filter;
      this.masterGain = masterGain;
    }
    return this.ctx;
  }

  private spawnVoice(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    peakGain: number,
    attackSec: number,
  ): void {
    const ctx = this.ctx;
    const target = this.filter;
    if (!ctx || !target) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + attackSec);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(env);
    env.connect(target);

    this.activeOscillators.add(osc);
    osc.onended = () => {
      this.activeOscillators.delete(osc);
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        // Already disconnected
      }
    };

    osc.start(now);
    osc.stop(now + durationSec + 0.03);
  }

  private playStep(): void {
    if (!this.ctx || !this.filter) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }

    const totalSteps = LOOP_BARS.length * 8;
    const step = this.stepIndex % totalSteps;
    const barIdx = Math.floor(step / 8);
    const beatInBar = step % 8;
    const bar = LOOP_BARS[barIdx];

    if (beatInBar === 0) {
      const chordDurationSec = (STEP_MS * 7.6) / 1000;
      for (const freq of bar.chord) {
        this.spawnVoice(freq, chordDurationSec, 'sine', 0.42, 0.14);
      }
    }

    const arpFreq = bar.arp[beatInBar];
    if (arpFreq !== null) {
      const accent = beatInBar % 2 === 0 ? 0.52 : 0.36;
      this.spawnVoice(arpFreq, 0.38, 'triangle', accent, 0.018);
    }

    this.stepIndex = (this.stepIndex + 1) % totalSteps;
  }

  isEnabled(): boolean {
    this.ensurePref();
    return this.enabled;
  }

  toggle(): boolean {
    const next = !this.isEnabled();
    this.enabled = next;
    this.loaded = true;
    this.persistPref(next);
    if (next) {
      this.start();
    } else {
      this.stop();
    }
    return next;
  }

  start(): void {
    if (typeof window === 'undefined') return;
    if (this.timer !== null) return;
    const ctx = this.ensureAudioGraph();
    if (!ctx) return;

    this.playStep();
    this.timer = window.setInterval(() => {
      this.playStep();
    }, STEP_MS);
  }

  stop(): void {
    if (typeof window !== 'undefined' && this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }

    for (const osc of this.activeOscillators) {
      osc.onended = null;
      try {
        osc.stop();
      } catch {
        // Already stopped
      }
      try {
        osc.disconnect();
      } catch {
        // Already disconnected
      }
    }
    this.activeOscillators.clear();

    if (this.filter) {
      try {
        this.filter.disconnect();
      } catch {
        // Already disconnected
      }
      this.filter = null;
    }

    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Already disconnected
      }
      this.masterGain = null;
    }

    this.stepIndex = 0;
  }

  setVolume(vol: number): void {
    const safeVol = Number.isFinite(vol) ? Math.max(0, Math.min(MAX_VOLUME, vol)) : DEFAULT_VOLUME;
    this.volume = safeVol;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(safeVol, this.ctx.currentTime, 0.04);
    }
  }
}

export const bgm = new ArcadeBgmEngine();
