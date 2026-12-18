"use strict";
const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.floor(n || 0).toLocaleString("en-US");

let S = null;              // server state
let localHearts = 0;       // optimistic hearts (reconciled on server reply)
let localClicks = 0;
let clickSeq = 0, appliedSeq = 0, lastClickAt = 0;
let dialogueEvery = 0;
let soundOn = true, audioCtx = null;

function ensureAudio() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}
document.addEventListener("pointerdown", ensureAudio, { once: true });
function pop(combo) {
  if (!soundOn || !audioCtx) return;
  const t = audioCtx.currentTime;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(520 + Math.min(combo, 80) * 6, t);
  o.frequency.exponentialRampToValueAtTime(900 + Math.min(combo, 80) * 8, t + 0.08);
  g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + 0.14);
}
$("soundBtn").addEventListener("click", () => {
  soundOn = !soundOn; $("soundBtn").textContent = soundOn ? "🔊" : "🔇"; ensureAudio();
});

function toast(msg, err = false) {
  const t = $("toast");
  t.textContent = msg; t.classList.toggle("err", err); t.classList.remove("hidden");
  setTimeout(() => t.classList.add("hidden"), 3000);
}
function retrigger(el, cls, ms) {
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), ms);
}
function currentHeroine() {
  return S ? S.heroines.find((h) => h.id === S.current_heroine) : null;
}
function setDialogue(line) {
  const d = $("dialogue"); d.textContent = line; retrigger(d, "pop", 320);
}
function randomLine(stage) {
  const pool = (S && S.lines[stage]) || ["~"];
  return pool[(Math.random() * pool.length) | 0];
}

function renderCounts() {
  $("heartsVal").textContent = fmt(localHearts);
  if (S) {
    $("perClickVal").textContent = fmt(S.per_click);
    $("perSecVal").textContent = fmt(S.auto_rate);
    $("totalClicks").textContent = `${fmt(S.clicks)} total clicks · ${fmt(S.total_hearts)} hearts earned all-time`;
  }
}
function renderStage() {
  const h = currentHeroine(); if (!h) return;
  $("heroineEmoji").textContent = h.emoji;
  $("heroineName").textContent = `${h.name}, ${h.age} · ${h.role}`;
  $("heroineOutfit").textContent = `👗 ${h.outfit}`;
  $("stageLabel").textContent = `💞 ${h.stage_name}`;
  if (h.stage >= 5) { $("affFill").style.width = "100%"; $("affText").textContent = "MAX 💍"; }
  else {
    const into = h.affection % 200;
    $("affFill").style.width = (into / 200 * 100) + "%";
    $("affText").textContent = `${fmt(into)}/200`;
  }
  const mult = S.multiplier || 1;
  $("comboMult").textContent = "x" + mult;
  $("comboLabel").textContent = S.combo > 0 ? `🔥 ${S.combo} CLICK COMBO` : "CLICK ME!";
  const toNext = mult >= 5 ? 80 : ((mult) * 20);
  $("comboFill").style.width = Math.min(100, (S.combo % 20) / 20 * 100) + "%";
  document.querySelector(".combo-row").classList.toggle("hot", mult >= 3);
}
function renderHeroines() {
  const grid = $("heroineGrid"); grid.innerHTML = "";
  for (const h of S.heroines) {
    const b = document.createElement("button");
    b.className = "hero-card" + (h.unlocked ? "" : " locked") +
      (h.id === S.current_heroine ? " current" : "");
    const e = document.createElement("span"); e.className = "he"; e.textContent = h.unlocked ? h.emoji : "🔒";
    const n = document.createElement("div"); n.className = "hn"; n.textContent = `${h.emoji} ${h.name}, ${h.age}`;
    b.append(e, n);
    if (h.unlocked) {
      const s = document.createElement("div"); s.className = "hs";
      s.textContent = `${h.stage >= 5 ? "💍" : "💞"} ${h.stage_name} · ${h.outfit}`;
      b.appendChild(s);
      b.addEventListener("click", () => selectHeroine(h.id));
    } else {
      const c = document.createElement("div"); c.className = "hc";
      c.textContent = `💗 ${fmt(h.unlock_cost)}`;
      const r = document.createElement("div"); r.className = "hs"; r.textContent = h.role;
      b.append(r, c);
      b.addEventListener("click", () => unlockHeroine(h.id));
    }
    grid.appendChild(b);
  }
}
function renderShop() {
  const list = $("shopList"); list.innerHTML = "";
  for (const u of S.upgrades) {
    const row = document.createElement("div"); row.className = "shop-row";
    const e = document.createElement("span"); e.className = "se"; e.textContent = u.emoji;
    const mid = document.createElement("div"); mid.className = "sd";
    const n = document.createElement("div"); n.className = "sn"; n.textContent = u.name;
    const d = document.createElement("div"); d.className = "sdesc"; d.textContent = u.desc;
    mid.append(n, d);
    if (u.count > 0) { const o = document.createElement("div"); o.className = "own"; o.textContent = "×" + u.count; mid.appendChild(o); }
    const btn = document.createElement("button"); btn.className = "btn buy-btn";
    btn.textContent = `💗 ${fmt(u.cost)}`;
    btn.disabled = localHearts < u.cost;
    btn.addEventListener("click", () => buy(u.id));
    row.append(e, mid, btn); list.appendChild(row);
  }
}
function renderBoard() {
  const ol = $("clickerBoard"); ol.innerHTML = "";
  S.leaderboard.forEach((u, i) => {
    const li = document.createElement("li");
    const l = document.createElement("span");
    l.textContent = `${["🥇", "🥈", "🥉"][i] || (i + 1) + "."} ${u.display_name}`;
    const r = document.createElement("span"); r.className = "lb-pts";
    r.textContent = `💗${fmt(u.total_hearts)}`;
    li.append(l, r); ol.appendChild(li);
  });
}
function renderAll() {
  if (!S) return;
  localHearts = S.hearts; localClicks = S.clicks;
  renderCounts(); renderStage(); renderHeroines(); renderShop(); renderBoard();
}

