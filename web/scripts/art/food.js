import { picture } from './raster.js';
import { FILES } from './atlas.js';

function recipeKey(container, ingredients, steps) {
  return [container, [...ingredients].sort().join('+'), [...steps].sort().join('+')].join('.');
}
const plated = new Map();
for (const id of Object.keys(FILES).filter(id => id.startsWith('dish.'))) {
  const [, vessel, ingredients, steps] = id.split('.');
  plated.set(recipeKey(vessel, ingredients.split('+'), steps.split('+')), id);
}
/**
 * food.js — procedural food art for the cafe / cooking activity (Canvas 2D only).
 *
 * Every painter draws centred in a size×size box whose origin is the top-left (0,0) of the
 * current transform, and leaves ctx state unchanged.
 *
 *   export const INGREDIENTS  // 16 ingredient ids (see below)
 *   export const CONTAINERS   // ['board','bowl','pan','pot']
 *   export const TOOLS        // ['cut','mix','cook'] — knife, whisk + wooden spoon, stove flame
 *   export function paintIngredient(ctx, id, size)
 *   export function paintContainer(ctx, id, size)
 *   export function paintTool(ctx, id, size)
 *   export function paintProduce(ctx, crop, size)
 *   export function paintDish(ctx, container, ingredients, steps, size, opts = {})
 *     container   one of CONTAINERS
 *     ingredients ingredient ids in the order added (repeats allowed, first 6 used)
 *     steps       done steps, subset of TOOLS
 *     opts.plate  draw the food served on a plate instead of in the container
 *     opts.size   overrides `size` when given
 *   Special cases: board+bread → sandwich ('cut' → two triangle halves); bowl → fruit salad
 *   ('cut' → chopped, 'mix' → tossed); pan+flour/egg/milk → batter ('mix' → smooth,
 *   'cook' → pancake stack, honey drizzle); pot → raw food in water, 'cook' → steaming soup
 *   tinted by its ingredients. Every other combination is a cheerful arrangement.
 *
 * Internally everything is drawn in a 100×100 unit box and scaled to `size`.
 */
import { PAL, roundRect, seeded } from './palette.js';

export const INGREDIENTS = ['bread', 'strawberry', 'banana', 'apple', 'grapes', 'blueberry', 'lettuce', 'tomato', 'cucumber', 'cheese', 'egg', 'flour', 'milk', 'honey', 'carrot', 'potato'];
export const CONTAINERS = ['board', 'bowl', 'pan', 'pot'];
export const TOOLS = ['cut', 'mix', 'cook'];

const TAU = Math.PI * 2;
const PI = Math.PI;
const OL = PAL.outline;
const LW = 2.6; // outline width in the 100-unit box
const PIECE_LW = 2; // outline width of food pieces inside dishes

// ---------------------------------------------------------------- colour + path helpers
function rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const lite = (c, t = 0.4) => mix(c, '#ffffff', t);
const dark = (c, t = 0.2) => mix(c, OL, t);
const tint = (o, c) => (o.cook ? mix(c, '#d38b45', 0.3) : c);

function ell(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); }
function circ(ctx, x, y, r) { ell(ctx, x, y, r, r); }
function flat(ctx, fill) { ctx.fillStyle = fill; ctx.fill(); }
function out(ctx, fill, lw) { ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = lw; ctx.stroke(); }
function shine(ctx, x, y, rx, ry, rot = 0) { ell(ctx, x, y, rx, ry, rot); flat(ctx, PAL.highlight); }
function shadow(ctx, x, y, rx, ry) { ell(ctx, x, y, rx, ry); flat(ctx, PAL.shadow); }

// Soft "lit from the top-left" radial fill.
function sh(ctx, c, x, y, r) {
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.05, x - r * 0.1, y - r * 0.1, r * 1.3);
  g.addColorStop(0, lite(c, 0.45));
  g.addColorStop(0.45, c);
  g.addColorStop(1, dark(c, 0.22));
  return g;
}
// Linear light→dark fill between two points.
function lin(ctx, c, x0, y0, x1, y1, a = 0.35, b = 0.15) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, lite(c, a));
  g.addColorStop(0.5, c);
  g.addColorStop(1, dark(c, b));
  return g;
}
// Thick outlined stick (stems, handles).
function stick(ctx, x0, y0, x1, y1, w, c, lw) {
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
  ctx.lineCap = 'round';
  ctx.strokeStyle = OL; ctx.lineWidth = w + lw; ctx.stroke();
  ctx.strokeStyle = c; ctx.lineWidth = Math.max(0.5, w - lw); ctx.stroke();
}
// Union of circles with a single outer outline.
function blob(ctx, circles, fill, lw) {
  ctx.strokeStyle = OL; ctx.lineWidth = lw * 2;
  for (const [x, y, r] of circles) { circ(ctx, x, y, r); ctx.stroke(); }
  ctx.fillStyle = fill;
  for (const [x, y, r] of circles) { circ(ctx, x, y, r); ctx.fill(); }
}
function polyRound(ctx, pts, r) {
  const n = pts.length;
  const m = [(pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2];
  ctx.beginPath(); ctx.moveTo(m[0], m[1]);
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; ctx.arcTo(a[0], a[1], b[0], b[1], r); }
  ctx.closePath();
}
function starPath(ctx, x, y, ro, ri, n = 5, rot = -PI / 2, sy = 1) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro, a = rot + (i * PI) / n;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * sy;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath();
}
function ruffle(ctx, x, y, rx, ry, bumps, amp, phase = 0) {
  ctx.beginPath();
  const N = 120;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * TAU;
    const k = 1 - amp + amp * Math.abs(Math.sin((bumps * t) / 2 + phase));
    const px = x + Math.cos(t) * rx * k, py = y + Math.sin(t) * ry * k;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath();
}
function face(ctx, x, y, s = 1) {
  ctx.save();
  ctx.fillStyle = PAL.cheek;
  ell(ctx, x - 9 * s, y + 3.2 * s, 3.4 * s, 2.2 * s); ctx.fill();
  ell(ctx, x + 9 * s, y + 3.2 * s, 3.4 * s, 2.2 * s); ctx.fill();
  ctx.fillStyle = PAL.eye;
  ell(ctx, x - 5.5 * s, y, 1.9 * s, 2.3 * s); ctx.fill();
  ell(ctx, x + 5.5 * s, y, 1.9 * s, 2.3 * s); ctx.fill();
  ctx.fillStyle = '#ffffff';
  circ(ctx, x - 6.1 * s, y - 0.9 * s, 0.7 * s); ctx.fill();
  circ(ctx, x + 4.9 * s, y - 0.9 * s, 0.7 * s); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y + 1.3 * s, 2.5 * s, 0.2 * PI, 0.8 * PI);
  ctx.strokeStyle = PAL.eye; ctx.lineWidth = 1.3 * s; ctx.lineCap = 'round'; ctx.stroke();
  ctx.restore();
}
function sparkle(ctx, x, y, r, lw) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.closePath();
  out(ctx, '#fff3a6', lw);
}
function steam(ctx, x, y, h, lw) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x - 6, y - h * 0.33, x + 6, y - h * 0.62, x, y - h);
  ctx.lineCap = 'round';
  ctx.strokeStyle = PAL.outlineSoft; ctx.lineWidth = 5 + lw; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 5 - lw * 0.4; ctx.stroke();
}

// ---------------------------------------------------------------- ingredient colours
const COL = {
  crust: '#e8a862', crumb: '#fde8c2',
  strawberry: '#f2667a', banana: '#f8d95a', apple: PAL.red, grape: '#a982dd', blueberry: '#6a9de6',
  lettuce: '#8fd07a', tomato: '#f4704f', cucumber: '#72c467', cheese: '#f8d455', egg: '#fdf1dc',
  sack: '#f6e8cf', milk: '#ffffff', honey: '#f6b23a', carrot: '#f79a45', potato: '#e0b47c',
  leaf: PAL.green, stem: PAL.trunk, batter: '#fbe2a6', golden: '#f4c06a', goldenSide: '#df9c4f',
  water: '#bfe6f5',
};
// Colour each ingredient lends to a soup / generic layer.
const SOUP = {
  bread: '#efcf98', strawberry: '#f58a99', banana: '#f9e48e', apple: '#f7c6a0', grapes: '#c3a2e6',
  blueberry: '#8fb3ec', lettuce: '#a3d98c', tomato: '#f2775a', cucumber: '#a9dc8f', cheese: '#f9de7a',
  egg: '#fbe7a1', flour: '#f6ecd8', milk: '#fff6e6', honey: '#f7c14d', carrot: '#f6a04d', potato: '#efd9a6',
};
const FRUIT = new Set(['strawberry', 'banana', 'apple', 'grapes', 'blueberry']);
const BATTER = new Set(['flour', 'egg', 'milk']);
const LIQUID = new Set(['milk', 'honey', 'flour']);

