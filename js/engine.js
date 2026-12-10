import { drawBoss } from './bosses.js';

// ---------------------------------------------------------------------------
// Content tables
// ---------------------------------------------------------------------------

export const WEAPONS = [
  { id: 'spark',  name: 'Spark',        atk: 1.0, cd: 480, cost: 0,    color: '#7cd4ff' },
  { id: 'blade',  name: 'Glow Blade',   atk: 2.1, cd: 440, cost: 150,  color: '#8affc1' },
  { id: 'lance',  name: 'Ion Lance',    atk: 3.4, cd: 410, cost: 520,  color: '#ffd166' },
  { id: 'reaper', name: 'Void Reaper',   atk: 5.2, cd: 380, cost: 1400, color: '#ff7ad9' },
  { id: 'star',   name: 'Star Bane',    atk: 8.0, cd: 350, cost: 3600, color: '#ff5c5c' },
];

export const THEMES = [
  {
    id: 'gloom', name: 'THE GLOOM WRAITH', place: 'Hollow Spire',
    bg: ['#07040f', '#150c2b'], accent: '#a684ff', accent2: '#7cd4ff',
    hp: 9000, scale: 1.32, minions: 'wraithettes',
    taunt: ['the spire remembers you', 'your chat is already dust', 'every message feeds me'],
  },
  {
    id: 'serpent', name: 'COIL OF THE DEEP', place: 'Sunken Temple',
    bg: ['#02100f', '#043034'], accent: '#7ff5e0', accent2: '#38d9a9',
    hp: 15000, scale: 1.3, minions: 'spawn',
    taunt: ['the tide answers to me', 'drown in the flock', 'salt in your keyboards'],
  },
  {
    id: 'sentinel', name: 'THE SENTINEL', place: 'Forge of Ruin',
    bg: ['#0d0803', '#2a1405'], accent: '#ffb347', accent2: '#ff6b35',
    hp: 24000, scale: 1.14, minions: 'turret',
    taunt: ['ORDER WILL BE RESTORED', 'you are unregistered', 'compliance is mercy'],
  },
  {
    id: 'maw', name: 'THE MUTTERING MAW', place: 'Void Choir',
    bg: ['#0a020c', '#26002e'], accent: '#e070ff', accent2: '#ff4d8d',
    hp: 36000, scale: 1.06, minions: 'echo',
    taunt: ['we say your name backwards', 'listen closely', 'the choir has no throat'],
  },
];

