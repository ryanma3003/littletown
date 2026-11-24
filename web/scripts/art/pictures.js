import { picture } from './raster.js';
/**
 * pictures.js — big friendly pictures for learning-activity choice cards.
 *
 * Every picture is painted in a 100×100 design box (scaled to the requested size),
 * with soft plum outlines, pastel fills, top-left light and a soft ground shadow.
 *
 * export function paintLearningPicture(ctx, id, size)
 *   Draw picture `id` centred in a size×size box with origin top-left (current transform).
 *   Unknown id: draws a soft question-mark bubble (never throws).
 *   Besides PICTURE_IDS it also accepts coloured shapes `shape.<kind>.<color>`
 *   (kind circle|square|triangle|rectangle, color from LEARN_COLORS).
 *
 * export const PICTURE_IDS
 *   Every listed picture id (galleries/tests), in catalogue order.
 *
 * export function paintGroup(ctx, objId, n, size)
 *   Draw `n` copies of picture `objId` neatly in a size×size box: dice layouts for 1–6,
 *   two rows (ten-frame style, up to 5 per row) for 7–10. n is clamped to 0..10.
 *
 * Pure painting: no DOM, no globals, deterministic (seeded detail), ctx state restored.
 */
import { PAL, LEARN_COLORS, seeded } from './palette.js';

const TAU = Math.PI * 2;
const PI = Math.PI;
const OUT = PAL.outline;
const SHADE = 'rgba(107,87,112,0.16)';
const BASE_LW = 3;
// Current outline width in design units. Temporarily adjusted (and always restored) while
// painting scaled sub-pictures so outlines keep a consistent on-screen weight.
let LW = BASE_LW;

// ---------------------------------------------------------------- colour helpers
function rgb(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const light = (c, t = 0.4) => mix(c, '#ffffff', t);
const dark = (c, t = 0.2) => mix(c, OUT, t);

const C = {
  white: '#fffdfb',
  cream: PAL.cream,
  ink: PAL.eye,
  wheel: '#6a5870',
  metal: '#e6e1ec',
  stem: '#9a7556',
  mouth: '#b2566e',
  tongue: '#f59aa8',
  face: '#fbe38e',
  skin: PAL.skin[1],
  bubble: 'rgba(214,238,252,0.85)',
};

// ---------------------------------------------------------------- path builders
// Builders never call beginPath and always start their own sub-path, so they can be
// combined, clipped and re-used for shading.
const circ = (x, y, r) => c => { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); c.closePath(); };
const ell = (x, y, rx, ry, rot = 0) => c => {
  c.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot));
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.closePath();
};
const rr = (x, y, w, h, r) => c => {
  const q = Math.min(r, w / 2, h / 2);
  c.moveTo(x + q, y);
  c.arcTo(x + w, y, x + w, y + h, q);
  c.arcTo(x + w, y + h, x, y + h, q);
  c.arcTo(x, y + h, x, y, q);
  c.arcTo(x, y, x + w, y, q);
  c.closePath();
};
// Polygon with rounded corners.
const rpoly = (pts, r) => c => {
  const n = pts.length;
  const a = pts[n - 1], b = pts[0];
  c.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    c.arcTo(p[0], p[1], q[0], q[1], r);
  }
  c.closePath();
};
// Smooth closed curve through the midpoints of `pts` (control points at pts).
const blob = pts => c => {
  const n = pts.length;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = mid(pts[n - 1], pts[0]);
  c.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i], m = mid(p, pts[(i + 1) % n]);
    c.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  c.closePath();
};
const many = (...fns) => c => fns.forEach(f => f(c));
function starPts(cx, cy, R, r, n = 5, rot = -PI / 2) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * PI) / n, d = i % 2 ? r : R;
    pts.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d]);
  }
  return pts;
}
const heartPath = (x, y, s) => c => {
  c.moveTo(x, y + 14 * s);
  c.bezierCurveTo(x - 6 * s, y + 9 * s, x - 13 * s, y + 3 * s, x - 13 * s, y - 3 * s);
  c.bezierCurveTo(x - 13 * s, y - 10 * s, x - 3 * s, y - 12 * s, x, y - 5 * s);
  c.bezierCurveTo(x + 3 * s, y - 12 * s, x + 13 * s, y - 10 * s, x + 13 * s, y - 3 * s);
  c.bezierCurveTo(x + 13 * s, y + 3 * s, x + 6 * s, y + 9 * s, x, y + 14 * s);
  c.closePath();
};
// Crescent = circle 1 minus circle 2.
function crescent(x1, y1, r1, x2, y2, r2) {
  const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
  const px = x1 + (a * dx) / d, py = y1 + (a * dy) / d;
  const p1 = [px - (h * dy) / d, py + (h * dx) / d], p2 = [px + (h * dy) / d, py - (h * dx) / d];
  const norm = v => ((v % TAU) + TAU) % TAU;
  const sweeps = (from, to, via) => norm(via - from) < norm(to - from);
  const t1 = Math.atan2(p1[1] - y1, p1[0] - x1), t2 = Math.atan2(p2[1] - y1, p2[0] - x1);
  const away = Math.atan2(-dy, -dx);
  const f1 = Math.atan2(p2[1] - y2, p2[0] - x2), f2 = Math.atan2(p1[1] - y2, p1[0] - x2);
  return c => {
    c.moveTo(p1[0], p1[1]);
    c.arc(x1, y1, r1, t1, t2, !sweeps(t1, t2, away));
    c.arc(x2, y2, r2, f1, f2, !sweeps(f1, f2, away));
    c.closePath();
  };
}

// ---------------------------------------------------------------- drawing primitives
function stroke(ctx, w = 1, col = OUT) {
  ctx.lineWidth = LW * w;
  ctx.strokeStyle = col;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}
// Filled + shaded (bottom-right crescent) + outlined shape.
// o.shade: shade depth (0 = none), o.stroke: false to skip outline, o.lw: outline multiplier.
function shape(ctx, path, fill, o = {}) {
  const sh = o.shade === undefined ? 3 : o.shade;
  if (fill) {
    ctx.beginPath(); path(ctx);
    ctx.fillStyle = fill; ctx.fill();
    if (sh) {
      ctx.save();
      ctx.beginPath(); path(ctx); ctx.clip();
      ctx.fillStyle = o.shadeColor || SHADE;
      ctx.fillRect(-1000, -1000, 2200, 2200);
      ctx.translate(-sh * 0.75, -sh);
      ctx.beginPath(); path(ctx);
      ctx.fillStyle = fill; ctx.fill();
      ctx.restore();
    }
  }
  if (o.stroke !== false) { ctx.beginPath(); path(ctx); stroke(ctx, o.lw || 1); }
}
const fillOnly = (ctx, path, fill) => { ctx.beginPath(); path(ctx); ctx.fillStyle = fill; ctx.fill(); };
const ln = (ctx, path, w = 1, col = OUT) => { ctx.beginPath(); path(ctx); stroke(ctx, w, col); };
// Outlined thick stroke (stems, tubes, limbs).
function tube(ctx, path, col, w) {
  ctx.beginPath(); path(ctx);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = OUT; ctx.lineWidth = w + LW * 2; ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
}
const hi = (ctx, x, y, rx, ry, rot = -0.6, a = 0.55) =>
  fillOnly(ctx, ell(x, y, rx, ry, rot), `rgba(255,255,255,${a})`);
const shadow = (ctx, x, y, rx, ry = rx * 0.16) => fillOnly(ctx, ell(x, y, rx, ry), PAL.shadow);
// Union of circles with a single outer outline (clouds, wool, foliage, foam).
function cloud(ctx, circles, fill, sh = 3) {
  const path = many(...circles.map(([x, y, r]) => circ(x, y, r)));
  ctx.beginPath(); path(ctx);
  ctx.lineWidth = LW * 2; ctx.strokeStyle = OUT; ctx.lineJoin = 'round'; ctx.stroke();
  shape(ctx, path, fill, { stroke: false, shade: sh });
}
function eyeDot(ctx, x, y, r) {
  fillOnly(ctx, circ(x, y, r), C.ink);
  fillOnly(ctx, circ(x - r * 0.35, y - r * 0.38, r * 0.38), '#ffffff');
}
function sparkle(ctx, x, y, r, col = PAL.yellow) {
  shape(ctx, rpoly(starPts(x, y, r, r * 0.42, 4, 0), r * 0.12), col, { shade: 0, lw: 0.6 });
}
function bubbleDot(ctx, x, y, r) {
  shape(ctx, circ(x, y, r), C.bubble, { shade: 0, lw: 0.6 });
  hi(ctx, x - r * 0.35, y - r * 0.35, r * 0.28, r * 0.2, -0.6, 0.9);
}
function zz(ctx, x, y, s) {
  ln(ctx, c => { c.moveTo(x, y); c.lineTo(x + 6 * s, y); c.lineTo(x, y + 6 * s); c.lineTo(x + 6 * s, y + 6 * s); }, 0.9 * s, PAL.purple);
}

// Draw another picture scaled into a box of `size` centred at (cx, cy).
function mini(ctx, id, cx, cy, size) {
  const k = size / 100, lw0 = LW;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(k, k);
  LW = lw0 * Math.pow(k, -0.45);
  try { painterFor(id)(ctx); } finally { LW = lw0; ctx.restore(); }
}

// ---------------------------------------------------------------- faces
// Friendly face on a head of radius r centred at (cx, cy).
// mood: happy | joy | sad | surprised | sleepy | yawn | neutral
// o.eyeDy / o.mouthDy (in r/18 units), o.mouth (false = no mouth, e.g. beak), o.cheeks, o.tear
function face(ctx, cx, cy, r, mood = 'happy', o = {}) {
  const u = r / 18;
  const ex = (o.eyeGap || 7.2) * u;
  const ey = cy + (o.eyeDy ?? -1) * u;
  const my = cy + (o.mouthDy ?? 7) * u;
  const w = 0.62 * u;
  const er = 2.5 * u;
  const L = cx - ex, R = cx + ex;
  if (o.cheeks !== false) {
    fillOnly(ctx, ell(cx - ex - 4.3 * u, ey + 4.6 * u, 3.3 * u, 2.1 * u), PAL.cheek);
    fillOnly(ctx, ell(cx + ex + 4.3 * u, ey + 4.6 * u, 3.3 * u, 2.1 * u), PAL.cheek);
  }
  const arc = (x, y, rad, a0, a1, lw = w) => ln(ctx, c => { c.moveTo(x + rad * Math.cos(a0), y + rad * Math.sin(a0)); c.arc(x, y, rad, a0, a1); }, lw);
  const openMouth = (x, y, rw, rh) => {
    shape(ctx, c => { c.moveTo(x - rw, y); c.quadraticCurveTo(x - rw, y + rh * 1.6, x, y + rh * 1.6); c.quadraticCurveTo(x + rw, y + rh * 1.6, x + rw, y); c.closePath(); }, C.mouth, { shade: 0, lw: w });
    ctx.save(); ctx.beginPath();
    c_mouthClip(ctx, x, y, rw, rh); ctx.clip();
    fillOnly(ctx, ell(x, y + rh * 1.5, rw * 0.7, rh * 0.6), C.tongue);
    ctx.restore();
  };
  switch (mood) {
    case 'joy':
      arc(L, ey + 1.2 * u, 2.8 * u, PI * 1.15, PI * 1.85, w * 1.15);
      arc(R, ey + 1.2 * u, 2.8 * u, PI * 1.15, PI * 1.85, w * 1.15);
      if (o.mouth !== false) openMouth(cx, my - 1.4 * u, 4.4 * u, 3 * u);
      break;
    case 'sad': {
      eyeDot(ctx, L, ey + 1 * u, er * 0.95);
      eyeDot(ctx, R, ey + 1 * u, er * 0.95);
      // droopy brows: inner ends up
      ln(ctx, c => { c.moveTo(L - 3.4 * u, ey - 3.2 * u); c.lineTo(L + 2.6 * u, ey - 5.6 * u); }, w);
      ln(ctx, c => { c.moveTo(R + 3.4 * u, ey - 3.2 * u); c.lineTo(R - 2.6 * u, ey - 5.6 * u); }, w);
      if (o.mouth !== false) arc(cx, my + 3.2 * u, 3.6 * u, PI * 1.2, PI * 1.8);
      if (o.tear !== false) {
        const tx = R + 1.8 * u, ty = ey + 5 * u;
        shape(ctx, c => { c.moveTo(tx, ty - 2.8 * u); c.quadraticCurveTo(tx + 2.2 * u, ty + 0.4 * u, tx, ty + 1.6 * u); c.quadraticCurveTo(tx - 2.2 * u, ty + 0.4 * u, tx, ty - 2.8 * u); c.closePath(); }, PAL.water, { shade: 0, lw: 0.45 * u });
      }
      break;
    }
    case 'surprised':
      fillOnly(ctx, circ(L, ey, er * 1.55), '#ffffff');
      fillOnly(ctx, circ(R, ey, er * 1.55), '#ffffff');
      ln(ctx, many(circ(L, ey, er * 1.55), circ(R, ey, er * 1.55)), w * 0.7);
      eyeDot(ctx, L, ey + 0.3 * u, er);
      eyeDot(ctx, R, ey + 0.3 * u, er);
      arc(L, ey - 2 * u, 4 * u, PI * 1.25, PI * 1.75);
      arc(R, ey - 2 * u, 4 * u, PI * 1.25, PI * 1.75);
      if (o.mouth !== false) shape(ctx, ell(cx, my + 0.6 * u, 2.6 * u, 3.3 * u), C.mouth, { shade: 0, lw: w });
      break;
    case 'sleepy':
      arc(L, ey - 0.6 * u, 2.8 * u, PI * 0.15, PI * 0.85, w * 1.1);
      arc(R, ey - 0.6 * u, 2.8 * u, PI * 0.15, PI * 0.85, w * 1.1);
      if (o.mouth !== false) shape(ctx, ell(cx, my, 1.7 * u, 1.4 * u), C.mouth, { shade: 0, lw: w * 0.8 });
      break;
    case 'yawn':
      arc(L, ey - 0.2 * u, 2.8 * u, PI * 0.15, PI * 0.85, w * 1.1);
      arc(R, ey - 0.2 * u, 2.8 * u, PI * 0.15, PI * 0.85, w * 1.1);
      if (o.mouth !== false) {
        shape(ctx, ell(cx, my + 1.4 * u, 3.4 * u, 4.4 * u), C.mouth, { shade: 0, lw: w });
        fillOnly(ctx, ell(cx, my + 4 * u, 2.2 * u, 1.4 * u), C.tongue);
      }
      break;
    case 'neutral':
      eyeDot(ctx, L, ey, er);
      eyeDot(ctx, R, ey, er);
      if (o.mouth !== false) arc(cx, my - 4 * u, 4 * u, PI * 0.35, PI * 0.65);
      break;
    default: // happy
      eyeDot(ctx, L, ey, er);
      eyeDot(ctx, R, ey, er);
      if (o.mouth !== false) arc(cx, my - 3.4 * u, 4 * u, PI * 0.2, PI * 0.8);
  }
}
function c_mouthClip(c, x, y, rw, rh) {
  c.moveTo(x - rw, y); c.quadraticCurveTo(x - rw, y + rh * 1.6, x, y + rh * 1.6); c.quadraticCurveTo(x + rw, y + rh * 1.6, x + rw, y); c.closePath();
}

// ---------------------------------------------------------------- characters (scenes, acts, pets)
const KIND = {
  kid: { fur: PAL.skin[1] },
  puppy: { fur: mix(PAL.wood, PAL.cream, 0.25), ear: mix(PAL.brown, PAL.wood, 0.25), belly: PAL.cream },
  kitten: { fur: mix(PAL.orange, PAL.cream, 0.4), ear: PAL.blossom, belly: PAL.cream },
  bunny: { fur: mix('#ffffff', PAL.blossom, 0.12), ear: PAL.blossom, belly: '#ffffff' },
  fox: { fur: PAL.orange, ear: PAL.eye, belly: '#ffffff' },
  bear: { fur: PAL.brown, ear: light(PAL.brown, 0.45), belly: light(PAL.brown, 0.45) },
  chick: { fur: PAL.yellow, belly: light(PAL.yellow, 0.5) },
};
const HAIR = { brown: '#8b5e4a', dark: '#5e4a5f', ginger: '#e09257', blonde: '#ecc56e' };

/**
 * Chibi character. Feet at (o.x, o.y), o.s scale (1 ≈ 62 units tall).
 * o.kind kid|puppy|kitten|bunny|fox|bear|chick, o.mood (see face), o.pose stand|sit,
 * o.arms [left, right] hand targets in picture coords (null = resting, false = hidden),
 * o.parts all|noarms|arms, o.back (kid seen from behind), o.skin, o.hair, o.hairStyle, o.shirt,
 * o.cap (nightcap colour), o.bandage, o.tear.
 */