// ---------------------------------------------------------------- whole ingredients
// Each painter draws inside the 100-unit box (ground line ≈ y 87). o = { lw, face, cook }.
function slicePath(ctx, cx, top, w, h) {
  const b = top + h, l = cx - w * 0.42, r = cx + w * 0.42, s = top + h * 0.4, rc = Math.min(5, h * 0.18);
  ctx.beginPath();
  ctx.moveTo(l, b - rc);
  ctx.lineTo(l, s);
  ctx.bezierCurveTo(cx - w * 0.62, top + h * 0.28, cx - w * 0.5, top - h * 0.02, cx - w * 0.18, top + h * 0.04);
  ctx.quadraticCurveTo(cx, top - h * 0.01, cx + w * 0.18, top + h * 0.04);
  ctx.bezierCurveTo(cx + w * 0.5, top - h * 0.02, cx + w * 0.62, top + h * 0.28, r, s);
  ctx.lineTo(r, b - rc); ctx.quadraticCurveTo(r, b, r - rc, b);
  ctx.lineTo(l + rc, b); ctx.quadraticCurveTo(l, b, l, b - rc);
  ctx.closePath();
}
function calyx(ctx, x, y, s, c, lw) {
  const angs = [200, 160, 125, 55, 20, -20];
  for (const d of angs) {
    const a = (d * PI) / 180;
    ell(ctx, x + Math.cos(a) * 8 * s, y + Math.sin(a) * 4 * s + 1 * s, 8.5 * s, 3.6 * s, a);
    out(ctx, c, lw);
  }
  ell(ctx, x, y - 1 * s, 6 * s, 3.5 * s); out(ctx, c, lw);
  stick(ctx, x, y - 2 * s, x + 2 * s, y - 11 * s, 4 * s, dark(c, 0.1), lw);
}