const BOTS = [
  'pixelgoblin', 'Nyxia', 'byteBandit', 'Lurker_42', 'CrimsonToast', 'voidmilk',
  'hello_kitten', 'Grimalkin', 'SneakyPeek', 'tofu_king', 'ratwithwifi', 'ZeroCool',
  'MoonMoth', 'spaghett', 'Kryoz', 'nocturne', 'BlipBlop', 'mothman_irl',
  'Starfall', 'hexed', 'claymore', 'pigeon.exe', 'SoftRiot', 'klaxxon',
];
const BOT_LINES = [
  'lets goooo', 'is the boss supposed to do that', 'POG', 'i only came for the drop',
  'KEKW', 'attack attack attack', 'my hands are shaking', 'this music slaps',
  'chat is the real boss', 'i have 3 hp and no regrets', 'hi mom', 'one more hit',
  'my cat is pressing keys', 'not again', 'we ball', 'gg', '?!', 'trust the process',
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const fmt = (n) => (n >= 1000000 ? (n / 1000000).toFixed(1) + 'M' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : Math.round(n).toString());

function hashHue(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

// ---------------------------------------------------------------------------
// Game
// ---------------------------------------------------------------------------

export class Game {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onEvent = opts.onEvent || (() => {});
    this.onStats = opts.onStats || (() => {});
    this.onPhase = opts.onPhase || (() => {});

    this.players = new Map();
    this.bolts = [];
    this.parts = [];
    this.floats = [];
    this.shake = 0;
    this.sparks = [];
    this.time = 0;
    this.paused = false;
    this.demo = opts.demo !== false;

    this.cycle = 0;
    this.theme = THEMES[0];
    this.boss = this.makeBoss(THEMES[0]);
    this.phase = 1;
    this.fightStarted = null;
    this.bossFlash = 0;
    this.bossHurt = 0;
    this.bossLunge = 0;
    this.state = 'intro'; // intro | fight | victory
    this.stateTimer = 2.4;
    this.combo = 0;
    this.comboTimer = 0;
    this.spotlight = null;

    this.totalDamage = 0;
    this.totalAttacks = 0;
    this.totalJoins = 0;
    this.startedAt = performance.now();
    this.messagesProcessed = 0;

    this.queue = [];          // inbound chat messages
    this.dmgWindow = [];      // rolling {at, dmg} shown in the stats readout
    this.attackLog = [];      // timestamps of recent swings
    this.progress = 0;        // 0..1 real damage bar; the boss dies when this fills
    this.paceRate = 0;
    this.baseDuration = 78;   // seconds a fight should take, at any channel size
    this.lastPace = 0;
    this.fightDamage = 0;
    this.fightWearned = false;
    this.demoTimer = 0;
    this.bossTimer = 0;
    this.reviveCheck = 0;
    this.hudFade = 1;

    this.bgStars = this.makeStars(160);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this._raf = null;
    this._last = 0;
  }

  // -- setup ---------------------------------------------------------------
  makeStars(n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push({ x: Math.random(), y: Math.random(), z: rand(0.2, 1), s: rand(0.5, 1.8), tw: rand(0, 6.28) });
    }
    return out;
  }

  makeBoss(theme) {
    const lvl = this.cycle || 0;
    // The bar is cosmetic: it shows raw damage dealt, so the numbers a chat sees
    // are always its own damage and grow with the channel. The actual kill is
    // driven by `progress`, which normalises to the room's real output — that is
    // what keeps a 3-viewer chat and a 4,000-viewer raid on the same pace.
    const base = theme.hp * Math.pow(1.55, lvl);
    const hp = Math.round(clamp(base, 500, 500_000_000));
    return {
      id: theme.id,
      name: theme.name,
      maxHp: hp,
      hp,
      scale: theme.scale || 1,
      x: 0, y: 0,
    };
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.W = w;
    this.H = h;
    this.cx = w / 2;
    // keep the boss vertically centered in the empty space above the player arc
    this.cy = h * 0.44;
    this.arenaR = Math.min(w * 0.42, h * 0.46);
  }

  start() {
    if (this._raf) return;
    this._last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - this._last) / 1000);
      this._last = now;
      if (!this.paused) this.update(dt);
      this.draw(now);
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  setPaused(p) { this.paused = !!p; }

  setDemo(on) {
    this.demo = !!on;
    if (!on) {
      // clear synthetic players so a live channel starts clean
      this.players.clear();
      this.combo = 0;
      this.onEvent({ kind: 'sys', text: 'Demo bots disabled — waiting for chat', color: '#7cd4ff' });
    }
  }

  // -- inbound chat --------------------------------------------------------
  addChat(msg) {
    this.queue.push({ ...msg, at: performance.now() });
    if (this.queue.length > 400) this.queue.splice(0, this.queue.length - 400);
  }

  join(msg, silent = false) {
    const name = (msg.user || 'anon').slice(0, 22);
    const key = name.toLowerCase();
    if (this.players.has(key)) return this.players.get(key);
    const p = {
      key, name,
      color: msg.color || `hsl(${hashHue(name)}, 85%, 65%)`,
      hp: 100, maxHp: 100,
      level: 1, xp: 0,
      coins: 0,
      weapon: 0,
      rageUntil: 0, shield: 0,
      lastAttack: 0, downUntil: 0,
      damage: 0, hits: 0,
      angle: 0, order: this.players.size,
      bot: !!msg.bot,
      bobSeed: Math.random() * 6.28,
    };
    this.players.set(key, p);
    this.totalJoins++;
    this.peakPlayers = Math.max(this.peakPlayers || 0, this.players.size);
    this.arrangePlayers();
    if (!silent) {
      this.onEvent({ kind: 'join', user: p.name, color: p.color, text: 'joined the raid' });
      this.burst(p, 12, p.color);
    }
    return p;
  }

  arrangePlayers() {
    const list = [...this.players.values()].slice(0, 64);
    // arc centered on the bottom of the arena (angle PI/2), fanned left to right
    const spread = Math.PI * 0.82;
    const start = Math.PI / 2 - spread / 2;
    list.forEach((p, i) => {
      const t = list.length === 1 ? 0.5 : i / (list.length - 1);
      p.angle = start + spread * t;
    });
    this.visiblePlayers = list;
    this.topKeys = new Set(
      list.slice().sort((a, b) => b.damage - a.damage).slice(0, 8).map((p) => p.key),
    );
  }

  playerPos(p) {
    const r = this.arenaR * 0.94;
    const wob = Math.sin(this.time * 1.4 + p.bobSeed) * 6;
    return {
      x: this.cx + Math.cos(p.angle) * (r + wob),
      y: this.cy + Math.sin(p.angle) * r * 0.6 + 34 + wob * 0.5,
    };
  }

  // -- commands ------------------------------------------------------------
  command(msg, text) {
    const key = msg.user.toLowerCase();
    const p = this.players.get(key);
    const [cmdRaw, ...args] = text.slice(1).split(/\s+/);
    const cmd = cmdRaw.toLowerCase();
    const say = (t, color = '#cfc7ff') => this.onEvent({ kind: 'sys', user: msg.user, color: msg.color || '#fff', text: t });

    switch (cmd) {
      case 'join':
        if (!p) { this.join(msg); say('you are in the raid. every message attacks.'); }
        else say('already enlisted. keep typing.');
        break;
      case 'heal': case 'potion': case 'med':
        if (!p) return this.join(msg);
        if (p.hp >= p.maxHp) { say('your health is full.'); break; }
        if (p.coins < 25) { say('need 25 coins to heal (you have ' + Math.floor(p.coins) + ').'); break; }
        p.coins -= 25;
        p.hp = Math.min(p.maxHp, p.hp + 45);
        this.burst(p, 14, '#8affc1');
        this.float(this.playerPos(p), '+45 HP', '#8affc1', 16);
        say('healed for 45 HP.');
        break;
      case 'shield':
        if (!p) return this.join(msg);
        if (p.shield > this.time) { say('shield already up.'); break; }
        if (p.coins < 40) { say('need 40 coins for a shield.'); break; }
        p.coins -= 40;
        p.shield = this.time + 12;
        this.burst(p, 18, '#7cd4ff');
        say('shield online for 12s.');
        break;
      case 'rage':
        if (!p) return this.join(msg);
        if (p.rageUntil > this.time) { say('rage still active.'); break; }
        if (p.coins < 60) { say('need 60 coins to rage.'); break; }
        p.coins -= 60;
        p.rageUntil = this.time + 8;
        this.burst(p, 20, '#ff5c5c');
        say('RAGE! double damage for 8s.');
        break;
      case 'buy': case 'upgrade': case 'upg': {
        if (!p) return this.join(msg);
        const want = (args[0] || '').toLowerCase();
        let idx = WEAPONS.findIndex((w) => w.id === want);
        if (idx < 0) idx = p.weapon + 1;
        if (idx <= p.weapon) { say('you already own that. try !buy ' + (WEAPONS[p.weapon + 1]?.id || '')); break; }
        if (idx !== p.weapon + 1) { say('you must buy weapons in order. next: ' + WEAPONS[p.weapon + 1].id); break; }
        const w = WEAPONS[idx];
        if (p.coins < w.cost) { say(`${w.name} costs ${w.cost} coins. you have ${Math.floor(p.coins)}.`); break; }
        p.coins -= w.cost;
        p.weapon = idx;
        this.burst(p, 26, w.color);
        this.onEvent({ kind: 'loot', user: p.name, color: p.color, text: `upgraded to ${w.name}` });
        break;
      }
      case 'weapon': case 'inv': case 'gear':
        if (!p) return this.join(msg);
        say(`${WEAPONS[p.weapon].name} · lvl ${p.level} · ${Math.floor(p.coins)} coins`);
        break;
      case 'top': case 'rank': case 'lb':
        say('leaderboard is on the right →');
        break;
      case 'help': case 'commands':
        say('!join !heal(25) !shield(40) !rage(60) !buy !gear — plain messages attack');
        break;
      case 'gg':
        say('gg wp');
        this.burst(p || this.players.get(key) || { angle: Math.PI / 2 }, 10, '#8affc1');
        break;
      default:
        // unknown command: treat as an emote attempt, still attack
        if (p) this.playerAttack(p);
    }
  }

  // -- combat --------------------------------------------------------------
  xpNeeded(level) { return Math.round(14 * Math.pow(1.35, level - 1)); }

  playerAttack(p) {
    if (p.downUntil > this.time) return;
    if (this.state !== 'fight') return;
    const w = WEAPONS[p.weapon];
    const now = this.time;
    const haste = p.level > 6 ? 0.92 : 1;
    if (now - p.lastAttack < (w.cd / 1000) * haste) return;
    p.lastAttack = now;

    const rage = p.rageUntil > now;
    const crit = Math.random() < 0.12 + p.level * 0.006;
    let dmg = (9 + p.level * 2.6) * w.atk * rand(0.9, 1.12);
    if (rage) dmg *= 2;
    if (crit) dmg *= 2.2;
    dmg = Math.round(dmg);

    // aim somewhere on the boss body
    const b = this.boss;
    const ang = Math.random() * Math.PI * 2;
    const rad = rand(0.1, 0.75) * 120 * b.scale;
    const tx = this.cx + Math.cos(ang) * rad;
    const ty = this.cy + Math.sin(ang) * rad * 0.9;

    const from = this.playerPos(p);
    this.bolts.push({
      x1: from.x, y1: from.y, x2: tx, y2: ty,
      t: 0, life: 0.16 + Math.random() * 0.06,
      color: rage ? '#ff7a7a' : w.color, crit, player: p.key,
    });

    this.applyDamage(p, dmg, tx, ty, crit, w.color);
    p.hits++;
  }

  applyDamage(p, dmg, x, y, crit, color) {
    this.totalDamage += dmg;
    this.swingsThisFight = (this.swingsThisFight || 0) + 1;
    this.fightRawDamage = (this.fightRawDamage || 0) + dmg;
    this.dmgWindow.push({ at: this.time, dmg });
    this.fightDamage = (this.fightDamage || 0) + dmg;
    if (this.dmgWindow.length > 900) this.dmgWindow.splice(0, this.dmgWindow.length - 900);

    // One swing costs the raid a fixed share of the fight, where the share is
    // derived from how many attacks per second this room is capable of — estimated
    // from attendance immediately, refined by what actually arrives. That keeps a
    // 3-viewer chat and a 4,000-viewer raid on the same ~80 second fight.
    const elapsed = this.time - (this.fightStarted ?? 0);
    if (elapsed > 1 && this.state === 'fight') {
      // capability: measured swings/sec once we have a sample, attendance before that
      const capable = this.attackLog.length >= 8
        ? Math.max(1.0, this.attackRate(5))
        : Math.max(1.0, this.players.size * 0.6);
      this.progress = Math.min(1.05, this.progress + 1 / (capable * this.baseDuration));
      this.sizeBossBar(capable);
    }
    this.bossFlash = Math.min(1, this.bossFlash + (crit ? 0.5 : 0.22));
    this.bossHurt = 0.25;
    p.damage += dmg;
    this.totalAttacks++;
    this.combo++;
    this.comboTimer = 1.4;
    this.lastHitAt = this.time;
    this.attackLog.push(this.time);
    // prune by time, never by count: a busy raid can throw thousands of swings a
    // second and capping the array would silently under-measure it
    while (this.attackLog.length > 12 && this.attackLog[0] < this.time - 8) this.attackLog.shift();
    if (this.attackLog.length > 60000) this.attackLog.splice(0, this.attackLog.length - 60000);

    if (this.floats.length < 46) {
      this.float(
        { x: x + rand(-26, 26), y: y - 14 },
        (crit ? '' : '') + dmg, crit ? '#ffffff' : color,
        crit ? 26 : 17, crit,
      );
    }
    this.burstAt(x, y, crit ? 16 : 7, crit ? '#ffffff' : color, crit ? 300 : 170);

    if (crit) this.onCrit = true;

    // xp & level
    p.xp += dmg * 0.06;
    const need = this.xpNeeded(p.level);
    if (p.xp >= need && p.level < 40) {
      p.xp -= need;
      p.level++;
      p.maxHp = 100 + p.level * 10;
      p.hp = Math.min(p.maxHp, p.hp + 20);
      this.float(this.playerPos(p), `LEVEL ${p.level}`, '#ffe066', 18);
      this.burst(p, 22, '#ffe066');
      if (p.level % 5 === 0) {
        this.spotlight = { name: p.name, color: p.color, text: `reached level ${p.level}`, at: this.time };
      }
    }
    p.coins += dmg * 0.05;

  }

  // The bar's totals are set so the number on screen is roughly the damage the room
  // will actually deal over the fight — a 3-viewer chat sees a small pool, a raid
  // sees a huge one — while `progress` underneath moves at the same speed for both.
  sizeBossBar(capable) {
    const avgHit = this.swingsThisFight ? this.fightRawDamage / this.swingsThisFight : 12;
    const total = capable * this.baseDuration * avgHit;
    const target = Math.round(clamp(total, 4000, 400_000_000));
    // ease toward the estimate so the number does not jitter frame to frame
    this.boss.maxHp = Math.round(this.boss.maxHp + (target - this.boss.maxHp) * 0.06);
  }

  attackRate(window = 4) {
    const cutoff = this.time - window;
    let n = 0;
    for (let i = this.attackLog.length - 1; i >= 0; i--) {
      if (this.attackLog[i] < cutoff) break;
      n++;
    }
    return n / window;
  }

  dps(window = 6) {
    const cutoff = this.time - window;
    let sum = 0;
    for (let i = this.dmgWindow.length - 1; i >= 0; i--) {
      const d = this.dmgWindow[i];
      if (d.at < cutoff) break;
      sum += d.dmg;
    }
    // Early in a fight the sample is short, so normalise by the time actually seen.
    // A watching room dips whenever viewers are down or between keys, so also fold
    // in the whole-fight average; that keeps pacing from throttling to a lull.
    const observed = Math.min(window, Math.max(1.5, this.time - (this.fightStarted ?? 0)));
    const windowed = sum / observed;
    const elapsed = this.time - (this.fightStarted ?? 0);
    const overall = elapsed > 8 ? (this.fightDamage || 0) / elapsed : 0;
    return Math.max(windowed, overall * 0.9);
  }

  bossAttack() {
    const living = [...this.players.values()].filter((p) => p.downUntil <= this.time);
    if (!living.length) return;
    const count = Math.max(1, Math.ceil(living.length * rand(0.28, 0.5)));
    const shuffled = living.slice().sort(() => Math.random() - 0.5).slice(0, count);
    const base = 9 + this.cycle * 3;
    let kills = 0;
    for (const p of shuffled) {
      if (p.shield > this.time) {
        this.float(this.playerPos(p), 'BLOCK', '#7cd4ff', 16);
        this.burst(p, 14, '#7cd4ff');
        continue;
      }
      const dmg = Math.round(rand(base, base * 1.7));
      p.hp -= dmg;
      this.slam(p, dmg);
      if (p.hp <= 0) {
        p.hp = 0;
        p.downUntil = this.time + rand(6, 9);
        kills++;
        this.onEvent({ kind: 'down', user: p.name, color: p.color, text: 'was knocked out' });
        this.burst(p, 24, '#ff5c5c');
      }
    }
    this.shake = Math.min(1, this.shake + 0.5);
    this.bossLunge = 1;
    if (kills >= 3) this.onEvent({ kind: 'sys', text: `the boss flattened ${kills} raiders`, color: this.theme.accent2 });
    this.phaseCheck();
  }

  slam(p, dmg) {
    const pos = this.playerPos(p);
    this.hitMarks = this.hitMarks || [];
    this.hitMarks.push({ x: pos.x, y: pos.y, t: 0 });
    this.float({ x: pos.x, y: pos.y - 6 }, '-' + dmg, '#ff6b6b', 18);
  }

  phaseCheck() {
    const pct = 1 - this.progress;
    const next = pct > 0.6 ? 1 : pct > 0.25 ? 2 : 3;
    if (next > this.phase) {
      this.phase = next;
      this.shake = 1;
      this.onPhase(next);
      this.onEvent({
        kind: 'phase',
        text: next === 2 ? 'PHASE 2 — the boss is enraged' : 'FINAL PHASE — everything hits harder',
        color: '#ff5c5c',
      });
      for (let i = 0; i < 60; i++) this.burstAt(this.cx, this.cy, 1, this.theme.accent2, 500);
    }
  }

  victory() {
    const dur = Math.max(3, this.time - (this.fightStarted ?? 0));
    const fightRate = (this.fightDamage || 0) / dur;
    this.paceRate = this.paceRate ? Math.max(this.paceRate * 0.7, fightRate) : fightRate;
    this.state = 'victory';
    this.stateTimer = 6.5;
    this.onEvent({ kind: 'victory', text: `${this.boss.name} defeated after ${fmt(this.boss.maxHp)} damage`, color: '#ffe066' });
    // payout
    const top = [...this.players.values()].sort((a, b) => b.damage - a.damage).slice(0, 24);
    top.forEach((p, i) => { p.coins += 60 + (24 - i) * 6; });
    for (let i = 0; i < 160; i++) this.burstAt(this.cx, this.cy, 1, pick(['#ffe066', '#ff7ad9', this.theme.accent]), 700);
    this.shake = 1;
    this.rainLoot = true;
    setTimeout(() => { this.rainLoot = false; }, 5000);
  }

  nextBoss() {
    this.cycle++;
    this.theme = THEMES[this.cycle % THEMES.length];
    this.boss = this.makeBoss(this.theme);
    this.phase = 1;
    this.state = 'intro';
    this.stateTimer = 3;
    this.combo = 0;
    this.lastPace = 0;
    this.progress = 0;
    this.swingsThisFight = 0;
    this.fightRawDamage = 0;
    this.bolts.length = 0;
    for (const p of this.players.values()) {
      p.hp = p.maxHp;
      p.downUntil = 0;
      p.shield = 0;
      p.rageUntil = 0;
    }
    this.onEvent({ kind: 'intro', text: `${this.boss.name} emerges in ${this.theme.place}`, color: this.theme.accent });
    this.onPhase(1);
  }

  // -- fx ------------------------------------------------------------------
  burst(p, n, color) {
    const pos = p.angle !== undefined ? this.playerPos(p) : { x: this.cx, y: this.cy };
    for (let i = 0; i < n; i++) this.burstAt(pos.x, pos.y, 1, color, 220);
  }

  burstAt(x, y, n, color, speed) {
    if (this.parts.length > 520) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rand(0.2, 1) * speed;
      this.parts.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
        life: rand(0.4, 1), max: 1, color, size: rand(1, 3.4), grav: 220,
      });
    }
  }

  float(pos, text, color, size, crit = false) {
    this.floats.push({ x: pos.x, y: pos.y, text: String(text), color, size, life: 1, max: 1, crit });
    if (this.floats.length > 60) this.floats.shift();
  }

  // -- update --------------------------------------------------------------
  update(dt) {
    this.time += dt;
    // `time` starts at 0, and several checks read 0 as "no fight yet"
    if (!this._boot) { this._boot = true; this.time = 0.001; }


    // consume chat queue (rate limited so a raid of 2k viewers can't stall a frame)
    let budget = this.demo ? 12 : 40;
    while (this.queue.length && budget-- > 0) {
      const msg = this.queue.shift();
      this.consume(msg);
    }

    if (this.demo) this.runDemo(dt);

    if (this.state === 'intro') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = 'fight';
        this.fightStarted = this.time;
        this.fightDamage = 0;
        this.swingsThisFight = 0;
        this.fightRawDamage = 0;
        this.fightWearned = false;
        this.progress = 0;
        this.lastPace = 0;
        this.onEvent({ kind: 'sys', text: 'FIGHT — every message is a swing', color: '#8affc1' });
      }
    } else if (this.state === 'fight') {
      const elapsed = this.time - this.fightStarted;
      // Nobody is ever stuck on a boss: a chat that goes quiet still wins eventually.
      const idle = this.time - (this.lastHitAt ?? 0);
      if (elapsed > 150 || (elapsed > 60 && idle > 25)) {
        if (!this.fightWearned) {
          this.fightWearned = true;
          this.onEvent({ kind: 'phase', text: 'the boss is wearing down', color: '#8affc1' });
        }
        this.progress = Math.min(1, this.progress + dt * 0.012);
        this.boss.hp = Math.max(0, Math.round(this.boss.maxHp * (1 - this.progress)));
      }
      this.bossTimer += dt;
      const interval = this.phase >= 3 ? 2.3 : this.phase === 2 ? 3.0 : 3.9;
      if (this.bossTimer > interval) {
        this.bossTimer = 0;
        this.bossAttack();
      }
      // passive boss regen at low phase, creates pressure
      // the bar recovers while nobody is hitting it, so idlers do not tick the boss down
      if (this.time - (this.lastHitAt ?? 0) > 3) {
        this.progress = Math.max(0, this.progress - dt * 0.006);
        this.boss.hp = Math.min(this.boss.maxHp, Math.round(this.boss.maxHp * (1 - this.progress)));
      }
      this.boss.hp = Math.max(0, Math.round(this.boss.maxHp * (1 - Math.min(1, this.progress))));
      if (this.progress >= 0.999 && this.state === 'fight') this.victory();
      this.phaseCheck();
    } else if (this.state === 'victory') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this.nextBoss();
    }

    // revive downed players
    for (const p of this.players.values()) {
      if (p.downUntil && p.downUntil <= this.time) {
        p.downUntil = 0;
        p.hp = p.maxHp;
        this.onEvent({ kind: 'join', user: p.name, color: p.color, text: 'back on their feet' });
        this.burst(p, 16, '#8affc1');
      }
      p.coins = Math.min(99999, p.coins + 0.8 * dt);
    }

    // decay
    this.shake = Math.max(0, this.shake - dt * 2.2);
    this.bossFlash = Math.max(0, this.bossFlash - dt * 3);
    this.bossHurt = Math.max(0, this.bossHurt - dt);
    this.bossLunge = Math.max(0, this.bossLunge - dt * 3);
    this.comboTimer -= dt;
    if (this.comboTimer <= 0 && this.combo) this.combo = 0;

    // bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt;
      if (b.t >= b.life) this.bolts.splice(i, 1);
    }
    // particles
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.grav * dt;
      p.life -= dt;
      if (p.life <= 0) this.parts.splice(i, 1);
    }
    // floats
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.y -= (f.crit ? 62 : 44) * dt;
      f.life -= dt * 1.25;
      if (f.life <= 0) this.floats.splice(i, 1);
    }
    if (this.hitMarks) {
      for (let i = this.hitMarks.length - 1; i >= 0; i--) {
        this.hitMarks[i].t += dt;
        if (this.hitMarks[i].t > 0.7) this.hitMarks.splice(i, 1);
      }
    }
    if (this.spotlight && this.time - this.spotlight.at > 4) this.spotlight = null;

    if ((this.time | 0) % 2 === 0) this.pushStats();
  }

  consume(msg) {
    const text = (msg.text || '').trim();
    if (!text) return;
    this.messagesProcessed++;
    const key = (msg.user || '').toLowerCase();
    if (!this.players.has(key)) this.join(msg);
    const p = this.players.get(key);
    if (!p) return;
    p.color = msg.color || p.color;
    if (text.startsWith('!')) this.command(msg, text);
    else this.playerAttack(p);
  }

  pushStats() {
    this.onStats({
      players: this.players.size,
      alive: [...this.players.values()].filter((p) => p.downUntil <= this.time).length,
      totalDamage: this.totalDamage,
      totalAttacks: this.totalAttacks,
      totalJoins: this.totalJoins,
      cycle: this.cycle + 1,
      phase: this.phase,
      boss: this.boss.name,
      bossPct: Math.max(0, Math.min(1, 1 - this.progress)),
      progress: this.progress,
      combo: this.combo,
      dps: Math.round(this.dps(8)),
      uptime: (performance.now() - this.startedAt) / 1000,
      leaderboard: [...this.players.values()]
        .sort((a, b) => b.damage - a.damage)
        .slice(0, 6)
        .map((p) => ({ name: p.name, color: p.color, damage: Math.round(p.damage), level: p.level, weapon: WEAPONS[p.weapon].name })),
    });
  }

  // -- demo simulation -----------------------------------------------------
  runDemo(dt) {
    this.demoTimer -= dt;
    if (this.demoTimer > 0) return;
    this.demoTimer = rand(0.18, 0.5);

    const names = [...this.players.values()].filter((p) => p.bot);
    // grow the crowd until it feels like a raid
    if (this.players.size < 18 && Math.random() < 0.6) {
      const available = BOTS.filter((b) => !this.players.has(b.toLowerCase()));
      if (available.length) this.join({ user: pick(available), color: `hsl(${hashHue(pick(available))},85%,65%)`, bot: true }, true);
    }
    if (!names.length) return;

    const p = pick(names);
    const r = Math.random();
    if (r < 0.66) {
      this.consume({ user: p.name, text: pick(BOT_LINES), color: p.color });
    } else if (r < 0.72) {
      this.consume({ user: p.name, text: '!heal', color: p.color });
    } else if (r < 0.77) {
      this.consume({ user: p.name, text: '!shield', color: p.color });
    } else if (r < 0.81) {
      this.consume({ user: p.name, text: '!rage', color: p.color });
    } else if (r < 0.85) {
      this.consume({ user: p.name, text: '!buy', color: p.color });
    } else if (r < 0.9) {
      this.consume({ user: p.name, text: pick(['!gg', '!top', '!gear', '!weapon']), color: p.color });
    } else {
      this.consume({ user: p.name, text: pick(BOT_LINES), color: p.color });
    }
  }

  // -- draw ----------------------------------------------------------------
  draw(now) {
    const ctx = this.ctx;
    const W = this.W, H = this.H;
    const th = this.theme;
    ctx.clearRect(0, 0, W, H);

    // camera shake
    const sh = this.shake * 9;
    ctx.save();
    ctx.translate(rand(-sh, sh), rand(-sh, sh));

    // background
    const g = ctx.createRadialGradient(this.cx, this.cy, 40, this.cx, this.cy, Math.max(W, H) * 0.9);
    g.addColorStop(0, th.bg[1]);
    g.addColorStop(1, th.bg[0]);
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, W + 40, H + 40);

    this.drawStars(ctx, now);
    this.drawArena(ctx);
    this.drawBossLayer(ctx, now);

    // hit marks on players
    if (this.hitMarks) {
      for (const m of this.hitMarks) {
        const a = 1 - m.t / 0.7;
        ctx.strokeStyle = `rgba(255,80,80,${a * 0.9})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 8 + m.t * 50, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    this.drawBolts(ctx);
    this.drawPlayers(ctx);
    this.drawParticles(ctx);
    this.drawFloats(ctx);

    if (this.rainLoot) this.drawLootRain(ctx, now);

    ctx.restore();

    this.drawHud(ctx, now);
  }

  drawStars(ctx, now) {
    const t = now / 1000;
    for (const s of this.bgStars) {
      const a = 0.2 + Math.abs(Math.sin(t * 0.8 + s.tw)) * 0.5 * s.z;
      ctx.fillStyle = `rgba(200,210,255,${a})`;
      const x = s.x * this.W;
      const y = ((s.y * this.H + t * 6 * s.z) % this.H);
      ctx.fillRect(x, y, s.s, s.s);
    }
  }

  drawArena(ctx) {
    const th = this.theme;
    const t = this.time;
    ctx.save();
    ctx.translate(this.cx, this.cy);
    ctx.strokeStyle = th.accent;
    ctx.globalAlpha = 0.16;

    // rings
    for (let i = 1; i <= 3; i++) {
      const r = this.arenaR * (0.45 + i * 0.22);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 30, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // rotating runes
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 2;
    const runes = 12;
    for (let i = 0; i < runes; i++) {
      const a = (i / runes) * Math.PI * 2 + t * 0.12;
      const r = this.arenaR * 0.95;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r * 0.55 + 30;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = i % 2 ? th.accent : th.accent2;
      ctx.fillRect(-2, -10, 4, 20);
      ctx.restore();
    }
    // neon grid floor
    ctx.globalAlpha = 0.1;
    ctx.strokeStyle = th.accent2;
    ctx.lineWidth = 1;
    for (let i = -6; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(this.cx + i * 90, this.cy + 40);
      ctx.lineTo(this.cx + i * 220, this.H + 20);
      ctx.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const y = this.cy + 40 + Math.pow(i / 7, 2) * (this.H - this.cy);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.W, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawBossLayer(ctx, now) {
    const b = this.boss;
    const t = now / 1000;
    const lunge = this.bossLunge;
    const yOff = Math.sin(t * 1.2) * 4 + lunge * 26;
    const scale = b.scale * (1 + lunge * 0.05);

    // boss shadow
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(this.cx, this.cy + this.arenaR * 0.5, this.arenaR * 0.42, this.arenaR * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // nameplate glow behind
    ctx.save();
    const aura = ctx.createRadialGradient(this.cx, this.cy, 10, this.cx, this.cy, 280);
    aura.addColorStop(0, this.theme.accent + '22');
    aura.addColorStop(1, 'transparent');
    ctx.fillStyle = aura;
    ctx.fillRect(this.cx - 320, this.cy - 320, 640, 640);
    ctx.restore();

    drawBoss(ctx, { ...b, scale }, this.cx, this.cy + yOff, t, this.phase);

    // white hit flash
    if (this.bossFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.bossFlash * 0.28;
      const g = ctx.createRadialGradient(this.cx, this.cy, 20, this.cx, this.cy, 220);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, 220, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawBolts(ctx) {
    for (const b of this.bolts) {
      const k = b.t / b.life;
      const x = b.x1 + (b.x2 - b.x1) * k;
      const y = b.y1 + (b.y2 - b.y1) * k;
      const tailX = b.x1 + (b.x2 - b.x1) * Math.max(0, k - 0.35);
      const tailY = b.y1 + (b.y2 - b.y1) * Math.max(0, k - 0.35);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(tailX, tailY, x, y);
      grad.addColorStop(0, 'transparent');
      grad.addColorStop(1, b.color);
      ctx.strokeStyle = grad;
      ctx.lineWidth = b.crit ? 4.5 : 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      // slight arc
      const mx = (tailX + x) / 2 + Math.sin(b.t * 40) * 10;
      const my = (tailY + y) / 2 + Math.cos(b.t * 34) * 10;
      ctx.quadraticCurveTo(mx, my, x, y);
      ctx.stroke();
      // impact dot
      ctx.fillStyle = b.color;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(x, y, b.crit ? 4 : 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawPlayers(ctx) {
    const list = this.visiblePlayers || [];
    const t = this.time;
    for (const p of list) {
      const pos = this.playerPos(p);
      const downed = p.downUntil > this.time;
      const alive = !downed;
      const hpPct = clamp(p.hp / p.maxHp, 0, 1);

      ctx.save();
      ctx.translate(pos.x, pos.y);

      if (downed) {
        ctx.globalAlpha = 0.3;
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#666';
        ctx.fillRect(-6, -6, 12, 12);
        ctx.restore();
        continue;
      }

      // aura for buffs
      if (p.rageUntil > t) {
        ctx.globalAlpha = 0.4 + Math.sin(t * 10) * 0.2;
        ctx.fillStyle = '#ff5c5c';
        ctx.beginPath();
        ctx.arc(0, -8, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (p.shield > t) {
        ctx.strokeStyle = 'rgba(124,212,255,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -8, 18 + Math.sin(t * 5) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      // crystal
      const bob = Math.sin(t * 2 + p.bobSeed) * 2.5;
      const wc = WEAPONS[p.weapon].color;
      const size = 8 + Math.min(6, p.level * 0.25);
      ctx.translate(0, bob);
      ctx.shadowColor = wc;
      ctx.shadowBlur = 14;
      const grad = ctx.createLinearGradient(0, -size * 2, 0, size);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.4, wc);
      grad.addColorStop(1, p.color);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -size * 1.7);
      ctx.lineTo(size * 0.75, -size * 0.3);
      ctx.lineTo(size * 0.5, size);
      ctx.lineTo(-size * 0.5, size);
      ctx.lineTo(-size * 0.75, -size * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;

      // hp bar
      const bw = 34;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(-bw / 2, size + 4, bw, 4);
      ctx.fillStyle = hpPct > 0.5 ? '#8affc1' : hpPct > 0.22 ? '#ffd166' : '#ff5c5c';
      ctx.fillRect(-bw / 2, size + 4, bw * hpPct, 4);

      // name — only for the notable raiders, otherwise a full arc is unreadable
      const labelled = (this.topKeys && this.topKeys.has(p.key)) || list.length <= 10;
      if (labelled) {
        ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        const nm = p.name.length > 11 ? p.name.slice(0, 11) + '…' : p.name;
        const tw = ctx.measureText(nm).width;
        ctx.fillRect(-tw / 2 - 3, -size * 2.9, tw + 6, 13);
        ctx.fillStyle = p.color;
        ctx.fillText(nm, 0, -size * 2.0);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
  }

  drawParticles(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.parts) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.restore();
  }

  drawFloats(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    for (const f of this.floats) {
      const a = clamp(f.life, 0, 1);
      ctx.globalAlpha = a;
      if (f.crit) {
        ctx.font = `900 ${f.size + 4}px ui-monospace, monospace`;
        ctx.fillStyle = f.color;
        ctx.shadowColor = '#fff';
        ctx.shadowBlur = 12;
        ctx.fillText(f.text + '!', f.x, f.y);
        ctx.shadowBlur = 0;
      } else {
        ctx.font = `700 ${f.size}px ui-monospace, monospace`;
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
      }
    }
    ctx.restore();
  }

  drawLootRain(ctx, now) {
    const t = now / 1000;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 40; i++) {
      const x = (i * 137.5 + t * 40) % this.W;
      const y = ((i * 91.7 + t * 260) % (this.H + 80)) - 40;
      ctx.fillStyle = i % 3 ? '#ffe066' : this.theme.accent;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(x, y, 3, 10);
    }
    ctx.restore();
  }

  // -- HUD -----------------------------------------------------------------
  drawHud(ctx, now) {
    const W = this.W, H = this.H;
    const th = this.theme;
    const pad = 22;

    // top boss bar
    const barW = Math.min(760, W - 120);
    const bx = (W - barW) / 2;
    const by = 26;

    ctx.save();
    ctx.textAlign = 'center';

    // phase pips
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillText(`ROUND ${this.cycle + 1}`, W / 2, by - 8);

    ctx.font = '800 15px ui-monospace, monospace';
    ctx.fillStyle = th.accent;
    ctx.shadowColor = th.accent;
    ctx.shadowBlur = 14;
    ctx.fillText(this.boss.name, W / 2, by + 6);
    ctx.shadowBlur = 0;

    // bar
    const pct = clamp(this.boss.hp / this.boss.maxHp, 0, 1);
    const barY = by + 16;
    ctx.fillStyle = 'rgba(10,8,18,0.85)';
    roundRect(ctx, bx, barY, barW, 16, 8);
    ctx.fill();
    const grad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
    grad.addColorStop(0, th.accent);
    grad.addColorStop(0.6, th.accent2);
    grad.addColorStop(1, '#ff5c5c');
    ctx.fillStyle = grad;
    roundRect(ctx, bx + 2, barY + 2, Math.max(0, (barW - 4) * pct), 12, 6);
    ctx.fill();

    // segmented phase marks
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 2;
    for (const p of [0.25, 0.6]) {
      ctx.beginPath();
      ctx.moveTo(bx + barW * p, barY);
      ctx.lineTo(bx + barW * p, barY + 16);
      ctx.stroke();
    }

    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(`${fmt(this.boss.hp)} / ${fmt(this.boss.maxHp)}  ·  ${(pct * 100).toFixed(1)}%`, W / 2, barY + 32);

    const hudTop = barY + 52;   // clear the boss bar on short viewports

    // combo
    if (this.combo > 2) {
      const a = clamp(this.comboTimer / 1.4, 0, 1);
      ctx.globalAlpha = a;
      ctx.textAlign = 'left';
      ctx.font = `900 ${28 + Math.min(20, this.combo * 0.4)}px ui-monospace, monospace`;
      ctx.fillStyle = '#ffe066';
      ctx.shadowColor = '#ff9f1c';
      ctx.shadowBlur = 18;
      ctx.fillText(`${this.combo} COMBO`, pad, hudTop + 24);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    // phase label
    if (this.phase > 1) {
      ctx.textAlign = 'right';
      ctx.font = '800 13px ui-monospace, monospace';
      ctx.fillStyle = this.phase === 3 ? '#ff5c5c' : '#ffd166';
      ctx.fillText(this.phase === 3 ? 'FINAL PHASE' : 'PHASE 2', W - pad, hudTop + 16);
    }

    // leaderboard panel
    const lb = [...this.players.values()].sort((a, b) => b.damage - a.damage).slice(0, 6);
    if (lb.length && W > 860) {
      const pw = 236;
      const ph = 38 + lb.length * 25;
      const px = W - pw - pad;
      const py = hudTop + 30;
      ctx.fillStyle = 'rgba(8,6,16,0.62)';
      roundRect(ctx, px, py, pw, ph, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      roundRect(ctx, px, py, pw, ph, 12);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.font = '800 10px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillText('TOP RAIDERS', px + 14, py + 18);

      lb.forEach((p, i) => {
        const y = py + 42 + i * 25;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillStyle = i === 0 ? '#ffe066' : 'rgba(255,255,255,0.35)';
        ctx.fillText(String(i + 1), px + 14, y);
        ctx.fillStyle = p.color;
        const nm = p.name.length > 13 ? p.name.slice(0, 13) + '…' : p.name;
        ctx.fillText(nm, px + 30, y);
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillText(fmt(p.damage), px + pw - 14, y);
        ctx.textAlign = 'left';
      });
    }

    // state banners
    if (this.state === 'intro') {
      const a = clamp(1 - Math.abs(this.stateTimer - 1.5) / 1.5, 0, 1);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = '900 64px ui-monospace, monospace';
      ctx.fillStyle = th.accent;
      ctx.shadowColor = th.accent;
      ctx.shadowBlur = 30;
      ctx.fillText('BOSS INCOMING', W / 2, H * 0.72);
      ctx.font = '700 16px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.shadowBlur = 0;
      ctx.fillText('TYPE ANYTHING TO ATTACK', W / 2, H * 0.72 + 34);
      ctx.globalAlpha = 1;
    }

    if (this.state === 'victory') {
      ctx.textAlign = 'center';
      ctx.font = '900 58px ui-monospace, monospace';
      ctx.fillStyle = '#ffe066';
      ctx.shadowColor = '#ff9f1c';
      ctx.shadowBlur = 30;
      ctx.fillText('VICTORY', W / 2, H * 0.7);
      ctx.shadowBlur = 0;
      ctx.font = '700 15px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillText('next boss in ' + Math.max(0, this.stateTimer).toFixed(1) + 's', W / 2, H * 0.7 + 32);
    }

    // spotlight
    if (this.spotlight) {
      const s = this.spotlight;
      const a = clamp(1 - (this.time - s.at) / 4, 0, 1);
      ctx.globalAlpha = a;
      ctx.textAlign = 'left';
      ctx.font = '800 13px ui-monospace, monospace';
      ctx.fillStyle = s.color;
      ctx.fillText(`★ ${s.name} ${s.text}`, pad, H - 96);
      ctx.globalAlpha = 1;
    }

    // paused
    if (this.paused) {
      ctx.textAlign = 'center';
      ctx.font = '900 40px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText('PAUSED', W / 2, H / 2);
    }

    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