function buddy(ctx, o) {
  const kind = o.kind, K = KIND[kind], s = o.s || 1;
  const fur = kind === 'kid' ? (o.skin || PAL.skin[1]) : K.fur;
  const sit = o.pose === 'sit';
  const parts = o.parts || 'all';
  const lw0 = LW;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(s, s);
  LW = (lw0 * 0.92) / s;
  try {
    const hy = sit ? -37 : -41, R = 18;
    const by = sit ? -14 : -17;
    const top = kind === 'kid' ? (o.shirt || PAL.blue) : fur;
    const shY = sit ? -21 : -25;
    const shoulders = [[-8.5, shY], [8.5, shY]];
    const rest = sit ? [[-14, -11], [14, -11]] : [[-13, -12], [13, -12]];
    const hands = [0, 1].map(i => {
      const a = o.arms ? o.arms[i] : null;
      if (a === false) return null;
      return a ? [(a[0] - o.x) / s, (a[1] - o.y) / s] : rest[i];
    });
    const drawArm = i => {
      const h = hands[i];
      if (!h || kind === 'chick') return;
      tube(ctx, c => { c.moveTo(shoulders[i][0], shoulders[i][1]); c.lineTo(h[0], h[1]); }, top, 6.5);
      shape(ctx, circ(h[0], h[1], 4), fur, { shade: 1.2 });
    };
    if (parts !== 'arms') {
      if (!o.noShadow) shadow(ctx, 0, 0, sit ? 21 : 17, 3.4);
      if (o.back && parts === 'all') { drawArm(0); drawArm(1); }
      // tails
      if (kind === 'fox') {
        const tail = c => { c.moveTo(6, -8); c.bezierCurveTo(28, -4, 34, -30, 22, -42); c.bezierCurveTo(22, -26, 16, -18, 6, -20); c.closePath(); };
        shape(ctx, tail, PAL.orange);
        ctx.save(); ctx.beginPath(); tail(ctx); ctx.clip();
        fillOnly(ctx, circ(23, -40, 7), '#ffffff');
        ctx.restore();
        ln(ctx, tail);
      } else if (kind === 'kitten') {
        tube(ctx, c => { c.moveTo(8, -8); c.bezierCurveTo(26, -8, 26, -26, 18, -30); }, fur, 5);
      } else if (kind === 'puppy') {
        tube(ctx, c => { c.moveTo(9, -12); c.quadraticCurveTo(20, -16, 21, -26); }, fur, 5);
      } else if (kind === 'bunny') {
        cloud(ctx, [[11, -8, 5]], '#ffffff', 0);
      }
      if (kind === 'chick') {
        // one round body: feet, body, wings, tuft
        ln(ctx, c => { c.moveTo(-6, -4); c.lineTo(-6, 0); c.moveTo(6, -4); c.lineTo(6, 0); }, 1, PAL.orange);
        shape(ctx, ell(-6, -0.5, 4, 1.8), PAL.orange, { shade: 0, lw: 0.7 });
        shape(ctx, ell(6, -0.5, 4, 1.8), PAL.orange, { shade: 0, lw: 0.7 });
        tube(ctx, c => { c.moveTo(-1, -42); c.quadraticCurveTo(-4, -50, 2, -51); c.moveTo(1, -42); c.quadraticCurveTo(6, -49, 8, -46); }, PAL.yellow, 3);
        shape(ctx, circ(0, -22, 21), PAL.yellow, { shade: 4 });
        shape(ctx, ell(-19, -20, 5, 9, 0.5), dark(PAL.yellow, 0.08), { shade: 0 });
        shape(ctx, ell(19, -20, 5, 9, -0.5), dark(PAL.yellow, 0.08), { shade: 0 });
        hi(ctx, -9, -34, 5, 3);
        face(ctx, 0, -26, 17, o.mood, { mouth: false, mouthDy: 6, tear: o.tear });
        shape(ctx, rpoly([[-4, -21], [4, -21], [0, -15.5]], 1.5), PAL.orange, { shade: 0, lw: 0.7 });
      } else {
        // body
        shape(ctx, ell(0, by, 12.5, sit ? 11.5 : 12.5), top);
        if (kind !== 'kid') fillOnly(ctx, ell(0, by + 2, 7, sit ? 7 : 8), K.belly || light(fur));
        // feet / legs
        const footCol = kind === 'kid' ? (o.shoes || dark(PAL.brown, 0.15)) : fur;
        if (sit) {
          shape(ctx, ell(-10, -4, 7, 5, 0.2), footCol);
          shape(ctx, ell(10, -4, 7, 5, -0.2), footCol);
          if (kind !== 'kid') {
            fillOnly(ctx, ell(-12, -4, 2.5, 2.8), K.belly || light(fur));
            fillOnly(ctx, ell(12, -4, 2.5, 2.8), K.belly || light(fur));
          }
        } else {
          shape(ctx, ell(-6, -3, 5.8, 3.6), footCol, { shade: 1.5 });
          shape(ctx, ell(6, -3, 5.8, 3.6), footCol, { shade: 1.5 });
        }
        if (o.back) backHead(ctx, o, hy, R, fur);
        else head(ctx, o, kind, K, hy, R, fur);
      }
    }
    if (parts !== 'noarms' && !o.back) { drawArm(0); drawArm(1); }
  } finally {
    LW = lw0;
    ctx.restore();
  }
}

function head(ctx, o, kind, K, hy, R, fur) {
  // behind-head ears
  if (kind === 'kitten' || kind === 'fox') {
    for (const sx of [-1, 1]) {
      const ear = rpoly([[sx * 17, hy - 6], [sx * 15, hy - 25], [sx * 3, hy - 15]], 2.5);
      shape(ctx, ear, fur, { shade: 0 });
      if (kind === 'kitten') fillOnly(ctx, rpoly([[sx * 14, hy - 9], [sx * 14, hy - 20], [sx * 7, hy - 14]], 1.5), K.ear);
      else {
        ctx.save(); ctx.beginPath(); ear(ctx); ctx.clip();
        fillOnly(ctx, circ(sx * 15, hy - 26, 7), K.ear);
        ctx.restore();
        ln(ctx, ear);
      }
    }
  } else if (kind === 'bear') {
    for (const sx of [-1, 1]) {
      shape(ctx, circ(sx * 13, hy - 14, 6.5), fur, { shade: 0 });
      fillOnly(ctx, circ(sx * 13, hy - 14, 3.3), K.ear);
    }
  } else if (kind === 'bunny') {
    for (const sx of [-1, 1]) {
      shape(ctx, ell(sx * 7, hy - 25, 5.5, 14, sx * 0.18), fur, { shade: 1.5 });
      fillOnly(ctx, ell(sx * 7, hy - 24, 2.6, 10, sx * 0.18), K.ear);
    }
  } else if (kind === 'kid') {
    const hair = o.hair || HAIR.brown;
    if (o.hairStyle === 'pig') {
      shape(ctx, circ(-19, hy - 2, 6.5), hair, { shade: 1.5 });
      shape(ctx, circ(19, hy - 2, 6.5), hair, { shade: 1.5 });
    } else if (o.hairStyle === 'bun') {
      shape(ctx, circ(0, hy - 19, 7), hair, { shade: 1.5 });
    }
    shape(ctx, circ(-R + 0.5, hy + 2, 3.8), fur, { shade: 0 });
    shape(ctx, circ(R - 0.5, hy + 2, 3.8), fur, { shade: 0 });
  }
  const headPath = circ(0, hy, R);
  shape(ctx, headPath, fur, { shade: 3.5 });
  if (kind === 'kid') {
    const hair = o.hair || HAIR.brown;
    const hairPath = c => {
      c.moveTo(-R - 2, hy + 3);
      c.bezierCurveTo(-R - 2, hy - R - 9, R + 2, hy - R - 9, R + 2, hy + 3);
      c.quadraticCurveTo(R - 3, hy - 7, 6, hy - 9);
      c.quadraticCurveTo(1, hy - 5, -3, hy - 10);
      c.quadraticCurveTo(-10, hy - 5, -R + 2, hy - 2);
      c.closePath();
    };
    ctx.save(); ctx.beginPath(); headPath(ctx); ctx.clip();
    fillOnly(ctx, hairPath, hair);
    hi(ctx, -7, hy - 13, 5, 2.4, -0.4, 0.35);
    ln(ctx, hairPath);
    ctx.restore();
    ln(ctx, headPath);
  }
  if (kind === 'fox') {
    ctx.save(); ctx.beginPath(); headPath(ctx); ctx.clip();
    fillOnly(ctx, ell(-8, hy + 9, 10, 8), '#ffffff');
    fillOnly(ctx, ell(8, hy + 9, 10, 8), '#ffffff');
    ctx.restore();
    ln(ctx, headPath);
  }
  hi(ctx, -8, hy - 9, 4.5, 2.8, -0.6, 0.4);
  const muzzle = kind === 'puppy' || kind === 'bear';
  if (muzzle) shape(ctx, ell(0, hy + 6, 7.5, 5.5), K.belly, { shade: 0, lw: 0.6 });
  face(ctx, 0, hy, R, o.mood, { mouthDy: muzzle ? 9.5 : 7.5, tear: o.tear });
  if (muzzle || kind === 'fox') fillOnly(ctx, ell(0, hy + (kind === 'fox' ? 4 : 3.8), 2.8, 2), C.ink);
  if (kind === 'kitten' || kind === 'bunny') fillOnly(ctx, rpoly([[-2, hy + 3.4], [2, hy + 3.4], [0, hy + 5.4]], 0.8), C.tongue);
  if (kind === 'kitten') {
    ln(ctx, c => {
      for (const sx of [-1, 1]) {
        c.moveTo(sx * 13, hy + 4); c.lineTo(sx * 20, hy + 3);
        c.moveTo(sx * 13, hy + 6.5); c.lineTo(sx * 20, hy + 7.5);
      }
    }, 0.45);
    ln(ctx, c => { c.moveTo(-3, hy - 17); c.lineTo(-3, hy - 13); c.moveTo(0, hy - 18); c.lineTo(0, hy - 13.5); c.moveTo(3, hy - 17); c.lineTo(3, hy - 13); }, 0.6, dark(PAL.orange, 0.1));
  }
  if (kind === 'puppy') {
    for (const sx of [-1, 1]) shape(ctx, ell(sx * 16.5, hy + 1, 5.5, 11, sx * -0.35), K.ear, { shade: 1.5 });
  }
  if (o.cap) {
    const cap = c => { c.moveTo(-17, hy - 7); c.bezierCurveTo(-16, hy - 26, 10, hy - 30, 26, hy - 16); c.quadraticCurveTo(14, hy - 16, 17, hy - 7); c.closePath(); };
    shape(ctx, cap, o.cap);
    shape(ctx, rr(-19, hy - 10, 38, 7, 3.5), '#ffffff', { shade: 0 });
    cloud(ctx, [[27, hy - 15, 4.5]], '#ffffff', 0);
  }
  if (o.bandage) bandageIcon(ctx, 9, hy - 11, 0.42, -0.6);
}

function backHead(ctx, o, hy, R, skin) {
  const hair = o.hair || HAIR.brown;
  shape(ctx, circ(-R + 0.5, hy + 2, 3.8), skin, { shade: 0 });
  shape(ctx, circ(R - 0.5, hy + 2, 3.8), skin, { shade: 0 });
  if (o.hairStyle === 'pig') {
    shape(ctx, circ(-19, hy - 2, 6.5), hair, { shade: 1.5 });
    shape(ctx, circ(19, hy - 2, 6.5), hair, { shade: 1.5 });
  }
  const headPath = circ(0, hy, R);
  shape(ctx, headPath, skin);
  ctx.save(); ctx.beginPath(); headPath(ctx); ctx.clip();
  const hp = c => { c.moveTo(-R - 2, hy + 9); c.bezierCurveTo(-R, hy - R - 10, R, hy - R - 10, R + 2, hy + 9); c.quadraticCurveTo(0, hy + 13, -R - 2, hy + 9); c.closePath(); };
  shape(ctx, hp, hair, { shade: 3 });
  hi(ctx, -6, hy - 10, 6, 3, -0.4, 0.35);
  ctx.restore();
  ln(ctx, headPath);
}

function bandageIcon(ctx, x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  const lw0 = LW; LW = lw0 / s * 0.8;
  try {
    shape(ctx, rr(-26, -9, 52, 18, 9), mix(PAL.skin[1], PAL.wood, 0.35), { shade: 2 });
    fillOnly(ctx, rr(-9, -7, 18, 14, 3), light(PAL.skin[0], 0.4));
    ln(ctx, rr(-9, -7, 18, 14, 3), 0.5, PAL.outlineSoft);
    for (const [dx, dy] of [[-19, -3], [-19, 3], [-15, 0], [19, -3], [19, 3], [15, 0]]) fillOnly(ctx, circ(dx, dy, 1.3), dark(PAL.wood, 0.15));
  } finally { LW = lw0; ctx.restore(); }
}

// ---------------------------------------------------------------- colour families
function balloon(ctx, col) {
  const c = PAL[col];
  shadow(ctx, 52, 93, 11, 2.4);
  ln(ctx, k => { k.moveTo(50, 74); k.bezierCurveTo(43, 80, 58, 85, 51, 93); }, 0.7);
  shape(ctx, rpoly([[50, 66], [44, 77], [56, 77]], 2.5), dark(c, 0.1), { shade: 0 });
  const body = k => {
    k.moveTo(50, 8);
    k.bezierCurveTo(78, 8, 83, 39, 68, 57);
    k.quadraticCurveTo(58, 70, 50, 70);
    k.quadraticCurveTo(42, 70, 32, 57);
    k.bezierCurveTo(17, 39, 22, 8, 50, 8);
    k.closePath();
  };
  shape(ctx, body, c, { shade: 5 });
  hi(ctx, 37, 28, 5, 10, 0.4);
  hi(ctx, 39, 45, 2.4, 2.4);
}

function swatch(ctx, col) {
  const c = PAL[col];
  const rnd = seeded(LEARN_COLORS.indexOf(col) * 131 + 7);
  const pts = [];
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU - PI / 2;
    const r = (i % 2 ? 27 : 34) + (rnd() - 0.5) * 5;
    pts.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r * 0.94]);
  }
  shape(ctx, c => { c.moveTo(58, 70); c.lineTo(58, 86); c.arc(54, 86, 4, 0, PI); c.lineTo(50, 70); c.closePath(); }, c, { shade: 1.5 });
  shape(ctx, blob(pts), c, { shade: 5 });
  for (const [x, y, r] of [[85, 22, 5], [14, 74, 4.2], [88, 70, 3.4], [18, 20, 3.2], [72, 92, 2.6]]) {
    shape(ctx, circ(x, y, r), c, { shade: 1.2 });
    hi(ctx, x - r * 0.3, y - r * 0.35, r * 0.35, r * 0.25);
  }
  hi(ctx, 36, 36, 9, 5, -0.7);
  hi(ctx, 50, 30, 3, 2, -0.7);
}

function car(ctx, col) {
  const c = PAL[col];
  shadow(ctx, 50, 87, 40, 4.2);
  shape(ctx, k => { k.moveTo(24, 56); k.lineTo(31, 36); k.quadraticCurveTo(33, 30, 40, 30); k.lineTo(61, 30); k.quadraticCurveTo(67, 30, 70, 36); k.lineTo(79, 56); k.closePath(); }, c);
  shape(ctx, rpoly([[31, 54], [36, 37], [48, 37], [48, 54]], 3), PAL.window, { shade: 0, lw: 0.8 });
  shape(ctx, rpoly([[53, 54], [53, 37], [65, 37], [71, 54]], 3), PAL.window, { shade: 0, lw: 0.8 });
  ln(ctx, k => { k.moveTo(39, 41); k.lineTo(36, 49); k.moveTo(58, 41); k.lineTo(55, 49); }, 1.1, 'rgba(255,255,255,0.8)');
  shape(ctx, rr(9, 50, 82, 26, 11), c, { shade: 4 });
  ln(ctx, k => { k.moveTo(51, 54); k.lineTo(51, 72); }, 0.6);
  ln(ctx, k => { k.moveTo(56, 59); k.lineTo(61, 59); k.moveTo(40, 59); k.lineTo(45, 59); }, 0.7);
  shape(ctx, ell(85.5, 58, 3.4, 4.4), PAL.yellow, { shade: 0, lw: 0.7 });
  shape(ctx, rr(9, 55, 4.5, 8, 2), col === 'red' || col === 'pink' ? light(PAL.red, 0.5) : PAL.red, { shade: 0, lw: 0.7 });
  shape(ctx, rr(78, 67, 14, 6, 3), C.metal, { shade: 0, lw: 0.8 });
  shape(ctx, rr(8, 67, 12, 6, 3), C.metal, { shade: 0, lw: 0.8 });
  hi(ctx, 24, 55, 8, 2, -0.05);
  for (const x of [30, 70]) {
    shape(ctx, circ(x, 76, 10.5), C.wheel, { shade: 0 });
    shape(ctx, circ(x, 76, 4.6), C.metal, { shade: 0, lw: 0.7 });
  }
}

function flowerAt(ctx, col, cx, cy, sc = 1) {
  const c = PAL[col];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU - PI / 2;
    shape(ctx, ell(cx + Math.cos(a) * 14 * sc, cy + Math.sin(a) * 14 * sc, 11 * sc, 8.5 * sc, a), c, { shade: 2 });
  }
  shape(ctx, circ(cx, cy, 10 * sc), col === 'yellow' ? PAL.orange : PAL.yellow, { shade: 2 });
  hi(ctx, cx - 3 * sc, cy - 4 * sc, 3 * sc, 2 * sc);
}
function flower(ctx, col) {
  shadow(ctx, 50, 92, 15, 2.6);
  tube(ctx, k => { k.moveTo(50, 92); k.quadraticCurveTo(45, 70, 50, 48); }, PAL.leafDark, 4.5);
  shape(ctx, ell(37, 73, 11, 5.5, -0.5), PAL.leaf);
  shape(ctx, ell(62, 67, 11, 5.5, 0.5), PAL.leaf);
  ln(ctx, k => { k.moveTo(29, 77); k.lineTo(44, 70); k.moveTo(70, 72); k.lineTo(56, 64); }, 0.5, PAL.outlineSoft);
  flowerAt(ctx, col, 50, 38);
  face(ctx, 50, 38, 8.5, 'happy', { cheeks: false, eyeGap: 7, mouthDy: 7 });
}

