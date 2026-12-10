// Procedural boss art. Everything is drawn with canvas primitives so the game
// ships with zero image assets. Each boss reacts to the current game phase.

function rnd(seed) {
  // deterministic pseudo-random so a boss looks the same every frame
  let x = seed * 9301 + 49297;
  return () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
}

function glow(ctx, x, y, r, color, alpha = 0.35) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function drawBoss(ctx, boss, cx, cy, t, phase) {
  const s = boss.scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  const enraged = phase >= 2;
  switch (boss.id) {
    case 'gloom': drawGloom(ctx, t, enraged); break;
    case 'serpent': drawSerpent(ctx, t, enraged); break;
    case 'sentinel': drawSentinel(ctx, t, enraged); break;
    case 'maw': drawMaw(ctx, t, enraged); break;
    default: drawGloom(ctx, t, enraged);
  }
  ctx.restore();
}

function eyes(ctx, y, spread, size, color, t, enraged) {
  const pulse = 0.75 + Math.sin(t * 6) * 0.25;
  for (const dx of [-spread, spread]) {
    glow(ctx, dx, y, size * 4, color, 0.45 * pulse);
    ctx.fillStyle = enraged ? '#ff4d6d' : color;
    ctx.beginPath();
    ctx.ellipse(dx, y, size, size * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#12030a';
    ctx.beginPath();
    ctx.ellipse(dx, y, size * 0.32, size * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- Boss 1: The Gloom Wraith — hooded spectre with floating shards --------
function drawGloom(ctx, t, enraged) {
  const bob = Math.sin(t * 1.5) * 9;
  ctx.translate(0, bob);

  // aura
  glow(ctx, 0, -20, 190, enraged ? 'rgba(255,60,90,0.9)' : 'rgba(120,90,255,0.9)', 0.28);

  // body / cloak
  const grad = ctx.createLinearGradient(0, -120, 0, 120);
  grad.addColorStop(0, enraged ? '#3a0a18' : '#1a1436');
  grad.addColorStop(1, enraged ? '#120306' : '#0a0718');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -110);
  ctx.bezierCurveTo(70, -95, 92, -20, 78, 70);
  ctx.lineTo(52, 54);
  ctx.lineTo(38, 92);
  ctx.lineTo(16, 62);
  ctx.lineTo(0, 96);
  ctx.lineTo(-16, 62);
  ctx.lineTo(-38, 92);
  ctx.lineTo(-52, 54);
  ctx.lineTo(-78, 70);
  ctx.bezierCurveTo(-92, -20, -70, -95, 0, -110);
  ctx.closePath();
  ctx.fill();

  // hood rim
  ctx.strokeStyle = enraged ? 'rgba(255,90,120,0.75)' : 'rgba(160,130,255,0.65)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // hood void
  ctx.fillStyle = '#05030a';
  ctx.beginPath();
  ctx.ellipse(0, -38, 44, 54, 0, 0, Math.PI * 2);
  ctx.fill();

  eyes(ctx, -44, 20, 7.5, '#b78bff', t, enraged);

  // clawed hands
  const claw = Math.sin(t * 2.2) * 8;
  ctx.strokeStyle = enraged ? '#ff5c7a' : '#a684ff';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const hx = side * 78;
    const hy = 6 + claw * side;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    for (let i = -1; i <= 1; i++) {
      ctx.moveTo(hx, hy);
      ctx.quadraticCurveTo(hx + side * 20, hy + 10 + i * 9, hx + side * 30, hy + 26 + i * 12);
    }
    ctx.stroke();
  }

  // floating shards
  const r = rnd(7);
  for (let i = 0; i < 9; i++) {
    const a = t * 0.6 + (i / 9) * Math.PI * 2;
    const rad = 110 + r() * 55;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad * 0.55 - 10;
    const sz = 4 + r() * 7;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a * 1.7);
    ctx.fillStyle = enraged ? 'rgba(255,80,110,0.85)' : 'rgba(170,140,255,0.8)';
    ctx.beginPath();
    ctx.moveTo(0, -sz);
    ctx.lineTo(sz * 0.7, 0);
    ctx.lineTo(0, sz);
    ctx.lineTo(-sz * 0.7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// --- Boss 2: Coil of the Deep — coiled serpent rearing out of the water ----
function drawSerpent(ctx, t, enraged) {
  glow(ctx, 0, 0, 210, enraged ? 'rgba(255,90,60,0.9)' : 'rgba(60,220,200,0.9)', 0.26);

  // coiled base rings, largest at the water line
  for (let c = 0; c < 3; c++) {
    const cr = 96 - c * 20;
    const cy = 96 - c * 26;
    const wob = Math.sin(t * 1.1 + c) * 5;
    const cg = ctx.createRadialGradient(-cr * 0.3, cy - cr * 0.4, 4, 0, cy, cr);
    cg.addColorStop(0, enraged ? '#ffc4a0' : '#c4fff5');
    cg.addColorStop(0.5, enraged ? '#6b1424' : '#0d5259');
    cg.addColorStop(1, enraged ? '#25060e' : '#04222a');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(wob, cy, cr, cr * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = enraged ? 'rgba(255,140,110,0.5)' : 'rgba(120,255,235,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // rising neck: a tapering column of segments that leans with the sine
  const segs = 12;
  const neck = [];
  for (let i = 0; i <= segs; i++) {
    const p = i / segs;
    neck.push({
      x: Math.sin(t * 1.5 + p * 3.4) * (10 + p * 46),
      y: 34 - p * 150,
      r: 40 * (1 - p * 0.62),
      p,
    });
  }

  for (let i = 0; i < neck.length; i++) {
    const { x, y, r, p } = neck[i];
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 2, x, y, r);
    if (enraged) {
      g.addColorStop(0, '#ffc9a8');
      g.addColorStop(1, p > 0.92 ? '#7a1020' : '#3a0a14');
    } else {
      g.addColorStop(0, '#ccfff7');
      g.addColorStop(1, p > 0.92 ? '#0f5f63' : '#07303a');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // belly plate
    if (i % 2 === 0 && p < 0.9) {
      ctx.fillStyle = enraged ? 'rgba(255,150,110,0.35)' : 'rgba(140,255,240,0.28)';
      ctx.beginPath();
      ctx.arc(x, y - r * 0.45, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // head at the top of the neck
  {
    const hx = Math.sin(t * 1.5 + 3.4) * 56;
    const hy = 34 - 150;
    ctx.fillStyle = enraged ? '#2a0810' : '#06222b';
    ctx.beginPath();
    ctx.ellipse(hx, hy, 44, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = enraged ? 'rgba(255,170,130,0.6)' : 'rgba(120,255,235,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // horns
    ctx.strokeStyle = enraged ? '#ffb08a' : '#8ff5e4';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(hx + side * 22, hy - 20);
      ctx.quadraticCurveTo(hx + side * 44, hy - 56, hx + side * 22, hy - 68);
      ctx.stroke();
    }
    eyes(ctx, hy - 6, 17, 7, '#7ff5e0', t, enraged);
    // jaws
    const open = 7 + Math.abs(Math.sin(t * 2.4)) * 9;
    ctx.fillStyle = '#12020a';
    ctx.beginPath();
    ctx.ellipse(hx, hy + 20, 26, open, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f6f7ff';
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(hx + k * 9, hy + 20 - open);
      ctx.lineTo(hx + k * 9 - 4, hy + 20 - open + 9);
      ctx.lineTo(hx + k * 9 + 4, hy + 20 - open + 9);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawSerpentLegacy(ctx, t, enraged) {
  const segs = 11;
  ctx.lineCap = 'round';
  for (let i = segs; i >= 0; i--) {
    const p = i / segs;
    const x = Math.sin(t * 1.6 + i * 0.55) * (30 + p * 90);
    const y = -60 + p * 150 + Math.cos(t * 1.2 + i * 0.5) * 26;
    const r = 46 * (1 - p * 0.72);
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, 2, x, y, r);
    if (enraged) {
      g.addColorStop(0, '#ffb08a');
      g.addColorStop(1, i === 0 ? '#7a1020' : '#3a0a14');
    } else {
      g.addColorStop(0, '#b9fff2');
      g.addColorStop(1, i === 0 ? '#0f5f63' : '#07303a');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (i % 2 === 0 && i > 0) {
      ctx.fillStyle = enraged ? 'rgba(255,120,90,0.5)' : 'rgba(120,255,235,0.45)';
      ctx.beginPath();
      ctx.arc(x, y - r * 0.55, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    if (i === 0) {
      // head
      const hx = x;
      const hy = y;
      ctx.fillStyle = enraged ? '#2a0810' : '#06222b';
      ctx.beginPath();
      ctx.ellipse(hx, hy, 58, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      // horns
      ctx.strokeStyle = enraged ? '#ffb08a' : '#8ff5e4';
      ctx.lineWidth = 7;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(hx + side * 30, hy - 28);
        ctx.quadraticCurveTo(hx + side * 52, hy - 70, hx + side * 30, hy - 86);
        ctx.stroke();
      }
      eyes(ctx, hy - 6, 22, 8, /* color */ '#7ff5e0', t, enraged);
      // jaws
      const open = 8 + Math.abs(Math.sin(t * 2.4)) * 12;
      ctx.fillStyle = '#12020a';
      ctx.beginPath();
      ctx.ellipse(hx, hy + 26, 34, open, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f6f7ff';
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(hx + k * 12, hy + 26 - open);
        ctx.lineTo(hx + k * 12 - 5, hy + 26 - open + 12);
        ctx.lineTo(hx + k * 12 + 5, hy + 26 - open + 12);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

// --- Boss 3: The Sentinel — armored colossus ----------------------------
function drawSentinel(ctx, t, enraged) {
  glow(ctx, 0, -20, 230, enraged ? 'rgba(255,150,60,1)' : 'rgba(90,150,255,1)', 0.26);
  const breathe = Math.sin(t * 1.3) * 4;
  ctx.translate(0, breathe);
  const hot = enraged ? 1 : 0;

  const metal = (y0, y1) => {
    const g = ctx.createLinearGradient(-110, y0, 110, y1);
    g.addColorStop(0, hot ? '#6b3413' : '#22344f');
    g.addColorStop(0.45, hot ? '#2a1006' : '#080f1c');
    g.addColorStop(1, hot ? '#4a220c' : '#16233a');
    return g;
  };
  const rim = hot ? 'rgba(255,180,90,0.85)' : 'rgba(120,180,255,0.62)';
  const glowC = hot ? '#ff9d3d' : '#7cc8ff';

  // ---- legs / base
  ctx.fillStyle = metal(70, 150);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(side * 52 - 26, 58, 52, 62, 12);
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // ---- torso with layered plates
  ctx.fillStyle = metal(-80, 100);
  ctx.beginPath();
  ctx.moveTo(-96, -74);
  ctx.lineTo(96, -74);
  ctx.lineTo(78, 60);
  ctx.lineTo(46, 78);
  ctx.lineTo(-46, 78);
  ctx.lineTo(-78, 60);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // chest plate seams
  ctx.strokeStyle = hot ? 'rgba(255,170,80,0.35)' : 'rgba(140,190,255,0.3)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-70, -30); ctx.lineTo(0, -6); ctx.lineTo(70, -30);
  ctx.moveTo(-62, 26); ctx.lineTo(0, 52); ctx.lineTo(62, 26);
  ctx.stroke();

  // abdomen segments
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = rim;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(-38 + i * 2, 42 + i * 10);
    ctx.lineTo(38 - i * 2, 42 + i * 10);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // core
  const pulse = 0.5 + Math.sin(t * 3) * 0.5;
  glow(ctx, 0, 2, 66 * (1 + pulse * 0.18), hot ? 'rgba(255,140,50,1)' : 'rgba(110,200,255,1)', 0.6);
  ctx.save();
  ctx.translate(0, 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = hot ? '#ffe1b0' : '#d8f6ff';
  ctx.fillRect(-13, -13, 26, 26);
  ctx.strokeStyle = glowC;
  ctx.lineWidth = 2;
  ctx.strokeRect(-19, -19, 38, 38);
  ctx.restore();

  // ---- collar / gorget
  ctx.fillStyle = metal(-96, -60);
  ctx.beginPath();
  ctx.moveTo(-64, -78);
  ctx.lineTo(64, -78);
  ctx.lineTo(52, -54);
  ctx.lineTo(-52, -54);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.stroke();

  // ---- pauldrons, layered
  for (const side of [-1, 1]) {
    const swing = Math.sin(t * 1.7 + side) * 6;
    for (let layer = 0; layer < 3; layer++) {
      const rr = 46 - layer * 9;
      ctx.fillStyle = metal(-110, -10);
      ctx.beginPath();
      ctx.ellipse(side * (104 + layer * 3), -56 + layer * 9 + swing * 0.3, rr, rr * 0.62, side * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rim;
      ctx.lineWidth = layer === 0 ? 2.5 : 1.4;
      ctx.stroke();
    }
    // spikes on the outer pauldron
    ctx.fillStyle = glowC;
    for (let sp = -1; sp <= 1; sp++) {
      ctx.beginPath();
      ctx.moveTo(side * 128, -72 + sp * 16 + swing * 0.3);
      ctx.lineTo(side * 154, -84 + sp * 22 + swing * 0.3);
      ctx.lineTo(side * 132, -58 + sp * 16 + swing * 0.3);
      ctx.closePath();
      ctx.fill();
    }
    // upper arm + gauntlet
    ctx.fillStyle = metal(-20, 110);
    ctx.beginPath();
    ctx.roundRect(side * 112 - 19 + swing * 0.5, -22, 38, 78, 14);
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // gauntlet
    const gx = side * 112 + swing * 0.6;
    ctx.fillStyle = metal(60, 130);
    ctx.beginPath();
    ctx.roundRect(gx - 25, 52, 50, 48, 12);
    ctx.fill();
    ctx.stroke();
    glow(ctx, gx, 96, 40, hot ? 'rgba(255,140,50,1)' : 'rgba(110,200,255,1)', 0.45);
    ctx.fillStyle = hot ? '#ffd39a' : '#c9f2ff';
    ctx.beginPath();
    ctx.arc(gx, 96, 13, 0, Math.PI * 2);
    ctx.fill();
    // knuckle plate
    ctx.strokeStyle = rim;
    ctx.beginPath();
    ctx.moveTo(gx - 22, 74); ctx.lineTo(gx + 22, 74);
    ctx.stroke();
  }

  // ---- helm
  ctx.fillStyle = metal(-170, -80);
  ctx.beginPath();
  ctx.moveTo(-50, -86);
  ctx.lineTo(50, -86);
  ctx.lineTo(42, -140);
  ctx.lineTo(24, -170);
  ctx.lineTo(-24, -170);
  ctx.lineTo(-42, -140);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // visor slit
  const visorGlow = 0.7 + Math.sin(t * 4) * 0.3;
  ctx.save();
  ctx.globalAlpha = visorGlow;
  glow(ctx, 0, -120, 54, glowC, 0.7);
  ctx.fillStyle = hot ? '#ffe0b0' : '#eaffff';
  ctx.beginPath();
  ctx.roundRect(-30, -128, 60, 10, 5);
  ctx.fill();
  ctx.restore();
  // brow bar
  ctx.fillStyle = metal(-140, -110);
  ctx.beginPath();
  ctx.roundRect(-40, -142, 80, 11, 4);
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.stroke();

  // crest + horns
  ctx.strokeStyle = glowC;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -172); ctx.lineTo(0, -208);
  ctx.stroke();
  ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 40, -146);
    ctx.quadraticCurveTo(side * 74, -176, side * 52, -200);
    ctx.stroke();
  }

  // embers
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + t * 0.5;
    const rr = 150 + Math.sin(t * 2 + i) * 18;
    ctx.globalAlpha = 0.35 + Math.sin(t * 5 + i) * 0.25;
    ctx.fillStyle = glowC;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * rr, 40 + Math.sin(a) * rr * 0.3, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// --- Boss 4: The Muttering Maw — swirling void with teeth -----------------
function drawMaw(ctx, t, enraged) {
  glow(ctx, 0, 0, 250, enraged ? 'rgba(255,40,90,1)' : 'rgba(200,60,255,1)', 0.3);
  const spin = t * (enraged ? 2.2 : 1.3);
  const hot = enraged;

  // writhing tendrils reaching outward
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const base = (i / 7) * Math.PI * 2 + spin * 0.18;
    ctx.strokeStyle = hot ? `hsla(${345 + i * 3},100%,62%,0.5)` : `hsla(${285 + i * 8},100%,66%,0.45)`;
    ctx.lineWidth = 7 - (i % 3) * 1.6;
    ctx.beginPath();
    for (let k = 0; k <= 14; k++) {
      const u = k / 14;
      const ang = base + Math.sin(t * 2 + i + u * 4) * 0.5;
      const rad = 96 + u * 92;
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad * 0.82;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // void disc
  const g = ctx.createRadialGradient(0, 0, 8, 0, 0, 120);
  g.addColorStop(0, '#000000');
  g.addColorStop(0.75, hot ? '#2a0008' : '#170029');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 120, 0, Math.PI * 2);
  ctx.fill();

  // tight spiral arms nested inside the void
  ctx.lineWidth = 5;
  for (let arm = 0; arm < 6; arm++) {
    ctx.strokeStyle = hot
      ? `hsla(${350 + arm * 3}, 100%, 60%, 0.5)`
      : `hsla(${282 + arm * 10}, 100%, 66%, 0.45)`;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 2 * 1.1; a += 0.1) {
      const rad = 6 + a * 10.5;
      const ang = a + spin + (arm / 6) * Math.PI * 2;
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad * 0.9;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // ring of eyes orbiting just outside the rim
  for (let i = 0; i < 9; i++) {
    const a = spin * 0.45 + (i / 9) * Math.PI * 2;
    const x = Math.cos(a) * 104;
    const y = Math.sin(a) * 90;
    const blink = Math.sin(t * 3 + i * 1.7) > 0.86 ? 0.15 : 1;
    glow(ctx, x, y, 24, hot ? 'rgba(255,60,80,1)' : 'rgba(220,90,255,1)', 0.55);
    ctx.fillStyle = hot ? '#ffdada' : '#f6dcff';
    ctx.beginPath();
    ctx.ellipse(x, y, 9, 6.5 * blink, a, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#12000a';
    ctx.beginPath();
    ctx.ellipse(x, y, 3.2, 3.2 * blink, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // jaw ring: outer teeth pointing in, drawn on a rotating ring
  const bite = 1 + Math.sin(t * (hot ? 6 : 3.4)) * 0.045;
  ctx.save();
  ctx.scale(bite, bite);
  for (let i = 0; i < 20; i++) {
    const a = -spin * 0.55 + (i / 20) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    const len = 24 + (i % 2 ? 6 : 0);
    const grd = ctx.createLinearGradient(0, 54, 0, 54 - len);
    grd.addColorStop(0, hot ? '#ffd7c2' : '#efeaff');
    grd.addColorStop(1, 'rgba(255,255,255,0.35)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(-8, 62);
    ctx.lineTo(0, 62 - len);
    ctx.lineTo(8, 62);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // ring band the teeth sit on
  ctx.strokeStyle = hot ? 'rgba(255,80,100,0.5)' : 'rgba(200,90,255,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 64 + Math.sin(t * 4) * 1.5, 0, Math.PI * 2);
  ctx.stroke();

  // pupil
  glow(ctx, 0, 0, 52, hot ? 'rgba(255,50,80,1)' : 'rgba(190,60,255,1)', 0.65);
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  // slit of light in the pupil
  ctx.fillStyle = hot ? '#ff9fb4' : '#e6b6ff';
  ctx.beginPath();
  ctx.ellipse(Math.sin(t * 1.6) * 5, Math.sin(t * 2.3) * 3, 6, 16, 0, 0, Math.PI * 2);
  ctx.fill();
}
