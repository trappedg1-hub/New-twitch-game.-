import { Game } from './engine.js';
import { TwitchChat } from './twitch.js';
import { Sfx } from './sfx.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const sfx = new Sfx();

const settings = loadSettings();

let game = new Game(canvas, {
  demo: true,
  onEvent: pushFeed,
  onStats: renderStats,
  onPhase: (p) => {
    if (p === 1) return;
    sfx.slam();
  },
});

// lock in the event-driven sounds (hit / crit fire per attack; we throttle)
let lastHitSound = 0;
const originalApply = game.applyDamage.bind(game);
game.applyDamage = (p, dmg, x, y, crit, color) => {
  originalApply(p, dmg, x, y, crit, color);
  const now = performance.now();
  if (now - lastHitSound > 55) {
    lastHitSound = now;
    if (crit) sfx.crit();
    else if (Math.random() < 0.35) sfx.hit();
  }
};

const originalVictory = game.victory.bind(game);
game.victory = () => {
  originalVictory();
  sfx.victory();
};
const originalBossAttack = game.bossAttack.bind(game);
game.bossAttack = () => {
  originalBossAttack();
  sfx.slam();
};

game.start();
renderStats({
  players: 0, totalDamage: 0, totalAttacks: 0, cycle: 1, phase: 1, alive: 0, leaderboard: [],
});

// ---------------------------------------------------------------------------
// Chat wiring
// ---------------------------------------------------------------------------
let chat = null;

function connect(channel, token) {
  if (chat) chat.disconnect();
  game.setDemo(false);
  setChannelPill(channel);
  const st = $('statusText');
  setStatus('connecting', 'connecting…');

  chat = new TwitchChat({
    channel,
    token,
    onMessage: (msg) => game.addChat(msg),
    onStatus: (state, detail) => {
      if (state === 'connected') {
        setStatus('live', 'live');
        toast(`Connected to #${channel}`, true);
        pushFeed({ kind: 'sys', text: `reading #${channel} — every message attacks` });
        sfx.join();
      } else if (state === 'connecting') {
        setStatus('warn', 'connecting…');
      } else if (state === 'reconnecting') {
        setStatus('warn', 'reconnecting…');
      } else if (state === 'authfailed') {
        setStatus('bad', 'auth failed');
        toast(detail || 'Twitch rejected the connection');
      } else if (state === 'error') {
        setStatus('bad', 'error');
        toast(detail || 'Connection error — Twitch chat may be unreachable from this network');
        openSetup();
      } else if (state === 'idle') {
        setStatus('', 'offline');
      }
    },
  });
  chat.connect();
  settings.channel = channel;
  saveSettings();
  closeSetup();
  setTimeout(() => {
    // if the socket never opened, say so rather than showing "connecting" forever
    if (!chat || !chat.ws || chat.ws.readyState !== 1) {
      if (chat && (chat._state === 'connecting' || !chat._state)) {
        setStatus('warn', 'no response');
        toast('Twitch did not answer — check the channel name, or try again');
      }
    }
  }, 9000);
}

function startDemo() {
  if (chat) chat.disconnect();
  chat = null;
  game.setDemo(false);
  game.players.clear();
  game.setDemo(true);
  setChannelPill('demo');
  setStatus('', 'demo mode');
  settings.channel = '';
  saveSettings();
  closeSetup();
  toast('Demo running — these are simulated viewers', true);
}

// ---------------------------------------------------------------------------
// Stats / feed
// ---------------------------------------------------------------------------
const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : Math.round(n).toString());

function renderStats(s) {
  if (!s) return;
  $('stPlayers').textContent = s.players ?? 0;
  $('stDmg').textContent = fmt(s.totalDamage || 0);
  $('stHits').textContent = fmt(s.totalAttacks || 0);
  $('stPlayers').style.color = '';
}

const feedLog = $('feedlog');
const FEED_MAX = 40;
function pushFeed(ev) {
  const row = document.createElement('div');
  row.className = 'row k-' + (ev.kind || 'sys');
  if (ev.user) {
    const u = document.createElement('span');
    u.className = 'u';
    u.style.color = ev.color || '#fff';
    u.textContent = ev.user;
    row.appendChild(u);
    row.appendChild(document.createTextNode(' ' + (ev.text || '')));
  } else {
    row.textContent = ev.text || '';
  }
  feedLog.appendChild(row);
  while (feedLog.children.length > FEED_MAX) feedLog.removeChild(feedLog.firstChild);
  feedLog.scrollTop = feedLog.scrollHeight;
}

