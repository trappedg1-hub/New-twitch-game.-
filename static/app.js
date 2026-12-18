"use strict";
const $ = (id) => document.getElementById(id);
const fmt = (n) => (n || 0).toLocaleString("en-US");

if (new URLSearchParams(location.search).get("overlay") === "1") {
  document.body.classList.add("overlay");
}

/* ============================================================ sound (WebAudio synth) */
let audioCtx = null, soundOn = true;
function ensureAudio() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no audio */ } }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}
document.addEventListener("pointerdown", ensureAudio, { once: true });
function tone(freq, dur, type = "square", vol = 0.08, delay = 0, slideTo = null) {
  if (!soundOn || !audioCtx) return;
  const t = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(audioCtx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}
const sfx = {
  hit()  { tone(150, 0.12, "sawtooth", 0.10, 0, 60); },
  crit() { tone(700, 0.25, "sawtooth", 0.12, 0, 110); tone(1400, 0.18, "square", 0.05, 0.02, 300); },
  skill(){ [440, 554, 659, 880].forEach((f, i) => tone(f, 0.16, "triangle", 0.11, i * 0.07)); },
  miss() { tone(900, 0.12, "sine", 0.05, 0, 1400); },
  block(){ tone(320, 0.1, "triangle", 0.09); tone(480, 0.12, "triangle", 0.07, 0.05); },
  win()  { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.22, "triangle", 0.12, i * 0.11)); },
  coin() { tone(1320, 0.09, "square", 0.05); tone(1760, 0.18, "square", 0.05, 0.08); },
  click(){ tone(800, 0.05, "square", 0.04); },
  error(){ tone(160, 0.18, "sawtooth", 0.09, 0, 90); },
};
$("soundBtn").addEventListener("click", () => {
  soundOn = !soundOn; ensureAudio();
  $("soundBtn").textContent = soundOn ? "🔊" : "🔇";
  if (soundOn) sfx.click();
});

/* ============================================================ canvas FX */
const canvas = $("fx"), ctx = canvas.getContext("2d");
let particles = [];
function sizeCanvas() {
  const r = canvas.parentElement.getBoundingClientRect();
  canvas.width = Math.max(300, r.width); canvas.height = Math.max(200, r.height);
}
window.addEventListener("resize", sizeCanvas);

function spawnAmbient() {
  const w = canvas.width, h = canvas.height;
  const el = (snap && snap.red && snap.red.element) || "fire";
  const fire = el === "fire" || el === "storm";
  if (Math.random() < 0.35) {
    particles.push({
      x: Math.random() * w, y: fire ? h + 4 : -4,
      vx: (Math.random() - 0.5) * 0.5, vy: fire ? -(0.6 + Math.random() * 1.4) : (0.5 + Math.random() * 1.1),
      life: 0, max: 140 + Math.random() * 120,
      size: 1 + Math.random() * 2.6,
      color: fire ? `hsla(${15 + Math.random() * 35},95%,${55 + Math.random() * 20}%,.8)`
                  : `hsla(${195 + Math.random() * 25},90%,${70 + Math.random() * 20}%,.8)`,
      grav: 0, rot: 0, vr: 0, rect: false,
    });
  }
}
function burstAt(x, y, colors, count = 26, power = 4) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, sp = (0.4 + Math.random()) * power;
    particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.2,
      life: 0, max: 40 + Math.random() * 35,
      size: 2 + Math.random() * 3.5,
      color: colors[(Math.random() * colors.length) | 0],
      grav: 0.12, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3, rect: Math.random() < 0.4,
    });
  }
}
function confettiRain() {
  const colors = ["#9146ff", "#ff4d6d", "#3fa9ff", "#ffb020", "#2ee66b", "#ffffff"];
  for (let i = 0; i < 180; i++) {
    particles.push({
      x: Math.random() * canvas.width, y: -10 - Math.random() * canvas.height * 0.5,
      vx: (Math.random() - 0.5) * 2, vy: 1.5 + Math.random() * 3,
      life: 0, max: 240 + Math.random() * 160,
      size: 4 + Math.random() * 6, color: colors[(Math.random() * colors.length) | 0],
      grav: 0.015, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.35, rect: true,
    });
  }
}
function elementCenter(el) {
  const r = el.getBoundingClientRect(), c = canvas.getBoundingClientRect();
  return { x: r.left + r.width / 2 - c.left, y: r.top + r.height * 0.38 - c.top };
}
function fxLoop() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  spawnAmbient();
  particles = particles.filter((p) => p.life < p.max);
  for (const p of particles) {
    p.life++; p.x += p.vx; p.y += p.vy; p.vy += p.grav; p.rot += p.vr;
    const alpha = Math.max(0, 1 - p.life / p.max);
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = p.color; ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    if (p.rect) ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    else { ctx.beginPath(); ctx.arc(0, 0, p.size, 0, 6.29); ctx.fill(); }
    ctx.restore();
  }
  requestAnimationFrame(fxLoop);
}

