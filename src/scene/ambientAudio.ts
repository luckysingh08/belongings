/**
 * Procedural Web Audio Ambient Soundscape
 * ---------------------------------------
 * Synthesizes a soft natural breeze and warm harmonic pad completely in-browser
 * using Web Audio API (zero external audio files or 404 dependencies).
 */

export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private isEnabled = false;

  public toggle(): boolean {
    if (this.isEnabled) {
      this.disable();
      return false;
    }
    this.enable();
    return true;
  }

  public getEnabled(): boolean {
    return this.isEnabled;
  }

  private initContext() {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 1. Soft Filtered Pink-ish Wind Breeze
    const bufferSize = ctx.sampleRate * 4;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let b0 = 0,
      b1 = 0,
      b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      output[i] = (b0 + b1 + b2) * 0.45;
    }

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.4;
    this.windFilter = filter;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.14;
    this.windGain = windGain;

    noiseSource.connect(filter);
    filter.connect(windGain);
    windGain.connect(master);
    noiseSource.start();

    // 2. Warm Luminous Drone Pad (D2, A2, F#3, E4 - serene Lydian warmth)
    const freqs = [146.83, 220.0, 369.99, 329.63];
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 680;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.045;
    padFilter.connect(padGain);
    padGain.connect(master);

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = (idx - 1.5) * 4;
      osc.connect(padFilter);
      osc.start();
      this.padOscs.push(osc);
    });
  }

  public enable() {
    this.initContext();
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.isEnabled = true;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.65, now, 0.8);
  }

  public disable() {
    if (!this.ctx || !this.masterGain) return;
    this.isEnabled = false;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.45);
  }

  public setSceneMood(sceneIndex: 1 | 2 | 3 | 4) {
    if (!this.ctx || !this.windFilter || !this.windGain) return;
    const now = this.ctx.currentTime;
    const freqMap: Record<number, number> = {
      1: 320,
      2: 430,
      3: 540,
      4: 260,
    };
    const gainMap: Record<number, number> = {
      1: 0.13,
      2: 0.18,
      3: 0.24,
      4: 0.16,
    };
    this.windFilter.frequency.setTargetAtTime(freqMap[sceneIndex], now, 1.4);
    this.windGain.gain.setTargetAtTime(gainMap[sceneIndex], now, 1.2);

    if (this.isEnabled) {
      this.playGentleChime(sceneIndex);
    }
  }

  private playGentleChime(sceneIndex: 1 | 2 | 3 | 4) {
    if (!this.ctx || !this.masterGain) return;
    const notes: Record<number, number[]> = {
      1: [587.33, 880.0],
      2: [440.0, 659.25, 880.0],
      3: [554.37, 739.99, 1108.73],
      4: [493.88, 659.25, 987.77],
    };
    const chord = notes[sceneIndex];
    const now = this.ctx.currentTime;

    chord.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.04, now + i * 0.16 + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 2.8);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 3.0);
    });
  }

  public dispose() {
    this.padOscs.forEach((o) => {
      try {
        o.stop();
      } catch {
        // already stopped
      }
    });
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