// ---------------------------------------------------------------- shapes
const SHAPE_DEFAULT = { circle: 'red', square: 'blue', triangle: 'yellow', rectangle: 'green' };
const SHAPE_PATH = {
  circle: [circ(50, 50, 35), 50, 50, 90],
  square: [rr(16, 16, 68, 68, 10), 50, 50, 90],
  triangle: [rpoly([[50, 12], [88, 82], [12, 82]], 8), 50, 58, 90],
  rectangle: [rr(8, 28, 84, 46, 9), 50, 51, 84],
};
function flatShape(ctx, kind, col) {
  const [path, fx, fy, sy] = SHAPE_PATH[kind];
  shadow(ctx, 50, sy, kind === 'rectangle' ? 40 : 32, 3.4);
  shape(ctx, path, PAL[col], { shade: 5 });
  ctx.save(); ctx.beginPath(); path(ctx); ctx.clip();
  hi(ctx, kind === 'triangle' ? 40 : 30, kind === 'triangle' ? 44 : kind === 'rectangle' ? 38 : 30, 8, 4.5, -0.6, 0.45);
  ctx.restore();
  face(ctx, fx, fy, 15, 'happy', { mouthDy: 6.5 });
}

// ---------------------------------------------------------------- natural objects
function strawberry(ctx) {
  shadow(ctx, 50, 92, 22, 3.2);
  const body = c => { c.moveTo(50, 92); c.bezierCurveTo(28, 86, 15, 54, 23, 40); c.bezierCurveTo(31, 27, 69, 27, 77, 40); c.bezierCurveTo(85, 54, 72, 86, 50, 92); c.closePath(); };
  shape(ctx, body, PAL.red, { shade: 5 });
  ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
  const seed = (x, y) => fillOnly(ctx, ell(x, y, 1.6, 2.5, 0.2), '#fff0b3');
  for (let row = 0; row < 5; row++) {
    const y = 44 + row * 10;
    const cnt = [5, 5, 4, 3, 2][row];
    for (let i = 0; i < cnt; i++) seed(50 + (i - (cnt - 1) / 2) * 11 + (row % 2 ? 2.5 : 0), y);
  }
  ctx.restore();
  hi(ctx, 33, 48, 4, 8, 0.4);
  shape(ctx, rpoly(starPts(50, 33, 18, 6, 5, PI / 2), 2.5), PAL.green, { shade: 1.5 });
  tube(ctx, c => { c.moveTo(50, 30); c.quadraticCurveTo(50, 20, 55, 16); }, PAL.leafDark, 3.5);
}

function ladybug(ctx) {
  shadow(ctx, 50, 91, 31, 4);
  ln(ctx, c => {
    for (const sx of [-1, 1]) {
      c.moveTo(50 + sx * 26, 50); c.lineTo(50 + sx * 36, 46);
      c.moveTo(50 + sx * 28, 62); c.lineTo(50 + sx * 38, 64);
      c.moveTo(50 + sx * 24, 74); c.lineTo(50 + sx * 33, 82);
    }
  }, 1.3);
  ln(ctx, c => { c.moveTo(44, 20); c.quadraticCurveTo(38, 12, 34, 9); c.moveTo(56, 20); c.quadraticCurveTo(62, 12, 66, 9); }, 0.9);
  shape(ctx, many(circ(34, 9, 3), circ(66, 9, 3)), C.ink, { shade: 0, lw: 0.6 });
  const body = circ(50, 61, 30);
  shape(ctx, body, PAL.red, { shade: 5 });
  ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
  for (const [x, y, r] of [[36, 50, 6], [64, 50, 6], [31, 68, 5], [69, 68, 5], [42, 82, 4.5], [58, 82, 4.5]]) fillOnly(ctx, circ(x, y, r), '#5b4760');
  ctx.restore();
  ln(ctx, c => { c.moveTo(50, 36); c.lineTo(50, 90); }, 1);
  hi(ctx, 34, 42, 5, 3);
  shape(ctx, ell(50, 29, 15, 12), '#5b4760', { shade: 0 });
  for (const sx of [-1, 1]) {
    fillOnly(ctx, circ(50 + sx * 6, 28, 4), '#ffffff');
    fillOnly(ctx, circ(50 + sx * 6 + 0.5, 28.6, 2.2), C.ink);
  }
  fillOnly(ctx, ell(43, 34, 2.4, 1.4), 'rgba(255,140,160,0.55)');
  fillOnly(ctx, ell(57, 34, 2.4, 1.4), 'rgba(255,140,160,0.55)');
  ln(ctx, c => { c.moveTo(47, 33.5); c.quadraticCurveTo(50, 36, 53, 33.5); }, 0.5, '#ffffff');
}

function carrot(ctx) {
  shadow(ctx, 50, 93, 12, 2);
  for (const [x, y, rot] of [[41, 21, -0.45], [59, 21, 0.45], [50, 17, 0]]) shape(ctx, ell(x, y, 6, 14, rot), PAL.green, { shade: 1.5 });
  const body = c => { c.moveTo(33, 34); c.bezierCurveTo(40, 26, 60, 26, 67, 34); c.bezierCurveTo(65, 56, 57, 80, 50, 93); c.bezierCurveTo(43, 80, 35, 56, 33, 34); c.closePath(); };
  shape(ctx, body, PAL.orange, { shade: 5 });
  ln(ctx, c => { c.moveTo(38, 45); c.lineTo(45, 45); c.moveTo(55, 56); c.lineTo(61, 56); c.moveTo(43, 68); c.lineTo(49, 68); c.moveTo(52, 79); c.lineTo(55, 79); }, 0.65);
  hi(ctx, 41, 40, 3, 7, 0.2);
}

function pumpkin(ctx) {
  shadow(ctx, 50, 91, 36, 4);
  tube(ctx, c => { c.moveTo(52, 36); c.quadraticCurveTo(50, 24, 58, 18); }, mix(PAL.brown, PAL.green, 0.4), 6);
  shape(ctx, ell(66, 26, 9, 5, -0.35), PAL.green, { shade: 1.5 });
  const o = PAL.orange;
  shape(ctx, ell(31, 62, 19, 25), dark(o, 0.08));
  shape(ctx, ell(69, 62, 19, 25), dark(o, 0.08));
  shape(ctx, ell(50, 62, 19, 27), o, { shade: 4 });
  hi(ctx, 43, 47, 4, 8, 0.2);
  hi(ctx, 25, 52, 2.5, 5, 0.3);
  ln(ctx, c => { c.moveTo(70, 30); c.bezierCurveTo(78, 28, 80, 36, 74, 36); }, 0.7, PAL.leafDark);
}

function banana(ctx) {
  shadow(ctx, 54, 90, 30, 3.6);
  const body = c => {
    c.moveTo(21, 30);
    c.bezierCurveTo(11, 64, 42, 94, 86, 70);
    c.quadraticCurveTo(86, 63, 80, 64);
    c.bezierCurveTo(50, 73, 31, 58, 34, 30);
    c.quadraticCurveTo(28, 25, 21, 30);
    c.closePath();
  };
  shape(ctx, body, PAL.yellow, { shade: 5 });
  ln(ctx, c => { c.moveTo(29, 38); c.bezierCurveTo(26, 60, 44, 76, 66, 74); }, 0.55, PAL.outlineSoft);
  hi(ctx, 25, 52, 2.6, 9, 0.15);
  shape(ctx, rpoly([[22, 31], [23, 17], [31, 16], [33, 30]], 2), mix(PAL.brown, PAL.green, 0.45), { shade: 0 });
  fillOnly(ctx, circ(85, 67, 2.4), dark(PAL.brown, 0.2));
}

function sunAt(ctx, cx, cy, sc = 1) {
  const ray = mix(PAL.yellow, PAL.orange, 0.35);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU - PI / 2;
    const p = (r, da) => [cx + Math.cos(a + da) * r * sc, cy + Math.sin(a + da) * r * sc];
    shape(ctx, rpoly([p(30, -0.2), p(45, 0), p(30, 0.2)], 3 * sc), ray, { shade: 0 });
  }
  shape(ctx, circ(cx, cy, 30 * sc), PAL.yellow, { shade: 5 * sc });
  hi(ctx, cx - 12 * sc, cy - 13 * sc, 7 * sc, 4 * sc);
  face(ctx, cx, cy + 2 * sc, 22 * sc, 'happy');
}
const sun = ctx => sunAt(ctx, 50, 50);

function leaf(ctx) {
  shadow(ctx, 52, 90, 30, 3);
  tube(ctx, c => { c.moveTo(14, 88); c.lineTo(26, 76); }, PAL.leafDark, 3.5);
  const body = c => { c.moveTo(22, 80); c.bezierCurveTo(14, 44, 46, 14, 86, 14); c.bezierCurveTo(88, 52, 60, 86, 22, 80); c.closePath(); };
  shape(ctx, body, PAL.green, { shade: 5 });
  const vein = dark(PAL.green, 0.3);
  ln(ctx, c => {
    c.moveTo(24, 78); c.quadraticCurveTo(48, 50, 80, 20);
    c.moveTo(40, 60); c.lineTo(36, 44);
    c.moveTo(40, 60); c.lineTo(56, 64);
    c.moveTo(54, 46); c.lineTo(52, 30);
    c.moveTo(54, 46); c.lineTo(70, 50);
    c.moveTo(67, 33); c.lineTo(78, 36);
  }, 0.7, vein);
  hi(ctx, 34, 48, 3, 9, 0.5);
}

function blueberry(ctx) {
  shadow(ctx, 50, 90, 32, 3.6);
  tube(ctx, c => { c.moveTo(50, 30); c.quadraticCurveTo(54, 18, 62, 14); }, PAL.leafDark, 3);
  shape(ctx, ell(68, 19, 10, 5, -0.4), PAL.green, { shade: 1.5 });
  const crown = dark(PAL.blue, 0.4);
  for (const [x, y, r] of [[50, 42, 17], [32, 66, 18], [68, 66, 18]]) {
    shape(ctx, circ(x, y, r), PAL.blue, { shade: 4 });
    fillOnly(ctx, rpoly(starPts(x + r * 0.15, y - r * 0.52, 5, 2.2, 5), 0.8), crown);
    hi(ctx, x - r * 0.45, y - r * 0.2, r * 0.18, r * 0.32, 0.4);
  }
}

function whale(ctx) {
  const b = PAL.blue;
  ln(ctx, c => { for (const x of [8, 34, 60]) { c.moveTo(x, 90); c.quadraticCurveTo(x + 6, 86, x + 12, 90); c.quadraticCurveTo(x + 18, 94, x + 24, 90); } }, 0.9, PAL.waterDeep);
  tube(ctx, c => { c.moveTo(60, 62); c.quadraticCurveTo(78, 62, 80, 40); }, b, 11);
  shape(ctx, ell(73, 33, 11, 5.5, -0.7), b, { shade: 1.5 });
  shape(ctx, ell(88, 37, 11, 5.5, 0.5), b, { shade: 1.5 });
  const body = c => { c.moveTo(10, 62); c.bezierCurveTo(10, 36, 42, 30, 60, 42); c.bezierCurveTo(70, 49, 74, 56, 74, 64); c.bezierCurveTo(74, 80, 52, 84, 36, 84); c.bezierCurveTo(18, 84, 10, 76, 10, 62); c.closePath(); };
  shape(ctx, body, b, { shade: 5 });
  ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
  fillOnly(ctx, ell(38, 88, 34, 14), light(b, 0.6));
  ln(ctx, c => { c.moveTo(4, 88); c.quadraticCurveTo(38, 66, 74, 86); }, 0.7);
  ln(ctx, c => { for (const x of [24, 34, 44, 54]) { c.moveTo(x, 78); c.lineTo(x + 1, 84); } }, 0.5, PAL.outlineSoft);
  ctx.restore();
  hi(ctx, 28, 44, 8, 3.5, -0.4);
  face(ctx, 30, 60, 14, 'happy', { eyeGap: 6 });
  tube(ctx, c => { c.moveTo(38, 34); c.lineTo(38, 22); }, PAL.waterLight, 3);
  for (const [x, y, rot] of [[31, 19, -0.7], [38, 14, 0], [45, 19, 0.7]]) shape(ctx, ell(x, y, 3.6, 6, rot), PAL.waterLight, { shade: 0, lw: 0.8 });
}

function grapes(ctx) {
  shadow(ctx, 50, 92, 18, 2.6);
  tube(ctx, c => { c.moveTo(50, 30); c.quadraticCurveTo(49, 20, 44, 14); }, C.stem, 4);
  shape(ctx, ell(62, 21, 12, 6.5, -0.3), PAL.green, { shade: 1.5 });
  ln(ctx, c => { c.moveTo(52, 24); c.lineTo(70, 18); }, 0.5, PAL.outlineSoft);
  const rows = [[4, 37], [3, 52], [2, 67], [1, 81]];
  for (const [cnt, y] of rows) {
    for (let i = 0; i < cnt; i++) {
      const x = 50 + (i - (cnt - 1) / 2) * 15;
      shape(ctx, circ(x, y, 9), PAL.purple, { shade: 2.5 });
      hi(ctx, x - 3.5, y - 3, 2, 3, 0.4);
    }
  }
}

function eggplant(ctx) {
  shadow(ctx, 53, 91, 26, 3.4);
  const body = c => { c.moveTo(42, 30); c.bezierCurveTo(24, 36, 20, 62, 30, 78); c.bezierCurveTo(40, 94, 72, 92, 77, 74); c.bezierCurveTo(81, 56, 68, 40, 60, 30); c.quadraticCurveTo(51, 24, 42, 30); c.closePath(); };
  shape(ctx, body, PAL.purple, { shade: 5 });
  hi(ctx, 33, 56, 4, 11, 0.25);
  tube(ctx, c => { c.moveTo(51, 26); c.quadraticCurveTo(52, 14, 58, 10); }, PAL.leafDark, 4.5);
  shape(ctx, rpoly([[34, 36], [42, 24], [51, 20], [60, 24], [68, 36], [58, 31], [51, 38], [44, 31]], 2), PAL.green, { shade: 1.5 });
}

function flamingo(ctx) {
  const p = PAL.pink, legC = dark(p, 0.15);
  shadow(ctx, 56, 92, 16, 2.6);
  ln(ctx, c => { c.moveTo(56, 60); c.lineTo(56, 91); c.moveTo(58, 61); c.lineTo(66, 72); c.lineTo(57, 76); }, 1.3, OUT);
  ln(ctx, c => { c.moveTo(56, 60); c.lineTo(56, 91); c.moveTo(58, 61); c.lineTo(66, 72); c.lineTo(57, 76); }, 0.55, legC);
  shape(ctx, ell(56, 91, 6, 2), legC, { shade: 0, lw: 0.6 });
  shape(ctx, rpoly([[70, 44], [86, 40], [78, 54]], 3), dark(p, 0.1), { shade: 0 });
  tube(ctx, c => { c.moveTo(42, 46); c.bezierCurveTo(28, 38, 44, 30, 39, 20); }, p, 6.5);
  shape(ctx, ell(57, 50, 22, 14, -0.12), p, { shade: 4 });
  shape(ctx, ell(60, 48, 12, 7, -0.25), dark(p, 0.1), { shade: 0 });
  hi(ctx, 46, 42, 6, 2.5, -0.3);
  shape(ctx, circ(38, 18, 8.5), p, { shade: 2 });
  const beak = c => { c.moveTo(31, 15); c.quadraticCurveTo(21, 15, 22, 27); c.quadraticCurveTo(25, 22, 32, 21); c.closePath(); };
  shape(ctx, beak, C.cream, { shade: 0 });
  ctx.save(); ctx.beginPath(); beak(ctx); ctx.clip(); fillOnly(ctx, circ(21, 26, 5), C.ink); ctx.restore();
  ln(ctx, beak);
  eyeDot(ctx, 39, 16, 2);
  fillOnly(ctx, ell(42, 21, 2.4, 1.4), PAL.cheek);
}

function acorn(ctx) {
  shadow(ctx, 50, 92, 20, 2.8);
  const nut = c => { c.moveTo(29, 42); c.bezierCurveTo(29, 70, 44, 88, 50, 92); c.bezierCurveTo(56, 88, 71, 70, 71, 42); c.closePath(); };
  shape(ctx, nut, PAL.brown, { shade: 5 });
  hi(ctx, 36, 56, 3, 7, 0.2);
  face(ctx, 50, 62, 11, 'happy', { eyeGap: 7.5 });
  tube(ctx, c => { c.moveTo(50, 24); c.quadraticCurveTo(51, 16, 56, 12); }, dark(PAL.brown, 0.35), 4);
  const cap = c => { c.moveTo(22, 42); c.bezierCurveTo(22, 22, 78, 22, 78, 42); c.quadraticCurveTo(78, 48, 72, 48); c.lineTo(28, 48); c.quadraticCurveTo(22, 48, 22, 42); c.closePath(); };
  const capC = dark(PAL.brown, 0.28);
  shape(ctx, cap, capC, { shade: 3 });
  ctx.save(); ctx.beginPath(); cap(ctx); ctx.clip();
  ln(ctx, c => { for (let x = 6; x < 100; x += 8) { c.moveTo(x, 20); c.lineTo(x + 26, 50); c.moveTo(x + 26, 20); c.lineTo(x, 50); } }, 0.45, 'rgba(255,255,255,0.25)');
  ctx.restore();
  hi(ctx, 36, 31, 5, 2, -0.3, 0.35);
}