/* ============================================================ state + rendering */
let snap = null, me = null, twitchConfigured = false;
let selectedSide = "red", selectedAmt = 100;
let lastPoints = null, renderedUserKey = "__unset__";
let confettiRound = -1, battleSeen = false;

function setHp(side, hp, max) {
  const pct = max > 0 ? Math.max(0, (hp / max) * 100) : 0;
  const cap = side === "red" ? "Red" : "Blue";
  $(`hp${cap}`).style.width = pct + "%";
  $(`hpGhost${cap}`).style.width = pct + "%";
  $(`hpText${cap}`).textContent = `${fmt(hp)} / ${fmt(max)} HP`;
}
function setHype(side, v) {
  const fill = $(side === "red" ? "hypeRed" : "hypeBlue");
  fill.style.width = Math.min(100, v) + "%";
  fill.classList.toggle("full", v >= 75);
  $(side === "red" ? "skillRed" : "skillBlue").classList.toggle("ready", v >= 75);
}
function retrigger(el, cls, ms = 500) {
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), ms);
}
function spawnDamage(targetSide, ev) {
  const layer = $("dmgLayer");
  const el = document.createElement("div");
  el.className = "dmg-num" + (ev.kind === "crit" ? " crit" : ev.kind === "skill" ? " skill"
    : ev.kind === "miss" ? " miss" : ev.kind === "block" ? " miss" : "");
  el.style.left = (targetSide === "red" ? 14 + Math.random() * 14 : 64 + Math.random() * 14) + "%";
  el.style.top = (18 + Math.random() * 22) + "%";
  el.style.setProperty("--rot", (Math.random() * 14 - 7) + "deg");
  el.textContent = ev.kind === "miss" ? "DODGED!" :
    ev.kind === "block" ? `🛡️ -${ev.dmg}` :
    ev.kind === "crit" ? `-${ev.dmg} CRIT!` :
    ev.kind === "skill" ? `${ev.skill ? "✨" : ""} -${ev.dmg}!` : `-${ev.dmg}`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1050);
}
function setAnnounce(text) {
  const a = $("announce");
  a.textContent = text;
  retrigger(a, "flash", 650);
}
function toast(msg, err = false) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.toggle("err", err);
  t.classList.remove("hidden");
  setTimeout(() => t.classList.add("hidden"), 3200);
}

function renderFighters(s) {
  if (!s.red || !s.blue) return;
  $("avatarRed").textContent = s.red.emoji; $("avatarBlue").textContent = s.blue.emoji;
  $("nameRed").textContent = s.red.name; $("nameBlue").textContent = s.blue.name;
  $("titleRed").textContent = s.red.title; $("titleBlue").textContent = s.blue.title;
  $("skillRed").textContent = `${s.red.skill_icon} ${s.red.skill}`;
  $("skillBlue").textContent = `${s.blue.skill_icon} ${s.blue.skill}`;
  $("bcRedName").textContent = s.red.name; $("bcBlueName").textContent = s.blue.name;
  if (s.phase !== "battling" && s.phase !== "settled") {
    setHp("red", s.red.hp, s.red.hp); setHp("blue", s.blue.hp, s.blue.hp);
    setHype("red", 0); setHype("blue", 0);
    $("cardRed").classList.remove("ko", "victory");
    $("cardBlue").classList.remove("ko", "victory");
    $("koBadge").classList.add("hidden"); $("vsBadge").classList.remove("hidden");
    $("turnInfo").textContent = "";
    battleSeen = false;
  } else if (s.current_hp) {
    setHp("red", s.current_hp.red, s.current_hp.max_red);
    setHp("blue", s.current_hp.blue, s.current_hp.max_blue);
    setHype("red", s.current_hp.hype_red); setHype("blue", s.current_hp.hype_blue);
  }
}