function toast(msg, ok = false) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'show' + (ok ? ' ok' : '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.className = ''), 3800);
}

function setStatus(kind, text) {
  const pill = $('statusPill');
  pill.className = 'pill ' + kind;
  $('statusText').textContent = text;
}

function setChannelPill(name) {
  $('chanName').textContent = name || 'demo';
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------
$('startBtn').addEventListener('click', () => {
  const raw = $('channel').value.trim();
  const channel = raw.replace(/^.*twitch\.tv\//i, '').replace(/^#/, '').replace(/\/.*$/, '').trim().toLowerCase();
  if (!channel || !/^[a-z0-9_]{3,25}$/.test(channel)) {
    toast('Enter a valid Twitch channel name');
    $('channel').focus();
    return;
  }
  const token = $('token').value.trim();
  connect(channel, token);
});

$('demoBtn').addEventListener('click', startDemo);

$('channel').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('startBtn').click();
});

$('cfgBtn').addEventListener('click', openSetup);
$('fsBtn').addEventListener('click', toggleFullscreen);
$('soundBtn').addEventListener('click', toggleSound);
$('feedBtn').addEventListener('click', toggleFeed);

function openSetup() {
  $('setup').classList.remove('gone');
  $('channel').value = settings.channel || '';
  setTimeout(() => $('channel').focus(), 60);
}
function closeSetup() {
  $('setup').classList.add('gone');
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => toast('Fullscreen blocked'));
  } else {
    document.exitFullscreen?.();
  }
}

function toggleSound() {
  settings.sound = !settings.sound;
  sfx.setEnabled(settings.sound);
  $('soundBtn').textContent = settings.sound ? '🔊' : '🔇';
  $('soundBtn').classList.toggle('on', settings.sound);
  saveSettings();
}

function toggleFeed() {
  settings.feed = !settings.feed;
  applyFeed();
  saveSettings();
}
function applyFeed() {
  $('feed').classList.toggle('hidden', !settings.feed);
  $('stats').classList.toggle('hidden', !settings.feed);
  $('feedBtn').classList.toggle('on', settings.feed);
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------
function loadSettings() {
  try {
    return Object.assign({ channel: '', sound: false, feed: true }, JSON.parse(localStorage.getItem('chatraids.v1') || '{}'));
  } catch (e) {
    return { channel: '', sound: false, feed: true };
  }
}
function saveSettings() {
  try {
    localStorage.setItem('chatraids.v1', JSON.stringify({ channel: settings.channel, sound: settings.sound, feed: settings.feed }));
  } catch (e) { /* private mode */ }
}

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'm') toggleSound();
  else if (k === 'f') toggleFeed();
  else if (k === 'v') toggleFullscreen();
  else if (k === 'p' || k === ' ') {
    // space toggles pause, but never while a button has focus
    if (e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    game.setPaused(!game.paused);
  } else if (k === 'escape') {
    if (!document.fullscreenElement) openSetup();
  }
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
$('soundBtn').classList.toggle('on', settings.sound);
sfx.setEnabled(settings.sound);
$('soundBtn').textContent = settings.sound ? '🔊' : '🔇';
applyFeed();

// Set channel from ?channel=name or /name, and auto-launch
const params = new URLSearchParams(location.search);
const urlChannel = (params.get('channel') || '').replace(/^#/, '').toLowerCase();
const pathChannel = location.pathname.replace(/^\//, '').replace(/\/$/, '');
const auto = urlChannel || (/^[a-z0-9_]{3,25}$/i.test(pathChannel) ? pathChannel.toLowerCase() : '');

// first interaction unlocks audio (browsers block autoplay)
const unlockAudio = () => {
  if (settings.sound) sfx.setEnabled(true);
  window.removeEventListener('pointerdown', unlockAudio);
  window.removeEventListener('keydown', unlockAudio);
};
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

if (auto) {
  $('channel').value = auto;
  connect(auto, params.get('token') || '');
} else {
  $('channel').value = settings.channel || '';
  setChannelPill('demo');
  setStatus('', 'demo mode');
}

// Expose for debugging in the console
window.__raid = { game, get chat() { return chat; } };