function teddy(ctx) {
  const b = PAL.brown, l = light(b, 0.45);
  shadow(ctx, 50, 92, 30, 3.8);
  for (const sx of [-1, 1]) {
    shape(ctx, circ(50 + sx * 19, 20, 9), b, { shade: 0 });
    fillOnly(ctx, circ(50 + sx * 19, 20, 4.6), l);
  }
  shape(ctx, ell(50, 70, 20, 18), b, { shade: 4 });
  fillOnly(ctx, ell(50, 72, 11, 10), l);
  for (const sx of [-1, 1]) {
    shape(ctx, ell(50 + sx * 15, 85, 10, 7.5), b);
    fillOnly(ctx, ell(50 + sx * 16, 85, 5, 4.2), l);
    shape(ctx, ell(50 + sx * 20, 66, 7, 11, sx * -0.5), b, { shade: 2 });
  }
  shape(ctx, circ(50, 40, 22), b, { shade: 4 });
  hi(ctx, 40, 29, 6, 3.5);
  shape(ctx, ell(50, 48, 10, 7.5), l, { shade: 0, lw: 0.7 });
  face(ctx, 50, 38, 20, 'happy', { mouthDy: 13, eyeGap: 7.5 });
  fillOnly(ctx, ell(50, 45, 3.6, 2.6), C.ink);
  shape(ctx, many(rpoly([[50, 60], [40, 55], [40, 65]], 2), rpoly([[50, 60], [60, 55], [60, 65]], 2)), PAL.pink, { shade: 0, lw: 0.7 });
  shape(ctx, circ(50, 60, 2.6), dark(PAL.pink, 0.1), { shade: 0, lw: 0.6 });
}

// ---------------------------------------------------------------- shape objects
function ball(ctx) {
  shadow(ctx, 50, 89, 27, 4);
  const B = circ(50, 52, 33);
  fillOnly(ctx, B, C.white);
  ctx.save(); ctx.beginPath(); B(ctx); ctx.clip();
  shape(ctx, ell(22, 52, 17, 40), PAL.red, { shade: 0, lw: 0.8 });
  shape(ctx, ell(78, 52, 17, 40), PAL.blue, { shade: 0, lw: 0.8 });
  shape(ctx, ell(50, 52, 9, 40), PAL.yellow, { shade: 0, lw: 0.8 });
  fillOnly(ctx, circ(50, 22, 5), C.white);
  ctx.fillStyle = SHADE;
  ctx.beginPath(); B(ctx); ctx.translate(-3.5, -4.5); circ(50, 52, 33)(ctx); ctx.fill('evenodd');
  ctx.restore();
  ln(ctx, B);
  hi(ctx, 36, 36, 7, 4.5, -0.7, 0.6);
}

function clock(ctx) {
  shadow(ctx, 50, 91, 26, 3.4);
  for (const sx of [-1, 1]) shape(ctx, rpoly([[50 + sx * 20, 80], [50 + sx * 26, 90], [50 + sx * 16, 90]], 2), PAL.blue, { shade: 0 });
  shape(ctx, circ(50, 52, 36), PAL.blue, { shade: 4 });
  shape(ctx, circ(50, 52, 27), C.cream, { shade: 2, lw: 0.8 });
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * TAU;
    fillOnly(ctx, circ(50 + Math.sin(a) * 21, 52 - Math.cos(a) * 21, h % 3 ? 1.3 : 2.4), h % 3 ? PAL.outlineSoft : OUT);
  }
  ln(ctx, c => { c.moveTo(50, 52); c.lineTo(50, 36); }, 1.1);
  ln(ctx, c => { c.moveTo(50, 52); c.lineTo(61, 56); }, 1.1);
  shape(ctx, circ(50, 52, 3.2), PAL.red, { shade: 0, lw: 0.6 });
  hi(ctx, 30, 32, 6, 3, -0.7);
}

function cookie(ctx) {
  shadow(ctx, 50, 89, 30, 4);
  const rnd = seeded(51);
  const pts = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    const r = 34 + (rnd() - 0.5) * 3;
    pts.push([50 + Math.cos(a) * r, 52 + Math.sin(a) * r]);
  }
  shape(ctx, blob(pts), mix(PAL.wood, PAL.orange, 0.3), { shade: 5 });
  const chip = dark(PAL.brown, 0.45);
  for (const [x, y, r] of [[38, 38, 4.4], [60, 34, 3.8], [66, 54, 4.6], [44, 58, 4.2], [56, 72, 3.8], [32, 60, 3], [52, 46, 2.6], [70, 70, 2.6], [30, 46, 2.4]]) {
    fillOnly(ctx, rpoly([[x - r, y + r * 0.6], [x, y - r], [x + r, y + r * 0.6]], r * 0.45), chip);
  }
  hi(ctx, 32, 30, 6, 2.6, -0.7, 0.45);
}

function windowObj(ctx) {
  shadow(ctx, 50, 92, 36, 3);
  shape(ctx, rr(14, 14, 72, 72, 8), PAL.wood, { shade: 4 });
  for (const [x, y] of [[23, 23], [52, 23], [23, 52], [52, 52]]) {
    shape(ctx, rr(x, y, 25, 25, 4), PAL.window, { shade: 0, lw: 0.8 });
    ln(ctx, c => { c.moveTo(x + 6, y + 17); c.lineTo(x + 15, y + 7); c.moveTo(x + 10, y + 20); c.lineTo(x + 19, y + 11); }, 0.9, 'rgba(255,255,255,0.9)');
  }
  shape(ctx, rr(10, 82, 80, 8, 4), PAL.woodDark, { shade: 0 });
}

function gift(ctx) {
  shadow(ctx, 50, 91, 36, 3.6);
  shape(ctx, rr(20, 42, 60, 48, 6), PAL.red, { shade: 4 });
  shape(ctx, rr(44, 42, 12, 48, 0), PAL.yellow, { shade: 0, lw: 0.8 });
  shape(ctx, ell(38, 24, 12, 7, -0.45), PAL.yellow, { shade: 1.5 });
  shape(ctx, ell(62, 24, 12, 7, 0.45), PAL.yellow, { shade: 1.5 });
  shape(ctx, rr(15, 30, 70, 15, 5), PAL.red, { shade: 3 });
  shape(ctx, rr(43, 30, 14, 15, 0), PAL.yellow, { shade: 0, lw: 0.8 });
  shape(ctx, circ(50, 28, 5.5), PAL.yellow, { shade: 1 });
  hi(ctx, 28, 36, 6, 2, -0.1);
  for (const [x, y] of [[30, 58], [70, 74], [32, 80], [68, 56]]) fillOnly(ctx, circ(x, y, 2.4), 'rgba(255,255,255,0.6)');
}

function scallop(x, y, w, h, n, b) {
  return c => {
    const P = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    c.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      const [ax, ay] = P[s], [bx, by] = P[(s + 1) % 4];
      const len = Math.hypot(bx - ax, by - ay), nx = (by - ay) / len, ny = -(bx - ax) / len;
      for (let i = 0; i < n; i++) {
        const tm = (i + 0.5) / n, t1 = (i + 1) / n;
        c.quadraticCurveTo(ax + (bx - ax) * tm + nx * b * 2, ay + (by - ay) * tm + ny * b * 2, ax + (bx - ax) * t1, ay + (by - ay) * t1);
      }
    }
    c.closePath();
  };
}
function cracker(ctx) {
  shadow(ctx, 50, 90, 34, 3.4);
  const col = mix(PAL.yellow, PAL.wood, 0.55);
  shape(ctx, scallop(18, 18, 64, 64, 6, 1.6), col, { shade: 5 });
  ln(ctx, rr(25, 25, 50, 50, 4), 0.5, PAL.outlineSoft);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) fillOnly(ctx, circ(35 + i * 15, 35 + j * 15, 2.2), dark(col, 0.35));
  hi(ctx, 28, 26, 7, 2.4, -0.2, 0.5);
}

function pizza(ctx) {
  shadow(ctx, 50, 92, 14, 2.4);
  const cheese = rpoly([[17, 26], [83, 26], [50, 92]], 5);
  shape(ctx, cheese, mix(PAL.yellow, PAL.orange, 0.2), { shade: 4 });
  for (const [x, y, r] of [[38, 40, 6.5], [62, 42, 6.5], [50, 62, 6], [47, 80, 3.5]]) {
    shape(ctx, circ(x, y, r), PAL.red, { shade: 1.2, lw: 0.7 });
    hi(ctx, x - r * 0.3, y - r * 0.3, r * 0.3, r * 0.2);
  }
  for (const [x, y] of [[54, 34], [33, 32], [58, 54], [44, 52]]) fillOnly(ctx, ell(x, y, 2.6, 1.4, 0.6), PAL.green);
  shape(ctx, rr(12, 14, 76, 17, 8.5), mix(PAL.wood, PAL.orange, 0.35), { shade: 3 });
  hi(ctx, 26, 19, 8, 2, 0, 0.45);
}

function tent(ctx) {
  shadow(ctx, 50, 85, 44, 4);
  tube(ctx, c => { c.moveTo(50, 18); c.lineTo(50, 6); }, PAL.woodDark, 2.5);
  shape(ctx, rpoly([[51, 4], [64, 8], [51, 12]], 1.5), PAL.red, { shade: 0, lw: 0.7 });
  const body = rpoly([[50, 16], [90, 84], [10, 84]], 5);
  shape(ctx, body, PAL.blue, { shade: 4 });
  ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
  fillOnly(ctx, c => { c.moveTo(50, 16); c.lineTo(10, 84); c.lineTo(28, 84); c.closePath(); }, 'rgba(255,255,255,0.22)');
  ctx.restore();
  shape(ctx, rpoly([[50, 44], [66, 84], [34, 84]], 3), dark(PAL.blue, 0.55), { shade: 0 });
  shape(ctx, c => { c.moveTo(50, 44); c.quadraticCurveTo(60, 64, 70, 84); c.lineTo(60, 84); c.quadraticCurveTo(54, 62, 50, 44); c.closePath(); }, light(PAL.blue, 0.35), { shade: 0, lw: 0.8 });
}

function cheese(ctx) {
  shadow(ctx, 50, 86, 40, 3.8);
  const col = mix(PAL.yellow, '#ffffff', 0.1);
  const body = rpoly([[12, 82], [88, 82], [74, 18]], 6);
  shape(ctx, body, col, { shade: 5 });
  ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
  for (const [x, y, rx, ry] of [[62, 66, 7, 5.5], [72, 44, 4.5, 4], [40, 74, 4.5, 3.5], [76, 72, 3.2, 3], [62, 36, 2.6, 2.4], [8, 84, 8, 6]]) {
    fillOnly(ctx, ell(x, y, rx, ry), dark(col, 0.25));
    fillOnly(ctx, ell(x + 0.8, y + 1, rx * 0.8, ry * 0.7), dark(col, 0.12));
  }
  ctx.restore();
  hi(ctx, 66, 36, 2, 8, -0.2, 0.5);
}

function door(ctx) {
  shadow(ctx, 50, 92, 32, 2.6);
  shape(ctx, rr(26, 8, 48, 82, 6), PAL.wallTrim, { shade: 2 });
  shape(ctx, rr(31, 13, 38, 77, 4), PAL.door, { shade: 4 });
  ln(ctx, many(rr(36, 40, 28, 18, 3), rr(36, 64, 28, 18, 3)), 0.6, dark(PAL.door, 0.3));
  shape(ctx, circ(50, 26, 7), PAL.window, { shade: 0, lw: 0.8 });
  ln(ctx, c => { c.moveTo(50, 19); c.lineTo(50, 33); c.moveTo(43, 26); c.lineTo(57, 26); }, 0.6);
  shape(ctx, circ(62, 58, 3.2), PAL.yellow, { shade: 0, lw: 0.7 });
  shape(ctx, rr(20, 88, 60, 6, 3), PAL.plazaLine, { shade: 0 });
}

function book(ctx) {
  shadow(ctx, 52, 90, 30, 3.2);
  shape(ctx, rr(28, 18, 50, 68, 5), C.cream, { shade: 0 });
  ln(ctx, c => { for (const y of [32, 46, 60, 74]) { c.moveTo(75, y); c.lineTo(78, y); } }, 0.4, PAL.outlineSoft);
  shape(ctx, rr(22, 13, 50, 69, 5), PAL.blue, { shade: 4 });
  shape(ctx, rr(22, 13, 10, 69, 4), dark(PAL.blue, 0.15), { shade: 0 });
  shape(ctx, rr(38, 26, 26, 13, 3), C.cream, { shade: 0, lw: 0.7 });
  shape(ctx, rpoly(starPts(51, 56, 9, 4, 5), 1.2), PAL.yellow, { shade: 0, lw: 0.7 });
  tube(ctx, c => { c.moveTo(62, 82); c.lineTo(62, 92); }, PAL.red, 3);
}

function bus(ctx) {
  shadow(ctx, 50, 86, 44, 4);
  shape(ctx, rr(6, 26, 88, 50, 10), PAL.yellow, { shade: 4 });
  shape(ctx, rr(6, 58, 88, 5, 2), PAL.orange, { shade: 0, lw: 0.7 });
  for (const x of [13, 30, 47]) {
    shape(ctx, rr(x, 34, 14, 16, 3), PAL.window, { shade: 0, lw: 0.8 });
    ln(ctx, c => { c.moveTo(x + 4, 46); c.lineTo(x + 9, 37); }, 0.9, 'rgba(255,255,255,0.9)');
  }
  shape(ctx, rr(65, 34, 14, 34, 3), PAL.window, { shade: 0, lw: 0.8 });
  ln(ctx, c => { c.moveTo(72, 34); c.lineTo(72, 68); }, 0.6);
  shape(ctx, rr(83, 34, 8, 16, 3), PAL.window, { shade: 0, lw: 0.8 });
  shape(ctx, ell(90, 66, 2.6, 3.4), C.white, { shade: 0, lw: 0.6 });
  shape(ctx, rr(4, 70, 92, 6, 3), C.metal, { shade: 0, lw: 0.8 });
  shape(ctx, rr(44, 20, 12, 7, 3), PAL.red, { shade: 0, lw: 0.7 });
  hi(ctx, 22, 30, 12, 1.8, 0, 0.5);
  for (const x of [25, 75]) {
    shape(ctx, circ(x, 76, 10.5), C.wheel, { shade: 0 });
    shape(ctx, circ(x, 76, 4.5), C.metal, { shade: 0, lw: 0.7 });
  }
}

// ---------------------------------------------------------------- counting objects
function apple(ctx) {
  shadow(ctx, 50, 91, 28, 3.8);
  tube(ctx, c => { c.moveTo(50, 34); c.quadraticCurveTo(49, 22, 45, 16); }, C.stem, 4);
  shape(ctx, ell(61, 20, 11, 6, -0.35), PAL.green, { shade: 1.5 });
  ln(ctx, c => { c.moveTo(52, 23); c.lineTo(69, 17); }, 0.5, PAL.outlineSoft);
  const body = c => { c.moveTo(50, 33); c.bezierCurveTo(40, 24, 16, 28, 16, 54); c.bezierCurveTo(16, 78, 36, 92, 50, 87); c.bezierCurveTo(64, 92, 84, 78, 84, 54); c.bezierCurveTo(84, 28, 60, 24, 50, 33); c.closePath(); };
  shape(ctx, body, PAL.red, { shade: 6 });
  hi(ctx, 30, 48, 4.5, 9, 0.35);
  hi(ctx, 34, 64, 2, 2.4);
}

function duck(ctx) {
  const y = PAL.yellow;
  shadow(ctx, 52, 91, 28, 3.6);
  shape(ctx, ell(45, 89, 7.5, 3.2), PAL.orange, { shade: 0, lw: 0.8 });
  shape(ctx, ell(60, 89, 7.5, 3.2), PAL.orange, { shade: 0, lw: 0.8 });
  shape(ctx, rpoly([[16, 54], [34, 60], [26, 72]], 4), y, { shade: 0 });
  shape(ctx, ell(50, 69, 30, 19), y, { shade: 4 });
  shape(ctx, ell(46, 67, 14, 9, -0.25), dark(y, 0.1), { shade: 0 });
  ln(ctx, c => { c.moveTo(38, 66); c.quadraticCurveTo(46, 72, 56, 68); }, 0.5, PAL.outlineSoft);
  shape(ctx, circ(64, 38, 18), y, { shade: 3 });
  shape(ctx, c => { c.moveTo(78, 38); c.quadraticCurveTo(94, 38, 93, 45); c.quadraticCurveTo(88, 50, 78, 47); c.closePath(); }, PAL.orange, { shade: 0 });
  hi(ctx, 56, 28, 5, 3);
  eyeDot(ctx, 70, 34, 2.8);
  fillOnly(ctx, ell(72, 43, 3, 2), PAL.cheek);
  tube(ctx, c => { c.moveTo(60, 21); c.quadraticCurveTo(58, 14, 64, 13); }, y, 3);
}

function star(ctx) {
  shadow(ctx, 50, 91, 26, 3.4);
  shape(ctx, rpoly(starPts(50, 52, 42, 19, 5), 5), PAL.yellow, { shade: 5 });
  hi(ctx, 38, 40, 4, 2.4, -0.6);
  face(ctx, 50, 54, 14, 'happy', { eyeGap: 6.5 });
}

