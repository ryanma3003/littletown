import { picture } from './raster.js';
/**
 * stickers.js — collectible stickers, sticker-book slots and picture-book illustrations
 * (procedural Canvas 2D only; every painter restores ctx state).
 *
 *   export const STICKERS        // 25 sticker ids (nature finds, friends, learning badges, cooking)
 *   export function paintSticker(ctx, id, size)
 *     Die-cut sticker centred in a size×size box (origin top-left): artwork, thick white
 *     border following the silhouette and a soft offset drop shadow.
 *   export function paintStickerSlot(ctx, size)
 *     Empty sticker-book slot: dashed rounded outline with a faint '?' and sparkles.
 *   export const ILLUSTRATIONS   // ['town_morning','bakery_party','rainbow_school','picnic_friends']
 *   export function paintIllustration(ctx, id, w, h)
 *     Storybook scene filling w×h (designed for 4:3; other ratios are cover-scaled and clipped).
 */
import { PAL, roundRect, seeded } from './palette.js';
import { paintDish } from './food.js';

export const STICKERS = ['shell', 'leaf', 'feather', 'pinecone', 'ladybug', 'acorn', 'snail', 'butterfly', 'starstone', 'bluebell', 'bear', 'bunny', 'fox', 'cat', 'apple_teacher', 'puppy', 'colors', 'shapes', 'numbers', 'animals', 'letters', 'kindness', 'cupcake', 'chef_hat', 'rainbow'];
export const ILLUSTRATIONS = ['town_morning', 'bakery_party', 'rainbow_school', 'picnic_friends'];

const TAU = Math.PI * 2;
const PI = Math.PI;
const OL = PAL.outline;
const LW = 2.6; // sticker outline width (100-unit box)
const BORDER = 5.5; // white die-cut border width (100-unit box)
const DARK = '#5b4760';
const FONT = '"Arial Rounded MT Bold", "Nunito", "Varela Round", "Trebuchet MS", system-ui, sans-serif';

// ---------------------------------------------------------------- helpers
function rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const lite = (c, t = 0.4) => mix(c, '#ffffff', t);
const dark = (c, t = 0.2) => mix(c, OL, t);
function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); }
function circ(c, x, y, r) { ell(c, x, y, r, r); }
function sh(c, col, x, y, r) {
  const g = c.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.05, x - r * 0.1, y - r * 0.1, r * 1.3);
  g.addColorStop(0, lite(col, 0.45)); g.addColorStop(0.45, col); g.addColorStop(1, dark(col, 0.2));
  return g;
}
function lin(c, col, x0, y0, x1, y1, a = 0.35, b = 0.15) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, lite(col, a)); g.addColorStop(0.5, col); g.addColorStop(1, dark(col, b));
  return g;
}
function polyRound(c, pts, r) {
  const n = pts.length;
  c.beginPath(); c.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; c.arcTo(a[0], a[1], b[0], b[1], r); }
  c.closePath();
}
function starPts(x, y, ro, ri, n = 5, rot = -PI / 2) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, a = rot + (i * PI) / n; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  return pts;
}
function heartPath(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y + s * 0.9);
  c.bezierCurveTo(x - s * 1.25, y + s * 0.1, x - s * 1.05, y - s * 0.95, x, y - s * 0.45);
  c.bezierCurveTo(x + s * 1.05, y - s * 0.95, x + s * 1.25, y + s * 0.1, x, y + s * 0.9);
  c.closePath();
}