const ING = {
  bread(ctx, o) {
    slicePath(ctx, 50, 18, 66, 68);
    out(ctx, lin(ctx, tint(o, COL.crust), 25, 20, 75, 86), o.lw);
    slicePath(ctx, 50, 25, 52, 55);
    flat(ctx, tint(o, COL.crumb));
    ctx.fillStyle = tint(o, '#f4d6a6');
    for (const [x, y, r] of [[36, 40, 2], [62, 38, 1.6], [38, 73, 1.6], [64, 71, 2.2], [51, 33, 1.4], [70, 54, 1.3]]) { circ(ctx, x, y, r); ctx.fill(); }
    shine(ctx, 31, 32, 3, 6, 0.5);
    if (o.face) face(ctx, 50, 56);
  },
  strawberry(ctx, o) {
    const c = tint(o, COL.strawberry);
    ctx.beginPath();
    ctx.moveTo(50, 88);
    ctx.bezierCurveTo(30, 84, 17, 62, 21, 47);
    ctx.bezierCurveTo(24, 34, 40, 32, 50, 35);
    ctx.bezierCurveTo(60, 32, 76, 34, 79, 47);
    ctx.bezierCurveTo(83, 62, 70, 84, 50, 88);
    ctx.closePath();
    out(ctx, sh(ctx, c, 50, 58, 34), o.lw);
    ctx.fillStyle = '#fff0a6';
    for (const [x, y, r] of [[31, 49, -0.4], [69, 49, 0.4], [27, 61, -0.3], [73, 61, 0.3], [35, 72, -0.4], [65, 72, 0.4], [50, 81, 0], [42, 46, -0.2], [58, 46, 0.2]]) { ell(ctx, x, y, 1.4, 2.3, r); ctx.fill(); }
    shine(ctx, 31, 55, 3.5, 6.5, 0.4);
    calyx(ctx, 50, 36, 1, tint(o, COL.leaf), o.lw);
    if (o.face) face(ctx, 50, 61);
  },
  banana(ctx, o) {
    const c = tint(o, COL.banana);
    ctx.beginPath();
    ctx.moveTo(17, 40);
    ctx.bezierCurveTo(16, 80, 64, 92, 85, 60);
    ctx.lineTo(87, 54);
    ctx.bezierCurveTo(70, 70, 36, 68, 27, 38);
    ctx.closePath();
    out(ctx, lin(ctx, c, 30, 50, 60, 88), o.lw);
    // ridge
    ctx.beginPath(); ctx.moveTo(25, 47); ctx.bezierCurveTo(30, 72, 60, 80, 80, 64);
    ctx.strokeStyle = dark(c, 0.12); ctx.lineWidth = 1.4; ctx.stroke();
    // stem + tip
    stick(ctx, 85, 57, 90, 46, 6, tint(o, '#b6cf6a'), o.lw);
    ell(ctx, 21, 37, 4.5, 3.5, 0.3); out(ctx, tint(o, '#8f6a4a'), o.lw);
    shine(ctx, 33, 70, 3, 8, -0.9);
    if (o.face) face(ctx, 50, 69, 0.9);
  },
  apple(ctx, o) {
    const c = tint(o, COL.apple);
    stick(ctx, 50, 38, 53, 20, 4.5, tint(o, COL.stem), o.lw);
    ctx.beginPath();
    ctx.moveTo(50, 37);
    ctx.bezierCurveTo(40, 27, 17, 30, 18, 55);
    ctx.bezierCurveTo(19, 76, 35, 90, 50, 85);
    ctx.bezierCurveTo(65, 90, 81, 76, 82, 55);
    ctx.bezierCurveTo(83, 30, 60, 27, 50, 37);
    ctx.closePath();
    out(ctx, sh(ctx, c, 50, 58, 34), o.lw);
    ell(ctx, 64, 25, 10, 5, -0.45); out(ctx, tint(o, COL.leaf), o.lw);
    ctx.beginPath(); ctx.moveTo(56, 28); ctx.lineTo(71, 22); ctx.strokeStyle = dark(COL.leaf, 0.2); ctx.lineWidth = 1.2; ctx.stroke();
    shine(ctx, 30, 49, 4, 7.5, 0.45);
    if (o.face) face(ctx, 50, 61);
  },
  grapes(ctx, o) {
    const c = tint(o, COL.grape);
    stick(ctx, 50, 36, 49, 18, 4.5, tint(o, COL.stem), o.lw);
    ell(ctx, 63, 24, 10, 6, -0.35); out(ctx, tint(o, COL.leaf), o.lw);
    const rows = [[38, [34, 50, 66]], [52, [26, 42, 58, 74].slice(0, 3).map((x) => x + 8)], [66, [42, 58]], [79, [50]]];
    for (const [y, xs] of rows) for (const x of xs) {
      circ(ctx, x, y, 10); out(ctx, sh(ctx, c, x, y, 10), o.lw);
      shine(ctx, x - 3.5, y - 4, 2, 2.8, 0.5);
    }
    if (o.face) face(ctx, 50, 54, 0.8);
  },
  blueberry(ctx, o) {
    const c = tint(o, COL.blueberry);
    for (const [x, y, r] of [[52, 45, 14], [34, 67, 15], [66, 68, 15]]) {
      circ(ctx, x, y, r); out(ctx, sh(ctx, c, x, y, r), o.lw);
      starPath(ctx, x, y - r * 0.55, 4.2, 1.8, 5, -PI / 2, 0.6); out(ctx, dark(c, 0.35), o.lw * 0.5);
      shine(ctx, x - r * 0.45, y - r * 0.15, 2, 3.5, 0.4);
    }
    if (o.face) face(ctx, 34, 71, 0.75);
  },
  lettuce(ctx, o) {
    const c = tint(o, COL.lettuce);
    ruffle(ctx, 50, 60, 37, 28, 11, 0.12); out(ctx, sh(ctx, c, 50, 60, 36), o.lw);
    ruffle(ctx, 50, 55, 26, 21, 9, 0.13, 0.6); out(ctx, sh(ctx, lite(c, 0.3), 50, 55, 26), o.lw);
    ruffle(ctx, 50, 48, 14, 11, 7, 0.15, 0.3); out(ctx, lite(c, 0.6), o.lw);
    ctx.strokeStyle = lite(c, 0.7); ctx.lineWidth = 1.6;
    for (const [x0, y0, x1, y1] of [[24, 66, 34, 60], [76, 66, 66, 60], [50, 84, 50, 76]]) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
    if (o.face) face(ctx, 50, 64, 0.9);
  },
  tomato(ctx, o) {
    const c = tint(o, COL.tomato);
    ell(ctx, 50, 61, 33, 27); out(ctx, sh(ctx, c, 50, 61, 33), o.lw);
    ctx.beginPath(); ctx.moveTo(38, 37); ctx.quadraticCurveTo(36, 60, 42, 85); ctx.moveTo(62, 37); ctx.quadraticCurveTo(64, 60, 58, 85);
    ctx.strokeStyle = dark(c, 0.08); ctx.lineWidth = 1.3; ctx.stroke();
    starPath(ctx, 50, 37, 15, 5, 5, -PI / 2, 0.55); out(ctx, tint(o, COL.leaf), o.lw);
    stick(ctx, 50, 36, 51, 27, 4, tint(o, dark(COL.leaf, 0.1)), o.lw);
    shine(ctx, 31, 52, 4, 7, 0.5);
    if (o.face) face(ctx, 50, 64);
  },
  cucumber(ctx, o) {
    const c = tint(o, COL.cucumber);
    ctx.save();
    ctx.translate(44, 52); ctx.rotate(-0.55);
    roundRect(ctx, -38, -14, 76, 28, 14); out(ctx, lin(ctx, c, 0, -14, 0, 14, 0.35, 0.2), o.lw);
    ctx.fillStyle = lite(c, 0.45);
    for (const [x, y] of [[-24, -5], [-12, 4], [0, -6], [12, 5], [24, -4], [-28, 6]]) { ell(ctx, x, y, 2.2, 1.4); ctx.fill(); }
    ctx.restore();
    circ(ctx, 72, 73, 14); out(ctx, c, o.lw);
    circ(ctx, 72, 73, 10.5); flat(ctx, tint(o, '#e4f6c9'));
    ctx.fillStyle = tint(o, '#b9e09a');
    for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; ell(ctx, 72 + Math.cos(a) * 5, 73 + Math.sin(a) * 5, 1.6, 1, a); ctx.fill(); }
    if (o.face) face(ctx, 40, 55, 0.9);
  },
  cheese(ctx, o) {
    const c = tint(o, COL.cheese);
    polyRound(ctx, [[17, 57], [83, 57], [83, 85], [17, 85]], 4); out(ctx, lin(ctx, c, 17, 57, 83, 85, 0.1, 0.15), o.lw);
    polyRound(ctx, [[17, 57], [83, 57], [33, 27]], 3); out(ctx, lite(c, 0.4), o.lw);
    ctx.fillStyle = dark(c, 0.16);
    for (const [x, y, rx, ry] of [[27, 72, 4.5, 4], [74, 69, 4, 3.6], [64, 80, 2.5, 2.3], [38, 47, 4.5, 2], [55, 51, 3, 1.5]]) { ell(ctx, x, y, rx, ry); ctx.fill(); }
    if (o.face) face(ctx, 50, 69);
  },
  egg(ctx, o) {
    ctx.beginPath();
    ctx.moveTo(50, 22);
    ctx.bezierCurveTo(70, 22, 77, 54, 76, 66);
    ctx.bezierCurveTo(75, 82, 62, 88, 50, 88);
    ctx.bezierCurveTo(38, 88, 25, 82, 24, 66);
    ctx.bezierCurveTo(23, 54, 30, 22, 50, 22);
    ctx.closePath();
    out(ctx, sh(ctx, tint(o, COL.egg), 50, 58, 34), o.lw);
    shine(ctx, 38, 40, 4, 8, 0.4);
    if (o.face) face(ctx, 50, 64);
  },
  flour(ctx, o) {
    const c = tint(o, COL.sack);
    // puff of flour
    blob(ctx, [[40, 20, 6], [50, 15, 7.5], [60, 20, 6]], '#ffffff', o.lw * 0.6);
    ctx.beginPath();
    ctx.moveTo(30, 37); ctx.lineTo(27, 23); ctx.lineTo(37, 28); ctx.lineTo(43, 19); ctx.lineTo(50, 27);
    ctx.lineTo(57, 19); ctx.lineTo(63, 28); ctx.lineTo(73, 23); ctx.lineTo(70, 37); ctx.closePath();
    ctx.lineJoin = 'round';
    out(ctx, lite(c, 0.2), o.lw);
    ctx.beginPath();
    ctx.moveTo(31, 38);
    ctx.bezierCurveTo(14, 46, 13, 80, 26, 86);
    ctx.quadraticCurveTo(50, 91, 74, 86);
    ctx.bezierCurveTo(87, 80, 86, 46, 69, 38);
    ctx.closePath();
    out(ctx, lin(ctx, c, 20, 40, 80, 88, 0.4, 0.15), o.lw);
    roundRect(ctx, 29, 34, 42, 7, 3.5); out(ctx, PAL.pink, o.lw);
    // wheat label
    const w = '#d9a54a';
    ctx.beginPath(); ctx.moveTo(50, 80); ctx.lineTo(50, 52); ctx.strokeStyle = w; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = w;
    for (const y of [56, 63, 70]) { ell(ctx, 45.5, y, 2.6, 4.6, -0.6); ctx.fill(); ell(ctx, 54.5, y, 2.6, 4.6, 0.6); ctx.fill(); }
    ell(ctx, 50, 50, 2.4, 4.4); ctx.fill();
    shine(ctx, 26, 60, 3, 9, 0.15);
  },
  milk(ctx, o) {
    ctx.beginPath();
    ctx.moveTo(41, 24); ctx.lineTo(41, 31);
    ctx.bezierCurveTo(28, 37, 26, 44, 26, 52);
    ctx.lineTo(26, 80); ctx.quadraticCurveTo(26, 87, 33, 87);
    ctx.lineTo(67, 87); ctx.quadraticCurveTo(74, 87, 74, 80);
    ctx.lineTo(74, 52);
    ctx.bezierCurveTo(74, 44, 72, 37, 59, 31);
    ctx.lineTo(59, 24); ctx.closePath();
    out(ctx, lin(ctx, tint(o, '#f4f7fc'), 26, 30, 74, 87, 0.8, 0.1), o.lw);
    roundRect(ctx, 37, 13, 26, 12, 5); out(ctx, lin(ctx, PAL.blue, 37, 13, 63, 25, 0.3, 0.1), o.lw);
    roundRect(ctx, 30, 55, 40, 22, 7); out(ctx, '#a9cdf3', o.lw * 0.8);
    ctx.beginPath(); ctx.moveTo(50, 58); ctx.bezierCurveTo(55, 65, 57, 68, 57, 70); ctx.arc(50, 70, 7, 0, PI); ctx.bezierCurveTo(43, 68, 45, 65, 50, 58);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    shine(ctx, 31.5, 66, 2.2, 9);
  },
  honey(ctx, o) {
    const h = tint(o, COL.honey);
    // dipper
    stick(ctx, 58, 40, 74, 14, 4.5, PAL.woodDark, o.lw);
    ctx.save(); ctx.translate(75, 13); ctx.rotate(-1.0);
    roundRect(ctx, -6, -6.5, 12, 13, 5); out(ctx, PAL.wood, o.lw);
    ctx.strokeStyle = PAL.woodLine; ctx.lineWidth = 1.4;
    for (const x of [-2, 2]) { ctx.beginPath(); ctx.moveTo(x, -5); ctx.lineTo(x, 5); ctx.stroke(); }
    ctx.restore();
    // pot body
    ctx.beginPath();
    ctx.moveTo(30, 44);
    ctx.bezierCurveTo(14, 54, 16, 84, 34, 87);
    ctx.lineTo(66, 87);
    ctx.bezierCurveTo(84, 84, 86, 54, 70, 44);
    ctx.closePath();
    out(ctx, lin(ctx, '#fbe3c4', 20, 45, 82, 87, 0.4, 0.18), o.lw);
    // rim + honey surface
    ell(ctx, 50, 42, 23, 6.5); out(ctx, '#f3cfa2', o.lw);
    ell(ctx, 50, 42, 18, 4.2); flat(ctx, h);
    // drips over the rim
    ctx.beginPath();
    ctx.moveTo(29, 43);
    ctx.quadraticCurveTo(28, 52, 31, 54); ctx.quadraticCurveTo(34, 57, 36, 51);
    ctx.quadraticCurveTo(39, 64, 44, 63); ctx.quadraticCurveTo(48, 62, 47, 52);
    ctx.quadraticCurveTo(54, 56, 58, 53); ctx.quadraticCurveTo(62, 66, 67, 60);
    ctx.quadraticCurveTo(69, 55, 71, 43);
    ctx.quadraticCurveTo(50, 51, 29, 43);
    ctx.closePath();
    out(ctx, lin(ctx, h, 30, 42, 70, 64, 0.3, 0.1), o.lw);
    shine(ctx, 40, 50, 3, 1.8, 0.2);
    shine(ctx, 26, 70, 2.5, 7, 0.1);
    // little hexagon (honeycomb) mark
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; ctx.lineTo(50 + Math.cos(a) * 6, 74 + Math.sin(a) * 6); }
    ctx.closePath(); out(ctx, h, o.lw * 0.6);
  },
  carrot(ctx, o) {
    const g = tint(o, COL.leaf);
    for (const [x, y, rx, ry, r] of [[42, 24, 4.5, 12, -0.45], [58, 24, 4.5, 12, 0.45], [50, 20, 5, 14, 0]]) { ell(ctx, x, y, rx, ry, r); out(ctx, g, o.lw); }
    const c = tint(o, COL.carrot);
    ctx.beginPath();
    ctx.moveTo(31, 39);
    ctx.bezierCurveTo(31, 29, 69, 29, 69, 39);
    ctx.bezierCurveTo(69, 57, 58, 80, 52, 89);
    ctx.quadraticCurveTo(50, 91, 48, 89);
    ctx.bezierCurveTo(42, 80, 31, 57, 31, 39);
    ctx.closePath();
    out(ctx, lin(ctx, c, 30, 35, 70, 80, 0.35, 0.15), o.lw);
    ctx.strokeStyle = dark(c, 0.2); ctx.lineWidth = 1.5;
    for (const [x0, y, x1] of [[33, 48, 39], [62, 56, 67], [37, 68, 42], [55, 75, 60]]) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y + 1); ctx.stroke(); }
    shine(ctx, 38, 42, 2.5, 5, 0.2);
    if (o.face) face(ctx, 50, 50, 0.9);
  },
  potato(ctx, o) {
    const c = tint(o, COL.potato);
    ctx.beginPath();
    ctx.moveTo(19, 62);
    ctx.bezierCurveTo(17, 44, 40, 37, 56, 39);
    ctx.bezierCurveTo(74, 40, 85, 50, 82, 63);
    ctx.bezierCurveTo(80, 79, 64, 85, 48, 83);
    ctx.bezierCurveTo(30, 83, 20, 75, 19, 62);
    ctx.closePath();
    out(ctx, sh(ctx, c, 50, 60, 33), o.lw);
    ctx.fillStyle = dark(c, 0.2);
    for (const [x, y] of [[28, 56], [72, 52], [66, 76], [32, 74], [44, 44]]) { ell(ctx, x, y, 1.6, 1.1); ctx.fill(); }
    shine(ctx, 32, 48, 4, 2.5, -0.3);
    if (o.face) face(ctx, 51, 61);
  },
};

// Draw a whole ingredient miniature centred at (x, y) with size s (for dishes).
function mini(ctx, id, x, y, s, o) {
  ctx.save();
  ctx.translate(x - s / 2, y - s * 0.55);
  ctx.scale(s / 100, s / 100);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ING[id](ctx, { lw: (o.lw * 100) / s, face: false, cook: o.cook });
  ctx.restore();
}