function renderPools(s) {
  $("poolRed").textContent = fmt(s.red_pool);
  $("poolBlue").textContent = fmt(s.blue_pool);
  $("oddsRed").textContent = (s.odds.red || 1).toFixed(1) + "x";
  $("oddsBlue").textContent = (s.odds.blue || 1).toFixed(1) + "x";
  $("poolTotal").textContent = `${fmt(s.total_pool)} pts in pool · ${s.bet_count} bets`;
  const total = s.total_pool || 0;
  const rp = total ? (s.red_pool / total) * 100 : 50;
  $("splitRed").style.width = rp + "%"; $("splitBlue").style.width = (100 - rp) + "%";
  $("splitRedLabel").textContent = `🔴 ${Math.round(rp)}%`;
  $("splitBlueLabel").textContent = `🔵 ${Math.round(100 - rp)}%`;
  const list = $("betsList");
  list.innerHTML = "";
  for (const b of (s.bets || [])) {
    const row = document.createElement("div"); row.className = "bet-row";
    const who = document.createElement("span"); who.textContent = b.display_name;
    const right = document.createElement("span");
    const chip = document.createElement("span");
    chip.className = "side-chip " + b.side; chip.textContent = b.side.toUpperCase();
    const amt = document.createElement("span"); amt.textContent = " " + fmt(b.amount);
    right.append(chip, amt); row.append(who, right); list.appendChild(row);
  }
  $("placeBetBtn").disabled = s.phase !== "betting";
  $("betHint").textContent = s.phase === "betting"
    ? "Betting is OPEN — lock in your champion!"
    : s.phase === "battling" ? "Bets are locked. May the best fighter win!"
    : s.phase === "settled" ? "Round settled — payouts sent! Next round soon…"
    : "Waiting for the streamer to open the next prediction…";
}

function renderPhase(s) {
  const label = $("phaseLabel"), bar = $("phaseBar"), timer = $("phaseTimer");
  if (s.phase === "betting") {
    label.textContent = "🔮 PREDICTION OPEN";
    const left = Math.max(0, (s.betting_ends_at || 0) * 1000 - Date.now());
    timer.textContent = Math.ceil(left / 1000) + "s";
    bar.style.width = Math.min(100, (left / 1000 / 30) * 100) + "%";
  } else if (s.phase === "battling") {
    label.textContent = "⚔️ BATTLE IN PROGRESS";
    timer.textContent = `${s.battle_idx}/${s.battle_total}`;
    bar.style.width = s.battle_total ? (s.battle_idx / s.battle_total) * 100 + "%" : "0%";
    $("turnInfo").textContent = `Turn ${s.battle_idx} / ${s.battle_total}`;
  } else if (s.phase === "settled") {
    label.textContent = "🏆 FIGHT OVER";
    timer.textContent = "";
    bar.style.width = "100%";
  } else {
    label.textContent = "⏳ WAITING FOR STREAMER";
    timer.textContent = "";
    bar.style.width = "0%";
  }
  // streamer controls availability
  const streamer = me && me.is_streamer;
  $("openBtn").disabled = !streamer || s.phase === "betting" || s.phase === "battling";
  $("closeBtn").disabled = !streamer || s.phase !== "betting";
  $("cancelBtn").disabled = !streamer || (s.phase !== "betting" && s.phase !== "battling");
  $("controlsLock").textContent = !me ? "(log in to use controls)"
    : !me.is_streamer ? "(streamer only — log in as the broadcaster)"
    : twitchConfigured ? "" : "(demo mode: controls unlocked)";
  $("autoToggle").checked = !!s.auto_next;
  $("simToggle").checked = !!s.sim_enabled;
}

function renderLeaderboard(s) {
  const ol = $("leaderboard"); ol.innerHTML = "";
  (s.leaderboard || []).forEach((u, i) => {
    const li = document.createElement("li");
    if (me && me.user && u.username === me.user.username) li.className = "me";
    const left = document.createElement("span");
    left.textContent = `${["🥇", "🥈", "🥉"][i] || (i + 1) + "."} ${u.display_name}`;
    const meta = document.createElement("span"); meta.className = "lb-meta";
    meta.textContent = ` ${u.wins}W/${u.losses}L `;
    const pts = document.createElement("span"); pts.className = "lb-pts";
    pts.textContent = fmt(u.points);
    const right = document.createElement("span"); right.append(meta, pts);
    li.append(left, right); ol.appendChild(li);
  });
  const rec = $("recentResults"); rec.innerHTML = "";
  for (const r of (s.recent || [])) {
    const pill = document.createElement("span"); pill.className = "recent-pill";
    const w = document.createElement("span");
    w.className = r.winner_side === "red" ? "w-red" : "w-blue";
    w.textContent = r.winner_side === "red" ? "🔴" : "🔵";
    pill.append(w, document.createTextNode(` ${r.red_name || "?"} vs ${r.blue_name || "?"} · ${fmt(r.red_pool + r.blue_pool)} pts`));
    rec.appendChild(pill);
  }
}

