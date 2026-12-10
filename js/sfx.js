// Tiny WebAudio synth — no assets, no dependencies.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.master = null;
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.22;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (on) {
      const ctx = this.ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    }
  }

  tone(freq, dur, type = 'sine', gain = 0.5, slide = 0) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, gain = 0.4, filterFreq = 900) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bq = ctx.createBiquadFilter();
    bq.type = 'lowpass';
    bq.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(bq).connect(g).connect(this.master);
    src.start(t);
  }

  hit() { this.tone(180 + Math.random() * 60, 0.08, 'square', 0.18, -80); }
  crit() { this.tone(620, 0.14, 'triangle', 0.3, -260); }
  join() { this.tone(520, 0.09, 'sine', 0.22, 220); this.tone(780, 0.12, 'sine', 0.14, 300); }
  bossHit() { this.noise(0.18, 0.3, 500); this.tone(70, 0.22, 'sine', 0.35, -30); }
  slam() { this.noise(0.4, 0.5, 320); this.tone(48, 0.5, 'sine', 0.5, -20); }
  victory() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.24, 'triangle', 0.25), i * 110));
  }
  defeat() {
    [330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, 'sawtooth', 0.18), i * 170));
  }
}