// ---------------------------------------------------------------- chopped pieces
// Drawn centred at (0,0), roughly s units across.
function cube(ctx, s, c, lw) {
  const h = s * 0.42, d = s * 0.22;
  ctx.beginPath(); ctx.moveTo(-h, -h + d); ctx.lineTo(-h + d, -h); ctx.lineTo(h + d, -h); ctx.lineTo(h, -h + d); ctx.closePath();
  out(ctx, lite(c, 0.4), lw);
  ctx.beginPath(); ctx.moveTo(h, -h + d); ctx.lineTo(h + d, -h); ctx.lineTo(h + d, h - d); ctx.lineTo(h, h); ctx.closePath();
  out(ctx, dark(c, 0.12), lw);
  roundRect(ctx, -h, -h + d, h * 2, h * 2 - d, 1.5); out(ctx, c, lw);
}
const PIECE = {
  bread(ctx, s, o) {
    roundRect(ctx, -s * 0.42, -s * 0.42, s * 0.84, s * 0.84, s * 0.2); out(ctx, tint(o, COL.crust), o.lw);
    roundRect(ctx, -s * 0.28, -s * 0.28, s * 0.56, s * 0.56, s * 0.12); flat(ctx, tint(o, COL.crumb));
  },
  strawberry(ctx, s, o) {
    const r = s / 2;
    const heart = (k) => {
      ctx.beginPath();
      ctx.moveTo(0, r * k);
      ctx.bezierCurveTo(-r * 1.15 * k, r * 0.15 * k, -r * 0.85 * k, -r * k, 0, -r * 0.7 * k);
      ctx.bezierCurveTo(r * 0.85 * k, -r * k, r * 1.15 * k, r * 0.15 * k, 0, r * k);
      ctx.closePath();
    };
    heart(1); out(ctx, tint(o, COL.strawberry), o.lw);
    heart(0.58); flat(ctx, tint(o, '#ffc4cf'));
    ctx.fillStyle = '#fff0a6';
    for (const [x, y] of [[-0.62, -0.25], [0.62, -0.25], [-0.45, 0.3], [0.45, 0.3]]) { circ(ctx, x * r, y * r, r * 0.08); ctx.fill(); }
  },
  banana(ctx, s, o) {
    const r = s / 2;
    ell(ctx, 0, 0, r, r * 0.92); out(ctx, tint(o, '#fff1b8'), o.lw);
    ell(ctx, 0, 0, r * 0.62, r * 0.56); ctx.strokeStyle = tint(o, '#f4dc84'); ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#c9a86a';
    for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3 - PI / 2; circ(ctx, Math.cos(a) * r * 0.22, Math.sin(a) * r * 0.22, r * 0.09); ctx.fill(); }
  },
  apple(ctx, s, o) {
    const r = s / 2;
    ctx.beginPath(); ctx.arc(0, -r * 0.3, r, 0.05 * PI, 0.95 * PI); ctx.closePath();
    out(ctx, tint(o, '#fff4d6'), o.lw);
    ctx.beginPath(); ctx.arc(0, -r * 0.3, r - o.lw * 0.9, 0.08 * PI, 0.92 * PI);
    ctx.strokeStyle = tint(o, COL.apple); ctx.lineWidth = o.lw * 1.4; ctx.stroke();
    ctx.fillStyle = '#8f6a4a';
    ell(ctx, -r * 0.2, r * 0.05, r * 0.08, r * 0.14, 0.3); ctx.fill();
    ell(ctx, r * 0.2, r * 0.05, r * 0.08, r * 0.14, -0.3); ctx.fill();
  },
  grapes(ctx, s, o) {
    const r = s / 2;
    ell(ctx, 0, 0, r * 0.82, r); out(ctx, sh(ctx, tint(o, COL.grape), 0, 0, r), o.lw);
    ell(ctx, r * 0.05, r * 0.05, r * 0.45, r * 0.6); flat(ctx, tint(o, '#dcc8f3'));
  },
  blueberry(ctx, s, o) {
    const r = s * 0.4, c = tint(o, COL.blueberry);
    circ(ctx, 0, 0, r); out(ctx, sh(ctx, c, 0, 0, r), o.lw);
    starPath(ctx, 0, -r * 0.45, r * 0.32, r * 0.13, 5, -PI / 2, 0.6); flat(ctx, dark(c, 0.35));
  },
  lettuce(ctx, s, o) {
    const c = tint(o, COL.lettuce);
    ruffle(ctx, 0, 0, s * 0.5, s * 0.38, 7, 0.16); out(ctx, c, o.lw);
    ctx.beginPath(); ctx.moveTo(-s * 0.32, s * 0.05); ctx.quadraticCurveTo(0, -s * 0.06, s * 0.32, 0);
    ctx.strokeStyle = lite(c, 0.6); ctx.lineWidth = 1.3; ctx.stroke();
  },
  tomato(ctx, s, o) {
    const r = s / 2;
    circ(ctx, 0, 0, r); out(ctx, tint(o, COL.tomato), o.lw);
    circ(ctx, 0, 0, r * 0.74); flat(ctx, tint(o, '#f99a83'));
    ctx.fillStyle = tint(o, '#ffd3c2');
    for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3 - PI / 2; ell(ctx, Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38, r * 0.24, r * 0.17, a); ctx.fill(); }
    ctx.fillStyle = '#ffe9a6';
    for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3 - PI / 2; circ(ctx, Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4, r * 0.07); ctx.fill(); }
  },
  cucumber(ctx, s, o) {
    const r = s / 2;
    circ(ctx, 0, 0, r); out(ctx, tint(o, COL.cucumber), o.lw);
    circ(ctx, 0, 0, r * 0.74); flat(ctx, tint(o, '#e4f6c9'));
    ctx.fillStyle = tint(o, '#b9e09a');
    for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5; ell(ctx, Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35, r * 0.11, r * 0.07, a); ctx.fill(); }
  },
  cheese(ctx, s, o) { cube(ctx, s, tint(o, COL.cheese), o.lw); },
  egg(ctx, s, o) {
    const r = s / 2;
    ell(ctx, 0, 0, r, r * 0.8); out(ctx, tint(o, '#ffffff'), o.lw);
    circ(ctx, 0, 0, r * 0.42); out(ctx, tint(o, '#f9c43c'), o.lw * 0.7);
  },
  flour(ctx, s, o) {
    const r = s / 2;
    blob(ctx, [[-r * 0.45, r * 0.1, r * 0.45], [r * 0.45, r * 0.1, r * 0.45], [0, -r * 0.15, r * 0.55]], '#fffdf8', o.lw * 0.6);
  },
  milk(ctx, s, o) {
    const r = s / 2;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.bezierCurveTo(r * 0.3, -r * 0.45, r * 0.72, -r * 0.1, r * 0.72, r * 0.25);
    ctx.arc(0, r * 0.25, r * 0.72, 0, PI); ctx.bezierCurveTo(-r * 0.72, -r * 0.1, -r * 0.3, -r * 0.45, 0, -r); ctx.closePath();
    out(ctx, '#ffffff', o.lw);
  },
  honey(ctx, s, o) {
    const r = s / 2;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.bezierCurveTo(r * 0.3, -r * 0.45, r * 0.72, -r * 0.1, r * 0.72, r * 0.25);
    ctx.arc(0, r * 0.25, r * 0.72, 0, PI); ctx.bezierCurveTo(-r * 0.72, -r * 0.1, -r * 0.3, -r * 0.45, 0, -r); ctx.closePath();
    out(ctx, tint(o, COL.honey), o.lw);
    shine(ctx, -r * 0.25, r * 0.15, r * 0.14, r * 0.25, 0.3);
  },
  carrot(ctx, s, o) {
    const r = s / 2, c = tint(o, COL.carrot);
    ell(ctx, 0, 0, r, r * 0.88); out(ctx, c, o.lw);
    ell(ctx, 0, 0, r * 0.55, r * 0.48); ctx.strokeStyle = lite(c, 0.45); ctx.lineWidth = 1.4; ctx.stroke();
    circ(ctx, 0, 0, r * 0.12); flat(ctx, lite(c, 0.45));
  },
  potato(ctx, s, o) { cube(ctx, s, tint(o, '#efd6a4'), o.lw); },
};
function piece(ctx, id, x, y, s, rot, o) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  PIECE[id](ctx, s, o);
  ctx.restore();
}