// A pen paints either the artwork ('art') or a flat silhouette ('sil') used for the white
// die-cut border and the drop shadow. Painters call body() for outer shapes, part()/flat()/ink()
// for interior detail (skipped in silhouette mode) and stroke() for outlined lines that stick out.
function pen(ctx, mode = 'art', silColor = '#ffffff', lw = LW) {
  const sil = mode === 'sil';
  return {
    sil, lw,
    body(fill, w = lw) {
      if (sil) { ctx.fillStyle = silColor; ctx.fill(); ctx.strokeStyle = silColor; ctx.lineWidth = w + BORDER * 2; ctx.stroke(); return; }
      ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = w; ctx.stroke();
    },
    part(fill, w = lw) { if (sil) return; ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = w; ctx.stroke(); },
    flat(fill) { if (sil) return; ctx.fillStyle = fill; ctx.fill(); },
    ink(color, w) { if (sil) return; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); },
    stroke(color, w) {
      if (sil) { ctx.strokeStyle = silColor; ctx.lineWidth = w + lw + BORDER * 2; ctx.stroke(); return; }
      ctx.strokeStyle = OL; ctx.lineWidth = w + lw; ctx.stroke();
      ctx.strokeStyle = color; ctx.lineWidth = Math.max(0.5, w - lw); ctx.stroke();
    },
    shine(x, y, rx, ry, rot = 0) { if (sil) return; ell(ctx, x, y, rx, ry, rot); ctx.fillStyle = PAL.highlight; ctx.fill(); },
  };
}
function eyes(c, p, dx, y, r = 3) {
  if (p.sil) return;
  for (const s of [-1, 1]) {
    ell(c, s * dx, y, r * 0.85, r); c.fillStyle = PAL.eye; c.fill();
    circ(c, s * dx - r * 0.3, y - r * 0.4, r * 0.32); c.fillStyle = '#ffffff'; c.fill();
  }
}
function cheeks(c, p, dx, y, r = 4.5) {
  if (p.sil) return;
  c.fillStyle = PAL.cheek;
  for (const s of [-1, 1]) { ell(c, s * dx, y, r, r * 0.65); c.fill(); }
}
function smile(c, p, x, y, r = 3, w = 1.8) {
  if (p.sil) return;
  c.beginPath(); c.arc(x, y, r, 0.15 * PI, 0.85 * PI); c.strokeStyle = PAL.eye; c.lineWidth = w; c.stroke();
}
function wMouth(c, p, y, r = 2.6, w = 1.7) {
  if (p.sil) return;
  c.beginPath(); c.arc(-r, y, r, 0.1 * PI, 0.95 * PI); c.moveTo(2 * r, y + 0.3); c.arc(r, y, r, 0.05 * PI, 0.9 * PI);
  c.strokeStyle = PAL.eye; c.lineWidth = w; c.stroke();
}
function label(c, p, text, x, y, size, fill = '#ffffff') {
  if (p.sil) return;
  c.font = `900 ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 3.2; c.strokeStyle = OL; c.strokeText(text, x, y + size * 0.04);
  c.fillStyle = fill; c.fillText(text, x, y + size * 0.04);
}
function block(c, p, x, y, s, col, text) {
  const d = s * 0.22;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x + d, y - d); c.lineTo(x + s + d, y - d); c.lineTo(x + s, y); c.closePath(); p.body(lite(col, 0.4));
  c.beginPath(); c.moveTo(x + s, y); c.lineTo(x + s + d, y - d); c.lineTo(x + s + d, y + s - d); c.lineTo(x + s, y + s); c.closePath(); p.body(dark(col, 0.12));
  roundRect(c, x, y, s, s, 3); p.body(col);
  label(c, p, text, x + s / 2, y + s / 2, s * 0.72);
}

// ---------------------------------------------------------------- animal heads (centred, radius ≈ 30)
const ANIMAL = {
  bear: { fur: '#c99b70', light: '#f3dcc0', inner: '#f0c39c' },
  bunny: { fur: '#fbf3ec', light: '#ffffff', inner: '#f8c3d3' },
  fox: { fur: '#f6a259', light: '#fff6ea', inner: '#fcd9b8' },
  cat: { fur: '#cfc6dd', light: '#f6f1fa', inner: '#f8c3d3' },
  puppy: { fur: '#f1d4ab', light: '#fff4e2', inner: '#bf8d64' },
};
function chefHat(c, p, x, y, s) {
  for (const [dx, dy, r] of [[-13, -9, 11], [13, -9, 11], [0, -15, 13]]) { circ(c, x + dx * s, y + dy * s, r * s); p.body(sh(c, '#ffffff', x + dx * s, y + dy * s, r * s)); }
  roundRect(c, x - 18 * s, y - 4 * s, 36 * s, 11 * s, 4 * s); p.body('#f4eef5');
  c.beginPath(); for (const dx of [-8, 0, 8]) { c.moveTo(x + dx * s, y - 2.5 * s); c.lineTo(x + dx * s, y + 5 * s); }
  p.ink('rgba(107,87,112,0.35)', 1.4);
}
function head(c, p, kind, acc) {
  const A = ANIMAL[kind];
  if (kind === 'bear') {
    for (const s of [-1, 1]) { circ(c, s * 22, -20, 11); p.body(A.fur); circ(c, s * 22, -20, 6); p.part(A.inner, p.lw * 0.7); }
    ell(c, 0, 2, 31, 27); p.body(sh(c, A.fur, 0, 2, 31));
    ell(c, 0, 12, 13, 9.5); p.part(A.light);
    ell(c, 0, 7.5, 4.6, 3.2); p.flat(DARK);
    wMouth(c, p, 11.5, 2.4);
    eyes(c, p, 11, -2, 3.2); cheeks(c, p, 19, 8);
    if (acc === 'chef') chefHat(c, p, 0, -26, 1);
  } else if (kind === 'bunny') {
    for (const s of [-1, 1]) {
      ell(c, s * 11, -38, 8.5, 22, s * 0.14); p.body(sh(c, A.fur, s * 11, -38, 22));
      ell(c, s * 11, -36, 4.2, 15, s * 0.14); p.part(A.inner, p.lw * 0.6);
    }
    ell(c, 0, 2, 29, 26); p.body(sh(c, A.fur, 0, 2, 29));
    ell(c, 0, 7, 3.4, 2.5); p.flat('#f28aa8');
    wMouth(c, p, 10, 2.2);
    if (!p.sil) { roundRect(c, -2.6, 12.6, 5.2, 4, 1.2); c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = OL; c.lineWidth = 1; c.stroke(); }
    eyes(c, p, 10, -1, 3.2); cheeks(c, p, 17, 7);
  } else if (kind === 'fox') {
    for (const s of [-1, 1]) {
      polyRound(c, [[s * 29, -6], [s * 25, -40], [s * 5, -24]], 4); p.body(A.fur);
      polyRound(c, [[s * 24, -12], [s * 23, -32], [s * 11, -22]], 3); p.part(A.inner, p.lw * 0.6);
    }
    c.beginPath();
    c.moveTo(0, -25);
    c.bezierCurveTo(22, -25, 32, -12, 33, 2); c.quadraticCurveTo(39, 9, 37, 14);
    c.bezierCurveTo(28, 26, 12, 30, 0, 30);
    c.bezierCurveTo(-12, 30, -28, 26, -37, 14); c.quadraticCurveTo(-39, 9, -33, 2);
    c.bezierCurveTo(-32, -12, -22, -25, 0, -25);
    c.closePath(); p.body(sh(c, A.fur, 0, 0, 34));
    if (!p.sil) {
      c.save(); c.clip();
      c.beginPath(); c.moveTo(-40, 10); c.bezierCurveTo(-26, 2, -9, 4, 0, 13); c.bezierCurveTo(9, 4, 26, 2, 40, 10); c.lineTo(40, 40); c.lineTo(-40, 40); c.closePath();
      c.fillStyle = A.light; c.fill(); c.strokeStyle = 'rgba(107,87,112,0.35)'; c.lineWidth = 1.4; c.stroke();
      c.restore();
    }
    ell(c, 0, 15, 4.6, 3.3); p.flat(DARK);
    smile(c, p, 0, 17, 2.4);
    eyes(c, p, 12, 1, 3.2); cheeks(c, p, 21, 11, 4);
  } else if (kind === 'cat') {
    const beret = acc === 'beret';
    for (const s of [-1, 1]) {
      if (beret && s < 0) continue;
      polyRound(c, [[s * 30, -4], [s * 23, -38], [s * 4, -25]], 4); p.body(A.fur);
      polyRound(c, [[s * 25, -10], [s * 22, -30], [s * 11, -23]], 3); p.part(A.inner, p.lw * 0.6);
    }
    ell(c, 0, 2, 31, 27); p.body(sh(c, A.fur, 0, 2, 31));
    c.beginPath(); for (const dx of [-6, 0, 6]) { c.moveTo(dx, -22); c.lineTo(dx * 0.8, -15); }
    p.ink(dark(A.fur, 0.25), 2.2);
    polyRound(c, [[-3.4, 6], [3.4, 6], [0, 9.4]], 1.4); p.flat('#f28aa8');
    wMouth(c, p, 10, 2.3);
    c.beginPath();
    for (const s of [-1, 1]) { c.moveTo(s * 15, 9); c.lineTo(s * 30, 6); c.moveTo(s * 15, 12); c.lineTo(s * 30, 14); }
    p.ink(PAL.outlineSoft, 1.3);
    eyes(c, p, 11, -1, 3.2); cheeks(c, p, 19, 8);
    if (beret) {
      ell(c, -5, -24, 26, 10.5, -0.22); p.body(lin(c, PAL.red, -30, -34, 20, -14));
      circ(c, -6, -35, 3.4); p.body(dark(PAL.red, 0.15));
      p.shine(-14, -27, 7, 2.2, -0.2);
    }
  } else if (kind === 'puppy') {
    ell(c, 0, 1, 29, 27); p.body(sh(c, A.fur, 0, 1, 29));
    if (!p.sil) { c.save(); ell(c, 0, 1, 29, 27); c.clip(); ell(c, 12, -10, 10, 9); c.fillStyle = dark(A.fur, 0.1); c.fill(); c.restore(); }
    for (const s of [-1, 1]) { ell(c, s * 27, -1, 9, 18, s * -0.35); p.body(lin(c, A.inner, s * 20, -18, s * 34, 16)); }
    ell(c, 0, 12, 13, 9); p.part(A.light);
    ell(c, 0, 7, 5.4, 3.8); p.flat(DARK);
    p.shine(-1.5, 6, 1.6, 0.9);
    ell(c, 0, 16.5, 3, 3.6); p.part('#f58aa6', p.lw * 0.6);
    wMouth(c, p, 11.5, 2.4);
    eyes(c, p, 11, -3, 3.3); cheeks(c, p, 18, 7);
  }
}

// ---------------------------------------------------------------- stickers (100-unit box)
const ST = {
  shell(c, p) {
    const hx = 50, hy = 78, R = 44, a0 = PI * 1.12, a1 = PI * 1.88, n = 7;
    roundRect(c, hx - 14, hy - 8, 28, 13, 4); p.body('#f39f92');
    c.beginPath(); c.moveTo(hx, hy + 2);
    c.lineTo(hx + Math.cos(a0) * R, hy + Math.sin(a0) * R);
    for (let i = 0; i < n; i++) {
      const t1 = a0 + ((a1 - a0) * (i + 1)) / n, tm = a0 + ((a1 - a0) * (i + 0.5)) / n;
      c.quadraticCurveTo(hx + Math.cos(tm) * R * 1.13, hy + Math.sin(tm) * R * 1.13, hx + Math.cos(t1) * R, hy + Math.sin(t1) * R);
    }
    c.closePath(); p.body(lin(c, '#f9b6a3', 20, 30, 80, 82, 0.4, 0.12));
    c.beginPath();
    for (let i = 1; i < n; i++) { const t = a0 + ((a1 - a0) * i) / n; c.moveTo(hx + Math.cos(t) * 7, hy + Math.sin(t) * 7); c.lineTo(hx + Math.cos(t) * R * 0.97, hy + Math.sin(t) * R * 0.97); }
    p.ink(dark('#f9b6a3', 0.18), 1.6);
    p.shine(34, 46, 4, 9, 0.7);
  },
  leaf(c, p) {
    c.save(); c.translate(50, 52); c.rotate(-0.55);
    c.beginPath(); c.moveTo(0, 28); c.lineTo(0, 44); p.stroke(PAL.trunk, 4.5);
    c.beginPath(); c.moveTo(0, 32); c.bezierCurveTo(-32, 20, -28, -24, 0, -44); c.bezierCurveTo(28, -24, 32, 20, 0, 32); c.closePath();
    p.body(lin(c, PAL.leaf, -20, -40, 20, 30, 0.35, 0.12));
    c.beginPath(); c.moveTo(0, 28); c.lineTo(0, -36);
    for (const y of [-22, -8, 6, 18]) { c.moveTo(0, y); c.lineTo(-13 + Math.abs(y) * 0.2, y - 9); c.moveTo(0, y); c.lineTo(13 - Math.abs(y) * 0.2, y - 9); }
    p.ink(lite(PAL.leaf, 0.55), 1.8);
    p.shine(-10, -16, 3.5, 9, 0.3);
    c.restore();
  },
  feather(c, p) {
    c.save(); c.translate(50, 50); c.rotate(0.55);
    c.beginPath();
    c.moveTo(0, 24);
    c.bezierCurveTo(-18, 12, -18, -28, 0, -44);
    c.bezierCurveTo(15, -32, 18, -14, 13, -5);
    c.lineTo(4, -3); c.lineTo(14, 6);
    c.bezierCurveTo(12, 15, 8, 20, 0, 24);
    c.closePath();
    const g = c.createLinearGradient(0, -44, 0, 24); g.addColorStop(0, '#c9b2ee'); g.addColorStop(1, '#8fbdf0');
    p.body(g);
    c.beginPath();
    for (let y = -30; y <= 16; y += 7) { c.moveTo(0, y + 4); c.lineTo(-10 + Math.abs(y + 8) * 0.12, y - 4); c.moveTo(0, y + 4); c.lineTo(9 - Math.abs(y + 8) * 0.1, y - 3); }
    p.ink('rgba(255,255,255,0.6)', 1.4);
    c.beginPath(); c.moveTo(0, -38); c.lineTo(0, 42); p.stroke('#fff4e6', 3);
    p.shine(-8, -18, 2.5, 8, 0.1);
    c.restore();
  },
  pinecone(c, p) {
    const bodyPath = () => {
      c.beginPath(); c.moveTo(50, 20);
      c.bezierCurveTo(74, 20, 80, 50, 64, 74); c.quadraticCurveTo(50, 94, 36, 74);
      c.bezierCurveTo(20, 50, 26, 20, 50, 20); c.closePath();
    };
    c.beginPath(); c.moveTo(50, 22); c.quadraticCurveTo(50, 14, 55, 9); p.stroke('#8c6446', 4);
    bodyPath(); p.body('#a8714c');
    if (!p.sil) {
      c.save(); bodyPath(); c.clip();
      const rows = [[26, 3], [35, 4], [45, 5], [55, 4], [65, 3], [75, 2], [84, 1]];
      for (const [y, n] of rows) {
        for (let i = 0; i < n; i++) {
          const x = 50 + (i - (n - 1) / 2) * 11.5;
          c.beginPath(); c.moveTo(x - 6.5, y - 4); c.quadraticCurveTo(x - 7, y + 6, x, y + 6.5); c.quadraticCurveTo(x + 7, y + 6, x + 6.5, y - 4); c.closePath();
          c.fillStyle = lin(c, '#d9a173', x - 6, y - 4, x + 6, y + 6, 0.25, 0.1); c.fill();
          c.strokeStyle = OL; c.lineWidth = 1.8; c.stroke();
        }
      }
      c.restore();
      bodyPath(); c.strokeStyle = OL; c.lineWidth = LW; c.stroke();
    }
    p.shine(38, 40, 2.5, 7, 0.3);
  },
  ladybug(c, p) {
    c.beginPath(); c.moveTo(45, 28); c.quadraticCurveTo(40, 16, 32, 14); c.moveTo(55, 28); c.quadraticCurveTo(60, 16, 68, 14); p.stroke(DARK, 2.4);
    circ(c, 32, 14, 3.6); p.body(DARK); circ(c, 68, 14, 3.6); p.body(DARK);
    c.beginPath();
    for (const s of [-1, 1]) { c.moveTo(50 + s * 24, 48); c.lineTo(50 + s * 34, 44); c.moveTo(50 + s * 27, 62); c.lineTo(50 + s * 37, 64); c.moveTo(50 + s * 23, 76); c.lineTo(50 + s * 31, 83); }
    p.stroke(DARK, 3.2);
    circ(c, 50, 33, 14); p.body(DARK);
    circ(c, 50, 59, 29); p.body(sh(c, PAL.red, 50, 59, 29));
    c.beginPath(); c.moveTo(50, 31); c.lineTo(50, 87); p.ink(OL, 2);
    for (const [x, y, r] of [[38, 46, 5], [62, 46, 5], [33, 64, 6], [67, 64, 6], [41, 78, 4.5], [59, 78, 4.5]]) { circ(c, x, y, r); p.flat(DARK); }
    p.shine(36, 40, 5, 3, -0.6);
    if (!p.sil) {
      for (const s of [-1, 1]) { circ(c, 50 + s * 6, 26, 3.6); c.fillStyle = '#ffffff'; c.fill(); circ(c, 50 + s * 6, 26.6, 1.9); c.fillStyle = PAL.eye; c.fill(); }
    }
  },
  acorn(c, p) {
    c.beginPath(); c.moveTo(50, 22); c.quadraticCurveTo(51, 14, 57, 10); p.stroke('#8c6446', 4.5);
    c.beginPath(); c.moveTo(27, 45); c.bezierCurveTo(26, 70, 40, 82, 50, 88); c.bezierCurveTo(60, 82, 74, 70, 73, 45); c.closePath();
    p.body(sh(c, '#eab57d', 50, 60, 28));
    p.shine(36, 58, 3.5, 8, 0.25);
    const capPath = () => { c.beginPath(); c.moveTo(21, 49); c.bezierCurveTo(18, 26, 36, 18, 50, 18); c.bezierCurveTo(64, 18, 82, 26, 79, 49); c.quadraticCurveTo(50, 56, 21, 49); c.closePath(); };
    capPath(); p.body(lin(c, '#a8714c', 20, 18, 80, 52, 0.25, 0.12));
    if (!p.sil) {
      c.save(); capPath(); c.clip(); c.beginPath();
      for (let x = 0; x < 110; x += 8) { c.moveTo(x, 14); c.lineTo(x - 40, 60); c.moveTo(x - 40, 14); c.lineTo(x, 60); }
      c.strokeStyle = 'rgba(255,230,200,0.35)'; c.lineWidth = 1.6; c.stroke(); c.restore();
    }
  },
  snail(c, p) {
    const body = '#f6d9b4';
    c.beginPath(); c.moveTo(75, 50); c.lineTo(70, 30); c.moveTo(83, 50); c.lineTo(88, 32); p.stroke(body, 3.4);
    circ(c, 70, 29, 4.6); p.body(body); circ(c, 88, 31, 4.6); p.body(body);
    if (!p.sil) for (const [x, y] of [[71, 29], [89, 31]]) { circ(c, x, y, 2.2); c.fillStyle = PAL.eye; c.fill(); circ(c, x - 0.8, y - 0.8, 0.7); c.fillStyle = '#fff'; c.fill(); }
    c.beginPath();
    c.moveTo(10, 82); c.quadraticCurveTo(12, 74, 24, 74); c.lineTo(66, 74);
    c.bezierCurveTo(66, 60, 68, 46, 78, 46); c.bezierCurveTo(89, 46, 91, 60, 89, 74);
    c.quadraticCurveTo(89, 84, 78, 84); c.lineTo(18, 84); c.quadraticCurveTo(10, 84, 10, 82); c.closePath();
    p.body(lin(c, body, 10, 46, 90, 84, 0.3, 0.1));
    smile(c, p, 79, 61, 3);
    if (!p.sil) { c.fillStyle = PAL.cheek; ell(c, 86, 64, 3.2, 2.1); c.fill(); }
    circ(c, 42, 54, 23); p.body(sh(c, '#eaa6c8', 42, 54, 23));
    if (!p.sil) {
      c.beginPath();
      for (let t = 0; t < 3.3 * PI; t += 0.12) { const r = 2 + t * 1.75; const x = 43 + Math.cos(t) * r, y = 55 + Math.sin(t) * r; t ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.strokeStyle = dark('#eaa6c8', 0.3); c.lineWidth = 2.4; c.stroke();
    }
    p.shine(32, 42, 5, 3, -0.6);
  },
  butterfly(c, p) {
    c.beginPath(); c.moveTo(48, 30); c.bezierCurveTo(46, 20, 40, 14, 34, 15); c.moveTo(52, 30); c.bezierCurveTo(54, 20, 60, 14, 66, 15); p.stroke(DARK, 2);
    circ(c, 34, 15, 3); p.body(DARK); circ(c, 66, 15, 3); p.body(DARK);
    for (const s of [-1, 1]) {
      ell(c, 50 + s * 17, 66, 14, 12.5, s * 0.5); p.body(sh(c, PAL.purple, 50 + s * 17, 66, 14));
      ell(c, 50 + s * 19, 66, 5.5, 4.5, s * 0.5); p.flat(lite(PAL.purple, 0.5));
    }
    for (const s of [-1, 1]) {
      ell(c, 50 + s * 19, 42, 21, 17, s * -0.45); p.body(sh(c, PAL.pink, 50 + s * 19, 42, 21));
      ell(c, 50 + s * 22, 40, 7.5, 6, s * -0.45); p.flat(lite(PAL.pink, 0.55));
      circ(c, 50 + s * 31, 49, 3); p.flat(lite(PAL.yellow, 0.2));
    }
    roundRect(c, 45, 28, 10, 50, 5); p.body(lin(c, '#7d6884', 45, 30, 55, 78, 0.25, 0.1));
    c.save(); c.translate(50, 0); eyes(c, p, 2.2, 34, 1.6); c.restore();
  },
  starstone(c, p) {
    polyRound(c, starPts(50, 54, 40, 22), 8); p.body(sh(c, '#c9c1db', 50, 54, 40));
    if (!p.sil) {
      const r = seeded(5);
      c.fillStyle = dark('#c9c1db', 0.22);
      for (let i = 0; i < 14; i++) { const a = r() * TAU, d = r() * 20; circ(c, 50 + Math.cos(a) * d, 56 + Math.sin(a) * d, 0.8 + r() * 0.9); c.fill(); }
    }
    p.shine(40, 40, 3, 6, 0.6);
    if (!p.sil) {
      c.beginPath(); const x = 72, y = 24, r = 7;
      c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r);
      c.fillStyle = '#fff3a6'; c.fill(); c.strokeStyle = OL; c.lineWidth = 1.6; c.stroke();
    }
  },
  bluebell(c, p) {
    const g = '#86c372';
    c.beginPath(); c.moveTo(40, 88); c.bezierCurveTo(26, 78, 20, 62, 22, 50); c.bezierCurveTo(30, 62, 40, 74, 44, 88); c.closePath(); p.body(lin(c, PAL.leaf, 20, 50, 44, 88));
    c.beginPath(); c.moveTo(52, 88); c.bezierCurveTo(50, 60, 46, 34, 60, 20); c.bezierCurveTo(72, 12, 84, 18, 84, 28); p.stroke(g, 3.6);
    const bells = [[84, 40, 1], [62, 34, 0.9], [46, 50, 0.85]];
    c.beginPath(); c.moveTo(84, 28); c.lineTo(84, 31); c.moveTo(64, 20); c.quadraticCurveTo(64, 24, 62, 25); c.moveTo(50, 38); c.quadraticCurveTo(48, 40, 46, 41); p.stroke(g, 2.4);
    for (const [x, y, s] of bells) {
      c.beginPath();
      c.moveTo(x - 7 * s, y - 8 * s);
      c.bezierCurveTo(x - 9 * s, y - 1 * s, x - 9 * s, y + 6 * s, x - 13 * s, y + 10 * s);
      for (let i = 0; i < 4; i++) { const x0 = x - 13 * s + i * 6.5 * s; c.quadraticCurveTo(x0 + 3.25 * s, y + 13.5 * s, x0 + 6.5 * s, y + 10 * s); }
      c.bezierCurveTo(x + 9 * s, y + 6 * s, x + 9 * s, y - 1 * s, x + 7 * s, y - 8 * s);
      c.quadraticCurveTo(x, y - 13 * s, x - 7 * s, y - 8 * s);
      c.closePath(); p.body(lin(c, '#8fa6ee', x - 10, y - 10, x + 10, y + 12, 0.35, 0.12));
      p.shine(x - 4 * s, y - 2 * s, 1.6 * s, 4 * s, 0.2);
    }
  },
  bear(c, p) { c.save(); c.translate(50, 60); c.scale(0.95, 0.95); head(c, p, 'bear', 'chef'); c.restore(); },
  bunny(c, p) { c.save(); c.translate(50, 63); c.scale(0.92, 0.92); head(c, p, 'bunny'); c.restore(); },
  fox(c, p) { c.save(); c.translate(50, 56); c.scale(1.05, 1.05); head(c, p, 'fox'); c.restore(); },
  cat(c, p) { c.save(); c.translate(51, 56); c.scale(1.02, 1.02); head(c, p, 'cat', 'beret'); c.restore(); },
  puppy(c, p) { c.save(); c.translate(50, 52); c.scale(1.05, 1.05); head(c, p, 'puppy'); c.restore(); },
  apple_teacher(c, p) {
    c.beginPath(); c.moveTo(48, 30); c.lineTo(51, 14); p.stroke(PAL.trunk, 4.5);
    c.beginPath();
    c.moveTo(48, 30); c.bezierCurveTo(38, 20, 14, 23, 15, 50); c.bezierCurveTo(16, 74, 33, 88, 48, 83);
    c.bezierCurveTo(63, 88, 80, 74, 81, 50); c.bezierCurveTo(82, 23, 58, 20, 48, 30); c.closePath();
    p.body(sh(c, PAL.red, 48, 54, 34));
    ell(c, 62, 18, 10, 5, -0.45); p.body(PAL.leaf);
    p.shine(28, 42, 4, 8, 0.45);
    // glasses + face
    if (!p.sil) {
      c.strokeStyle = OL; c.lineWidth = 2;
      for (const s of [-1, 1]) { circ(c, 48 + s * 10, 52, 7); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fill(); c.stroke(); }
      c.beginPath(); c.moveTo(45, 51); c.quadraticCurveTo(48, 48.5, 51, 51); c.stroke();
      for (const s of [-1, 1]) { ell(c, 48 + s * 10, 52.5, 2, 2.4); c.fillStyle = PAL.eye; c.fill(); }
      c.fillStyle = PAL.cheek; ell(c, 33, 63, 4, 2.6); c.fill(); ell(c, 63, 63, 4, 2.6); c.fill();
    }
    smile(c, p, 48, 63, 3.2);
    // pencil leaning on the right
    c.save(); c.translate(76, 66); c.rotate(0.5);
    roundRect(c, -5.5, -24, 11, 34, 2); p.body(lin(c, PAL.yellow, -6, 0, 6, 0, 0.3, 0.1));
    c.beginPath(); c.moveTo(-5.5, 10); c.lineTo(0, 22); c.lineTo(5.5, 10); c.closePath(); p.body('#f6dcb8');
    c.beginPath(); c.moveTo(-1.8, 18); c.lineTo(0, 22); c.lineTo(1.8, 18); c.closePath(); p.flat(DARK);
    roundRect(c, -5.5, -31, 11, 8, 3); p.body(PAL.pink);
    roundRect(c, -5.5, -25, 11, 4, 1); p.body('#c7d0dc');
    c.beginPath(); c.moveTo(0, -20); c.lineTo(0, 9); p.ink(dark(PAL.yellow, 0.15), 1.4);
    c.restore();
  },
  colors(c, p) {
    c.beginPath();
    c.moveTo(50, 18);
    c.bezierCurveTo(78, 18, 90, 38, 88, 56); c.bezierCurveTo(86, 76, 66, 86, 48, 84);
    c.bezierCurveTo(28, 82, 12, 70, 12, 52); c.bezierCurveTo(12, 40, 20, 34, 28, 38);
    c.bezierCurveTo(36, 42, 40, 36, 36, 30); c.bezierCurveTo(32, 22, 40, 18, 50, 18); c.closePath();
    p.body(lin(c, PAL.wood, 12, 18, 88, 86, 0.3, 0.1));
    circ(c, 30, 62, 6); p.part('#fbf5ec');
    for (const [x, y, col] of [[50, 30, PAL.red], [68, 36, PAL.yellow], [76, 54, PAL.green], [66, 71, PAL.blue], [46, 72, PAL.purple], [50, 51, PAL.pink]]) {
      ell(c, x, y, 7.5, 6.5); p.part(col, 2);
      p.shine(x - 2.5, y - 2, 2.2, 1.4, -0.4);
    }
    c.save(); c.translate(26, 80); c.rotate(-0.85);
    roundRect(c, -3, -6, 6, 40, 3); p.body(PAL.trunk);
    c.restore();
  },
  shapes(c, p) {
    roundRect(c, 16, 52, 34, 34, 5); p.body(lin(c, PAL.blue, 16, 52, 50, 86));
    circ(c, 67, 69, 17); p.body(sh(c, PAL.red, 67, 69, 17));
    polyRound(c, [[51, 15], [74, 52], [28, 52]], 5); p.body(lin(c, PAL.yellow, 28, 15, 74, 52, 0.35, 0.12));
    p.shine(23, 60, 2.5, 6); p.shine(60, 61, 4, 2.5, -0.5); p.shine(46, 28, 2, 5, 0.5);
  },
  numbers(c, p) {
    block(c, p, 16, 56, 30, PAL.red, '1');
    block(c, p, 50, 56, 30, PAL.blue, '2');
    block(c, p, 33, 21, 30, PAL.green, '3');
  },
  animals(c, p) {
    const col = '#c99b70';
    c.beginPath();
    c.moveTo(50, 50); c.bezierCurveTo(64, 50, 78, 66, 74, 78); c.bezierCurveTo(70, 88, 58, 82, 50, 82);
    c.bezierCurveTo(42, 82, 30, 88, 26, 78); c.bezierCurveTo(22, 66, 36, 50, 50, 50); c.closePath();
    p.body(sh(c, col, 50, 66, 26));
    for (const [x, y, r] of [[22, 46, -0.5], [38, 30, -0.15], [62, 30, 0.15], [78, 46, 0.5]]) { ell(c, x, y, 8.5, 11, r); p.body(sh(c, col, x, y, 11)); }
    ell(c, 50, 70, 13, 8); p.flat(lite(col, 0.35));
    for (const [x, y, r] of [[22, 46, -0.5], [38, 30, -0.15], [62, 30, 0.15], [78, 46, 0.5]]) { ell(c, x + 0.5, y + 1, 4.5, 6, r); p.flat('#f7b2c4'); }
  },
  letters(c, p) {
    c.save(); c.translate(14, 50); c.rotate(-0.12); block(c, p, 0, 0, 25, PAL.green, 'A'); c.restore();
    block(c, p, 37, 34, 25, PAL.pink, 'B');
    c.save(); c.translate(62, 56); c.rotate(0.1); block(c, p, 0, 0, 25, PAL.orange, 'C'); c.restore();
  },
  kindness(c, p) {
    heartPath(c, 50, 42, 28); p.body(sh(c, '#f47d96', 50, 40, 30));
    p.shine(36, 30, 5, 3, -0.6);
    const skin = PAL.skin[1];
    for (const s of [-1, 1]) {
      c.save(); c.translate(50 + s * 22, 74); c.scale(s, 1);
      c.beginPath();
      c.moveTo(-14, 14); c.bezierCurveTo(-18, 4, -16, -6, -8, -8);
      c.lineTo(12, -10); c.bezierCurveTo(18, -10, 18, -3, 12, -2);
      c.lineTo(10, -2); c.bezierCurveTo(16, 2, 14, 10, 8, 12); c.closePath();
      p.body(lin(c, skin, -14, -10, 14, 14, 0.3, 0.08));
      c.beginPath(); c.moveTo(-4, -8); c.bezierCurveTo(-6, -16, -2, -20, 1, -16); c.lineTo(3, -9); p.body(skin);
      c.beginPath(); c.moveTo(0, 2); c.lineTo(9, 1); c.moveTo(-2, 7); c.lineTo(8, 7); p.ink('rgba(107,87,112,0.4)', 1.3);
      c.restore();
    }
  },
  cupcake(c, p) {
    c.beginPath(); c.moveTo(22, 54); c.lineTo(78, 54); c.lineTo(70, 88); c.lineTo(30, 88); c.closePath();
    p.body(lin(c, '#a9d4f2', 22, 54, 78, 88, 0.3, 0.1));
    c.beginPath(); for (const x of [32, 42, 50, 58, 68]) { c.moveTo(x + (x - 50) * 0.1, 56); c.lineTo(x - (x - 50) * 0.1, 86); }
    p.ink('rgba(255,255,255,0.75)', 2.4);
    for (const [y, w, h] of [[52, 33, 13], [40, 26, 12], [29, 17, 10]]) {
      c.beginPath(); c.ellipse(50, y, w, h, 0, 0, TAU); p.body(sh(c, PAL.pink, 50, y, w));
    }
    c.beginPath(); c.moveTo(52, 16); c.quadraticCurveTo(54, 8, 60, 6); p.stroke('#8fb35c', 2.4);
    circ(c, 50, 19, 7); p.body(sh(c, PAL.red, 50, 19, 7));
    p.shine(47, 16.5, 1.8, 1.2, -0.5);
    if (!p.sil) {
      const cols = [PAL.yellow, PAL.blue, '#ffffff', PAL.green, PAL.purple];
      [[36, 48, 0.4], [44, 56, -0.6], [62, 50, 0.9], [58, 40, -0.3], [42, 37, 1.2], [66, 58, 0.2], [52, 30, 0.6]].forEach(([x, y, r], i) => {
        c.save(); c.translate(x, y); c.rotate(r); roundRect(c, -3, -1.1, 6, 2.2, 1.1); c.fillStyle = cols[i % cols.length]; c.fill(); c.restore();
      });
    }
    p.shine(32, 46, 4, 2.2, -0.3);
  },
  chef_hat(c, p) {
    for (const [x, y, r] of [[30, 44, 17], [70, 44, 17], [50, 32, 21], [40, 52, 12], [60, 52, 12]]) { circ(c, x, y, r); p.body(sh(c, '#ffffff', x - 4, y - 4, r)); }
    c.beginPath(); c.moveTo(28, 58); c.lineTo(72, 58); c.lineTo(70, 84); c.quadraticCurveTo(50, 88, 30, 84); c.closePath(); p.body(lin(c, '#f6f1f8', 28, 58, 72, 86, 0.5, 0.1));
    c.beginPath(); c.moveTo(29.5, 70); c.quadraticCurveTo(50, 74, 70.5, 70); p.ink('#bcd9f2', 4);
    c.beginPath(); for (const x of [40, 50, 60]) { c.moveTo(x, 60); c.lineTo(x, 67); } p.ink('rgba(107,87,112,0.3)', 1.6);
  },
  rainbow(c, p) {
    const cx = 50, cy = 74, R = 38, bands = [PAL.red, PAL.orange, PAL.yellow, PAL.green, PAL.blue, PAL.purple], bw = 4.6;
    const Ri = R - bands.length * bw;
    c.beginPath(); c.arc(cx, cy, R, PI, 0); c.arc(cx, cy, Ri, 0, PI, true); c.closePath(); p.body(bands[0]);
    if (!p.sil) {
      bands.forEach((col, i) => { c.beginPath(); c.arc(cx, cy, R - i * bw - bw / 2, PI, 0); c.strokeStyle = col; c.lineWidth = bw + 0.4; c.stroke(); });
      c.beginPath(); c.arc(cx, cy, R, PI, 0); c.arc(cx, cy, Ri, 0, PI, true); c.closePath(); c.strokeStyle = OL; c.lineWidth = LW; c.stroke();
      c.beginPath(); c.arc(cx, cy, R - 2, PI * 1.15, PI * 1.35); c.strokeStyle = PAL.highlight; c.lineWidth = 1.6; c.stroke();
    }
    for (const x of [cx - R + 13, cx + R - 13]) {
      const pts = [[x - 11, cy + 4, 8], [x + 1, cy - 1, 10.5], [x + 11, cy + 4, 8], [x, cy + 6, 9]];
      if (p.sil) { for (const [a, b, r] of pts) { circ(c, a, b, r); p.body('#fff'); } continue; }
      c.strokeStyle = OL; c.lineWidth = LW * 2;
      for (const [a, b, r] of pts) { circ(c, a, b, r); c.stroke(); }
      for (const [a, b, r] of pts) { circ(c, a, b, r); c.fillStyle = '#ffffff'; c.fill(); }
      ell(c, x - 2, cy + 9, 13, 3); c.fillStyle = 'rgba(211,236,250,0.8)'; c.fill();
    }
  },
};

function stickerShadow(ctx, fn) {
  const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const px = m ? Math.ceil(100 * Math.hypot(m.a, m.b)) : 0;
  if (typeof OffscreenCanvas !== 'function' || !px || px > 2048) {
    ell(ctx, 50, 90, 30, 4); ctx.fillStyle = PAL.shadow; ctx.fill();
    return;
  }
  const oc = new OffscreenCanvas(px, px), o = oc.getContext('2d');
  o.scale(px / 100, px / 100); o.lineJoin = 'round'; o.lineCap = 'round';
  fn(o, pen(o, 'sil', '#564068'));
  ctx.save();
  ctx.globalAlpha = 0.12; ctx.drawImage(oc, 0.6, 3.4, 100, 100);
  ctx.globalAlpha = 0.14; ctx.drawImage(oc, 0.8, 2.2, 100, 100);
  ctx.restore();
}

export function paintSticker(ctx, id, size) {
  const fn = ST[id];
  if (!fn) return;
  ctx.save();
  ctx.scale(size / 100, size / 100);
  // keep the white border + shadow inside the box
  ctx.translate(50, 49); ctx.scale(0.9, 0.9); ctx.translate(-50, -50);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  stickerShadow(ctx, fn);
  ctx.save(); fn(ctx, pen(ctx, 'sil', '#ffffff')); ctx.restore();
  ctx.save(); fn(ctx, pen(ctx, 'art')); ctx.restore();
  ctx.restore();
}

export function paintStickerSlot(ctx, size) {
  ctx.save();
  ctx.scale(size / 100, size / 100);
  roundRect(ctx, 9, 9, 82, 82, 20);
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
  ctx.setLineDash([7, 6]); ctx.lineCap = 'round';
  ctx.strokeStyle = PAL.outlineSoft; ctx.lineWidth = 3; ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `900 40px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(107,87,112,0.22)'; ctx.fillText('?', 50, 53);
  for (const [x, y, r, a] of [[71, 29, 6, 0.5], [29, 70, 4, 0.35], [74, 70, 3, 0.3]]) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fillStyle = `rgba(247,216,89,${a + 0.2})`; ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- illustrations (400×300 design space)
const ILW = 2.2;
function out(c, fill, lw = ILW) { c.fillStyle = fill; c.fill(); c.strokeStyle = OL; c.lineWidth = lw; c.stroke(); }
function flat(c, fill) { c.fillStyle = fill; c.fill(); }
function vgrad(c, y0, y1, stops) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
function cloud(c, x, y, s) {
  const pts = [[x - 20 * s, y + 2 * s, 12 * s], [x - 4 * s, y - 8 * s, 16 * s], [x + 15 * s, y - 2 * s, 13 * s], [x + 26 * s, y + 5 * s, 8 * s], [x, y + 6 * s, 12 * s]];
  c.strokeStyle = PAL.outlineSoft; c.lineWidth = ILW * 1.6;
  for (const [a, b, r] of pts) { circ(c, a, b, r); c.stroke(); }
  c.fillStyle = '#ffffff';
  for (const [a, b, r] of pts) { circ(c, a, b, r); c.fill(); }
  ell(c, x + 2 * s, y + 10 * s, 26 * s, 4 * s); flat(c, 'rgba(211,236,250,0.7)');
}
function hillPath(c, y, amp, waves, phase) {
  c.beginPath(); c.moveTo(-10, 310); c.lineTo(-10, y);
  for (let x = -10; x <= 410; x += 10) c.lineTo(x, y - Math.sin((x / 400) * waves * PI + phase) * amp);
  c.lineTo(410, 310); c.closePath();
}
function tree(c, x, y, s, col = PAL.leaf) {
  ell(c, x, y, 16 * s, 4 * s); flat(c, PAL.shadow);
  roundRect(c, x - 4 * s, y - 24 * s, 8 * s, 25 * s, 3 * s); out(c, PAL.trunk);
  const pts = [[x - 12 * s, y - 32 * s, 13 * s], [x + 12 * s, y - 32 * s, 13 * s], [x, y - 46 * s, 17 * s], [x, y - 30 * s, 14 * s]];
  c.strokeStyle = OL; c.lineWidth = ILW * 2;
  for (const [a, b, r] of pts) { circ(c, a, b, r); c.stroke(); }
  for (const [a, b, r] of pts) { circ(c, a, b, r); c.fillStyle = sh(c, col, x, y - 38 * s, 24 * s); c.fill(); }
  ell(c, x - 7 * s, y - 50 * s, 5 * s, 3 * s, -0.5); flat(c, PAL.highlight);
}
function flower(c, x, y, col, s = 1) {
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 8 * s); c.strokeStyle = PAL.leafDark; c.lineWidth = 1.6 * s; c.stroke();
  for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5; circ(c, x + Math.cos(a) * 3 * s, y - 9 * s + Math.sin(a) * 3 * s, 2.4 * s); flat(c, col); }
  circ(c, x, y - 9 * s, 1.6 * s); flat(c, PAL.yellow);
}
function house(c, x, y, w, h, wall, roof, seed) {
  const r = seeded(seed);
  ell(c, x, y + 1, w * 0.62, 5); flat(c, PAL.shadow);
  if (r() > 0.4) { roundRect(c, x + w * 0.18, y - h - w * 0.42, 9, 18, 2); out(c, PAL.brick); }
  roundRect(c, x - w / 2, y - h, w, h, 4); out(c, lin(c, wall, x - w / 2, y - h, x + w / 2, y, 0.3, 0.08));
  polyRound(c, [[x - w / 2 - 7, y - h + 2], [x, y - h - w * 0.5], [x + w / 2 + 7, y - h + 2]], 5); out(c, lin(c, roof, x - w / 2, y - h - w * 0.5, x + w / 2, y - h, 0.3, 0.12));
  roundRect(c, x - 7, y - 22, 14, 22, 6); out(c, PAL.door);
  circ(c, x + 3.5, y - 11, 1.2); flat(c, OL);
  for (const dx of [-w * 0.3, w * 0.3]) {
    roundRect(c, x + dx - 6, y - h + 10, 12, 12, 3); out(c, '#fff0b3');
    c.beginPath(); c.moveTo(x + dx, y - h + 10); c.lineTo(x + dx, y - h + 22); c.moveTo(x + dx - 6, y - h + 16); c.lineTo(x + dx + 6, y - h + 16);
    c.strokeStyle = OL; c.lineWidth = 1.2; c.stroke();
  }
}
function critter(c, kind, x, y, s, acc) {
  const A = ANIMAL[kind];
  c.save(); c.translate(x, y); c.scale(s, s);
  const lw = ILW / s;
  ell(c, 0, 0, 22, 5); flat(c, PAL.shadow);
  // tails
  if (kind === 'fox') { ell(c, 20, -12, 9, 18, 0.9); out(c, A.fur, lw); ell(c, 31, -4, 5, 6, 0.9); out(c, A.light, lw); }
  if (kind === 'cat') { c.beginPath(); c.moveTo(14, -6); c.bezierCurveTo(30, -6, 30, -26, 24, -32); c.lineCap = 'round'; c.strokeStyle = OL; c.lineWidth = 6 + lw; c.stroke(); c.strokeStyle = A.fur; c.lineWidth = 6 - lw; c.stroke(); }
  if (kind === 'puppy') { c.beginPath(); c.moveTo(14, -8); c.quadraticCurveTo(26, -12, 26, -24); c.lineCap = 'round'; c.strokeStyle = OL; c.lineWidth = 5 + lw; c.stroke(); c.strokeStyle = A.fur; c.lineWidth = 5 - lw; c.stroke(); }
  if (kind === 'bunny') { circ(c, 17, -8, 6); out(c, '#ffffff', lw); }
  if (kind === 'bear') { circ(c, 16, -8, 5); out(c, A.fur, lw); }
  ell(c, 0, -20, 19, 21); out(c, sh(c, A.fur, 0, -20, 21), lw);
  ell(c, 0, -16, 11, 13); flat(c, A.light === '#ffffff' ? '#f6efe9' : A.light);
  for (const s2 of [-1, 1]) {
    ell(c, s2 * 15, -24, 5, 9.5, s2 * 0.45); out(c, A.fur, lw);
    ell(c, s2 * 9, -2, 7.5, 4.5); out(c, kind === 'puppy' || kind === 'bear' ? A.light : A.fur, lw);
  }
  c.translate(0, -50); c.scale(0.8, 0.8);
  head(c, pen(c, 'art', '#fff', lw / 0.8), kind, acc);
  c.restore();
}
function bunting(c, x0, x1, y, sag, cols) {
  c.beginPath(); c.moveTo(x0, y); c.quadraticCurveTo((x0 + x1) / 2, y + sag * 2, x1, y);
  c.strokeStyle = OL; c.lineWidth = 1.6; c.stroke();
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, yy = y + sag * 2 * 2 * t * (1 - t);
    polyRound(c, [[x - 9, yy - 1], [x + 9, yy - 1], [x, yy + 17]], 2); out(c, cols[i % cols.length], 1.6);
  }
}
function balloon(c, x, y, col, len) {
  c.beginPath(); c.moveTo(x, y + 20); c.bezierCurveTo(x - 6, y + 20 + len * 0.3, x + 6, y + 20 + len * 0.6, x, y + 20 + len);
  c.strokeStyle = OL; c.lineWidth = 1.2; c.stroke();
  c.beginPath(); c.moveTo(x - 3, y + 22); c.lineTo(x, y + 18); c.lineTo(x + 3, y + 22); c.closePath(); out(c, col, 1.4);
  ell(c, x, y, 15, 19); out(c, sh(c, col, x, y, 19));
  ell(c, x - 5, y - 7, 3, 6, 0.5); flat(c, PAL.highlight);
}
function cupcakeSmall(c, x, y, s, top) {
  c.save(); c.translate(x, y); c.scale(s, s);
  const lw = ILW / s;
  c.beginPath(); c.moveTo(-12, -14); c.lineTo(12, -14); c.lineTo(9, 0); c.lineTo(-9, 0); c.closePath(); out(c, '#a9d4f2', lw);
  ell(c, 0, -16, 14, 6); out(c, sh(c, top, 0, -16, 14), lw);
  ell(c, 0, -21, 9, 5); out(c, sh(c, top, 0, -21, 9), lw);
  circ(c, 0, -27, 3.5); out(c, PAL.red, lw);
  c.restore();
}
function sun(c, x, y, r, faceOn) {
  for (const [k, a] of [[2.2, 0.12], [1.6, 0.2], [1.25, 0.3]]) { circ(c, x, y, r * k); flat(c, `rgba(255,226,140,${a})`); }
  circ(c, x, y, r); out(c, sh(c, '#ffd66b', x, y, r));
  if (faceOn) {
    for (const s of [-1, 1]) { ell(c, x + s * r * 0.3, y - r * 0.08, r * 0.07, r * 0.09); flat(c, PAL.eye); ell(c, x + s * r * 0.5, y + r * 0.2, r * 0.13, r * 0.08); flat(c, PAL.cheek); }
    c.beginPath(); c.arc(x, y + r * 0.08, r * 0.17, 0.15 * PI, 0.85 * PI); c.strokeStyle = PAL.eye; c.lineWidth = 2; c.stroke();
  }
}
function birds(c, list) {
  c.beginPath();
  for (const [x, y, s] of list) { c.moveTo(x - 6 * s, y - 2 * s); c.quadraticCurveTo(x - 3 * s, y - 5 * s, x, y); c.quadraticCurveTo(x + 3 * s, y - 5 * s, x + 6 * s, y - 2 * s); }
  c.strokeStyle = OL; c.lineWidth = 1.8; c.stroke();
}

