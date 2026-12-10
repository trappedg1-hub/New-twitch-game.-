// Sound & Non-Verbal Vocal Reaction Engine (Inspired by NekoHearts + WebAudio Synth)
// Uses crisp non-verbal anime gasps/sighs/giggles + procedural WebAudio synth for tactile click feedback

type SfxKey =
  | 'tap_soft'
  | 'tap_crit'
  | 'cash'
  | 'shutter'
  | 'heartbeat'
  | 'hype_horn'
  | 'gasp_shy'
  | 'gasp_tease'
  | 'gasp_spicy'
  | 'sub_fanfare';

const VOCAL_POOLS: Record<'shy' | 'tease' | 'spicy' | 'win', string[]> = {
  shy: [
    '/assets/sfx/rikka-ow.mp3',
    '/assets/sfx/ittai.mp3',
    '/assets/sfx/yada.mp3',
    '/assets/sfx/ano_ne.mp3',
  ],
  tease: [
    '/assets/sfx/baka.mp3',
    '/assets/sfx/uwu.mp3',
    '/assets/sfx/hentai.mp3',
    '/assets/sfx/yamette.mp3',
  ],
  spicy: [
    '/assets/sfx/ara_ara.mp3',
    '/assets/sfx/yemete-kudasai-ah.mp3',
    '/assets/sfx/yamette.mp3',
    '/assets/sfx/uwu.mp3',
  ],
  win: [
    '/assets/sfx/yatta.mp3',
    '/assets/sfx/ara_ara.mp3',
  ],
};

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private audioCache: Map<string, HTMLAudioElement> = new Map();
  private lastVocalTime = 0;
  private lastClip = '';

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(m: boolean) {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playMp3(path: string, volume = 0.45, playbackRate = 1.0) {
    if (this.muted) return;
    try {
      let base = this.audioCache.get(path);
      if (!base) {
        base = new Audio(path);
        base.preload = 'auto';
        this.audioCache.set(path, base);
      }
      const clone = base.cloneNode() as HTMLAudioElement;
      clone.volume = Math.min(1, Math.max(0, volume));
      clone.playbackRate = playbackRate;
      clone.play().catch(() => {});
    } catch {
      // ignore autoplay blocks
    }
  }

  // Tactile procedural pop/squish sound on every single click (never tiring)
  public playTapSynth(isCrit: boolean, isMega: boolean, day: number) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const baseFreq = isMega ? 660 : isCrit ? 520 : 310 + day * 14 + (Math.random() * 45 - 22);
    osc.type = isCrit ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * (isCrit ? 1.65 : 1.35), now + 0.065);

    gain.gain.setValueAtTime(isMega ? 0.18 : isCrit ? 0.13 : 0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isCrit ? 0.13 : 0.075));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isCrit ? 0.14 : 0.08));
  }

  // Plays non-verbal anime sigh/gasp/reaction with smart cooldown so fast clicking never overlaps robotically
  public playVocalReaction(day: number, force = false) {
    if (this.muted) return;
    const now = Date.now();
    const minGap = force ? 350 : 2100;
    if (now - this.lastVocalTime < minGap) return;

    const tier: 'shy' | 'tease' | 'spicy' =
      day <= 3 ? 'shy' : day <= 6 ? 'tease' : 'spicy';
    const pool = VOCAL_POOLS[tier];
    const candidates = pool.filter((c) => c !== this.lastClip);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];

    this.lastClip = chosen;
    this.lastVocalTime = now;
    const pitchJitter = 0.96 + Math.random() * 0.09;
    this.playMp3(chosen, force ? 0.52 : 0.38, pitchJitter);
  }

  public playSpecificClip(path: string, volume = 0.5) {
    if (this.muted) return;
    this.lastVocalTime = Date.now();
    this.playMp3(path, volume, 0.98 + Math.random() * 0.05);
  }

  public playCash() {
    this.playMp3('/assets/sfx/cash-ting.mp3', 0.4, 1.0 + Math.random() * 0.08);
  }

  public playSubGoalUnlock() {
    this.playMp3('/assets/sfx/camera-shutter.mp3', 0.55, 1.0);
    setTimeout(() => {
      const winClip = VOCAL_POOLS.win[Math.floor(Math.random() * VOCAL_POOLS.win.length)];
      this.playMp3(winClip, 0.52, 1.0);
    }, 260);
  }

  public playHeartbeat() {
    this.playMp3('/assets/sfx/heartbeat.mp3', 0.42, 1.05);
  }

  public playHypeTrainStart() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    });
  }
}

export const soundEngine = new SoundManager();