// ---------------------------------------------------------------- containers
// Each vessel: draw(ctx, lw) paints it; g = content ellipse; clip(ctx) limits contents to
// "inside" (everything above the front lip) when the vessel has walls.
function openClip(ctx, cx, cy, rx, ry) {
  ctx.beginPath();
  ctx.moveTo(cx - 300, cy); ctx.lineTo(cx - rx, cy);
  ctx.ellipse(cx, cy, rx, ry, 0, PI, 0, true);
  ctx.lineTo(cx + 300, cy); ctx.lineTo(cx + 300, cy - 400); ctx.lineTo(cx - 300, cy - 400);
  ctx.closePath();
  ctx.clip();
}
function drawBowl(ctx, cx, cy, rx, ry, bottom, body, inner, lw, dots) {
  const irx = rx - 3.5, iry = ry - 2.4;
  shadow(ctx, cx, bottom + 1, rx * 0.8, 4.5);
  roundRect(ctx, cx - rx * 0.3, bottom - 6, rx * 0.6, 7, 3); out(ctx, dark(body, 0.12), lw);
  ctx.beginPath();
  ctx.moveTo(cx - rx, cy);
  ctx.bezierCurveTo(cx - rx, cy + (bottom - cy) * 0.75, cx - rx * 0.55, bottom - 2, cx, bottom - 2);
  ctx.bezierCurveTo(cx + rx * 0.55, bottom - 2, cx + rx, cy + (bottom - cy) * 0.75, cx + rx, cy);
  ctx.ellipse(cx, cy, rx, ry, 0, 0, PI, true);
  ctx.closePath();
  out(ctx, lin(ctx, body, cx - rx, cy, cx + rx, bottom, 0.35, 0.15), lw);
  if (dots) {
    ctx.save(); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    const yb = cy + (bottom - cy) * 0.5;
    for (let i = -2; i <= 2; i++) { const t = i / 2.6; circ(ctx, cx + Math.sin(t) * rx * 0.82, yb + Math.cos(t) * 3, 2.4); ctx.fill(); }
    ctx.restore();
  }
  ell(ctx, cx, cy, irx, iry); out(ctx, dark(inner, 0.08), lw * 0.8);
  ctx.save(); ell(ctx, cx, cy, irx, iry); ctx.clip();
  ell(ctx, cx + 2, cy + iry * 0.5, irx, iry); flat(ctx, inner);
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(cx, cy, rx - 1.7, ry - 1.2, 0, 0.18 * PI, 0.82 * PI);
  ctx.strokeStyle = PAL.highlight; ctx.lineWidth = 1.4; ctx.stroke();
}
function drawPlate(ctx, cx, cy, rx, ry, lw) {
  shadow(ctx, cx, cy + 6, rx * 0.95, ry * 0.75);
  ell(ctx, cx, cy + 3, rx, ry); out(ctx, '#e6dde9', lw);
  ell(ctx, cx, cy, rx, ry); out(ctx, '#fffaf3', lw);
  ell(ctx, cx, cy, rx * 0.86, ry * 0.8); ctx.strokeStyle = '#bcd9f2'; ctx.lineWidth = 2.4; ctx.stroke();
  ell(ctx, cx, cy + 0.6, rx * 0.66, ry * 0.58); flat(ctx, '#f6efe7');
  ell(ctx, cx, cy, rx * 0.66, ry * 0.58); ctx.strokeStyle = 'rgba(107,87,112,0.18)'; ctx.lineWidth = 1.2; ctx.stroke();
}
function drawBoard(ctx, lw) {
  shadow(ctx, 50, 82, 44, 6);
  const edge = PAL.woodDark, top = PAL.wood;
  roundRect(ctx, 68, 57, 26, 16, 8); out(ctx, edge, lw);
  roundRect(ctx, 6, 47, 74, 32, 12); out(ctx, edge, lw);
  roundRect(ctx, 68, 52, 26, 16, 8); out(ctx, top, lw);
  roundRect(ctx, 6, 42, 74, 32, 12); out(ctx, lin(ctx, top, 6, 42, 80, 74, 0.3, 0.06), lw);
  circ(ctx, 86, 60, 3.2); out(ctx, PAL.woodLine, lw * 0.7);
  ctx.strokeStyle = PAL.woodLine; ctx.lineWidth = 1.3;
  for (const [x0, y, x1] of [[14, 49, 34], [52, 66, 72], [20, 68, 30], [60, 50, 70]]) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.quadraticCurveTo((x0 + x1) / 2, y - 1.5, x1, y); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(18, 45.5); ctx.lineTo(68, 45.5); ctx.strokeStyle = PAL.highlight; ctx.lineWidth = 1.4; ctx.stroke();
}
const POT = '#f4a6ae';
function drawPot(ctx, lw) {
  shadow(ctx, 50, 87, 40, 6);
  for (const x of [4, 82]) { roundRect(ctx, x, 46, 14, 9, 4.5); out(ctx, dark(POT, 0.15), lw); }
  ctx.beginPath();
  ctx.moveTo(14, 42); ctx.lineTo(14, 76);
  ctx.ellipse(50, 76, 36, 10, 0, PI, 0, true);
  ctx.lineTo(86, 42);
  ctx.ellipse(50, 42, 36, 11, 0, 0, PI, true);
  ctx.closePath();
  out(ctx, lin(ctx, POT, 14, 50, 86, 50, 0.35, 0.15), lw);
  ctx.save(); ctx.clip();
  ctx.beginPath(); ctx.ellipse(50, 58, 36, 10, 0, 0, PI); ctx.strokeStyle = '#fff3ea'; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (const [x, y] of [[33, 66.5], [50, 68.5], [67, 66.5]]) { ell(ctx, x, y, 2, 1.6); ctx.fill(); }
  ctx.restore();
  ell(ctx, 50, 42, 32, 9); out(ctx, dark(POT, 0.38), lw * 0.8);
  ctx.save(); ell(ctx, 50, 42, 32, 9); ctx.clip(); ell(ctx, 52, 47, 32, 9); flat(ctx, dark(POT, 0.25)); ctx.restore();
  ctx.beginPath(); ctx.ellipse(50, 42, 34.3, 10, 0, 0.15 * PI, 0.85 * PI); ctx.strokeStyle = PAL.highlight; ctx.lineWidth = 1.4; ctx.stroke();
}
const PAN = '#b3a7c8';
function drawPan(ctx, lw) {
  shadow(ctx, 44, 80, 38, 6);
  stick(ctx, 72, 55, 94, 44, 9, PAL.woodDark, lw);
  circ(ctx, 89, 46.5, 1.8); flat(ctx, OL);
  ell(ctx, 42, 62, 36, 20); out(ctx, dark(PAN, 0.2), lw);
  ell(ctx, 42, 58, 36, 20); out(ctx, lin(ctx, PAN, 6, 40, 78, 76, 0.3, 0.1), lw);
  ell(ctx, 42, 59, 30, 15.5); out(ctx, '#958aa8', lw * 0.8);
  ctx.save(); ell(ctx, 42, 59, 30, 15.5); ctx.clip(); ell(ctx, 44, 62, 30, 15.5); flat(ctx, '#a296b4'); ctx.restore();
  ctx.beginPath(); ctx.ellipse(42, 59, 22, 10, 0, 1.1 * PI, 1.45 * PI); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke();
}
const SERVE_BODY = '#cfe6f7', SERVE_IN = '#fbf6ee';
const VESSELS = {
  board: { draw: drawBoard, g: { cx: 43, cy: 58, rx: 28, ry: 11 } },
  bowl: {
    draw: (ctx, lw) => drawBowl(ctx, 50, 50, 38, 12, 86, PAL.roofBlue, '#e8f4fb', lw, true),
    g: { cx: 50, cy: 50, rx: 34.5, ry: 9.6 },
    clip: (ctx) => openClip(ctx, 50, 50, 34.5, 9.6),
  },
  pan: { draw: drawPan, g: { cx: 42, cy: 59, rx: 30, ry: 15.5 }, clip: (ctx) => openClip(ctx, 42, 59, 30, 15.5) },
  pot: { draw: drawPot, g: { cx: 50, cy: 44, rx: 30, ry: 7.6 }, clip: (ctx) => openClip(ctx, 50, 42, 32, 9) },
  plate: { draw: (ctx, lw) => drawPlate(ctx, 50, 68, 44, 17, lw), g: { cx: 50, cy: 65, rx: 30, ry: 10.5 } },
  servebowl: {
    draw: (ctx, lw) => { drawPlate(ctx, 50, 74, 44, 15, lw); drawBowl(ctx, 50, 52, 32, 10, 80, SERVE_BODY, SERVE_IN, lw, true); },
    g: { cx: 50, cy: 52, rx: 28.5, ry: 7.8 },
    clip: (ctx) => openClip(ctx, 50, 52, 28.5, 7.8),
  },
};