function fishAt(ctx, col) {
  const f = PAL[col];
  shape(ctx, rpoly([[66, 52], [91, 33], [89, 72]], 5), dark(f, 0.08), { shade: 0 });
  shape(ctx, ell(48, 30, 13, 6, -0.25), dark(f, 0.08), { shade: 0 });
  const body = ell(44, 54, 32, 23);
  shape(ctx, body, f, { shade: 5 });
  ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
  for (const x of [52, 66]) {
    const band = c => { c.moveTo(x - 3, 20); c.quadraticCurveTo(x + 4, 54, x - 3, 90); c.lineTo(x + 3, 90); c.quadraticCurveTo(x + 10, 54, x + 3, 20); c.closePath(); };
    fillOnly(ctx, band, '#ffffff');
    ln(ctx, band, 0.6);
  }
  ctx.restore();
  ln(ctx, body);
  shape(ctx, ell(44, 64, 6, 3.4, 0.5), dark(f, 0.08), { shade: 0, lw: 0.7 });
  fillOnly(ctx, circ(29, 48, 6.4), '#ffffff');
  ln(ctx, circ(29, 48, 6.4), 0.6);
  eyeDot(ctx, 28, 48.5, 3.8);
  ln(ctx, c => { c.moveTo(14, 58); c.quadraticCurveTo(18, 62, 22, 59); }, 0.7);
  fillOnly(ctx, ell(29, 58, 3.2, 2), PAL.cheek);
  hi(ctx, 36, 38, 6, 2.5, -0.3);
  bubbleDot(ctx, 12, 30, 3.5);
  bubbleDot(ctx, 18, 18, 2.6);
}
const fish = ctx => { shadow(ctx, 50, 90, 26, 3); fishAt(ctx, 'orange'); };

// ---------------------------------------------------------------- numerals
const DIG = {
  0: (c, x, y, w, h) => { c.moveTo(x + w, y + h / 2); c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, TAU); c.closePath(); },
  1: (c, x, y, w, h) => { c.moveTo(x + w * 0.16, y + h * 0.2); c.lineTo(x + w * 0.58, y); c.lineTo(x + w * 0.58, y + h); },
  2: (c, x, y, w, h) => { c.moveTo(x + w * 0.04, y + h * 0.22); c.bezierCurveTo(x + w * 0.12, y - h * 0.06, x + w * 1.02, y - h * 0.06, x + w * 0.92, y + h * 0.3); c.bezierCurveTo(x + w * 0.84, y + h * 0.52, x + w * 0.3, y + h * 0.72, x, y + h); c.lineTo(x + w, y + h); },
  3: (c, x, y, w, h) => {
    c.moveTo(x + w * 0.06, y + h * 0.12); c.bezierCurveTo(x + w * 0.4, y - h * 0.06, x + w * 0.96, y + h * 0.01, x + w * 0.88, y + h * 0.25); c.bezierCurveTo(x + w * 0.82, y + h * 0.42, x + w * 0.56, y + h * 0.46, x + w * 0.4, y + h * 0.46);
    c.bezierCurveTo(x + w * 0.72, y + h * 0.46, x + w * 1.02, y + h * 0.56, x + w * 0.98, y + h * 0.76); c.bezierCurveTo(x + w * 0.94, y + h * 1.03, x + w * 0.3, y + h * 1.06, x, y + h * 0.87);
  },
  4: (c, x, y, w, h) => { c.moveTo(x + w * 0.72, y + h); c.lineTo(x + w * 0.72, y); c.lineTo(x, y + h * 0.68); c.lineTo(x + w, y + h * 0.68); },
  5: (c, x, y, w, h) => { c.moveTo(x + w * 0.92, y); c.lineTo(x + w * 0.14, y); c.lineTo(x + w * 0.06, y + h * 0.44); c.bezierCurveTo(x + w * 0.5, y + h * 0.3, x + w * 1.04, y + h * 0.42, x + w * 0.98, y + h * 0.7); c.bezierCurveTo(x + w * 0.92, y + h * 1.04, x + w * 0.24, y + h * 1.06, x, y + h * 0.86); },
  6: (c, x, y, w, h) => { c.moveTo(x + w * 0.84, y + h * 0.03); c.bezierCurveTo(x + w * 0.3, y + h * 0.02, x, y + h * 0.36, x + w * 0.02, y + h * 0.69); c.ellipse(x + w / 2, y + h * 0.69, w * 0.48, h * 0.31, 0, PI, PI + TAU); },
  7: (c, x, y, w, h) => { c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w * 0.34, y + h); },
  8: (c, x, y, w, h) => { c.moveTo(x + w * 0.88, y + h * 0.23); c.ellipse(x + w / 2, y + h * 0.23, w * 0.38, h * 0.23, 0, 0, TAU); c.closePath(); c.moveTo(x + w * 0.96, y + h * 0.72); c.ellipse(x + w / 2, y + h * 0.72, w * 0.46, h * 0.28, 0, 0, TAU); c.closePath(); },
  9: (c, x, y, w, h) => { c.moveTo(x + w * 0.98, y + h * 0.31); c.ellipse(x + w / 2, y + h * 0.31, w * 0.48, h * 0.31, 0, 0, TAU); c.bezierCurveTo(x + w, y + h * 0.62, x + w * 0.72, y + h * 0.98, x + w * 0.16, y + h * 0.97); },
};
const NUM_COLORS = ['purple', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'brown', 'red', 'blue'];
function numeral(ctx, n) {
  const col = PAL[NUM_COLORS[n]];
  const digits = String(n).split('');
  const H = 52, W = digits.length > 1 ? 26 : 32, gap = 14, top = 8;
  const total = digits.length * W + (digits.length - 1) * gap;
  let x = 50 - total / 2;
  shadow(ctx, 50, top + H + 9, total / 2 + 8, 2.6);
  const sw = 11;
  for (const d of digits) {
    const p = c => DIG[d](c, x, top, W, H);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); p(ctx);
    ctx.strokeStyle = OUT; ctx.lineWidth = sw + LW * 2; ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = sw; ctx.stroke();
    ctx.save();
    ctx.translate(-1.6, -1.8);
    ctx.beginPath(); p(ctx);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = sw * 0.28; ctx.stroke();
    ctx.restore();
    x += W + gap;
  }
  // matching dots (ten-frame rows of five)
  const rows = n > 5 ? [5, n - 5] : n > 0 ? [n] : [];
  const ys = rows.length === 2 ? [80, 91] : [86];
  rows.forEach((cnt, ri) => {
    for (let i = 0; i < 5 && i < cnt; i++) {
      const dx = 50 + (i - 2) * 12;
      shape(ctx, circ(dx, ys[ri], 4.6), col, { shade: 1.4, lw: 0.8 });
    }
  });
}

// ---------------------------------------------------------------- animals
function cow(ctx) {
  const w = C.white, spot = mix(PAL.brown, OUT, 0.45), snout = PAL.blossom;
  shadow(ctx, 50, 92, 28, 3.6);
  for (const sx of [-1, 1]) shape(ctx, ell(50 + sx * 10, 87, 8, 5.5), '#8a7586', { shade: 0 });
  const body = ell(50, 72, 22, 17);
  shape(ctx, body, w, { shade: 4 });
  ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
  fillOnly(ctx, blob([[26, 64], [36, 60], [38, 72], [30, 80], [24, 76]]), spot);
  fillOnly(ctx, blob([[64, 76], [74, 70], [78, 80], [66, 86]]), spot);
  ctx.restore();
  for (const sx of [-1, 1]) {
    shape(ctx, rpoly([[50 + sx * 12, 22], [50 + sx * 19, 10], [50 + sx * 20, 22]], 2.5), C.cream, { shade: 0 });
    shape(ctx, ell(50 + sx * 26, 34, 10, 5.5, sx * 0.35), w, { shade: 0 });
    fillOnly(ctx, ell(50 + sx * 27, 34, 5.5, 2.5, sx * 0.35), snout);
  }
  const headP = ell(50, 39, 21, 20);
  shape(ctx, headP, w, { shade: 3 });
  ctx.save(); ctx.beginPath(); headP(ctx); ctx.clip();
  fillOnly(ctx, blob([[58, 18], [72, 22], [70, 36], [60, 32]]), spot);
  ctx.restore();
  shape(ctx, ell(50, 52, 15, 10), snout, { shade: 1.5 });
  fillOnly(ctx, ell(44, 52, 2.2, 3), dark(snout, 0.4));
  fillOnly(ctx, ell(56, 52, 2.2, 3), dark(snout, 0.4));
  face(ctx, 50, 36, 17, 'happy', { mouth: false, eyeGap: 7.5 });
  shape(ctx, circ(50, 64, 4.5), PAL.yellow, { shade: 0, lw: 0.8 });
  fillOnly(ctx, circ(50, 65.5, 1.2), OUT);
}

function dog(ctx) {
  const f = KIND.puppy.fur, ear = KIND.puppy.ear;
  shadow(ctx, 50, 92, 28, 3.6);
  tube(ctx, c => { c.moveTo(66, 74); c.quadraticCurveTo(80, 70, 80, 56); }, f, 6);
  shape(ctx, ell(50, 72, 20, 17), f, { shade: 4 });
  fillOnly(ctx, ell(50, 75, 10, 10), PAL.cream);
  for (const sx of [-1, 1]) {
    shape(ctx, ell(50 + sx * 11, 87, 8, 5.5), f, { shade: 1.5 });
    ln(ctx, c => { c.moveTo(50 + sx * 11 - 2, 86); c.lineTo(50 + sx * 11 - 2, 90); c.moveTo(50 + sx * 11 + 2, 86); c.lineTo(50 + sx * 11 + 2, 90); }, 0.4);
  }
  shape(ctx, rr(36, 54, 28, 6, 3), PAL.red, { shade: 0, lw: 0.8 });
  shape(ctx, circ(50, 61, 3.4), PAL.yellow, { shade: 0, lw: 0.6 });
  shape(ctx, circ(50, 38, 22), f, { shade: 4 });
  hi(ctx, 40, 27, 5, 3);
  shape(ctx, ell(50, 47, 11, 8), PAL.cream, { shade: 0, lw: 0.7 });
  fillOnly(ctx, ell(50, 43, 4.2, 3), C.ink);
  face(ctx, 50, 36, 19, 'joy', { mouthDy: 12.5, eyeGap: 8 });
  for (const sx of [-1, 1]) shape(ctx, ell(50 + sx * 21, 40, 7, 14, sx * -0.3), ear, { shade: 2 });
}

function cat(ctx) {
  const f = KIND.kitten.fur, stripe = dark(PAL.orange, 0.12);
  shadow(ctx, 50, 92, 28, 3.6);
  tube(ctx, c => { c.moveTo(64, 82); c.bezierCurveTo(86, 84, 88, 60, 78, 54); }, f, 6);
  shape(ctx, ell(50, 72, 20, 17), f, { shade: 4 });
  fillOnly(ctx, ell(50, 75, 10, 10), PAL.cream);
  for (const sx of [-1, 1]) shape(ctx, ell(50 + sx * 10, 87, 8, 5.5), f, { shade: 1.5 });
  for (const sx of [-1, 1]) {
    shape(ctx, rpoly([[50 + sx * 21, 32], [50 + sx * 20, 8], [50 + sx * 4, 20]], 3), f, { shade: 0 });
    fillOnly(ctx, rpoly([[50 + sx * 18, 28], [50 + sx * 18, 13], [50 + sx * 9, 21]], 2), PAL.blossom);
  }
  shape(ctx, ell(50, 40, 23, 20), f, { shade: 4 });
  ln(ctx, c => { c.moveTo(44, 21); c.lineTo(45, 27); c.moveTo(50, 20); c.lineTo(50, 27); c.moveTo(56, 21); c.lineTo(55, 27); }, 0.9, stripe);
  hi(ctx, 38, 30, 5, 3);
  face(ctx, 50, 39, 19, 'happy', { eyeGap: 8.5, mouthDy: 9.5 });
  fillOnly(ctx, rpoly([[47.5, 44], [52.5, 44], [50, 46.6]], 1), C.tongue);
  ln(ctx, c => { for (const sx of [-1, 1]) { c.moveTo(50 + sx * 14, 45); c.lineTo(50 + sx * 25, 43); c.moveTo(50 + sx * 14, 48); c.lineTo(50 + sx * 25, 50); } }, 0.45);
}

function sheep(ctx) {
  const faceC = mix(OUT, '#ffffff', 0.45), legC = mix(OUT, '#ffffff', 0.2);
  shadow(ctx, 50, 92, 30, 3.6);
  for (const x of [36, 46, 56, 66]) tube(ctx, c => { c.moveTo(x, 76); c.lineTo(x, 88); }, legC, 5);
  const wool = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; wool.push([52 + Math.cos(a) * 25, 64 + Math.sin(a) * 15, 9]); }
  wool.push([52, 64, 22]);
  cloud(ctx, wool, C.white, 3);
  for (const sx of [-1, 1]) shape(ctx, ell(34 + sx * 15, 42, 8, 4, sx * 0.4), faceC, { shade: 0 });
  shape(ctx, ell(34, 44, 13, 15), faceC, { shade: 3 });
  cloud(ctx, [[28, 30, 6], [35, 27, 6.5], [42, 30, 6]], C.white, 0);
  face(ctx, 34, 44, 13, 'happy', { eyeGap: 7.5, cheeks: true });
  hi(ctx, 40, 54, 10, 4, -0.2, 0.6);
}

function pig(ctx) {
  const p = light(PAL.pink, 0.25), d = dark(PAL.pink, 0.08);
  shadow(ctx, 50, 92, 28, 3.6);
  tube(ctx, c => { c.moveTo(68, 74); c.bezierCurveTo(78, 74, 80, 64, 74, 64); c.bezierCurveTo(70, 64, 72, 70, 76, 69); }, p, 3);
  shape(ctx, ell(50, 72, 21, 17), p, { shade: 4 });
  for (const sx of [-1, 1]) shape(ctx, ell(50 + sx * 10, 87, 7.5, 5.5), p, { shade: 1.5 });
  for (const sx of [-1, 1]) shape(ctx, rpoly([[50 + sx * 20, 28], [50 + sx * 22, 12], [50 + sx * 8, 20]], 3), d, { shade: 0 });
  shape(ctx, ell(50, 40, 24, 21), p, { shade: 4 });
  hi(ctx, 38, 29, 5, 3);
  shape(ctx, ell(50, 47, 10, 7.5), PAL.pink, { shade: 1.5, lw: 0.8 });
  fillOnly(ctx, ell(46.5, 47, 1.8, 2.6), dark(PAL.pink, 0.4));
  fillOnly(ctx, ell(53.5, 47, 1.8, 2.6), dark(PAL.pink, 0.4));
  face(ctx, 50, 38, 19, 'happy', { eyeGap: 9, mouthDy: 14 });
}

function frog(ctx) {
  const g = PAL.green, belly = light(g, 0.5);
  shadow(ctx, 50, 92, 34, 3.8);
  for (const sx of [-1, 1]) shape(ctx, ell(50 + sx * 25, 84, 13, 7, sx * 0.15), g, { shade: 1.5 });
  shape(ctx, ell(50, 70, 25, 18), g, { shade: 4 });
  fillOnly(ctx, ell(50, 74, 14, 11), belly);
  for (const sx of [-1, 1]) shape(ctx, ell(50 + sx * 12, 87, 7, 4), g, { shade: 0 });
  for (const sx of [-1, 1]) shape(ctx, circ(50 + sx * 15, 30, 11), g, { shade: 2 });
  shape(ctx, ell(50, 48, 29, 19), g, { shade: 4 });
  for (const sx of [-1, 1]) {
    fillOnly(ctx, circ(50 + sx * 15, 30, 7.5), '#ffffff');
    eyeDot(ctx, 50 + sx * 15 + 0.6, 31, 4.2);
  }
  hi(ctx, 33, 40, 6, 2.6, -0.3);
  fillOnly(ctx, ell(29, 52, 4.5, 2.6), PAL.cheek);
  fillOnly(ctx, ell(71, 52, 4.5, 2.6), PAL.cheek);
  ln(ctx, c => { c.moveTo(34, 50); c.quadraticCurveTo(50, 62, 66, 50); }, 0.8);
  fillOnly(ctx, ell(46, 42, 1.3, 0.9), dark(g, 0.4));
  fillOnly(ctx, ell(54, 42, 1.3, 0.9), dark(g, 0.4));
}

function bird(ctx) {
  const b = PAL.blue, belly = light(PAL.yellow, 0.35);
  tube(ctx, c => { c.moveTo(6, 84); c.quadraticCurveTo(50, 78, 94, 84); }, C.stem, 6);
  shape(ctx, ell(84, 76, 8, 4.5, -0.4), PAL.leaf, { shade: 0 });
  shape(ctx, ell(14, 76, 8, 4.5, 0.5), PAL.leaf, { shade: 0 });
  shape(ctx, rpoly([[30, 56], [10, 66], [16, 74], [34, 66]], 3), dark(b, 0.12), { shade: 0 });
  ln(ctx, c => { c.moveTo(44, 74); c.lineTo(42, 82); c.moveTo(56, 74); c.lineTo(58, 82); }, 1.1, PAL.orange);
  const body = circ(50, 52, 26);
  shape(ctx, body, b, { shade: 4 });
  ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
  fillOnly(ctx, ell(58, 70, 20, 16), belly);
  ctx.restore();
  ln(ctx, body);
  shape(ctx, ell(38, 58, 14, 9, 0.5), dark(b, 0.1), { shade: 0 });
  tube(ctx, c => { c.moveTo(48, 27); c.quadraticCurveTo(46, 18, 54, 18); }, b, 3);
  shape(ctx, rpoly([[74, 44], [88, 49], [74, 54]], 2), PAL.orange, { shade: 0 });
  hi(ctx, 40, 36, 6, 3);
  eyeDot(ctx, 64, 44, 3);
  fillOnly(ctx, ell(66, 53, 3.4, 2.2), PAL.cheek);
}