function applySnapshot(s) {
  snap = s;
  renderFighters(s);
  renderPools(s);
  renderPhase(s);
  renderLeaderboard(s);
  renderMyBet();
  if (s.phase === "settled" && s.winner && confettiRound !== s.round_id) {
    confettiRound = s.round_id;
    const loser = s.winner === "red" ? "Blue" : "Red";
    const winnerEl = $(s.winner === "red" ? "cardRed" : "cardBlue");
    $(`card${loser}`).classList.add("ko");
    winnerEl.classList.add("victory");
    $("koBadge").classList.remove("hidden"); $("vsBadge").classList.add("hidden");
    confettiRain(); sfx.win();
    setTimeout(() => { if (me) { sfx.coin(); refreshMe(); } }, 900);
  }
}

function renderMyBet() {
  const box = $("myBetInfo");
  if (!me || !me.user) { box.classList.add("hidden"); return; }
  const mb = me.my_bet;
  if (!mb) { box.classList.add("hidden"); return; }
  box.classList.remove("hidden", "won", "lost");
  const side = mb.side === "red"
    ? (snap && snap.red ? snap.red.name : "RED") : (snap && snap.blue ? snap.blue.name : "BLUE");
  if (mb.payout !== null && mb.payout !== undefined) {
    const profit = mb.payout - mb.amount;
    if (profit > 0) { box.classList.add("won"); box.textContent = `🏆 You won ${fmt(mb.payout)} pts (+${fmt(profit)}) on ${side}!`; }
    else if (profit === 0 && snap && snap.winner) { box.classList.add("lost"); box.textContent = `😢 ${side} lost — you dropped ${fmt(mb.amount)} pts. Run it back!`; }
    else { box.textContent = `Refunded ${fmt(mb.payout)} pts.`; }
  } else {
    const pool = snap && snap.total_pool;
    const winPool = mb.side === "red" ? (snap && snap.red_pool) : (snap && snap.blue_pool);
    const preview = pool && winPool ? Math.floor(mb.amount * pool * 0.95 / winPool) : mb.amount;
    box.textContent = `🎯 Your bet: ${fmt(mb.amount)} pts on ${side} — cashes ${fmt(preview)} if they win!`;
  }
}

/* ============================================================ battle events */
function onBattleEvent(ev) {
  if (!snap) return;
  battleSeen = true;
  const atkCard = $(ev.side === "red" ? "cardRed" : "cardBlue");
  const defCard = $(ev.target === "red" ? "cardRed" : "cardBlue");
  setHp("red", ev.hp.red, ev.max.red);
  setHp("blue", ev.hp.blue, ev.max.blue);
  setHype("red", ev.hype.red); setHype("blue", ev.hype.blue);
  $("battleText").textContent = ev.text + (ev.dmg > 0 && ev.kind !== "miss" ? `  −${ev.dmg} HP` : "");
  retrigger($("battleText"), "pop", 320);
  $("turnInfo").textContent = `Turn ${ev.n}`;

  if (ev.kind === "skill") { retrigger(atkCard, "cast", 720); sfx.skill(); }
  else retrigger(atkCard, "attacking", 480);
  if (ev.kind !== "miss") retrigger(defCard, "hit", 430);
  spawnDamage(ev.target, ev);
  const c = elementCenter(defCard);
  burstAt(c.x, c.y, ev.kind === "skill" ? ["#e08cff", "#ffd76a", "#ffffff"]
    : ev.side === "red" ? ["#ff4d6d", "#ff7847", "#ffd76a"] : ["#3fa9ff", "#37e0c8", "#ffffff"],
    ev.kind === "skill" ? 42 : ev.kind === "crit" ? 34 : 16, ev.kind === "skill" ? 5.5 : 4);

  if (ev.kind === "crit") { sfx.crit(); retrigger($("arena"), "quake", 300); }
  else if (ev.kind === "skill") { retrigger($("arena"), "quake", 300); }
  else if (ev.kind === "miss") sfx.miss();
  else if (ev.kind === "block") sfx.block();
  else sfx.hit();

  if (ev.hp[ev.target] <= 0) {
    defCard.classList.add("ko"); atkCard.classList.add("victory");
    $("koBadge").classList.remove("hidden"); $("vsBadge").classList.add("hidden");
    burstAt(c.x, c.y, ["#ffd76a", "#ffffff", "#ff4d6d", "#3fa9ff"], 90, 7);
    retrigger($("arena"), "quake", 300);
  }
}