// ---------------------------------------------------------------- dish contents
const LAYER = {
  lettuce: { c: COL.lettuce, h: 5, wave: true },
  tomato: { c: COL.tomato, h: 5, dots: '#ffd2a0' },
  cucumber: { c: '#c7eaa8', h: 4.5, edge: COL.cucumber },
  cheese: { c: COL.cheese, h: 4, drip: true },
  strawberry: { c: '#f47d90', h: 5, dots: '#fff0a6' },
  banana: { c: '#fbeeae', h: 5, dots: '#c9a86a' },
  apple: { c: '#fff3d0', h: 4.5, edge: PAL.red },
  egg: { c: '#ffffff', h: 5, core: '#f9cf4a' },
  honey: { c: COL.honey, h: 3, drip: true },
  grapes: { c: '#c3a2e6', h: 5, dots: '#e6d8f7' },
  blueberry: { c: '#8fb3ec', h: 5, dots: '#4f74b8' },
  carrot: { c: COL.carrot, h: 4.5, dots: '#ffc28a' },
  potato: { c: '#efd9a6', h: 4.5 },
  milk: { c: '#fffaf0', h: 3 },
  flour: { c: '#fffaf0', h: 3 },
};
// Draws the layered side of a sandwich (bottom bread → fillings → top bread). Returns top y.
function sandwichSide(ctx, x, y, w, fills, cutFace, lw) {
  const bread = cutFace ? COL.crumb : COL.crust;
  const breadBand = (yy, h) => {
    roundRect(ctx, x - w / 2, yy, w, h, h / 2); out(ctx, bread, lw);
    if (cutFace) { ctx.beginPath(); ctx.moveTo(x - w / 2 + 3, yy + (yy < y - 8 ? 1.2 : h - 1.2)); ctx.lineTo(x + w / 2 - 3, yy + (yy < y - 8 ? 1.2 : h - 1.2)); ctx.strokeStyle = COL.crust; ctx.lineWidth = 1.6; ctx.stroke(); }
  };
  breadBand(y - 7, 7);
  y -= 7;
  const ext = cutFace ? 1 : 3;
  for (const id of fills) {
    const L = LAYER[id] || { c: SOUP[id] || '#ffffff', h: 4 };
    const x0 = x - w / 2 - ext, x1 = x + w / 2 + ext, h = L.h;
    y -= h;
    if (L.wave) {
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y);
      const n = Math.round((x1 - x0) / 7), step = (x1 - x0) / n;
      ctx.lineTo(x1, y + h);
      for (let i = 0; i < n; i++) { const xa = x1 - i * step; ctx.quadraticCurveTo(xa - step / 2, y + h + 3.5, xa - step, y + h); }
      ctx.closePath(); out(ctx, L.c, lw);
    } else {
      roundRect(ctx, x0, y, x1 - x0, h, h / 2); out(ctx, L.c, lw);
    }
    if (L.drip) {
      for (const f of [0.22, 0.78]) {
        const xa = x0 + (x1 - x0) * f;
        ctx.beginPath(); ctx.moveTo(xa - 3.5, y + h - 1); ctx.lineTo(xa - 1.5, y + h + 4); ctx.quadraticCurveTo(xa, y + h + 6, xa + 1.5, y + h + 4); ctx.lineTo(xa + 3.5, y + h - 1);
        out(ctx, L.c, lw * 0.8);
        ctx.fillStyle = L.c; ctx.fillRect(xa - 3.2, y + h - 2.5, 6.4, 2.4);
      }
    }
    if (L.edge) {
      ctx.beginPath(); ctx.moveTo(x0 + 2, y + 1.2); ctx.lineTo(x1 - 2, y + 1.2); ctx.moveTo(x0 + 2, y + h - 1.2); ctx.lineTo(x1 - 2, y + h - 1.2);
      ctx.strokeStyle = L.edge; ctx.lineWidth = 1.2; ctx.stroke();
    }
    if (L.core) { ctx.beginPath(); ctx.moveTo(x0 + w * 0.3, y + h / 2); ctx.lineTo(x1 - w * 0.3, y + h / 2); ctx.strokeStyle = L.core; ctx.lineWidth = h * 0.5; ctx.stroke(); }
    if (L.dots) {
      ctx.fillStyle = L.dots;
      for (let xx = x0 + 5; xx < x1 - 3; xx += 6.5) { circ(ctx, xx, y + h / 2, 0.9); ctx.fill(); }
    }
  }
  breadBand(y - 6, 6);
  return y - 6;
}
function paintSandwich(ctx, g, ing, cut, lw) {
  const fills = [...new Set(ing.filter((id) => id !== 'bread'))].slice(0, 4);
  const base = g.cy + 9;
  if (!cut) {
    const w = 50, D = 22;
    shadow(ctx, g.cx, base, w * 0.6, 4);
    const top = sandwichSide(ctx, g.cx, base, w, fills, false, lw);
    slicePath(ctx, g.cx, top - D, w * 1.02, D + 1.5); out(ctx, lin(ctx, COL.crust, g.cx - w / 2, top - D, g.cx + w / 2, top), lw);
    slicePath(ctx, g.cx, top - D + 3, w * 0.86, D - 4.5); flat(ctx, COL.crumb);
    shine(ctx, g.cx - w * 0.28, top - D + 7, 2.5, 4, 0.9);
    return;
  }
  const w = 32, D = 26;
  for (const [dx, rot] of [[-19, -0.1], [19, 0.1]]) {
    ctx.save(); ctx.translate(g.cx + dx, base); ctx.rotate(rot);
    shadow(ctx, 0, 0, w * 0.6, 3.5);
    const top = sandwichSide(ctx, 0, 0, w, fills, true, lw);
    polyRound(ctx, [[-w / 2, top + 0.5], [w / 2, top + 0.5], [0, top - D]], 5); out(ctx, lin(ctx, COL.crust, -w / 2, top - D, w / 2, top), lw);
    polyRound(ctx, [[-w / 2 + 5.5, top - 2.2], [w / 2 - 5.5, top - 2.2], [0, top - D + 7]], 3); flat(ctx, COL.crumb);
    shine(ctx, -w * 0.2, top - D * 0.45, 1.8, 4, 0.5);
    ctx.restore();
  }
}