/* ---------------------------------------------------------------- actions */
async function postJSON(url, body = {}) {
  const res = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}
function spawnHeart(xPct, yPct) {
  const layer = $("floatLayer");
  const s = document.createElement("span");
  s.className = "float-heart";
  s.textContent = ["💗", "❤️", "💖", "✨"][(Math.random() * 4) | 0];
  s.style.left = (30 + Math.random() * 40) + "%";
  s.style.top = (25 + Math.random() * 30) + "%";
  layer.appendChild(s);
  setTimeout(() => s.remove(), 1000);
}
$("heroineBtn").addEventListener("click", async () => {
  if (!S) return;
  ensureAudio();
  lastClickAt = Date.now();
  const seq = ++clickSeq;
  // optimistic update
  const gained = S.per_click || 1;
  localHearts += gained; localClicks += 1;
  const pill = document.querySelector(".hearts-pill");
  pill.classList.remove("bump"); void pill.offsetWidth; pill.classList.add("bump");
  renderCounts();
  const btn = $("heroineBtn");
  btn.style.setProperty("--tilt", (Math.random() * 10 - 5) + "deg");
  retrigger(btn, "boing", 300);
  spawnHeart();
  S.combo += 1;
  const mult = 1 + Math.min(4, Math.floor(S.combo / 20));
  if (mult !== S.multiplier) { S.multiplier = mult; toast(`🔥 COMBO x${mult}!`); }
  pop(S.combo);
  renderStage();
  dialogueEvery++;
  if (dialogueEvery % 10 === 0) setDialogue(randomLine(currentHeroine().stage));
  const { data } = await postJSON("/api/clicker/click");
  if (seq >= appliedSeq && data.state) {
    appliedSeq = seq; S = data.state; renderAll();
  }
});
async function selectHeroine(id) {
  const { ok, data } = await postJSON("/api/clicker/select", { heroine: id });
  if (!ok) { toast(data.error || "Can't select her yet", true); return; }
  S = data.state; renderAll();
  const h = currentHeroine();
  setDialogue(randomLine(h.stage));
  toast(`${h.emoji} Now spending time with ${h.name} 💗`);
}
async function unlockHeroine(id) {
  const { ok, data } = await postJSON("/api/clicker/unlock", { heroine: id });
  if (!ok) { toast(data.error || "Not enough hearts", true); return; }
  S = data.state; renderAll();
  const h = currentHeroine();
  setDialogue(`${h.name}: "Oh my~ You saved up all that just to meet little old me?"`);
  toast(`💗 ${h.name} joined your harem!`);
  for (let i = 0; i < 10; i++) setTimeout(spawnHeart, i * 60);
}
async function buy(id) {
  const { ok, data } = await postJSON("/api/clicker/buy", { upgrade: id });
  if (!ok) { toast(data.error || "Can't afford that yet", true); return; }
  S = data.state; renderAll();
  toast("🛍️ Upgrade purchased!");
  pop(40);
}

/* ---------------------------------------------------------------- boot */
(async function init() {
  try {
    const me = await (await fetch("/api/me")).json();
    if (!me.user) { $("loginGate").classList.remove("hidden"); return; }
  } catch (_) { $("loginGate").classList.remove("hidden"); return; }
  $("gameMain").classList.remove("hidden");
  const res = await fetch("/api/clicker/state").catch(() => null);
  if (!res || !res.ok) { $("loginGate").classList.remove("hidden"); return; }
  S = await res.json();
  renderAll();
  setDialogue(randomLine(currentHeroine().stage));
  // auto-income tick (server accrues lazily; poll keeps counters fresh)
  setInterval(async () => {
    if (Date.now() - lastClickAt < 400) return; // don't clobber optimistic clicks
    try {
      const r = await postJSON("/api/clicker/tick");
      if (r.ok && r.data.hearts !== undefined) { S = r.data; renderAll(); }
    } catch (_) { /* ignore */ }
  }, 2000);
})();