/* ============================================================ chat */
function appendChat(m) {
  const feed = $("chatFeed");
  const nearBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 90;
  const div = document.createElement("div");
  div.className = "chat-msg" + (m.system ? " system" : "");
  if (!m.system) {
    const name = document.createElement("span");
    name.className = "cu";
    name.style.color = `hsl(${m.color ?? 270} 85% 72%)`;
    name.textContent = m.display + ": ";
    div.appendChild(name);
  }
  div.appendChild(document.createTextNode(m.text));
  feed.appendChild(div);
  while (feed.children.length > 150) feed.removeChild(feed.firstChild);
  if (nearBottom) feed.scrollTop = feed.scrollHeight;
}

/* ============================================================ SSE */
function connectSSE() {
  const es = new EventSource("/api/events");
  es.onmessage = (e) => {
    let msg; try { msg = JSON.parse(e.data); } catch (_) { return; }
    if (msg.type === "snapshot" && msg.state) applySnapshot(msg.state);
    else if (msg.type === "battle") onBattleEvent(msg.event);
    else if (msg.type === "announce") {
      setAnnounce(msg.text);
      if (/WINS!/.test(msg.text)) { confettiRain(); }
    } else if (msg.type === "chat") appendChat(msg);
  };
  es.onerror = () => { /* EventSource auto-reconnects */ };
}

/* ============================================================ me / auth */
async function refreshMe() {
  try {
    const res = await fetch("/api/me", { cache: "no-store" });
    me = await res.json();
  } catch (_) { me = null; }
  const user = me && me.user;
  const key = user ? user.username : "__anon__";
  if (key !== renderedUserKey) {
    renderedUserKey = key;
    const area = $("authArea");
    if (user) {
      area.innerHTML = "";
      const chip = document.createElement("div"); chip.className = "user-chip";
      if (user.avatar_url) { const img = document.createElement("img"); img.src = user.avatar_url; img.alt = ""; chip.appendChild(img); }
      const label = document.createElement("span"); label.textContent = user.display_name; chip.appendChild(label);
      const out = document.createElement("button"); out.className = "logout"; out.textContent = "logout";
      out.addEventListener("click", async () => {
        await fetch("/api/logout", { method: "POST" });
        location.reload();
      });
      chip.appendChild(out); area.appendChild(chip);
      $("pointsPill").classList.remove("hidden");
      $("dailyBtn").classList.remove("hidden");
    } else {
      area.innerHTML = "";
      const b = document.createElement("button");
      b.className = "btn btn-twitch"; b.textContent = "🟣 Login with Twitch";
      b.id = "loginBtn";
      b.addEventListener("click", openLogin);
      area.appendChild(b);
      $("pointsPill").classList.add("hidden");
      $("dailyBtn").classList.add("hidden");
      lastPoints = null;
    }
  }
  if (user) {
    if (lastPoints !== null && user.points !== lastPoints) {
      $("pointsPill").classList.remove("bump"); void $("pointsPill").offsetWidth;
      $("pointsPill").classList.add("bump");
      if (user.points > lastPoints) sfx.coin();
    }
    lastPoints = user.points;
    $("pointsVal").textContent = fmt(user.points);
  }
  if (snap) { renderPhase(snap); renderLeaderboard(snap); }
  renderMyBet();
}

function openLogin() {
  $("loginModal").classList.remove("hidden");
  $("twitchLoginWrap").classList.toggle("hidden", !twitchConfigured);
  $("demoLoginWrap").classList.toggle("hidden", twitchConfigured);
}
$("loginModal").addEventListener("click", (e) => {
  if (e.target === $("loginModal")) $("loginModal").classList.add("hidden");
});
$("loginClose").addEventListener("click", () => $("loginModal").classList.add("hidden"));