const SCENE = {
  town_morning(c) {
    c.fillStyle = vgrad(c, 0, 210, ['#cfdcf6', '#f6d6e2', '#ffe6c4']); c.fillRect(0, 0, 400, 300);
    sun(c, 205, 168, 40, false);
    cloud(c, 80, 60, 1); cloud(c, 320, 45, 0.8); cloud(c, 250, 100, 0.55);
    birds(c, [[140, 78, 1], [156, 70, 0.8], [292, 92, 0.9]]);
    hillPath(c, 182, 10, 3, 0.4); out(c, PAL.hillFar, 1.8);
    hillPath(c, 210, 7, 2, 1.2); out(c, vgrad(c, 200, 300, [PAL.grassLight, PAL.grass]), 1.8);
    // path
    c.beginPath(); c.moveTo(178, 300); c.bezierCurveTo(186, 268, 222, 256, 205, 232); c.lineTo(222, 232); c.bezierCurveTo(250, 258, 222, 274, 240, 300); c.closePath(); out(c, PAL.path, 1.8);
    tree(c, 22, 226, 0.9, PAL.leafDark); tree(c, 384, 230, 1);
    house(c, 72, 228, 56, 44, PAL.wallCream, PAL.roofPink, 1);
    house(c, 145, 236, 50, 40, PAL.wallPeach, PAL.roofBlue, 2);
    house(c, 285, 234, 54, 42, '#eef7ff', PAL.roofYellow, 3);
    house(c, 345, 226, 46, 38, PAL.wallCream, PAL.roofLilac, 4);
    tree(c, 240, 236, 0.7, PAL.blossom);
    const r = seeded(21);
    for (let i = 0; i < 26; i++) { const x = r() * 400, y = 250 + r() * 48; if (Math.abs(x - 212) < 34) continue; flower(c, x, y, [PAL.pink, '#ffffff', PAL.yellow, PAL.purple][i % 4], 0.8 + r() * 0.4); }
  },
  bakery_party(c) {
    c.fillStyle = PAL.wallBakery; c.fillRect(0, 0, 400, 300);
    c.fillStyle = 'rgba(255,255,255,0.35)'; for (let x = 0; x < 400; x += 36) c.fillRect(x, 0, 18, 300);
    // window
    roundRect(c, 150, 36, 100, 80, 40); out(c, '#ffffff');
    roundRect(c, 158, 44, 84, 66, 34); flat(c, vgrad(c, 44, 110, [PAL.sky, '#eaf6fd']));
    cloud(c, 188, 82, 0.45);
    c.beginPath(); c.moveTo(200, 44); c.lineTo(200, 110); c.moveTo(158, 80); c.lineTo(242, 80); c.strokeStyle = '#ffffff'; c.lineWidth = 4; c.stroke();
    bunting(c, -10, 410, 10, 18, [PAL.yellow, PAL.blue, PAL.pink, PAL.green, PAL.purple]);
    balloon(c, 48, 82, PAL.red, 60); balloon(c, 80, 66, PAL.yellow, 70); balloon(c, 330, 70, PAL.blue, 66); balloon(c, 362, 92, PAL.purple, 56);
    // friends behind the table
    critter(c, 'bunny', 66, 228, 0.95);
    critter(c, 'bear', 148, 220, 1.0, 'chef');
    critter(c, 'cat', 346, 228, 0.95, 'beret');
    // table
    c.fillStyle = PAL.wood; c.fillRect(0, 262, 400, 40);
    roundRect(c, 20, 200, 360, 14, 6); out(c, '#fffaf3');
    c.beginPath(); c.moveTo(24, 212); c.lineTo(376, 212); c.lineTo(376, 254);
    for (let x = 376; x > 24; x -= 22) c.quadraticCurveTo(x - 11, 266, x - 22, 254);
    c.closePath(); out(c, vgrad(c, 212, 262, ['#fffaf3', '#f6e9f2']));
    c.fillStyle = 'rgba(245,154,192,0.55)'; for (let x = 46; x < 376; x += 22) { circ(c, x, 236, 3); c.fill(); }
    // cake
    c.save(); c.translate(56, 0);
    ell(c, 200, 206, 50, 9); out(c, '#ffffff');
    roundRect(c, 162, 162, 76, 40, 8); out(c, lin(c, '#fbd3e0', 162, 162, 238, 202, 0.3, 0.08));
    roundRect(c, 176, 128, 48, 36, 8); out(c, lin(c, '#fff3d9', 176, 128, 224, 164, 0.3, 0.06));
    c.beginPath(); c.moveTo(162, 172);
    for (let x = 162; x < 238; x += 12.6) c.quadraticCurveTo(x + 6.3, 184, x + 12.6, 172);
    c.lineTo(238, 166); c.quadraticCurveTo(238, 162, 230, 162); c.lineTo(170, 162); c.quadraticCurveTo(162, 162, 162, 166); c.closePath(); out(c, '#ffffff', 1.8);
    for (const x of [182, 200, 218]) { circ(c, x, 125, 5); out(c, sh(c, PAL.red, x, 125, 5), 1.8); }
    for (const [x, col] of [[190, PAL.blue], [210, PAL.yellow]]) {
      roundRect(c, x - 2.5, 102, 5, 20, 2); out(c, col, 1.6);
      c.beginPath(); c.moveTo(x, 88); c.quadraticCurveTo(x + 5, 96, x, 100); c.quadraticCurveTo(x - 5, 96, x, 88); out(c, PAL.orange, 1.4);
    }
    c.restore();
    cupcakeSmall(c, 108, 214, 1.0, PAL.purple); cupcakeSmall(c, 194, 211, 0.85, '#ffffff');
    cupcakeSmall(c, 312, 211, 0.85, PAL.yellow); cupcakeSmall(c, 382, 214, 1.0, PAL.green);
    const r = seeded(9);
    for (let i = 0; i < 30; i++) {
      const x = r() * 400, y = 30 + r() * 150;
      if (x > 140 && x < 260 && y > 30 && y < 125) continue;
      c.save(); c.translate(x, y); c.rotate(r() * PI); roundRect(c, -3.5, -1.4, 7, 2.8, 1.4); c.fillStyle = [PAL.yellow, PAL.blue, PAL.green, PAL.purple, PAL.orange][i % 5]; c.fill(); c.restore();
    }
  },
  rainbow_school(c) {
    c.fillStyle = vgrad(c, 0, 220, ['#bfe2f8', '#e3f3fc']); c.fillRect(0, 0, 400, 300);
    const bands = [PAL.red, PAL.orange, PAL.yellow, PAL.green, PAL.blue, PAL.purple];
    bands.forEach((col, i) => { c.beginPath(); c.arc(200, 230, 178 - i * 11, PI, 0); c.strokeStyle = col; c.lineWidth = 11.5; c.globalAlpha = 0.85; c.stroke(); c.globalAlpha = 1; });
    cloud(c, 40, 205, 1.2); cloud(c, 362, 205, 1.2);
    cloud(c, 300, 52, 0.6);
    hillPath(c, 214, 8, 2, 0.3); out(c, vgrad(c, 205, 300, [PAL.grassLight, PAL.grass]), 1.8);
    // school
    ell(c, 200, 246, 110, 8); flat(c, PAL.shadow);
    roundRect(c, 108, 150, 184, 96, 6); out(c, lin(c, PAL.wallSchool, 108, 150, 292, 246, 0.4, 0.06));
    polyRound(c, [[98, 154], [130, 124], [270, 124], [302, 154]], 5); out(c, lin(c, PAL.roofPink, 98, 124, 302, 154, 0.3, 0.1));
    roundRect(c, 172, 96, 56, 60, 5); out(c, lin(c, '#fff6e8', 172, 96, 228, 156, 0.3, 0.06));
    polyRound(c, [[164, 100], [200, 64], [236, 100]], 5); out(c, lin(c, PAL.roofPink, 164, 64, 236, 100, 0.3, 0.1));
    circ(c, 200, 120, 13); out(c, '#ffffff');
    c.beginPath(); c.moveTo(200, 120); c.lineTo(200, 111); c.moveTo(200, 120); c.lineTo(206, 123); c.strokeStyle = OL; c.lineWidth = 2; c.stroke();
    c.beginPath(); c.moveTo(200, 64); c.lineTo(200, 44); c.strokeStyle = OL; c.lineWidth = 2; c.stroke();
    c.beginPath(); c.moveTo(200, 44); c.lineTo(222, 50); c.lineTo(200, 57); c.closePath(); out(c, PAL.yellow, 1.8);
    roundRect(c, 182, 192, 36, 54, 16); out(c, PAL.roofMint);
    c.beginPath(); c.moveTo(200, 194); c.lineTo(200, 246); c.strokeStyle = OL; c.lineWidth = 1.6; c.stroke();
    for (const x of [126, 238]) for (const y of [168, 206]) {
      if (y === 206 && x === 126) { /* noticeboard */ roundRect(c, x, y, 36, 26, 4); out(c, '#fff0b3'); c.fillStyle = PAL.red; c.fillRect(x + 6, y + 6, 8, 6); c.fillStyle = PAL.blue; c.fillRect(x + 18, y + 8, 10, 4); c.fillStyle = PAL.green; c.fillRect(x + 8, y + 15, 14, 4); continue; }
      roundRect(c, x, y, 36, 26, 5); out(c, PAL.window);
      c.beginPath(); c.moveTo(x + 18, y); c.lineTo(x + 18, y + 26); c.strokeStyle = OL; c.lineWidth = 1.4; c.stroke();
      ell(c, x + 9, y + 8, 4, 2, -0.5); flat(c, PAL.highlight);
    }
    // path + flowers + trees
    c.beginPath(); c.moveTo(184, 246); c.lineTo(216, 246); c.bezierCurveTo(230, 270, 238, 284, 246, 300); c.lineTo(156, 300); c.bezierCurveTo(166, 284, 172, 268, 184, 246); c.closePath(); out(c, PAL.path, 1.8);
    tree(c, 58, 258, 1.05); tree(c, 344, 262, 1.1, PAL.leafDark);
    const r = seeded(4);
    for (let i = 0; i < 24; i++) { const x = r() * 400, y = 256 + r() * 42; if (x > 140 && x < 262) continue; flower(c, x, y, bands[i % 6], 0.9); }
    birds(c, [[96, 70, 1], [112, 62, 0.8]]);
  },
  picnic_friends(c) {
    c.fillStyle = vgrad(c, 0, 200, ['#bfe2f8', '#eef8fd']); c.fillRect(0, 0, 400, 300);
    sun(c, 340, 54, 28, true);
    cloud(c, 90, 52, 0.9); cloud(c, 230, 34, 0.6);
    hillPath(c, 150, 16, 1.6, 0.2); out(c, PAL.hillFar, 1.8);
    c.beginPath(); c.moveTo(-10, 310); c.lineTo(-10, 196); c.bezierCurveTo(100, 160, 300, 160, 410, 196); c.lineTo(410, 310); c.closePath();
    out(c, vgrad(c, 170, 300, [PAL.grassLight, PAL.grass]), 1.8);
    tree(c, 44, 196, 1.5, PAL.leafDark);
    // gingham blanket (perspective quad)
    const q = [[108, 206], [292, 206], [352, 288], [48, 288]];
    const at = (u, v) => { const top = [q[0][0] + (q[1][0] - q[0][0]) * u, q[0][1]], bot = [q[3][0] + (q[2][0] - q[3][0]) * u, q[3][1]]; return [top[0] + (bot[0] - top[0]) * v, top[1] + (bot[1] - top[1]) * v]; };
    c.beginPath(); q.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); out(c, '#ffffff');
    const N = 10, M = 6;
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const k = (i % 2 === 0) + (j % 2 === 0);
      if (!k) continue;
      const a = at(i / N, j / M), b = at((i + 1) / N, j / M), d = at((i + 1) / N, (j + 1) / M), e = at(i / N, (j + 1) / M);
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.lineTo(e[0], e[1]); c.closePath();
      flat(c, k === 2 ? 'rgba(239,111,108,0.75)' : 'rgba(239,111,108,0.38)');
    }
    c.beginPath(); q.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.strokeStyle = OL; c.lineWidth = ILW; c.stroke();
    // friends on the back edge
    critter(c, 'bunny', 140, 214, 0.78);
    critter(c, 'puppy', 200, 206, 0.74);
    critter(c, 'cat', 262, 214, 0.78);
    // food
    ell(c, 200, 238, 26, 7); flat(c, PAL.shadow);
    c.beginPath(); c.moveTo(178, 214); c.quadraticCurveTo(200, 188, 222, 214); c.strokeStyle = OL; c.lineWidth = 6.5; c.stroke(); c.strokeStyle = PAL.woodDark; c.lineWidth = 3.5; c.stroke();
    c.beginPath(); c.moveTo(174, 214); c.lineTo(226, 214); c.lineTo(220, 238); c.quadraticCurveTo(200, 242, 180, 238); c.closePath(); out(c, lin(c, PAL.wood, 174, 214, 226, 240, 0.3, 0.1));
    c.beginPath(); for (const y of [222, 230]) { c.moveTo(177, y); c.lineTo(223, y); } c.strokeStyle = PAL.woodLine; c.lineWidth = 1.4; c.stroke();
    roundRect(c, 172, 210, 56, 7, 3); out(c, PAL.woodDark);
    c.save(); c.translate(128, 222); paintDish(c, 'board', ['bread', 'strawberry', 'banana'], ['cut'], 52, { plate: true }); c.restore();
    c.save(); c.translate(222, 234); paintDish(c, 'bowl', ['apple', 'grapes', 'banana', 'strawberry'], ['cut', 'mix'], 50, { plate: true }); c.restore();
    cupcakeSmall(c, 170, 262, 0.75, PAL.pink);
    // friends at the sides
    critter(c, 'bear', 82, 270, 0.92);
    critter(c, 'fox', 322, 272, 0.92);
    const r = seeded(17);
    for (let i = 0; i < 18; i++) { const x = r() * 400, y = 196 + r() * 100; if (x > 40 && x < 360 && y > 200 && y < 292) continue; flower(c, x, y, [PAL.yellow, PAL.pink, '#ffffff', PAL.purple][i % 4], 0.9); }
  },
};

export function paintIllustration(ctx, id, w, h) {
  if (picture(ctx,'illustration.'+id,w,h)) return;
  const fn = SCENE[id];
  if (!fn) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  const k = Math.max(w / 400, h / 300);
  ctx.translate((w - 400 * k) / 2, (h - 300 * k) / 2);
  ctx.scale(k, k);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  fn(ctx);
  ctx.restore();
}
