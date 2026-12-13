const MUTE_STORAGE_KEY = 'six_and_cash_muted_v1';

export type SoundEventType =
  | 'dice_roll'
  | 'dice_place'
  | 'tie_cancel'
  | 'cash_win'
  | 'your_turn'
  | 'victory';

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private listeners = new Set<(muted: boolean) => void>();
  private playedEvents: Array<{ type: SoundEventType; timestamp: number; detail?: number }> = [];

  constructor() {
    this.muted = this.readStoredMute();
  }

  private readStoredMute(): boolean {
    try {
      return localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private writeStoredMute(value: boolean): void {
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, String(value));
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    this.writeStoredMute(nextMuted);
    for (const listener of this.listeners) {
      listener(this.muted);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.ensureContext();
    }
    return this.muted;
  }

  public subscribe(listener: (muted: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getPlayedEvents(): ReadonlyArray<{ type: SoundEventType; timestamp: number; detail?: number }> {
    return this.playedEvents;
  }

  private recordEvent(type: SoundEventType, detail?: number): void {
    this.playedEvents.push({ type, timestamp: Date.now(), detail });
    if (this.playedEvents.length > 200) {
      this.playedEvents.shift();
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {
        // Autoplay policy may keep context suspended until direct user gesture
      });
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private playTone(
    ctx: AudioContext,
    opts: {
      freq: number;
      endFreq?: number;
      startTime: number;
      duration: number;
      type?: OscillatorType;
      gainPeak: number;
      filterFreq?: number;
    }
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(opts.freq, opts.startTime);
    if (opts.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.endFreq),
        opts.startTime + opts.duration
      );
    }

    gain.gain.setValueAtTime(0.0001, opts.startTime);
    gain.gain.linearRampToValueAtTime(opts.gainPeak, opts.startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

    if (opts.filterFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, opts.startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(ctx.destination);
    osc.start(opts.startTime);
    osc.stop(opts.startTime + opts.duration + 0.02);
  }

  /**
   * 1. Dice roll: rapid sequence of crisp wooden/resin dice clicks bouncing on felt.
   */
  public playDiceRoll(): void {
    this.recordEvent('dice_roll');
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const offsets = [0, 0.042, 0.088, 0.132, 0.185, 0.245, 0.315];

    offsets.forEach((offset, idx) => {
      const t = now + offset;
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.035);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450 + ((idx * 310) % 900), t);
      filter.Q.setValueAtTime(2.8, t);

      const gain = ctx.createGain();
      const intensity = Math.max(0.05, 0.16 - idx * 0.014);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(intensity, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(t);
      noise.stop(t + 0.038);

      // Subtle resin clack body
      this.playTone(ctx, {
        freq: 520 + (idx % 3) * 110,
        endFreq: 290,
        startTime: t,
        duration: 0.028,
        type: 'triangle',
        gainPeak: intensity * 0.45,
      });
    });
  }

  /**
   * 2. Place dice on casino: weighted chip/table impact + crisp ceramic click.
   */
  public playDicePlace(): void {
    this.recordEvent('dice_place');
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Soft weighted thud on casino felt
    this.playTone(ctx, {
      freq: 210,
      endFreq: 88,
      startTime: now,
      duration: 0.11,
      type: 'sine',
      gainPeak: 0.2,
    });

    // Crisp chip click
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.025);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.Q.setValueAtTime(3.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.03);
  }

  /**
   * 3. Tie cancellation: short low descending alert buzz / glissando.
   */
  public playTieCancel(): void {
    this.recordEvent('tie_cancel');
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    this.playTone(ctx, {
      freq: 250,
      endFreq: 132,
      startTime: now,
      duration: 0.24,
      type: 'sawtooth',
      gainPeak: 0.11,
      filterFreq: 750,
    });

    this.playTone(ctx, {
      freq: 235,
      endFreq: 120,
      startTime: now + 0.02,
      duration: 0.23,
      type: 'triangle',
      gainPeak: 0.1,
      filterFreq: 680,
    });
  }

  /**
   * 4. Cash win: golden coin clink / ascending chord scaled by banknote value (in k$).
   */
  public playCashWin(amountK: number = 50): void {
    this.recordEvent('cash_win', amountK);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Scale chord richness with bill value
    const notes =
      amountK >= 80
        ? [659.25, 830.61, 987.77, 1318.51] // E5 G#5 B5 E6 (jackpot shimmer)
        : amountK >= 50
          ? [587.33, 739.99, 880.0] // D5 F#5 A5 (warm golden triad)
          : [523.25, 659.25]; // C5 E5 (clean coin clink)

    notes.forEach((freq, idx) => {
      this.playTone(ctx, {
        freq,
        startTime: now + idx * 0.055,
        duration: 0.24,
        type: 'sine',
        gainPeak: 0.11,
      });
      // Subtle metallic harmonic overtone
      this.playTone(ctx, {
        freq: freq * 2,
        startTime: now + idx * 0.055,
        duration: 0.12,
        type: 'triangle',
        gainPeak: 0.032,
      });
    });
  }

  /**
   * 5. Start of active player's turn: subtle, pleasant 2-note notification chime.
   */
  public playYourTurn(): void {
    this.recordEvent('your_turn');
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.playTone(ctx, {
      freq: 587.33, // D5
      startTime: now,
      duration: 0.15,
      type: 'sine',
      gainPeak: 0.085,
    });
    this.playTone(ctx, {
      freq: 880.0, // A5
      startTime: now + 0.085,
      duration: 0.22,
      type: 'sine',
      gainPeak: 0.095,
    });
  }

  /**
   * 6. End of game / Victory: short celebratory fanfare.
   */
  public playVictory(isWinner: boolean = true): void {
    this.recordEvent('victory', isWinner ? 1 : 0);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const sequence = isWinner
      ? [
          { freq: 523.25, offset: 0, dur: 0.16 }, // C5
          { freq: 659.25, offset: 0.12, dur: 0.16 }, // E5
          { freq: 783.99, offset: 0.24, dur: 0.16 }, // G5
          { freq: 1046.5, offset: 0.36, dur: 0.55 }, // C6
        ]
      : [
          { freq: 440.0, offset: 0, dur: 0.18 }, // A4
          { freq: 523.25, offset: 0.14, dur: 0.18 }, // C5
          { freq: 659.25, offset: 0.28, dur: 0.42 }, // E5
        ];

    for (const note of sequence) {
      this.playTone(ctx, {
        freq: note.freq,
        startTime: now + note.offset,
        duration: note.dur,
        type: 'triangle',
        gainPeak: 0.13,
      });
      this.playTone(ctx, {
        freq: note.freq * 1.5,
        startTime: now + note.offset,
        duration: note.dur * 0.75,
        type: 'sine',
        gainPeak: 0.04,
      });
    }

    if (isWinner) {
      // Final warm chord pad on the C6 peak
      this.playTone(ctx, {
        freq: 523.25,
        startTime: now + 0.36,
        duration: 0.55,
        type: 'sine',
        gainPeak: 0.08,
      });
      this.playTone(ctx, {
        freq: 783.99,
        startTime: now + 0.36,
        duration: 0.55,
        type: 'sine',
        gainPeak: 0.08,
      });
    }
  }
}

export const soundManager = new SoundManager();

// Expose read-only inspection handle for automated browser verification
if (typeof window !== 'undefined') {
  (window as unknown as { __sixCashSound?: SoundManager }).__sixCashSound = soundManager;
}