function horse(ctx) {
  const h = mix(PAL.brown, PAL.wood, 0.45), mane = dark(PAL.brown, 0.3), hoof = dark(PAL.brown, 0.45);
  shadow(ctx, 52, 92, 34, 3.6);
  tube(ctx, c => { c.moveTo(78, 52); c.quadraticCurveTo(90, 58, 86, 76); }, mane, 8);
  for (const x of [36, 46, 64, 74]) {
    shape(ctx, rr(x - 4.5, 62, 9, 26, 4), x === 46 || x === 74 ? dark(h, 0.06) : h, { shade: 0 });
    shape(ctx, rr(x - 4.5, 84, 9, 6, 2.5), hoof, { shade: 0, lw: 0.8 });
  }
  shape(ctx, rr(30, 44, 52, 28, 14), h, { shade: 4 });
  shape(ctx, rpoly([[30, 60], [22, 28], [38, 22], [46, 52]], 7), h, { shade: 0 });
  shape(ctx, rpoly([[37, 16], [46, 22], [50, 44], [44, 48], [40, 28]], 4), mane, { shade: 0 });
  shape(ctx, rpoly([[30, 14], [33, 4], [37, 16]], 2), h, { shade: 0 });
  const headP = ell(25, 28, 11, 17, 0.75);
  shape(ctx, headP, h, { shade: 3 });
  shape(ctx, ell(15, 37, 8.5, 7.5, 0.4), light(h, 0.35), { shade: 0, lw: 0.8 });
  fillOnly(ctx, ell(13, 37, 1.4, 2), dark(h, 0.4));
  shape(ctx, rpoly([[32, 13], [42, 15], [36, 22], [28, 20]], 3), mane, { shade: 0 });
  eyeDot(ctx, 26, 26, 2.8);
  fillOnly(ctx, ell(24, 33, 3, 1.8), PAL.cheek);
  hi(ctx, 44, 49, 9, 3, -0.1, 0.45);
}

function owl(ctx) {
  const b = PAL.brown, bl = light(b, 0.55);
  tube(ctx, c => { c.moveTo(8, 88); c.lineTo(92, 88); }, C.stem, 6);
  shape(ctx, ell(80, 82, 8, 4.5, -0.4), PAL.leaf, { shade: 0 });
  for (const sx of [-1, 1]) shape(ctx, rpoly([[50 + sx * 26, 30], [50 + sx * 24, 12], [50 + sx * 10, 24]], 3), b, { shade: 0 });
  shape(ctx, ell(50, 54, 28, 32), b, { shade: 5 });
  fillOnly(ctx, ell(50, 66, 16, 17), bl);
  ln(ctx, c => { for (const [x, y] of [[44, 62], [56, 62], [50, 70], [44, 78], [56, 78]]) { c.moveTo(x - 3, y); c.lineTo(x, y + 3); c.lineTo(x + 3, y); } }, 0.6, dark(b, 0.2));
  for (const sx of [-1, 1]) shape(ctx, ell(50 + sx * 25, 60, 7, 16, sx * -0.2), dark(b, 0.12), { shade: 0 });
  for (const sx of [-1, 1]) {
    shape(ctx, circ(50 + sx * 11, 40, 11), bl, { shade: 0, lw: 0.8 });
    fillOnly(ctx, circ(50 + sx * 11, 40, 7), '#ffffff');
    eyeDot(ctx, 50 + sx * 11 + 0.6, 40.5, 4.4);
  }
  shape(ctx, rpoly([[46, 48], [54, 48], [50, 56]], 1.5), PAL.orange, { shade: 0 });
  for (const sx of [-1, 1]) shape(ctx, ell(50 + sx * 9, 87, 5, 3), PAL.orange, { shade: 0, lw: 0.7 });
  hi(ctx, 34, 28, 4, 2.4);
}

function bee(ctx) {
  const y = PAL.yellow, band = '#5b4760';
  shadow(ctx, 52, 92, 26, 3);
  shape(ctx, ell(50, 26, 10, 15, -0.4), 'rgba(220,240,255,0.9)', { shade: 0 });
  shape(ctx, ell(67, 28, 9, 13, 0.4), 'rgba(220,240,255,0.9)', { shade: 0 });
  shape(ctx, rpoly([[78, 58], [92, 61], [78, 66]], 1.5), band, { shade: 0 });
  const body = ell(56, 60, 26, 21);
  shape(ctx, body, y, { shade: 4 });
  ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
  for (const x of [56, 72]) fillOnly(ctx, c => { c.moveTo(x - 4, 30); c.quadraticCurveTo(x + 3, 60, x - 4, 90); c.lineTo(x + 4, 90); c.quadraticCurveTo(x + 11, 60, x + 4, 30); c.closePath(); }, band);
  ctx.restore();
  ln(ctx, body);
  ln(ctx, c => { c.moveTo(26, 36); c.quadraticCurveTo(22, 24, 16, 22); c.moveTo(34, 35); c.quadraticCurveTo(36, 24, 32, 18); }, 0.9);
  shape(ctx, many(circ(16, 22, 2.8), circ(32, 18, 2.8)), band, { shade: 0, lw: 0.6 });
  shape(ctx, circ(31, 54, 18), y, { shade: 3 });
  hi(ctx, 24, 44, 4, 2.4);
  face(ctx, 30, 54, 15, 'happy', { eyeGap: 6.5 });
}

// ---------------------------------------------------------------- habitats
function ground(ctx, y = 82, rx = 47, ry = 12) {
  shape(ctx, ell(50, y, rx, ry), PAL.grass, { shade: 0 });
  ln(ctx, c => { for (const [x, yy] of [[20, y - 2], [72, y + 3], [44, y + 6]]) { c.moveTo(x, yy); c.lineTo(x + 1.5, yy - 4); c.moveTo(x + 3, yy); c.lineTo(x + 4.5, yy - 3.5); } }, 0.6, PAL.leafDark);
}

function farm(ctx) {
  ground(ctx, 82, 47, 13);
  const wood = PAL.wood;
  const fence = x0 => {
    for (const x of [x0, x0 + 9, x0 + 18]) shape(ctx, rpoly([[x - 2.6, 90], [x - 2.6, 68], [x, 65], [x + 2.6, 68], [x + 2.6, 90]], 1.5), wood, { shade: 0, lw: 0.8 });
    shape(ctx, rr(x0 - 5, 72, 28, 4.5, 2), wood, { shade: 0, lw: 0.8 });
    shape(ctx, rr(x0 - 5, 81, 28, 4.5, 2), wood, { shade: 0, lw: 0.8 });
  };
  const walls = rpoly([[22, 84], [22, 44], [50, 24], [78, 44], [78, 84]], 2);
  shape(ctx, walls, PAL.red, { shade: 4 });
  shape(ctx, rpoly([[13, 48], [50, 16], [87, 48], [82, 53], [50, 26], [18, 53]], 2.5), C.cream, { shade: 1.5 });
  shape(ctx, rr(43, 34, 14, 12, 2), C.cream, { shade: 0, lw: 0.8 });
  ln(ctx, c => { c.moveTo(45, 36); c.lineTo(55, 44); c.moveTo(55, 36); c.lineTo(45, 44); }, 0.6);
  shape(ctx, rr(35, 56, 30, 28, 2), C.cream, { shade: 0 });
  ln(ctx, c => { c.moveTo(50, 56); c.lineTo(50, 84); c.moveTo(37, 58); c.lineTo(48, 82); c.moveTo(48, 58); c.lineTo(37, 82); c.moveTo(52, 58); c.lineTo(63, 82); c.moveTo(63, 58); c.lineTo(52, 82); }, 0.7);
  hi(ctx, 28, 52, 2, 6, 0, 0.35);
  fence(8);
  fence(74);
}

function pond(ctx) {
  shape(ctx, ell(50, 70, 48, 22), PAL.grass, { shade: 0 });
  shape(ctx, ell(50, 72, 38, 15), PAL.water, { shade: 3, shadeColor: 'rgba(60,120,170,0.18)' });
  ln(ctx, many(c => { c.moveTo(30, 72); c.quadraticCurveTo(36, 69, 42, 72); }, c => { c.moveTo(50, 80); c.quadraticCurveTo(56, 77, 62, 80); }), 0.7, '#ffffff');
  const pad = c => { c.moveTo(62, 70); c.arc(62, 70, 10, 0.25, TAU - 0.25); c.closePath(); };
  ctx.save(); ctx.translate(2, 2); ctx.scale(1, 0.55); ctx.translate(0, 56);
  shape(ctx, pad, PAL.green, { shade: 0 });
  ctx.restore();
  flowerAt(ctx, 'pink', 62, 66, 0.32);
  const reed = (x, h, lean) => {
    tube(ctx, c => { c.moveTo(x, 76); c.quadraticCurveTo(x + lean * 0.5, 76 - h * 0.6, x + lean, 76 - h); }, PAL.leafDark, 2.5);
  };
  const tail = (x, y) => shape(ctx, rr(x - 3, y, 6, 14, 3), PAL.brown, { shade: 0, lw: 0.8 });
  for (const [x, h, lean, cat] of [[12, 46, -2, true], [18, 56, 1, true], [24, 36, 4, false], [82, 42, 2, true], [88, 34, -2, false], [76, 30, -4, false]]) {
    reed(x, h, lean);
    if (cat) tail(x + lean, 76 - h);
  }
  for (const [x, y, rot] of [[8, 70, -0.6], [92, 70, 0.6], [28, 64, 0.3]]) shape(ctx, ell(x, y, 3, 10, rot), PAL.leaf, { shade: 0 });
}

function treeAt(ctx) {
  tube(ctx, c => { c.moveTo(50, 70); c.quadraticCurveTo(38, 56, 34, 46); c.moveTo(50, 70); c.quadraticCurveTo(62, 56, 66, 48); }, PAL.trunk, 6);
  shape(ctx, c => { c.moveTo(42, 90); c.quadraticCurveTo(46, 74, 44, 54); c.lineTo(56, 54); c.quadraticCurveTo(54, 74, 58, 90); c.closePath(); }, PAL.trunk, { shade: 2 });
  cloud(ctx, [[30, 42, 17], [50, 30, 22], [70, 42, 17], [40, 52, 14], [60, 52, 14], [50, 44, 16]], PAL.leaf, 4);
  hi(ctx, 38, 22, 7, 3.5, -0.5, 0.45);
  for (const [x, y] of [[24, 38], [62, 22], [76, 44], [46, 40]]) fillOnly(ctx, ell(x, y, 3.5, 2, -0.4), PAL.leafDark);
}
function tree(ctx) {
  shadow(ctx, 50, 90, 28, 4);
  treeAt(ctx);
}
function habitatTree(ctx) {
  ground(ctx, 88, 40, 8);
  treeAt(ctx);
  // nest with eggs in the fork
  shape(ctx, ell(44, 50, 4, 5.5), light(PAL.blue, 0.4), { shade: 0, lw: 0.8 });
  shape(ctx, ell(52, 49, 4, 5.5), light(PAL.blue, 0.4), { shade: 0, lw: 0.8 });
  shape(ctx, ell(60, 50, 4, 5.5), light(PAL.blue, 0.4), { shade: 0, lw: 0.8 });
  const nest = c => { c.moveTo(36, 52); c.quadraticCurveTo(52, 50, 68, 52); c.quadraticCurveTo(66, 64, 52, 64); c.quadraticCurveTo(38, 64, 36, 52); c.closePath(); };
  shape(ctx, nest, mix(PAL.brown, PAL.wood, 0.3), { shade: 2 });
  ln(ctx, c => { c.moveTo(40, 56); c.quadraticCurveTo(52, 60, 64, 56); c.moveTo(42, 60); c.lineTo(48, 57); c.moveTo(56, 58); c.lineTo(62, 60); }, 0.5, dark(PAL.brown, 0.2));
}

function hive(ctx) {
  ground(ctx, 86, 40, 9);
  shape(ctx, rr(22, 80, 56, 7, 3), PAL.woodDark, { shade: 0 });
  const band = mix(PAL.yellow, PAL.orange, 0.4);
  const layers = [[26, 22], [42, 32], [52, 42], [58, 52], [58, 62], [52, 71]];
  for (let i = 0; i < layers.length; i++) {
    const [w, y] = layers[i];
    shape(ctx, rr(50 - w / 2, y, w, 12, 6), i % 2 ? band : light(band, 0.15), { shade: 2 });
  }
  shape(ctx, c => { c.moveTo(42, 82); c.quadraticCurveTo(42, 72, 50, 72); c.quadraticCurveTo(58, 72, 58, 82); c.closePath(); }, '#5b4760', { shade: 0 });
  hi(ctx, 34, 46, 2.5, 9, 0.15, 0.45);
  shape(ctx, c => { c.moveTo(62, 64); c.quadraticCurveTo(66, 70, 64, 74); c.quadraticCurveTo(61, 72, 62, 64); c.closePath(); }, PAL.orange, { shade: 0, lw: 0.6 });
  const tinyBee = (x, y) => {
    shape(ctx, ell(x - 1, y - 4, 3, 4, -0.3), 'rgba(220,240,255,0.95)', { shade: 0, lw: 0.6 });
    shape(ctx, ell(x, y, 5, 3.8), PAL.yellow, { shade: 0, lw: 0.7 });
    fillOnly(ctx, rr(x - 0.8, y - 3.6, 2, 7.2, 1), '#5b4760');
  };
  ln(ctx, c => { c.moveTo(64, 30); c.quadraticCurveTo(76, 20, 84, 30); }, 0.5, PAL.outlineSoft);
  tinyBee(84, 32);
  tinyBee(16, 50);
  tinyBee(80, 56);
}

function habitatHouse(ctx) {
  ground(ctx, 84, 48, 11);
  // home
  shape(ctx, rr(30, 14, 7, 14, 1.5), PAL.brick, { shade: 0 });
  shape(ctx, rr(10, 38, 46, 44, 3), PAL.wallPeach, { shade: 3 });
  shape(ctx, rpoly([[4, 42], [33, 14], [62, 42]], 3), PAL.roofPink, { shade: 2 });
  shape(ctx, rr(14, 50, 13, 13, 2.5), PAL.window, { shade: 0, lw: 0.8 });
  ln(ctx, c => { c.moveTo(20.5, 50); c.lineTo(20.5, 63); c.moveTo(14, 56.5); c.lineTo(27, 56.5); }, 0.5);
  shape(ctx, rr(34, 56, 13, 26, 5), PAL.door, { shade: 0, lw: 0.8 });
  fillOnly(ctx, circ(44, 70, 1.3), PAL.yellow);
  // dog house
  shape(ctx, rpoly([[52, 90], [52, 62], [72, 48], [92, 62], [92, 90]], 2), PAL.wood, { shade: 3 });
  shape(ctx, rpoly([[47, 64], [72, 44], [97, 64], [93, 68], [72, 52], [51, 68]], 2), PAL.red, { shade: 1.5 });
  shape(ctx, c => { c.moveTo(63, 90); c.lineTo(63, 76); c.arc(72, 76, 9, PI, 0); c.lineTo(81, 90); c.closePath(); }, '#5b4760', { shade: 0 });
  const bone = many(circ(66, 60, 2.2), circ(66, 64, 2.2), circ(78, 60, 2.2), circ(78, 64, 2.2), rr(66, 60, 12, 4, 2));
  ctx.beginPath(); bone(ctx); ctx.lineWidth = LW * 1.4; ctx.strokeStyle = OUT; ctx.stroke();
  fillOnly(ctx, bone, C.white);
  ln(ctx, c => { c.moveTo(56, 74); c.lineTo(60, 74); c.moveTo(84, 80); c.lineTo(88, 80); }, 0.5, PAL.woodLine);
}

// ---------------------------------------------------------------- word pictures
function cup(ctx) {
  shadow(ctx, 48, 89, 28, 3.6);
  tube(ctx, c => { c.moveTo(68, 46); c.bezierCurveTo(86, 44, 86, 72, 66, 70); }, PAL.blue, 6);
  const body = c => { c.moveTo(22, 36); c.lineTo(25, 78); c.quadraticCurveTo(26, 87, 35, 87); c.lineTo(59, 87); c.quadraticCurveTo(68, 87, 69, 78); c.lineTo(72, 36); c.closePath(); };
  shape(ctx, body, PAL.blue, { shade: 5 });
  shape(ctx, ell(47, 36, 25, 7), light(PAL.blue, 0.4), { shade: 0 });
  fillOnly(ctx, ell(47, 37, 20, 4.5), mix(PAL.brown, PAL.wood, 0.3));
  shape(ctx, heartPath(46, 58, 0.75), PAL.pink, { shade: 0, lw: 0.8 });
  hi(ctx, 30, 52, 2.4, 9, 0.05);
  ln(ctx, c => { c.moveTo(40, 26); c.bezierCurveTo(34, 20, 46, 16, 40, 8); c.moveTo(54, 26); c.bezierCurveTo(48, 20, 60, 16, 54, 8); }, 0.9, PAL.outlineSoft);
}

