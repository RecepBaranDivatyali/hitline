const MUTE_KEY = 'hitline_sfx_muted';

class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(val) {
    this.muted = Boolean(val);
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume() {
    if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  tone(freq, dur = 0.1, type = 'sine', vol = 0.12, delay = 0, endFreq = null) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + Math.min(0.016, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.025);
  }

  richChordNote(freq, dur = 0.24, vol = 0.09, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(5200, freq * 5), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(700, freq * 1.8), now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    filter.connect(gain);
    gain.connect(ctx.destination);

    // Subtle detuned dual-oscillator warmth (electric piano / synth shimmer)
    for (const detune of [-5, 5]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(detune, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }
  }

  noiseBurst(dur = 0.06, centerFreq = 1800, q = 1.4, vol = 0.1, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.pow(1 - i / sampleCount, 2.1);
      data[i] = (Math.random() * 2 - 1) * env * 0.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  needleDrop() {
    // Warm cartridge thump onto vinyl + crisp dust pop
    this.tone(118, 0.14, 'sine', 0.17, 0, 54);
    this.noiseBurst(0.085, 1900, 1.5, 0.15, 0.02);
  }

  click() {
    // Crisp warm woodblock / marimba tap
    this.tone(620, 0.05, 'triangle', 0.095, 0, 440);
    this.tone(1240, 0.025, 'sine', 0.04, 0, 880);
  }

  lock() {
    // Punchy magnetic bass lock + crisp metallic click
    this.tone(175, 0.12, 'sine', 0.17, 0, 68);
    this.tone(860, 0.065, 'triangle', 0.1, 0.03, 560);
    this.noiseBurst(0.03, 2800, 2.2, 0.07, 0.025);
  }

  drumroll() {
    // Accelerating 8-hit suspense snare + rising timpani pulse (~780ms)
    const offsets = [0, 0.13, 0.25, 0.36, 0.46, 0.55, 0.63, 0.71];
    offsets.forEach((delay, idx) => {
      const baseFreq = 160 + idx * 34;
      const vol = 0.075 + idx * 0.011;
      this.tone(baseFreq, 0.06, 'triangle', vol, delay, baseFreq * 0.88);
      this.noiseBurst(0.045, 2100 + idx * 140, 1.8, 0.05 + idx * 0.008, delay);
    });
  }

  correct() {
    // Warm layered major-9th arpeggio (C5-E5-G5-B5-D6) + soft bass root
    this.tone(261.63, 0.42, 'sine', 0.11, 0);
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    notes.forEach((f, idx) => {
      const dur = idx === notes.length - 1 ? 0.42 : 0.2;
      this.richChordNote(f, dur, 0.095, idx * 0.06);
    });
  }

  tightHit() {
    this.correct();
    // Shimmering triple crystal bell overtones for tight-gap accuracy
    this.tone(1567.98, 0.42, 'sine', 0.09, 0.26);
    this.tone(2093.0, 0.46, 'sine', 0.08, 0.33);
    this.tone(2637.02, 0.5, 'sine', 0.06, 0.4);
  }

  steal() {
    // Dramatic bass drop + rising heist chord (A4-D5-F#5-A5)
    this.tone(220, 0.16, 'sawtooth', 0.085, 0, 110);
    this.noiseBurst(0.06, 1600, 1.4, 0.09, 0.02);
    [440, 587.33, 739.99, 880, 1174.66].forEach((f, idx) => {
      this.richChordNote(f, idx === 4 ? 0.38 : 0.18, 0.095, 0.065 + idx * 0.06);
    });
  }

  miss() {
    // Authentic turntable power-down / vinyl brake stop effect
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(190, now + 0.44);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    filter.connect(gain);
    gain.connect(ctx.destination);

    for (const [type, startF, endF] of [
      ['sawtooth', 310, 88],
      ['triangle', 155, 48],
    ]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(startF, now);
      osc.frequency.exponentialRampToValueAtTime(endF, now + 0.44);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 0.48);
    }
    this.noiseBurst(0.12, 900, 1.2, 0.07, 0.04);
  }

  token() {
    // Sparkling dual-coin chime (E6 -> B6 -> E7 shimmer)
    this.tone(1318.51, 0.12, 'sine', 0.12, 0);
    this.tone(1975.53, 0.24, 'sine', 0.13, 0.065);
    this.tone(2637.02, 0.26, 'triangle', 0.055, 0.12);
  }

  victory() {
    // Full celebratory fanfare with warm bass foundation
    this.tone(261.63, 0.5, 'sine', 0.12, 0);
    this.tone(392.0, 0.55, 'sine', 0.1, 0.28);
    this.tone(523.25, 0.7, 'sine', 0.12, 0.48);
    [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98].forEach((f, idx) => {
      this.richChordNote(f, idx >= 5 ? 0.52 : 0.24, 0.1, idx * 0.085);
    });
  }
}

export const sfx = new SoundFX();
