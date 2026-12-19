class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.65;

  public configure(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  private ensureCtx(): AudioContext | null {
    if (!this.enabled || this.volume <= 0) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.2,
    delay = 0,
    endFreq?: number
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    const peak = gainLevel * this.volume;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public cardSelect(): void {
    this.playTone(580, 0.06, 'triangle', 0.14, 0, 740);
  }

  public cardPlay(): void {
    this.playTone(220, 0.12, 'triangle', 0.2, 0, 95);
    this.playTone(440, 0.08, 'sine', 0.08, 0.02, 260);
  }

  public trombonCall(): void {
    // Dramatic brass-like trombone blast!
    this.playTone(196, 0.18, 'sawtooth', 0.22, 0, 185);
    this.playTone(246.9, 0.28, 'sawtooth', 0.2, 0.14, 233);
    this.playTone(146.8, 0.42, 'sawtooth', 0.24, 0.28, 130.8);
  }

  public bluffCaught(): void {
    this.playTone(523.25, 0.12, 'triangle', 0.22, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.22, 0.1);
    this.playTone(783.99, 0.25, 'triangle', 0.24, 0.2);
  }

  public truthPenalty(): void {
    this.playTone(220, 0.18, 'sawtooth', 0.18, 0, 165);
    this.playTone(155.56, 0.32, 'sawtooth', 0.18, 0.14, 110);
  }

  public burn(): void {
    this.playTone(440, 0.12, 'triangle', 0.2, 0, 660);
    this.playTone(660, 0.15, 'triangle', 0.22, 0.08, 990);
    this.playTone(880, 0.25, 'sine', 0.2, 0.16, 1320);
  }

  public victory(): void {
    this.playTone(523.25, 0.18, 'triangle', 0.2, 0);
    this.playTone(659.25, 0.18, 'triangle', 0.2, 0.12);
    this.playTone(783.99, 0.18, 'triangle', 0.22, 0.24);
    this.playTone(1046.5, 0.45, 'triangle', 0.24, 0.36);
  }

  public notification(): void {
    this.playTone(620, 0.1, 'sine', 0.14, 0);
    this.playTone(820, 0.14, 'sine', 0.12, 0.08);
  }
}

export const sound = new SoundManager();