function hat(ctx) {
  const straw = mix(PAL.yellow, PAL.wood, 0.5);
  shadow(ctx, 50, 84, 40, 4);
  shape(ctx, ell(50, 68, 42, 14), straw, { shade: 3 });
  const crown = c => { c.moveTo(26, 68); c.bezierCurveTo(24, 24, 76, 24, 74, 68); c.quadraticCurveTo(50, 76, 26, 68); c.closePath(); };
  shape(ctx, crown, straw, { shade: 4 });
  ctx.save(); ctx.beginPath(); crown(ctx); ctx.clip();
  shape(ctx, c => { c.moveTo(10, 54); c.quadraticCurveTo(50, 62, 90, 54); c.lineTo(90, 64); c.quadraticCurveTo(50, 74, 10, 64); c.closePath(); }, PAL.red, { shade: 0 });
  ctx.restore();
  ln(ctx, crown);
  flowerAt(ctx, 'yellow', 66, 60, 0.42);
  hi(ctx, 38, 40, 4, 8, 0.4);
}

function moon(ctx) {
  const m = light(PAL.yellow, 0.25);
  const path = crescent(46, 50, 36, 66, 40, 30);
  shape(ctx, path, m, { shade: 5 });
  hi(ctx, 22, 46, 3, 10, 0.2);
  face(ctx, 26, 64, 9, 'sleepy', { eyeGap: 0.01, cheeks: false, mouthDy: 9 });
  fillOnly(ctx, ell(29, 68, 3.5, 2.2), PAL.cheek);
  sparkle(ctx, 76, 70, 7);
  sparkle(ctx, 86, 46, 4.5);
  sparkle(ctx, 62, 88, 4);
}

// ---------------------------------------------------------------- life skills
function soap(ctx) {
  shadow(ctx, 50, 84, 34, 4);
  const p = light(PAL.pink, 0.2);
  shape(ctx, rr(16, 52, 68, 28, 13), dark(p, 0.12), { shade: 2 });
  shape(ctx, rr(16, 44, 68, 28, 13), p, { shade: 0 });
  shape(ctx, heartPath(50, 57, 0.6), light(p, 0.45), { shade: 0, lw: 0.6 });
  hi(ctx, 28, 50, 6, 2, -0.1);
  for (const [x, y, r] of [[30, 30, 8], [48, 22, 6], [64, 32, 9], [80, 20, 5], [22, 14, 4]]) bubbleDot(ctx, x, y, r);
}

function toothbrush(ctx) {
  shadow(ctx, 50, 86, 34, 3.4);
  ctx.save(); ctx.translate(52, 56); ctx.rotate(-0.5);
  shape(ctx, rr(-44, -5, 70, 10, 5), PAL.blue, { shade: 2 });
  hi(ctx, -30, -2.5, 10, 1.4, 0, 0.6);
  shape(ctx, rr(14, -6, 30, 12, 5), PAL.blue, { shade: 2 });
  shape(ctx, rr(18, -18, 24, 13, 2), C.white, { shade: 0, lw: 0.8 });
  ln(ctx, c => { for (let x = 22; x < 40; x += 4) { c.moveTo(x, -16); c.lineTo(x, -7); } }, 0.4, PAL.outlineSoft);
  const paste = c => { c.moveTo(16, -18); c.bezierCurveTo(16, -28, 26, -24, 30, -30); c.bezierCurveTo(36, -24, 46, -28, 44, -18); c.closePath(); };
  shape(ctx, paste, light(PAL.green, 0.55), { shade: 0 });
  ln(ctx, c => { c.moveTo(20, -21); c.quadraticCurveTo(30, -26, 40, -21); }, 0.9, PAL.blue);
  ctx.restore();
  bubbleDot(ctx, 22, 26, 5);
  bubbleDot(ctx, 32, 16, 3.4);
}

function towel(ctx) {
  const t = PAL.roofMint;
  shadow(ctx, 50, 92, 26, 3);
  tube(ctx, c => { c.moveTo(10, 26); c.lineTo(90, 26); }, PAL.woodDark, 5);
  shape(ctx, rr(24, 26, 52, 62, 5), t, { shade: 4 });
  shape(ctx, rr(24, 64, 52, 6, 0), C.white, { shade: 0, lw: 0.7 });
  shape(ctx, rr(24, 73, 52, 4, 0), PAL.pink, { shade: 0, lw: 0.7 });
  ln(ctx, c => { for (let x = 28; x < 76; x += 6) { c.moveTo(x, 88); c.lineTo(x, 92); } }, 0.7);
  shape(ctx, rr(22, 20, 56, 18, 7), light(t, 0.15), { shade: 2 });
  hi(ctx, 32, 46, 2, 10, 0, 0.45);
}

function comb(ctx) {
  const p = PAL.purple;
  shadow(ctx, 50, 82, 36, 3);
  for (let i = 0; i < 11; i++) shape(ctx, rr(17 + i * 6, 42, 4, 32, 2), p, { shade: 0, lw: 0.8 });
  shape(ctx, rr(12, 32, 76, 16, 8), p, { shade: 3 });
  hi(ctx, 28, 37, 10, 1.8, 0, 0.6);
  shape(ctx, heartPath(76, 38, 0.3), light(PAL.pink, 0.3), { shade: 0, lw: 0.5 });
}

function stethoscope(ctx) {
  const t = PAL.purple;
  shadow(ctx, 60, 90, 22, 3);
  tube(ctx, c => { c.moveTo(30, 16); c.bezierCurveTo(26, 40, 44, 46, 50, 52); c.moveTo(70, 16); c.bezierCurveTo(74, 40, 56, 46, 50, 52); }, t, 4.5);
  tube(ctx, c => { c.moveTo(50, 52); c.bezierCurveTo(50, 80, 30, 86, 30, 70); c.bezierCurveTo(30, 58, 60, 56, 64, 70); }, t, 4.5);
  for (const x of [30, 70]) shape(ctx, circ(x, 14, 4.2), C.metal, { shade: 0, lw: 0.8 });
  shape(ctx, circ(66, 76, 12), C.metal, { shade: 3 });
  shape(ctx, circ(66, 76, 6.5), light(C.metal, 0.5), { shade: 0, lw: 0.6 });
  hi(ctx, 61, 70, 3, 1.8);
  shape(ctx, circ(50, 52, 3.6), C.metal, { shade: 0, lw: 0.7 });
}

function sponge(ctx) {
  const y = PAL.yellow;
  shadow(ctx, 50, 86, 38, 4);
  shape(ctx, rr(14, 44, 72, 40, 9), y, { shade: 4 });
  shape(ctx, rr(14, 34, 72, 14, 7), PAL.green, { shade: 2 });
  for (const [x, yy, r] of [[26, 58, 3], [40, 66, 2.4], [56, 58, 3.4], [70, 70, 2.6], [32, 76, 2], [62, 78, 2.2], [78, 56, 2]]) fillOnly(ctx, ell(x, yy, r, r * 0.8), dark(y, 0.22));
  hi(ctx, 24, 38, 7, 1.8, 0, 0.45);
  for (const [x, yy, r] of [[30, 22, 7], [46, 14, 5], [62, 22, 8], [78, 14, 4.5]]) bubbleDot(ctx, x, yy, r);
}

function bandageTool(ctx) {
  shadow(ctx, 50, 86, 34, 3.4);
  bandageIcon(ctx, 50, 52, 1.35, -0.55);
}

function waterbowl(ctx) {
  const b = PAL.red;
  shadow(ctx, 50, 88, 40, 4);
  shape(ctx, c => { c.moveTo(12, 58); c.lineTo(88, 58); c.lineTo(80, 84); c.quadraticCurveTo(50, 90, 20, 84); c.closePath(); }, b, { shade: 4 });
  shape(ctx, ell(50, 58, 38, 10), light(b, 0.25), { shade: 0 });
  shape(ctx, ell(50, 59, 31, 6.5), PAL.water, { shade: 0, lw: 0.7 });
  ln(ctx, c => { c.moveTo(34, 58); c.quadraticCurveTo(40, 56, 46, 58); }, 0.7, '#ffffff');
  const bone = many(circ(42, 70, 2.6), circ(42, 75, 2.6), circ(58, 70, 2.6), circ(58, 75, 2.6), rr(42, 70, 16, 5, 2.5));
  ctx.beginPath(); bone(ctx); ctx.lineWidth = LW * 1.4; ctx.strokeStyle = OUT; ctx.stroke();
  fillOnly(ctx, bone, C.white);
  shape(ctx, c => { c.moveTo(50, 14); c.quadraticCurveTo(60, 30, 56, 36); c.quadraticCurveTo(50, 42, 44, 36); c.quadraticCurveTo(40, 30, 50, 14); c.closePath(); }, PAL.water, { shade: 2 });
  hi(ctx, 47, 32, 1.6, 3, 0.2, 0.8);
}

function hugHeart(ctx) {
  const h = mix(PAL.red, PAL.pink, 0.5);
  shadow(ctx, 50, 92, 24, 3);
  shape(ctx, heartPath(50, 48, 3.1), h, { shade: 6 });
  hi(ctx, 26, 34, 5, 8, 0.6);
  face(ctx, 50, 42, 15, 'joy', { eyeGap: 7.5 });
  const arm = light(h, 0.2);
  tube(ctx, c => { c.moveTo(14, 50); c.quadraticCurveTo(24, 74, 58, 66); }, arm, 7);
  tube(ctx, c => { c.moveTo(86, 50); c.quadraticCurveTo(76, 74, 42, 66); }, arm, 7);
  shape(ctx, circ(58, 66, 4.6), arm, { shade: 0 });
  shape(ctx, circ(42, 66, 4.6), arm, { shade: 0 });
  shape(ctx, heartPath(84, 16, 0.4), PAL.pink, { shade: 0, lw: 0.7 });
  shape(ctx, heartPath(16, 18, 0.28), PAL.pink, { shade: 0, lw: 0.7 });
}

function bed(ctx) {
  shadow(ctx, 50, 88, 44, 3.6);
  shape(ctx, rr(8, 30, 14, 58, 6), PAL.wood, { shade: 3 });
  shape(ctx, rr(80, 52, 12, 36, 5), PAL.wood, { shade: 3 });
  shape(ctx, rr(14, 56, 74, 16, 5), C.white, { shade: 0 });
  shape(ctx, ell(30, 50, 12, 7.5, -0.15), C.white, { shade: 2 });
  const blanket = c => { c.moveTo(38, 52); c.quadraticCurveTo(60, 46, 84, 52); c.lineTo(86, 78); c.quadraticCurveTo(60, 82, 38, 78); c.closePath(); };
  shape(ctx, blanket, PAL.blue, { shade: 4 });
  ctx.save(); ctx.beginPath(); blanket(ctx); ctx.clip();
  for (const [x, y] of [[48, 60], [62, 66], [76, 58], [54, 74], [72, 74]]) sparkle(ctx, x, y, 3.4, PAL.yellow);
  ctx.restore();
  shape(ctx, rr(36, 50, 10, 30, 4), light(PAL.blue, 0.35), { shade: 0, lw: 0.8 });
  for (const x of [14, 84]) shape(ctx, rr(x - 2, 84, 6, 6, 2), PAL.woodDark, { shade: 0, lw: 0.7 });
  hi(ctx, 12, 40, 1.6, 7, 0, 0.5);
}

function breakfast(ctx) {
  shadow(ctx, 50, 89, 44, 3.6);
  // juice
  shape(ctx, rpoly([[68, 38], [92, 38], [89, 87], [71, 87]], 3), 'rgba(225,244,252,0.95)', { shade: 0 });
  shape(ctx, rpoly([[70, 50], [90, 50], [88, 85], [72, 85]], 2), PAL.orange, { shade: 2, stroke: false });
  tube(ctx, c => { c.moveTo(84, 48); c.lineTo(88, 24); c.lineTo(94, 22); }, PAL.pink, 3);
  ln(ctx, rpoly([[68, 38], [92, 38], [89, 87], [71, 87]], 3));
  hi(ctx, 74, 60, 1.4, 9, 0, 0.55);
  // bowl
  tube(ctx, c => { c.moveTo(40, 54); c.lineTo(56, 26); }, C.metal, 4);
  shape(ctx, ell(58, 24, 5, 3.4, -1), C.metal, { shade: 0, lw: 0.8 });
  shape(ctx, ell(36, 56, 28, 8), C.white, { shade: 0 });
  const cereal = [[22, 55, PAL.orange], [30, 52, PAL.yellow], [42, 53, PAL.orange], [50, 56, PAL.yellow], [34, 58, PAL.red], [26, 60, PAL.yellow], [46, 60, PAL.orange]];
  for (const [x, y, col] of cereal) {
    ln(ctx, ell(x, y, 3.4, 2.2), 1.9);
    ln(ctx, ell(x, y, 3.4, 2.2), 1.0, col);
  }
  const bowl = c => { c.moveTo(8, 56); c.bezierCurveTo(10, 84, 62, 84, 64, 56); c.quadraticCurveTo(36, 66, 8, 56); c.closePath(); };
  shape(ctx, bowl, light(PAL.blue, 0.3), { shade: 4 });
  ctx.save(); ctx.beginPath(); bowl(ctx); ctx.clip();
  ln(ctx, c => { c.moveTo(8, 70); c.quadraticCurveTo(36, 78, 64, 70); }, 1.6, PAL.blue);
  ctx.restore();
  ln(ctx, bowl);
  ln(ctx, ell(36, 56, 28, 8));
}

function bath(ctx) {
  shadow(ctx, 50, 90, 42, 3.6);
  tube(ctx, c => { c.moveTo(12, 54); c.lineTo(12, 30); c.lineTo(22, 30); }, C.metal, 4);
  for (const x of [20, 80]) shape(ctx, rr(x - 4, 80, 8, 9, 3), PAL.yellow, { shade: 0, lw: 0.8 });
  cloud(ctx, [[22, 50, 8], [32, 44, 10], [46, 46, 9], [70, 44, 10], [82, 50, 7], [58, 48, 8]], C.white, 0);
  mini(ctx, 'obj.duck', 58, 38, 24);
  const tub = c => { c.moveTo(10, 52); c.lineTo(90, 52); c.quadraticCurveTo(90, 84, 70, 84); c.lineTo(30, 84); c.quadraticCurveTo(10, 84, 10, 52); c.closePath(); };
  shape(ctx, tub, C.white, { shade: 5 });
  shape(ctx, rr(6, 50, 88, 8, 4), light(PAL.blue, 0.5), { shade: 0 });
  hi(ctx, 22, 66, 2, 8, 0, 0.8);
  for (const [x, y, r] of [[30, 26, 4], [80, 30, 5], [86, 18, 3], [44, 18, 3]]) bubbleDot(ctx, x, y, r);
}

// ---------------------------------------------------------------- feelings faces
function bigFace(ctx, mood) {
  shadow(ctx, 50, 92, 28, 3.4);
  shape(ctx, circ(50, 52, 38), C.face, { shade: 6 });
  hi(ctx, 32, 30, 8, 4.5, -0.6);
  face(ctx, 50, 52, 36, mood, { eyeGap: 7.5 });
  if (mood === 'sleepy') { zz(ctx, 76, 8, 1.4); zz(ctx, 88, 0, 0.9); }
  if (mood === 'surprised') { sparkle(ctx, 12, 18, 6); sparkle(ctx, 88, 20, 4.5); }
}

// ---------------------------------------------------------------- scenes
function frame(ctx, sky = PAL.sky, grassC = PAL.grass, gy = 66) {
  const box = rr(4, 4, 92, 92, 16);
  fillOnly(ctx, box, sky);
  ctx.save(); ctx.beginPath(); box(ctx); ctx.clip();
  fillOnly(ctx, c => { c.moveTo(0, gy); c.quadraticCurveTo(50, gy - 8, 100, gy); c.lineTo(100, 100); c.lineTo(0, 100); c.closePath(); }, grassC);
  ln(ctx, c => { c.moveTo(0, gy); c.quadraticCurveTo(50, gy - 8, 100, gy); }, 0.6, PAL.outlineSoft);
}
function frameEnd(ctx) {
  ctx.restore();
  ln(ctx, rr(4, 4, 92, 92, 16), 1);
}
function cloudPuff(ctx, x, y, s) {
  cloud(ctx, [[x, y, 6 * s], [x + 7 * s, y - 3 * s, 7 * s], [x + 14 * s, y, 5.5 * s]], C.white, 0);
}

function sceneLostBall(ctx) {
  frame(ctx);
  cloudPuff(ctx, 14, 22, 0.9);
  fillOnly(ctx, ell(82, 66, 30, 12), PAL.hill);
  ln(ctx, c => { c.setLineDash([2, 4]); c.moveTo(60, 78); c.quadraticCurveTo(72, 50, 82, 56); }, 0.5, PAL.outlineSoft);
  ctx.setLineDash([]);
  mini(ctx, 'obj.ball', 84, 54, 13);
  ln(ctx, c => { c.setLineDash([3, 3]); ell(58, 84, 9, 3)(c); }, 0.6, PAL.outlineSoft);
  ctx.setLineDash([]);
  buddy(ctx, { kind: 'puppy', x: 30, y: 90, s: 0.95, mood: 'sad', pose: 'sit' });
  frameEnd(ctx);
}

