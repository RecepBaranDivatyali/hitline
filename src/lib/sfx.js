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
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  needleDrop() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    // Warm cartridge thump onto vinyl
    this.tone(115, 0.14, 'sine', 0.16, 0, 58);

    // Brief filtered vinyl crackle pop (~80ms)
    const sampleCount = Math.floor(ctx.sampleRate * 0.08);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.pow(1 - i / sampleCount, 2.2);
      data[i] = (Math.random() * 2 - 1) * env * 0.45;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.value = 0.14;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime + 0.025);
  }

  click() {
    // Crisp warm woodblock / marimba tap
    this.tone(580, 0.055, 'triangle', 0.1, 0, 420);
  }

  lock() {
    // Punchy bass thud + metallic snap
    this.tone(160, 0.11, 'sine', 0.16, 0, 72);
    this.tone(820, 0.06, 'triangle', 0.1, 0.035, 520);
  }

  drumroll() {
    // 6 escalating suspense ticks over ~750ms
    const freqs = [220, 260, 305, 355, 415, 480];
    freqs.forEach((f, idx) => {
      this.tone(f, 0.065, 'triangle', 0.09 + idx * 0.01, idx * 0.125, f * 0.92);
    });
  }

  correct() {
    // Bright major-9th arpeggio chord (C5-E5-G5-B5-D6)
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    notes.forEach((f, idx) => {
      this.tone(f, idx === notes.length - 1 ? 0.34 : 0.16, 'triangle', 0.13, idx * 0.065);
    });
  }

  tightHit() {
    this.correct();
    // Shimmering high bell overtone for tight-gap accuracy
    this.tone(1567.98, 0.42, 'sine', 0.1, 0.28);
    this.tone(2093.0, 0.45, 'sine', 0.08, 0.36);
  }

  steal() {
    // Dramatic synth stab + rising heist chord (A4-D5-F#5-A5)
    this.tone(220, 0.14, 'sawtooth', 0.09, 0, 196);
    [440, 587.33, 739.99, 880].forEach((f, idx) => {
      this.tone(f, idx === 3 ? 0.32 : 0.14, 'triangle', 0.13, 0.07 + idx * 0.07);
    });
  }

  miss() {
    // Turntable power-down / pitch-drop stop effect
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.42);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.42);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  token() {
    // Sparkling dual-coin chime (E6 -> B6)
    this.tone(1318.51, 0.11, 'sine', 0.12, 0);
    this.tone(1975.53, 0.22, 'sine', 0.13, 0.07);
  }

  victory() {
    [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51].forEach((f, idx) => {
      this.tone(f, idx === 5 ? 0.45 : 0.24, 'triangle', 0.14, idx * 0.09);
    });
  }
}

export const sfx = new SoundFX();
