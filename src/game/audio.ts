/**
 * High-volume synthesized Web Audio API sound effects + Android haptic feedback.
 * Routes all sounds through a DynamicsCompressorNode limiter so effects sound
 * full, loud, and punchy on phone speakers without clipping or distortion.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  public soundEnabled = true;
  public hapticsEnabled = true;

  private ensureContext(): { ctx: AudioContext; out: AudioNode } | null {
    if (!this.soundEnabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Compressor keeps volume loud & full while preventing speaker distortion
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-10, this.ctx.currentTime);
      comp.knee.setValueAtTime(12, this.ctx.currentTime);
      comp.ratio.setValueAtTime(6, this.ctx.currentTime);
      comp.attack.setValueAtTime(0.003, this.ctx.currentTime);
      comp.release.setValueAtTime(0.12, this.ctx.currentTime);

      const master = this.ctx.createGain();
      master.gain.setValueAtTime(1.0, this.ctx.currentTime); // Full 100% volume

      comp.connect(master);
      master.connect(this.ctx.destination);

      this.compressor = comp;
      this.masterGain = master;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return { ctx: this.ctx, out: this.compressor ?? this.masterGain ?? this.ctx.destination };
  }

  public unlockAudio() {
    this.ensureContext();
  }

  public vibrate(pattern: number | number[]) {
    if (!this.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore on unsupported browsers
      }
    }
  }

  public playTap() {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(580, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.055);
    gain.gain.setValueAtTime(0.55, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  public playEscape(combo = 1) {
    this.vibrate(14);
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    // Bright ascending pentatonic chime scaled by combo
    const pentatonic = [0, 2, 4, 7, 9, 12, 14, 16, 19];
    const semitone = pentatonic[Math.min(Math.max(0, combo - 1), pentatonic.length - 1)];
    const baseFreq = 420 * Math.pow(2, semitone / 12);

    // Primary punchy chime
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.5, t + 0.16);
    gain.gain.setValueAtTime(0.78, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.26);

    // Harmonic sparkle overtone for crisp presence on small speakers
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(baseFreq * 2, t);
    osc2.frequency.exponentialRampToValueAtTime(baseFreq * 3, t + 0.12);
    gain2.gain.setValueAtTime(0.32, t);
    gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc2.connect(gain2);
    gain2.connect(out);
    osc2.start(t);
    osc2.stop(t + 0.18);

    // Bold airy slide whoosh
    const bufferSize = Math.floor(ctx.sampleRate * 0.15);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1000, t);
    filter.frequency.exponentialRampToValueAtTime(2800, t + 0.14);
    filter.Q.value = 1.2;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.45, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(out);
    noise.start(t);
  }

  public playBlocked() {
    this.vibrate([32, 30, 32]);
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    // Punchy low knock + mid-range buzz so it cuts clearly through phone speakers
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, t);
    osc.frequency.exponentialRampToValueAtTime(92, t + 0.17);
    gain.gain.setValueAtTime(0.9, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.21);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(150, t);
    osc2.frequency.exponentialRampToValueAtTime(75, t + 0.12);
    gain2.gain.setValueAtTime(0.22, t);
    gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc2.connect(gain2);
    gain2.connect(out);
    osc2.start(t);
    osc2.stop(t + 0.15);
  }

  public playUnlock() {
    this.vibrate(20);
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const freqs = [587.33, 880];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + idx * 0.055);
      gain.gain.setValueAtTime(0.62, t + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.055 + 0.19);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t + idx * 0.055);
      osc.stop(t + idx * 0.055 + 0.21);
    });
  }

  public playHint() {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const notes = [659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + i * 0.06);
      gain.gain.setValueAtTime(0.58, t + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.28);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t + i * 0.06);
      osc.stop(t + i * 0.06 + 0.29);
    });
  }

  public playCoin() {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(987.77, t);
    osc.frequency.setValueAtTime(1318.51, t + 0.07);
    gain.gain.setValueAtTime(0.68, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.31);
  }

  public playVictory() {
    this.vibrate([22, 40, 22, 40, 45]);
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = t + i * 0.075;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.75, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.54);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.56);
    });
  }

  public playGameOver() {
    this.vibrate([65, 40, 65]);
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const notes = [329.63, 277.18, 220];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = t + i * 0.12;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.72, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }
}

export const soundEngine = new SoundEngine();