function sceneBirthday(ctx) {
  frame(ctx, light(PAL.carpet, 0.35), PAL.wood, 70);
  const rnd = seeded(77);
  for (let i = 0; i < 14; i++) {
    const col = PAL[LEARN_COLORS[i % 7]];
    fillOnly(ctx, rr(8 + rnd() * 84, 8 + rnd() * 50, 3, 2, 1), col);
  }
  for (const [col, x, y] of [['blue', 14, 30], ['red', 24, 24], ['yellow', 20, 40]]) mini(ctx, 'balloon.' + col, x, y, 30);
  buddy(ctx, { kind: 'kitten', x: 40, y: 90, s: 0.85, mood: 'joy', arms: [[24, 66], [58, 68]] });
  // cake
  shape(ctx, rr(56, 70, 34, 18, 4), PAL.pink, { shade: 2 });
  shape(ctx, c => { c.moveTo(56, 74); c.quadraticCurveTo(60, 80, 64, 74); c.quadraticCurveTo(68, 80, 72, 74); c.quadraticCurveTo(76, 80, 80, 74); c.quadraticCurveTo(84, 80, 90, 74); c.lineTo(90, 72); c.quadraticCurveTo(90, 68, 86, 68); c.lineTo(60, 68); c.quadraticCurveTo(56, 68, 56, 72); c.closePath(); }, C.white, { shade: 0, lw: 0.8 });
  shape(ctx, rr(71, 56, 4, 12, 1.5), PAL.blue, { shade: 0, lw: 0.7 });
  shape(ctx, c => { c.moveTo(73, 47); c.quadraticCurveTo(77, 52, 73, 55); c.quadraticCurveTo(69, 52, 73, 47); c.closePath(); }, PAL.yellow, { shade: 0, lw: 0.7 });
  for (const x of [62, 82]) fillOnly(ctx, circ(x, 81, 2), PAL.red);
  frameEnd(ctx);
}

function sceneFellDown(ctx) {
  frame(ctx);
  cloudPuff(ctx, 62, 20, 1);
  shape(ctx, ell(80, 84, 7, 4.5), mix(OUT, '#ffffff', 0.55), { shade: 1.5 });
  buddy(ctx, { kind: 'bunny', x: 44, y: 90, s: 0.92, mood: 'sad', pose: 'sit', arms: [[26, 80], null] });
  // small bump on the knee
  shape(ctx, ell(55, 85, 2.8, 2.2), light(PAL.red, 0.25), { shade: 0, lw: 0.6 });
  ln(ctx, c => { c.moveTo(60, 79); c.lineTo(63, 76); c.moveTo(62, 83); c.lineTo(66, 82); c.moveTo(56, 78); c.lineTo(57, 74); }, 0.6);
  frameEnd(ctx);
}

function sceneSurpriseGift(ctx) {
  frame(ctx, light(PAL.roofLilac, 0.45), PAL.carpet, 70);
  buddy(ctx, { kind: 'fox', x: 34, y: 90, s: 0.88, mood: 'surprised', arms: [[18, 50], [50, 50]] });
  // open gift
  shape(ctx, rr(56, 66, 30, 24, 3), PAL.blue, { shade: 2 });
  shape(ctx, rr(68, 66, 6, 24, 0), PAL.yellow, { shade: 0, lw: 0.7 });
  ctx.save(); ctx.translate(72, 56); ctx.rotate(0.45);
  shape(ctx, rr(-17, -5, 34, 9, 3), PAL.blue, { shade: 0 });
  shape(ctx, rr(-3, -5, 6, 9, 0), PAL.yellow, { shade: 0, lw: 0.7 });
  shape(ctx, ell(-5, -8, 5, 3.4, -0.4), PAL.yellow, { shade: 0, lw: 0.7 });
  shape(ctx, ell(5, -8, 5, 3.4, 0.4), PAL.yellow, { shade: 0, lw: 0.7 });
  ctx.restore();
  sparkle(ctx, 66, 44, 5);
  sparkle(ctx, 80, 36, 6.5, PAL.pink);
  sparkle(ctx, 88, 52, 4, PAL.yellow);
  ln(ctx, c => { c.moveTo(62, 56); c.lineTo(58, 50); c.moveTo(70, 52); c.lineTo(70, 46); }, 0.7);
  frameEnd(ctx);
}

function sceneBedtime(ctx) {
  const night = mix(PAL.blue, PAL.purple, 0.5);
  frame(ctx, dark(night, 0.12), mix(PAL.grassDark, night, 0.35));
  mini(ctx, 'obj.moon', 76, 24, 34);
  for (const [x, y, r] of [[16, 16, 3], [36, 12, 2.2], [52, 30, 2.6], [20, 44, 2]]) sparkle(ctx, x, y, r * 1.3, PAL.yellow);
  buddy(ctx, { kind: 'bear', x: 44, y: 90, s: 0.95, mood: 'yawn', cap: PAL.blue, arms: [[30, 58], null] });
  zz(ctx, 60, 38, 0.9);
  frameEnd(ctx);
}

// ---------------------------------------------------------------- kind actions
function actHelp(ctx) {
  frame(ctx, light(PAL.sky, 0.3));
  buddy(ctx, { kind: 'kid', x: 28, y: 90, s: 0.82, pose: 'sit', mood: 'happy', skin: PAL.skin[3], hair: HAIR.dark, hairStyle: 'pig', shirt: PAL.pink, arms: [null, [47, 60]] });
  buddy(ctx, { kind: 'kid', x: 68, y: 90, s: 0.9, mood: 'happy', skin: PAL.skin[1], hair: HAIR.brown, shirt: PAL.green, arms: [[50, 60], null] });
  shape(ctx, heartPath(48, 40, 0.42), PAL.pink, { shade: 0, lw: 0.8 });
  frameEnd(ctx);
}

function hand(ctx, x, y, flip, skin, sleeve) {
  ctx.save(); ctx.translate(x, y); ctx.scale(flip, 1);
  tube(ctx, c => { c.moveTo(-30, 40); c.lineTo(-10, 12); }, sleeve, 15);
  shape(ctx, ell(0, 4, 16, 10, -0.15), skin, { shade: 2 });
  shape(ctx, ell(13, -4, 4.5, 7, 0.4), skin, { shade: 0 });
  ln(ctx, c => { c.moveTo(-6, 8); c.lineTo(4, 7); }, 0.5, PAL.outlineSoft);
  ctx.restore();
}
function appleHalf(ctx, x, y, flip) {
  ctx.save(); ctx.translate(x, y); ctx.scale(flip, 1);
  const half = c => { c.moveTo(0, -16); c.bezierCurveTo(-6, -20, -20, -16, -20, -2); c.bezierCurveTo(-20, 12, -8, 18, 0, 15); c.closePath(); };
  shape(ctx, half, PAL.red, { shade: 0 });
  fillOnly(ctx, c => { c.moveTo(0, -13); c.bezierCurveTo(-5, -16, -17, -13, -17, -2); c.bezierCurveTo(-17, 10, -7, 14, 0, 12); c.closePath(); }, '#fff6dc');
  fillOnly(ctx, ell(-3, 0, 1.6, 3, 0.3), dark(PAL.brown, 0.3));
  fillOnly(ctx, ell(-3, -7, 1.6, 3, -0.3), dark(PAL.brown, 0.3));
  ln(ctx, half);
  tube(ctx, c => { c.moveTo(0, -15); c.lineTo(2, -22); }, C.stem, 2.4);
  ctx.restore();
}
function actShare(ctx) {
  frame(ctx, light(PAL.roofMint, 0.5), light(PAL.grass, 0.2), 92);
  appleHalf(ctx, 44, 54, 1);
  appleHalf(ctx, 56, 54, -1);
  hand(ctx, 30, 70, 1, PAL.skin[1], PAL.blue);
  hand(ctx, 70, 70, -1, PAL.skin[4], PAL.yellow);
  shape(ctx, heartPath(50, 22, 0.55), PAL.pink, { shade: 0, lw: 0.8 });
  sparkle(ctx, 30, 26, 4);
  sparkle(ctx, 72, 28, 3.4);
  frameEnd(ctx);
}

function actHug(ctx) {
  frame(ctx, light(PAL.carpet, 0.4), PAL.grass);
  const a = { kind: 'kid', x: 38, y: 90, s: 0.9, mood: 'joy', skin: PAL.skin[2], hair: HAIR.ginger, hairStyle: 'bun', shirt: PAL.yellow, arms: [null, [62, 66]] };
  const b = { kind: 'puppy', x: 62, y: 90, s: 0.9, mood: 'joy', arms: [[38, 66], null] };
  buddy(ctx, { ...a, parts: 'noarms' });
  buddy(ctx, { ...b, parts: 'noarms' });
  buddy(ctx, { ...b, parts: 'arms', arms: [[40, 67], false] });
  buddy(ctx, { ...a, parts: 'arms', arms: [false, [60, 66]] });
  buddy(ctx, { ...a, parts: 'arms', arms: [null, false] });
  buddy(ctx, { ...b, parts: 'arms', arms: [false, null] });
  shape(ctx, heartPath(50, 20, 0.5), PAL.pink, { shade: 0, lw: 0.8 });
  shape(ctx, heartPath(30, 14, 0.3), PAL.red, { shade: 0, lw: 0.7 });
  shape(ctx, heartPath(70, 14, 0.3), PAL.red, { shade: 0, lw: 0.7 });
  frameEnd(ctx);
}

function actWave(ctx) {
  frame(ctx, light(PAL.sky, 0.2));
  cloudPuff(ctx, 12, 20, 0.8);
  buddy(ctx, { kind: 'kid', x: 48, y: 92, s: 1.1, mood: 'joy', skin: PAL.skin[4], hair: HAIR.dark, shirt: PAL.orange, arms: [null, [72, 30]] });
  ln(ctx, c => { c.moveTo(80, 20); c.quadraticCurveTo(86, 26, 84, 34); c.moveTo(85, 15); c.quadraticCurveTo(92, 24, 90, 36); }, 0.8);
  frameEnd(ctx);
}

function actIgnore(ctx) {
  frame(ctx, light(PAL.sky, 0.2));
  cloudPuff(ctx, 60, 18, 0.9);
  buddy(ctx, { kind: 'kid', x: 40, y: 90, s: 1.0, back: true, skin: PAL.skin[2], hair: HAIR.blonde, hairStyle: 'pig', shirt: PAL.purple, arms: [[30, 72], [54, 70]] });
  mini(ctx, 'obj.ball', 72, 80, 22);
  frameEnd(ctx);
}

// ---------------------------------------------------------------- pets
function pet(ctx, kind, mood) {
  const sad = mood === 'sad';
  buddy(ctx, { kind, x: 50, y: 92, s: kind === 'chick' ? 1.5 : 1.3, pose: kind === 'chick' ? 'stand' : 'sit', mood: sad ? 'sad' : 'joy', bandage: sad && kind !== 'chick', tear: false });
  if (sad && kind === 'chick') bandageIcon(ctx, 62, 42, 0.5, -0.6);
  if (!sad) {
    shape(ctx, heartPath(82, 18, 0.55), PAL.pink, { shade: 0, lw: 0.8 });
    sparkle(ctx, 16, 24, 4.5);
  }
}

// ---------------------------------------------------------------- unknown
function unknown(ctx) {
  const b = light(PAL.purple, 0.65);
  shape(ctx, circ(50, 48, 36), b, { shade: 4 });
  shape(ctx, rpoly([[30, 74], [26, 92], [44, 82]], 3), b, { shade: 0, stroke: false });
  ln(ctx, c => { c.moveTo(29, 75); c.lineTo(26, 92); c.lineTo(43, 82.5); }, 1);
  fillOnly(ctx, circ(50, 48, 33), b);
  tube(ctx, c => { c.moveTo(39, 38); c.bezierCurveTo(39, 26, 62, 24, 61, 38); c.bezierCurveTo(60, 46, 50, 46, 50, 56); }, PAL.purple, 7);
  shape(ctx, circ(50, 68, 4.4), PAL.purple, { shade: 0 });
  hi(ctx, 32, 30, 6, 3.4);
}

// ---------------------------------------------------------------- registry
const REG = new Map();
const add = (id, fn) => REG.set(id, fn);
for (const c of LEARN_COLORS) add('balloon.' + c, ctx => balloon(ctx, c));
for (const c of LEARN_COLORS) add('swatch.' + c, ctx => swatch(ctx, c));
for (const c of LEARN_COLORS) add('car.' + c, ctx => car(ctx, c));
for (const c of LEARN_COLORS) add('flower.' + c, ctx => flower(ctx, c));
add('obj.strawberry', strawberry);
add('obj.ladybug', ladybug);
add('obj.carrot', carrot);
add('obj.pumpkin', pumpkin);
add('obj.banana', banana);
add('obj.sun', sun);
add('obj.leaf', leaf);
add('obj.frog', frog);
add('obj.blueberry', blueberry);
add('obj.whale', whale);
add('obj.grapes', grapes);
add('obj.eggplant', eggplant);
add('obj.pig', pig);
add('obj.flamingo', flamingo);
add('obj.acorn', acorn);
add('obj.teddy', teddy);
for (const k of Object.keys(SHAPE_DEFAULT)) add('shape.' + k, ctx => flatShape(ctx, k, SHAPE_DEFAULT[k]));
add('obj.ball', ball);
add('obj.clock', clock);
add('obj.cookie', cookie);
add('obj.window', windowObj);
add('obj.gift', gift);
add('obj.cracker', cracker);
add('obj.pizza', pizza);
add('obj.tent', tent);
add('obj.cheese', cheese);
add('obj.door', door);
add('obj.book', book);
add('obj.bus', bus);
add('obj.apple', apple);
add('obj.duck', duck);
add('obj.star', star);
add('obj.fish', fish);
add('obj.flower', ctx => flower(ctx, 'pink'));
for (let n = 0; n <= 10; n++) add('num.' + n, ctx => numeral(ctx, n));
add('animal.cow', cow);
add('animal.dog', dog);
add('animal.cat', cat);
add('animal.duck', duck);
add('animal.sheep', sheep);
add('animal.pig', pig);
add('animal.frog', frog);
add('animal.bird', bird);
add('animal.horse', horse);
add('animal.owl', owl);
add('animal.fish', fish);
add('animal.bee', bee);
add('habitat.farm', farm);
add('habitat.pond', pond);
add('habitat.tree', habitatTree);
add('habitat.hive', hive);
add('habitat.house', habitatHouse);
add('obj.cup', cup);
add('obj.hat', hat);
add('obj.tree', tree);
add('obj.moon', moon);
add('tool.soap', soap);
add('tool.toothbrush', toothbrush);
add('tool.towel', towel);
add('tool.comb', comb);
add('tool.stethoscope', stethoscope);
add('tool.sponge', sponge);
add('tool.bandage', bandageTool);
add('tool.waterbowl', waterbowl);
add('tool.heart', hugHeart);
add('obj.bed', bed);
add('obj.breakfast', breakfast);
add('obj.bath', bath);
for (const m of ['happy', 'sad', 'surprised', 'sleepy']) add('face.' + m, ctx => bigFace(ctx, m));
add('scene.lost_ball', sceneLostBall);
add('scene.birthday', sceneBirthday);
add('scene.fell_down', sceneFellDown);
add('scene.surprise_gift', sceneSurpriseGift);
add('scene.bedtime', sceneBedtime);
add('act.help', actHelp);
add('act.share', actShare);
add('act.hug', actHug);
add('act.wave', actWave);
add('act.ignore', actIgnore);
for (const k of ['kitten', 'puppy', 'bunny', 'chick']) {
  for (const m of ['sad', 'happy']) add(`pet.${k}.${m}`, ctx => pet(ctx, k, m));
}

export const PICTURE_IDS = Object.freeze([...REG.keys()]);

function painterFor(id) {
  const fn = REG.get(id);
  if (fn) return fn;
  const p = typeof id === 'string' ? id.split('.') : [];
  if (p.length === 3 && p[0] === 'shape' && SHAPE_PATH[p[1]] && LEARN_COLORS.includes(p[2])) {
    return ctx => flatShape(ctx, p[1], p[2]);
  }
  return unknown;
}

export function paintLearningPicture(ctx, id, size) {
  ctx.save();
  ctx.scale(size / 100, size / 100);
  try { painterFor(id)(ctx); } finally { LW = BASE_LW; ctx.restore(); }
}

// Layout centres (in 0..1) and item scale for 1..6 (dice).
const DICE = {
  1: [[[0.5, 0.5]], 0.82],
  2: [[[0.27, 0.5], [0.73, 0.5]], 0.46],
  3: [[[0.22, 0.24], [0.5, 0.5], [0.78, 0.76]], 0.42],
  4: [[[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]], 0.44],
  5: [[[0.22, 0.22], [0.78, 0.22], [0.5, 0.5], [0.22, 0.78], [0.78, 0.78]], 0.38],
  6: [[[0.27, 0.2], [0.73, 0.2], [0.27, 0.5], [0.73, 0.5], [0.27, 0.8], [0.73, 0.8]], 0.3],
};
function groupLayout(n) {
  if (n <= 6) return DICE[n];
  const top = Math.ceil(n / 2), bottom = n - top;
  const step = 0.96 / top, s = Math.min(0.3, step * 0.98);
  const pos = [];
  for (const [cnt, y] of [[top, 0.3], [bottom, 0.7]]) {
    for (let i = 0; i < cnt; i++) pos.push([0.5 + (i - (cnt - 1) / 2) * step, y]);
  }
  return [pos, s];
}

export function paintGroup(ctx, objId, n, size) {
  const count = Math.max(0, Math.min(10, Math.floor(Number(n) || 0)));
  if (!count) return;
  const [pos, s] = groupLayout(count);
  const paint = painterFor(objId);
  ctx.save();
  ctx.scale(size / 100, size / 100);
  try {
    for (const [px, py] of pos) {
      ctx.save();
      ctx.translate(px * 100 - 50 * s, py * 100 - 50 * s);
      ctx.scale(s, s);
      LW = BASE_LW * Math.pow(s, -0.55);
      try { if (!picture(ctx,objId,100)) paint(ctx); } finally { LW = BASE_LW; ctx.restore(); }
    }
  } finally { ctx.restore(); }
}