$("demoForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("demoName").value.trim();
  if (!/^[a-zA-Z0-9_]{2,25}$/.test(name)) { toast("Name: 2-25 chars, letters/numbers/underscore", true); return; }
  const res = await fetch("/api/demo-login", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) { toast("Could not log in — try another name", true); return; }
  $("loginModal").classList.add("hidden");
  await refreshMe();
  sfx.coin();
  toast(`🎉 Welcome, ${name}! You start with 1,000 points.`);
  appendChat({ display: name, text: `joined Chat Clash with 1,000 bonus points! 🎉`, color: 200 });
});

/* ============================================================ betting UI */
function selectSide(side) {
  selectedSide = side;
  $("betRedCard").classList.toggle("selected", side === "red");
  $("betBlueCard").classList.toggle("selected", side === "blue");
  sfx.click();
}
$("betRedCard").addEventListener("click", () => selectSide("red"));
$("betBlueCard").addEventListener("click", () => selectSide("blue"));
selectSide("red");

document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll(".chip").forEach((c) => c.classList.remove("sel"));
    chip.classList.add("sel");
    selectedAmt = chip.dataset.amt === "all" ? "all" : parseInt(chip.dataset.amt, 10);
    $("betAmountInput").value = "";
    sfx.click();
  });
});
document.querySelector(".chip[data-amt='100']").classList.add("sel");

$("placeBetBtn").addEventListener("click", async () => {
  if (!me || !me.user) { openLogin(); toast("Log in first to place bets!", true); return; }
  let amount = $("betAmountInput").value.trim();
  amount = amount ? parseInt(amount, 10) : selectedAmt;
  if (amount !== "all" && (!Number.isFinite(amount) || amount <= 0)) {
    toast("Enter a valid amount", true); sfx.error(); return;
  }
  ensureAudio();
  const res = await fetch("/api/bet", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ side: selectedSide, amount }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { toast(data.error || "Bet failed", true); sfx.error(); return; }
  sfx.coin();
  toast(`🔥 ${fmt(data.bet.amount)} pts on ${data.bet.side.toUpperCase()} — could pay ${fmt(data.preview_payout)}!`);
  refreshMe();
});

$("dailyBtn").addEventListener("click", async () => {
  const res = await fetch("/api/daily", { method: "POST" });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.ok) { toast("🎁 Daily bonus claimed: +500 pts!"); sfx.coin(); }
  else {
    const s = data.seconds_left || 0;
    toast(`⏳ Daily bonus ready in ${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`, true);
  }
  refreshMe();
});

/* ============================================================ chat form + controls */
$("chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("chatInput"), text = input.value.trim();
  if (!text) return;
  if (!me || !me.user) { openLogin(); toast("Log in to chat!", true); return; }
  input.value = "";
  await fetch("/api/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  refreshMe();
});

async function control(action, extra = {}) {
  const res = await fetch("/api/control", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...extra }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { toast(data.error || "Control failed", true); sfx.error(); }
  else sfx.click();
  fetch("/api/state").then((r) => r.json()).then(applySnapshot).catch(() => {});
}
$("openBtn").addEventListener("click", () => control("open"));
$("closeBtn").addEventListener("click", () => control("close"));
$("cancelBtn").addEventListener("click", () => control("cancel"));
$("autoToggle").addEventListener("change", (e) => control("auto", { value: e.target.checked }));
$("simToggle").addEventListener("change", (e) => control("sim", { value: e.target.checked }));

/* ============================================================ boot */
(async function init() {
  sizeCanvas();
  fxLoop();
  try {
    const h = await (await fetch("/api/health")).json();
    twitchConfigured = !!h.twitch_configured;
    $("liveBadge").textContent = twitchConfigured ? "● LIVE" : "● DEMO";
  } catch (_) { /* offline */ }
  await refreshMe();
  try {
    const s = await (await fetch("/api/state")).json();
    applySnapshot(s);
  } catch (_) { /* SSE will deliver */ }
  connectSSE();
  setInterval(() => { if (snap && snap.phase === "betting") renderPhase(snap); }, 250);
  setInterval(refreshMe, 8000);
  setInterval(async () => {
    if (!me || !me.user) return;
    try {
      const r = await (await fetch("/api/heartbeat", { method: "POST" })).json();
      if (r.granted) refreshMe();
    } catch (_) { /* ignore */ }
  }, 60000);
  const input = $("chatInput");
  if (input && (!me || !me.user)) input.placeholder = "Log in (top-right) to chat & bet — or just watch!";
})();