// Expand ingredient list into the solid pieces that should appear.
function solids(ing) { return ing.filter((id) => !LIQUID.has(id)); }
function shuffle(arr, seed) {
  const r = seeded(seed), a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function seedOf(ing, extra = 0) { let h = 2166136261 ^ extra; for (const id of ing) for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return h >>> 0; }

function paintPile(ctx, g, ing, cut, mixed, o) {
  const k = g.rx / 34.5;
  const rnd = seeded(seedOf(ing, 7));
  if (ing.includes('milk')) { ell(ctx, g.cx, g.cy + 1, g.rx * 0.96, g.ry * 0.92); flat(ctx, '#fffaf2'); }
  const sol = solids(ing);
  if (!sol.length && ing.includes('flour')) {
    ctx.beginPath(); ctx.moveTo(g.cx - 20 * k, g.cy + 4); ctx.bezierCurveTo(g.cx - 16 * k, g.cy - 20 * k, g.cx + 16 * k, g.cy - 20 * k, g.cx + 20 * k, g.cy + 4);
    ctx.closePath(); out(ctx, '#fffdf8', o.lw);
  }
  let items;
  let slots;
  if (cut) {
    const per = Math.max(2, Math.min(4, Math.floor(14 / Math.max(1, sol.length))));
    items = sol.flatMap((id) => Array(per).fill(id));
    const rows = [[4, [-20, -7, 7, 20]], [-2, [-27, -14, 0, 14, 27]], [-8, [-20, -7, 7, 20]], [-14, [-12, 1, 13]], [-19, [-4]]];
    slots = rows.flatMap(([y, xs]) => xs.map((x) => [x * k, y * k, 15 * k]));
  } else {
    items = sol.slice(0, 6);
    slots = [[-14, -5], [14, -5], [0, 3], [-25, 3], [25, 3], [0, -14]].map(([x, y]) => [x * k, y * k, 33 * k]);
  }
  slots = slots.slice().sort((a, b) => Math.abs(a[0]) + Math.abs(a[1] * 1.6) - (Math.abs(b[0]) + Math.abs(b[1] * 1.6)) || a[1] - b[1]);
  items = items.slice(0, slots.length);
  const used = slots.slice(0, items.length).sort((a, b) => a[0] - b[0]);
  if (mixed) items = shuffle(items, seedOf(ing, 3));
  const placed = used.map((s, i) => ({ id: items[i], x: g.cx + s[0], y: g.cy + s[1], s: s[2] }));
  placed.sort((a, b) => a.y - b.y || a.x - b.x);
  for (const p of placed) {
    if (cut) piece(ctx, p.id, p.x, p.y, p.s, (rnd() - 0.5) * 1.4, o);
    else mini(ctx, p.id, p.x, p.y, p.s, o);
  }
  if (ing.includes('flour') && sol.length) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 14; i++) { circ(ctx, g.cx + (rnd() - 0.5) * g.rx * 1.4, g.cy - 6 - rnd() * 12 * k, 0.9); ctx.fill(); }
  }
  if (ing.includes('honey')) drizzle(ctx, g.cx, g.cy - 8 * k, 22 * k, 7 * k, o.lw);
  return placed;
}
function drizzle(ctx, x, y, w, h, lw) {
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  for (let i = 0; i < 4; i++) {
    const x0 = x - w + (i * w) / 2;
    ctx.bezierCurveTo(x0 + w * 0.15, y - h, x0 + w * 0.35, y + h, x0 + w / 2, y + (i % 2 ? -h * 0.3 : h * 0.3));
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = OL; ctx.lineWidth = 3.4 + lw; ctx.stroke();
  ctx.strokeStyle = COL.honey; ctx.lineWidth = 3.4 - lw * 0.3; ctx.stroke();
}
function tossed(ctx, g, placed, cut, o) {
  if (!placed.length) return;
  const picks = [placed[0], placed[placed.length - 1]];
  const spots = [[-18, -30, -0.6], [18, -36, 0.7]];
  picks.forEach((p, i) => {
    const [dx, dy, r] = spots[i];
    const x = g.cx + dx, y = g.cy + dy;
    ctx.beginPath(); ctx.arc(x - dx * 0.25, y + 9, 7, PI * (i ? 1.05 : 1.55), PI * (i ? 1.5 : 1.95));
    ctx.strokeStyle = PAL.outlineSoft; ctx.lineWidth = 1.6; ctx.stroke();
    if (cut) piece(ctx, p.id, x, y, 13, r, o); else mini(ctx, p.id, x, y, 18, o);
  });
  sparkle(ctx, g.cx, g.cy - 30, 4, o.lw * 0.6);
}

function paintBatter(ctx, g, ing, mixed, cut, o) {
  const has = (id) => ing.includes(id);
  const extra = solids(ing).filter((id) => !BATTER.has(id));
  if (mixed) {
    ell(ctx, g.cx, g.cy + 1, g.rx * 0.92, g.ry * 0.86);
    const c = has('flour') ? COL.batter : has('egg') ? '#fbe08c' : '#fffaf0';
    out(ctx, lin(ctx, c, g.cx - g.rx, g.cy - g.ry, g.cx + g.rx, g.cy + g.ry, 0.4, 0.08), o.lw * 0.8);
    ctx.beginPath();
    for (let t = 0; t <= 3.2 * PI; t += 0.15) {
      const r = t / (3.2 * PI);
      const px = g.cx + Math.cos(t) * g.rx * 0.6 * r, py = g.cy + 1 + Math.sin(t) * g.ry * 0.55 * r;
      t ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.strokeStyle = lite(c, 0.6); ctx.lineWidth = 1.8; ctx.stroke();
    shine(ctx, g.cx - g.rx * 0.5, g.cy - g.ry * 0.25, g.rx * 0.13, g.ry * 0.18, -0.2);
    if (has('honey')) {
      ctx.beginPath(); ctx.ellipse(g.cx + 4, g.cy + 1, g.rx * 0.32, g.ry * 0.3, 0, 0.2, 4.2);
      ctx.strokeStyle = COL.honey; ctx.lineWidth = 2.4; ctx.stroke();
    }
    const n = extra.length;
    extra.forEach((id, i) => {
      const a = PI * (0.15 + (0.7 * (i + 0.5)) / Math.max(1, n));
      const x = g.cx - Math.cos(a) * g.rx * 0.55, y = g.cy + 2 + Math.sin(a) * g.ry * 0.35 - 2;
      if (cut) piece(ctx, id, x, y, 11, 0.3 * i, o); else mini(ctx, id, x, y, 15, o);
    });
    return;
  }
  // unmixed: each ingredient sits separately
  const k = g.rx / 30;
  if (has('milk')) {
    ruffle(ctx, g.cx + 2 * k, g.cy - 3 * k, g.rx * 0.5, g.ry * 0.5, 5, 0.08);
    out(ctx, '#fffdf9', o.lw * 0.7);
    shine(ctx, g.cx - 4 * k, g.cy - 5 * k, 4 * k, 1.5 * k);
  }
  if (has('flour')) {
    const x = g.cx - 13 * k, y = g.cy + 4 * k;
    ctx.beginPath(); ctx.moveTo(x - 12 * k, y + 2); ctx.bezierCurveTo(x - 9 * k, y - 11 * k, x + 9 * k, y - 11 * k, x + 12 * k, y + 2);
    ctx.quadraticCurveTo(x, y + 5, x - 12 * k, y + 2); ctx.closePath(); out(ctx, '#fffdf8', o.lw * 0.8);
    ctx.fillStyle = '#efe6d6'; for (const [dx, dy] of [[-3, -3], [3, -1], [0, -6]]) { circ(ctx, x + dx * k, y + dy * k, 0.9); ctx.fill(); }
  }
  if (has('egg')) {
    const x = g.cx + 13 * k, y = g.cy + 4 * k;
    ruffle(ctx, x, y, 10 * k, 5.5 * k, 5, 0.12, 0.4); out(ctx, '#ffffff', o.lw * 0.8);
    ell(ctx, x - 1, y - 1.5, 4.5 * k, 3.4 * k); out(ctx, sh(ctx, '#f9c43c', x - 1, y - 1.5, 4.5 * k), o.lw * 0.7);
    shine(ctx, x - 2.5, y - 3, 1.2, 0.8);
  }
  if (has('honey')) piece(ctx, 'honey', g.cx - 1 * k, g.cy + 7 * k, 9, 0, o);
  extra.forEach((id, i) => {
    const x = g.cx + (i % 2 ? 1 : -1) * (4 + i * 5) * k, y = g.cy + 8 * k - (i % 2) * 2;
    if (cut) piece(ctx, id, x, y, 11, 0.4 * i, o); else mini(ctx, id, x, y, 15, o);
  });
}

function paintPancakes(ctx, g, ing, o) {
  const rx = Math.min(g.rx * 0.86, 25), ry = rx * 0.34, th = 5.5;
  let y = g.cy + 4;
  for (let i = 0; i < 3; i++) {
    const x = g.cx + [0.6, -0.8, 0.3][i];
    ctx.beginPath();
    ctx.moveTo(x - rx, y - th); ctx.lineTo(x - rx, y);
    ctx.ellipse(x, y, rx, ry, 0, PI, 0, true);
    ctx.lineTo(x + rx, y - th);
    ctx.ellipse(x, y - th, rx, ry, 0, 0, PI, true);
    ctx.closePath();
    out(ctx, lin(ctx, COL.goldenSide, x - rx, y, x + rx, y, 0.2, 0.1), o.lw);
    ell(ctx, x, y - th, rx, ry); out(ctx, sh(ctx, COL.golden, x, y - th, rx), o.lw);
    y -= th + 0.5;
  }
  const top = y + 0.5;
  ell(ctx, g.cx, top, rx * 0.6, ry * 0.55); flat(ctx, 'rgba(255,236,190,0.55)');
  const fruit = solids(ing).filter((id) => !BATTER.has(id));
  if (ing.includes('honey')) {
    ctx.beginPath();
    ctx.ellipse(g.cx + 1, top, rx * 0.72, ry * 0.72, 0, 0, TAU);
    out(ctx, COL.honey, o.lw * 0.8);
    for (const [dx, len] of [[-0.55, 9], [0.1, 13], [0.62, 7]]) {
      const x = g.cx + dx * rx, y0 = top + ry * 0.55 * Math.sqrt(1 - dx * dx * 0.9);
      roundRect(ctx, x - 2, y0 - 2, 4, len, 2); out(ctx, COL.honey, o.lw * 0.7);
      ctx.fillStyle = COL.honey; ctx.fillRect(x - 1.6, y0 - 3, 3.2, 3);
    }
    ell(ctx, g.cx + 1, top, rx * 0.72 - 1, ry * 0.72 - 1); flat(ctx, COL.honey);
    shine(ctx, g.cx - rx * 0.3, top - 1, 3, 1.2);
  }
  // butter pat
  ctx.save(); ctx.translate(g.cx, top - 2);
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(0, -3); ctx.lineTo(6, 0); ctx.lineTo(0, 3); ctx.closePath(); out(ctx, '#fff3b0', o.lw * 0.8);
  ctx.restore();
  const spots = [[-0.55, -0.1], [0.55, -0.1], [-0.25, 0.45], [0.3, 0.42], [0, -0.55], [-0.75, 0.25]];
  fruit.slice(0, 6).forEach((id, i) => {
    const [dx, dy] = spots[i];
    piece(ctx, id, g.cx + dx * rx * 0.8, top + dy * ry * 0.8 - 2, 9, 0.3 * (i - 2), o);
  });
}

function surfaceItems(ctx, g, ing, cut, o, bob) {
  const sol = solids(ing);
  const list = cut ? sol.flatMap((id) => [id, id]) : sol;
  const n = list.length;
  const rnd = seeded(seedOf(ing, 11));
  const pts = list.map((id, i) => {
    const a = (i / Math.max(1, n)) * TAU + 0.6;
    const rr = n === 1 ? 0 : 0.55 + 0.15 * ((i % 2) - 0.5);
    return { id, x: g.cx + Math.cos(a) * g.rx * rr, y: g.cy + Math.sin(a) * g.ry * rr * 0.9, r: (rnd() - 0.5) * 1.2 };
  }).sort((a, b) => a.y - b.y);
  const s = cut ? 11 : Math.min(30, 84 / Math.max(2, n));
  for (const p of pts) {
    if (bob) { ell(ctx, p.x, p.y + s * 0.15, s * 0.6, s * 0.18); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2; ctx.stroke(); }
    if (cut) piece(ctx, p.id, p.x, p.y, s, p.r, o); else mini(ctx, p.id, p.x, p.y - s * 0.12, s, o);
  }
}
function soupColour(ing) {
  const cs = ing.map((id) => SOUP[id]).filter(Boolean);
  if (!cs.length) return '#f6d9a0';
  const sum = [0, 0, 0];
  for (const c of cs) rgb(c).forEach((v, i) => { sum[i] += v; });
  const avg = '#' + sum.map((v) => Math.round(v / cs.length).toString(16).padStart(2, '0')).join('');
  return mix(avg, '#fff3dd', 0.12);
}
function paintSoup(ctx, g, ing, cut, o) {
  const c = soupColour(ing);
  ell(ctx, g.cx, g.cy, g.rx, g.ry); out(ctx, lin(ctx, c, g.cx - g.rx, g.cy, g.cx + g.rx, g.cy, 0.3, 0.1), o.lw * 0.7);
  ctx.beginPath(); ctx.ellipse(g.cx - 2, g.cy - 0.5, g.rx * 0.6, g.ry * 0.5, 0, 1.0 * PI, 1.6 * PI);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  surfaceItems(ctx, g, ing, cut, { ...o, cook: true }, false);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (const [dx, dy, r] of [[-0.6, 0.2, 1.6], [0.45, -0.3, 1.2], [0.15, 0.45, 1.4]]) { circ(ctx, g.cx + dx * g.rx, g.cy + dy * g.ry, r); ctx.fill(); }
}
function paintWater(ctx, g, ing, cut, o) {
  ell(ctx, g.cx, g.cy, g.rx, g.ry); out(ctx, lin(ctx, COL.water, g.cx - g.rx, g.cy, g.cx + g.rx, g.cy, 0.4, 0.05), o.lw * 0.7);
  ctx.beginPath(); ctx.ellipse(g.cx, g.cy, g.rx * 0.7, g.ry * 0.6, 0, 1.05 * PI, 1.5 * PI);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
  if (ing.includes('milk')) { ell(ctx, g.cx, g.cy, g.rx * 0.8, g.ry * 0.7); flat(ctx, 'rgba(255,255,255,0.6)'); }
  if (ing.includes('honey')) { ell(ctx, g.cx + 6, g.cy + 1, g.rx * 0.3, g.ry * 0.35); flat(ctx, 'rgba(246,178,58,0.6)'); }
  surfaceItems(ctx, g, ing, cut, o, true);
}
function paintSpread(ctx, g, ing, cut, mixed, o) {
  let list = ing.slice(0, 6);
  if (mixed) list = shuffle(list, seedOf(ing, 5));
  const n = list.length;
  if (!n) return;
  const back = Math.ceil(n / 2), front = n - back;
  const rows = n <= 3 ? [[0, n]] : [[-0.4, back], [0.45, front]];
  const pts = [];
  let idx = 0;
  for (const [fy, cnt] of rows) {
    const span = g.rx * (n <= 3 ? 1.35 : 1.5) * (fy > 0 ? 0.85 : 1);
    for (let i = 0; i < cnt; i++) {
      const fx = cnt === 1 ? 0 : (i / (cnt - 1) - 0.5);
      pts.push({ id: list[idx++], x: g.cx + fx * span, y: g.cy + fy * g.ry * 1.4 });
    }
  }
  const s = Math.min(36, (g.rx * 3) / Math.max(rows[0][1], 1.4));
  const rnd = seeded(seedOf(ing, 9));
  for (const p of pts.sort((a, b) => a.y - b.y)) {
    if (cut) {
      const ps = Math.min(13, s * 0.55);
      for (const [dx, dy] of [[-0.45, -0.25], [0.45, -0.2], [0, 0.3]]) piece(ctx, p.id, p.x + dx * ps * 1.1, p.y + dy * ps, ps, (rnd() - 0.5) * 1.2, o);
    } else {
      mini(ctx, p.id, p.x, p.y, s, o);
    }
  }
}

function classify(container, ing, st) {
  if (!ing.length) return 'empty';
  const any = (set) => ing.some((id) => set.has(id));
  if (container === 'board' && ing.includes('bread')) return 'sandwich';
  if (container === 'pan' && any(BATTER)) return st.has('cook') ? 'pancakes' : 'batter';
  if (container === 'bowl' && any(BATTER) && st.has('mix') && !ing.some((id) => FRUIT.has(id) && !st.has('cook'))) return 'batter';
  if (container === 'pot') return st.has('cook') ? 'soup' : 'water';
  if (container === 'bowl') return 'pile';
  return 'spread';
}

// ---------------------------------------------------------------- tools
const TOOL = {
  cut(ctx, lw) {
    shadow(ctx, 50, 86, 30, 5);
    ctx.save(); ctx.translate(50, 50); ctx.rotate(-0.75);
    ctx.beginPath();
    ctx.moveTo(-8, -10); ctx.lineTo(28, -10);
    ctx.quadraticCurveTo(43, -10, 42, -1);
    ctx.quadraticCurveTo(32, 10, -8, 10);
    ctx.closePath();
    out(ctx, lin(ctx, '#e6edf5', 0, -10, 0, 10, 0.6, 0.12), lw);
    ctx.beginPath(); ctx.moveTo(-3, -6); ctx.lineTo(28, -6); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.stroke();
    roundRect(ctx, -13, -11.5, 7, 23, 2.5); out(ctx, '#bfc8d6', lw);
    roundRect(ctx, -46, -8.5, 35, 17, 8.5); out(ctx, lin(ctx, PAL.pink, 0, -8, 0, 8, 0.3, 0.12), lw);
    ctx.fillStyle = '#ffffff';
    for (const x of [-37, -27, -19]) { circ(ctx, x, 0, 2); ctx.fill(); }
    shine(ctx, -30, -4.5, 9, 1.6);
    ctx.restore();
  },
  mix(ctx, lw) {
    shadow(ctx, 50, 87, 30, 5);
    // wooden spoon
    ctx.save(); ctx.translate(58, 50); ctx.rotate(0.5);
    roundRect(ctx, -3.5, -40, 7, 52, 3.5); out(ctx, PAL.woodDark, lw);
    ell(ctx, 0, 24, 10, 14); out(ctx, lin(ctx, PAL.wood, -10, 10, 10, 38), lw);
    ell(ctx, 0, 25, 6, 9.5); flat(ctx, dark(PAL.wood, 0.06));
    ctx.restore();
    // whisk
    ctx.save(); ctx.translate(42, 50); ctx.rotate(-0.45);
    const wires = [16, 10, 4];
    const wire = (w) => { ctx.beginPath(); ctx.moveTo(-2.5, -12); ctx.bezierCurveTo(-w * 1.2, 4, -w, 32, 0, 34); ctx.bezierCurveTo(w, 32, w * 1.2, 4, 2.5, -12); };
    ctx.strokeStyle = OL; ctx.lineWidth = 4.2;
    for (const w of wires) { wire(w); ctx.stroke(); }
    ctx.strokeStyle = '#e3e9f1'; ctx.lineWidth = 1.8;
    for (const w of wires) { wire(w); ctx.stroke(); }
    roundRect(ctx, -5.5, -42, 11, 32, 5.5); out(ctx, lin(ctx, PAL.roofMint, -5, 0, 5, 0, 0.3, 0.12), lw);
    roundRect(ctx, -4.5, -14, 9, 5, 2); out(ctx, '#c7d0dc', lw * 0.8);
    shine(ctx, -2, -32, 1.4, 6);
    ctx.restore();
  },
  cook(ctx, lw) {
    shadow(ctx, 50, 88, 36, 5);
    ell(ctx, 50, 80, 36, 10); out(ctx, '#8d81a3', lw);
    ell(ctx, 50, 77, 36, 10); out(ctx, '#a99dbd', lw);
    ell(ctx, 50, 76.5, 22, 5.5); out(ctx, '#6f6385', lw * 0.8);
    ctx.strokeStyle = '#6f6385'; ctx.lineWidth = 3;
    for (const a of [0.15, 0.85, 1.15, 1.85]) { ctx.beginPath(); ctx.moveTo(50 + Math.cos(a * PI) * 24, 77 + Math.sin(a * PI) * 6.5); ctx.lineTo(50 + Math.cos(a * PI) * 33, 77 + Math.sin(a * PI) * 9); ctx.stroke(); }
    const flame = (x, y, w, h, c) => {
      ctx.beginPath();
      ctx.moveTo(x, y - h);
      ctx.bezierCurveTo(x + w * 0.25, y - h * 0.55, x + w, y - h * 0.5, x + w, y - w);
      ctx.arc(x, y - w, w, 0, PI);
      ctx.bezierCurveTo(x - w, y - h * 0.5, x - w * 0.25, y - h * 0.55, x, y - h);
      ctx.closePath();
      out(ctx, c, lw);
    };
    flame(33, 77, 8, 26, lin(ctx, PAL.orange, 25, 50, 41, 77, 0.2, 0.05));
    flame(67, 77, 8, 26, lin(ctx, PAL.orange, 59, 50, 75, 77, 0.2, 0.05));
    flame(50, 78, 12, 48, lin(ctx, '#f78a5c', 38, 30, 62, 78, 0.3, 0.05));
    flame(50, 76, 6.5, 28, lin(ctx, PAL.yellow, 44, 48, 56, 76, 0.4, 0));
    flame(33, 76, 4, 14, PAL.yellow);
    flame(67, 76, 4, 14, PAL.yellow);
  },
};

// ---------------------------------------------------------------- exports
function begin(ctx, size) {
  ctx.save();
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
}

export function paintIngredient(ctx, id, size) {
  const fn = ING[id];
  if (!fn) return;
  begin(ctx, size);
  shadow(ctx, 50, 88, 28, 4.5);
  fn(ctx, { lw: LW, face: true, cook: false });
  ctx.restore();
}

export function paintContainer(ctx, id, size) {
  const v = VESSELS[id];
  if (!v || !CONTAINERS.includes(id)) return;
  begin(ctx, size);
  v.draw(ctx, LW);
  ctx.restore();
}

export function paintTool(ctx, id, size) {
  const fn = TOOL[id];
  if (!fn) return;
  begin(ctx, size);
  fn(ctx, LW);
  ctx.restore();
}

export function paintProduce(ctx, crop, size) {
  const imageId = crop === 'cabbage' ? 'prop.veg_cabbage' : 'ingredient.' + crop;
  picture(ctx, imageId, size);
}

export function paintDish(ctx, container, ingredients, steps, size, opts = {}) {
  const S = (opts && opts.size) || size || 100;
  if (container === 'toy') {
    picture(ctx, 'obj.' + ingredients[0], S);
    return;
  }
  if (container === 'produce') {
    paintProduce(ctx, ingredients[0], S);
    return;
  }
  if (opts?.plate) {
    const id = plated.get(recipeKey(container, ingredients || [], steps || []));
    if (id && picture(ctx, id, S)) return;
  }
  if (!ingredients?.length && picture(ctx, 'container.' + container, S)) return;
  const ing = (ingredients || []).filter((id) => ING[id]).slice(0, 6);
  const st = new Set(steps || []);
  const cut = st.has('cut'), mixed = st.has('mix'), cooked = st.has('cook');
  const box = CONTAINERS.includes(container) ? container : 'bowl';
  let kind = classify(box, ing, st);
  let vessel = box;
  if (opts && opts.plate) {
    if (kind === 'water') kind = 'spread';
    vessel = ['pile', 'batter', 'soup'].includes(kind) ? 'servebowl' : 'plate';
  }
  const v = VESSELS[vessel], g = v.g;
  const o = { lw: PIECE_LW, cook: false };
  begin(ctx, S);
  v.draw(ctx, LW);
  ctx.save();
  if (v.clip) v.clip(ctx);
  switch (kind) {
    case 'sandwich': paintSandwich(ctx, g, ing, cut, LW * 0.85); break;
    case 'pile': {
      const placed = paintPile(ctx, g, ing, cut, mixed, { ...o, cook: cooked });
      ctx.restore(); ctx.save();
      if (mixed) tossed(ctx, g, placed, cut, { ...o, cook: cooked });
      break;
    }
    case 'batter': paintBatter(ctx, g, ing, mixed, cut, o); break;
    case 'pancakes': paintPancakes(ctx, g, ing, o); break;
    case 'soup': paintSoup(ctx, g, ing, cut, o); break;
    case 'water': paintWater(ctx, g, ing, cut, o); break;
    case 'spread': paintSpread(ctx, g, ing, cut, mixed, { ...o, cook: cooked }); break;
    default: break;
  }
  ctx.restore();
  // steam for warm food
  if (cooked && kind !== 'empty' && kind !== 'sandwich') {
    const top = kind === 'pancakes' ? g.cy - 22 : g.cy - (kind === 'soup' ? 4 : 10);
    steam(ctx, g.cx - 12, top, 20, LW * 0.6);
    steam(ctx, g.cx + 2, top - 4, 24, LW * 0.6);
    steam(ctx, g.cx + 15, top, 18, LW * 0.6);
  }
  ctx.restore();
}
