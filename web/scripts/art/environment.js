import { paintLaundryItem, paintNoteBar, paintSoil } from './minigames.js';
import { paintCraftPiece } from './workshop.js';
import { motionFrames, paintObjectMotion } from './object-motion.js';
import { paintDish, paintProduce } from './food.js';
import { paintHideMarker } from './friends.js';
import { trailButterfly, trailFlower, trailLeaf } from './trail.js';
import { bitmap, picture } from './raster.js';
import { FRAMES, LAYOUT } from './atlas.js';
/**
 * environment.js — procedural ground tiles, props, collectibles and the town backdrop.
 * All painters draw in world units (1 tile = 48) and leave ctx state unchanged.
 *
 * export const TILE = 48
 * export const GROUND: string[]            index = ground code (see docs/ARCHITECTURE.md)
 * export function paintGround(ctx, scene, getTile, tx0, ty0, tx1, ty1)
 *     Paints tiles tx∈[tx0,tx1), ty∈[ty0,ty1); tile (tx,ty) covers world rect (tx*48, ty*48, 48, 48).
 *     getTile(tx,ty) -> ground code (13 = void when out of bounds).
 *     scene: 'town'|'home'|'bakery'|'school'|'clinic' (interior wallpaper / floor themes).
 *     Shapes (path/water/hedge/carpet edges) may overflow ≤6 units into neighbours; call with a
 *     1-tile margin and clip to get seamless chunks.
 * export const PROP_ART: { [kind]: { w, h, ax, ay, frames, flat } }
 *     Visual box (world units) with the anchor (ax, ay) inside it.
 * export function paintProp(ctx, kind, variant, state, frame)   anchor at (0,0)
 * export const COLLECTIBLES: string[]
 * export const COLLECT_ART = { w: 40, h: 40, ax: 20, ay: 34, frames: 2 }
 * export function paintCollectible(ctx, kind, frame)            anchor at (0,0)
 * export function paintBackdrop(ctx, w, h)                       band (0,0)-(w,h), bottom = tree line
 */
import { PAL, roundRect, seeded } from './palette.js';

export const TILE = 48;
const T = TILE;
export const GROUND = ['grass', 'flowers', 'path', 'plaza', 'water', 'sand', 'soil', 'wood', 'tilefloor', 'carpet', 'wall', 'doormat', 'hedge', 'void'];
const G_GRASS = 0, G_FLOWERS = 1, G_PATH = 2, G_PLAZA = 3, G_WATER = 4, G_SAND = 5, G_SOIL = 6,
  G_WOOD = 7, G_TILE = 8, G_CARPET = 9, G_WALL = 10, G_MAT = 11, G_HEDGE = 12, G_VOID = 13;

// ───────────────────────────── colour + drawing helpers ─────────────────────────────

const LW = 2.2;
const TAU = Math.PI * 2;
const mixCache = new Map();
function rgbOf(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** Blend two #rrggbb colours (t = 0 → a, 1 → b); returns #rrggbb. */
function mix(a, b, t) {
  const key = a + b + t;
  let v = mixCache.get(key);
  if (!v) {
    const A = rgbOf(a), B = rgbOf(b);
    v = '#' + A.map((c, i) => Math.round(c + (B[i] - c) * t).toString(16).padStart(2, '0')).join('');
    mixCache.set(key, v);
  }
  return v;
}
const dk = (c, t = 0.18) => mix(c, PAL.outline, t);
const lt = (c, t = 0.4) => mix(c, '#ffffff', t);
const rgba = (c, a) => { const [r, g, b] = rgbOf(c); return `rgba(${r},${g},${b},${a})`; };

function pen(ctx, w = LW, c = PAL.outline) {
  ctx.lineWidth = w; ctx.strokeStyle = c; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
}
function fs(ctx, fill, w = LW) {
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (w) { pen(ctx, w); ctx.stroke(); }
}
function rbox(ctx, x, y, w, h, r, fill, lw = LW) { roundRect(ctx, x, y, w, h, r); fs(ctx, fill, lw); }
function oval(ctx, cx, cy, rx, ry, fill, lw = LW) {
  ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(rx, 0.01), Math.max(ry, 0.01), 0, 0, TAU); fs(ctx, fill, lw);
}
function dot(ctx, cx, cy, r, fill) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fillStyle = fill; ctx.fill(); }
function poly(ctx, pts, fill, lw = LW) {
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath(); fs(ctx, fill, lw);
}
function seg(ctx, x1, y1, x2, y2, w = LW, c = PAL.outline) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); pen(ctx, w, c); ctx.stroke();
}
function shadow(ctx, cx, cy, rx, ry) {
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.fillStyle = PAL.shadow; ctx.fill();
}
/** Small white highlight arc (top-left light). */
function gleam(ctx, cx, cy, r, a0 = Math.PI * 1.05, a1 = Math.PI * 1.45, w = 2.2) {
  ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); pen(ctx, w, PAL.highlight); ctx.stroke();
}
function heartPath(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.9);
  ctx.bezierCurveTo(cx - s * 1.3, cy + s * 0.1, cx - s * 0.9, cy - s * 1.0, cx, cy - s * 0.35);
  ctx.bezierCurveTo(cx + s * 0.9, cy - s * 1.0, cx + s * 1.3, cy + s * 0.1, cx, cy + s * 0.9);
  ctx.closePath();
}
function heart(ctx, cx, cy, s, fill, lw = 0) { heartPath(ctx, cx, cy, s); fs(ctx, fill, lw); }
function starPath(ctx, cx, cy, R, r, n = 5, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rad = i & 1 ? r : R, a = rot + (i * Math.PI) / n;
    ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
}
function star(ctx, cx, cy, R, fill, lw = 0) { starPath(ctx, cx, cy, R, R * 0.48); ctx.lineJoin = 'round'; fs(ctx, fill, lw); }
function paw(ctx, cx, cy, s, fill) {
  oval(ctx, cx, cy + s * 0.35, s * 0.62, s * 0.5, fill, 0);
  dot(ctx, cx - s * 0.62, cy - s * 0.25, s * 0.25, fill);
  dot(ctx, cx - s * 0.22, cy - s * 0.62, s * 0.26, fill);
  dot(ctx, cx + s * 0.22, cy - s * 0.62, s * 0.26, fill);
  dot(ctx, cx + s * 0.62, cy - s * 0.25, s * 0.25, fill);
}
/** Cute face: dot eyes, smile (or small sad mouth), cheeks. s ≈ 1 → eyes 6 apart. */
function face(ctx, cx, cy, s = 1, happy = true, cheeks = true) {
  if (happy) {
    dot(ctx, cx - 3 * s, cy, 1.25 * s, PAL.eye); dot(ctx, cx + 3 * s, cy, 1.25 * s, PAL.eye);
    ctx.beginPath(); ctx.arc(cx, cy + 1.6 * s, 1.6 * s, 0.15 * Math.PI, 0.85 * Math.PI); pen(ctx, 1.1 * s, PAL.eye); ctx.stroke();
  } else {
    // droopy eyes + tiny flat mouth
    ctx.beginPath(); ctx.arc(cx - 3 * s, cy + 0.6 * s, 1.3 * s, 1.1 * Math.PI, 1.9 * Math.PI);
    ctx.moveTo(cx + 4.3 * s, cy + 0.6 * s); ctx.arc(cx + 3 * s, cy + 0.6 * s, 1.3 * s, 1.9 * Math.PI, 1.1 * Math.PI, true);
    pen(ctx, 1.1 * s, PAL.eye); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy + 4.2 * s, 1.3 * s, 1.2 * Math.PI, 1.8 * Math.PI); ctx.stroke();
  }
  if (cheeks) { dot(ctx, cx - 5 * s, cy + 2.2 * s, 1.4 * s, PAL.cheek); dot(ctx, cx + 5 * s, cy + 2.2 * s, 1.4 * s, PAL.cheek); }
}
/** 2.5D block: whole silhouette in `front`, top face of depth `top` in `fill`, darker right edge. */
function block(ctx, x, y, w, h, top, r, fill, front = dk(fill, 0.14)) {
  rbox(ctx, x, y, w, h, r, front);
  ctx.save(); roundRect(ctx, x, y, w, h, r); ctx.clip();
  ctx.fillStyle = 'rgba(107,87,112,0.08)'; ctx.fillRect(x + w - 6, y + top, 6, h - top);
  ctx.restore();
  rbox(ctx, x, y, w, top, r, fill, 1.6);
  seg(ctx, x + r * 0.7 + 1, y + 2.5, x + w * 0.45, y + 2.5, 1.6, PAL.highlight);
}
function hash(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
const rnd = (x, y, s) => seeded(hash(x, y, s) || 1);

// ───────────────────────────────────── ground ─────────────────────────────────────

const THEMES = {
  home: { wall: PAL.wallHome, floor: G_WOOD, motif: 'hearts', carpet: PAL.carpet, carpetEdge: PAL.carpetEdge, tileAlt: mix(PAL.tile, PAL.tileLine, 0.45) },
  bakery: { wall: PAL.wallBakery, floor: G_TILE, motif: 'stripes', carpet: '#fbdcc0', carpetEdge: '#f3c59f', tileAlt: mix(PAL.tile, PAL.carpet, 0.45) },
  school: { wall: PAL.wallSchool, floor: G_WOOD, motif: 'rail', carpet: '#c9ddf6', carpetEdge: '#aecaf0', tileAlt: mix(PAL.tile, PAL.wallSchool, 0.8) },
  workshop: { wall: '#e6d9b9', floor: G_WOOD, motif: 'rail', carpet: '#cedbc5', carpetEdge: '#a2b59b', tileAlt: '#e3d3bb' },
  library: { wall: '#e8ddbf', floor: G_WOOD, motif: 'rail', carpet: '#c9d6e2', carpetEdge: '#aabacc', tileAlt: '#e0d4bf' },
  market: { wall: '#e8e5bd', floor: G_TILE, motif: 'rail', carpet: '#f3dfaf', carpetEdge: '#c9aa75', tileAlt: '#e4d6b8' },
  clinic: { wall: PAL.wallClinic, floor: G_TILE, motif: 'paws', carpet: '#cfeedd', carpetEdge: '#b2e0c8', tileAlt: mix(PAL.tile, PAL.roofBlue, 0.35) },
};
THEMES.town = THEMES.home;

const OUTDOOR = (c) => c <= G_SOIL || c === G_HEDGE;
const isFloor = (c) => c !== G_WALL && c !== G_VOID;

/** Runs fn(gx, gy, rng) for each cell of a global grid (cell size) overlapping the tile ± pad. */
function cells(tx, ty, cell, pad, salt, fn) {
  const x0 = Math.floor((tx * T - pad) / cell), x1 = Math.floor((tx * T + T + pad) / cell);
  const y0 = Math.floor((ty * T - pad) / cell), y1 = Math.floor((ty * T + T + pad) / cell);
  for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) fn(gx, gy, rnd(gx, gy, salt));
}
function clipTile(ctx, tx, ty) { ctx.save(); ctx.beginPath(); ctx.rect(tx * T, ty * T, T, T); ctx.clip(); }

/** Rounded patch shape: exposed sides (neighbour not connected) are inset, exposed corners rounded. */
function patchPath(ctx, tx, ty, nb, inset, r) {
  const x = tx * T, y = ty * T;
  const l = x + (nb.w ? 0 : inset), rt = x + T - (nb.e ? 0 : inset);
  const t = y + (nb.n ? 0 : inset), b = y + T - (nb.s ? 0 : inset);
  const rr = Math.max(0, r);
  const tl = !nb.n && !nb.w ? rr : 0, tr = !nb.n && !nb.e ? rr : 0, br = !nb.s && !nb.e ? rr : 0, bl = !nb.s && !nb.w ? rr : 0;
  ctx.beginPath();
  ctx.moveTo(l + tl, t);
  ctx.arcTo(rt, t, rt, b, tr); ctx.arcTo(rt, b, l, b, br); ctx.arcTo(l, b, l, t, bl); ctx.arcTo(l, t, rt, t, tl);
  ctx.closePath();
}
function neighbours(at, tx, ty, conn) {
  return { n: conn(at(tx, ty - 1)), s: conn(at(tx, ty + 1)), w: conn(at(tx - 1, ty)), e: conn(at(tx + 1, ty)) };
}

const PATCHES = [
  { code: G_SAND, conn: (c) => c === G_SAND || c === G_WATER || c === G_VOID, inset: 3, r: 16, rim: 2.5, edge: PAL.sandDark, fill: PAL.sand },
  { code: G_SOIL, conn: (c) => c === G_SOIL, inset: 4, r: 12, rim: 3, edge: PAL.soilDark, fill: PAL.soil, bank: 'rgba(107,87,112,0.10)' },
  { code: G_PATH, conn: (c) => c === G_PATH || c === G_PLAZA || c === G_VOID, inset: 3, r: 16, rim: 2.5, edge: PAL.pathEdge, fill: PAL.path },
  { code: G_PLAZA, conn: (c) => c === G_PLAZA || c === G_PATH || c === G_VOID, inset: 2, r: 12, rim: 0, edge: PAL.plazaLine, fill: PAL.plazaLine },
  { code: G_WATER, conn: (c) => c === G_WATER || c === G_VOID, inset: 3, r: 20, rim: 3.5, edge: PAL.waterLight, fill: PAL.water, bank: 'rgba(107,87,112,0.13)' },
  { code: G_CARPET, conn: (c) => c === G_CARPET, inset: 4, r: 12, rim: 3, edge: null, fill: null },
];

function paintFloorBase(ctx, th, code, tx, ty) {
  const x = tx * T, y = ty * T;
  if (code === G_WOOD) {
    clipTile(ctx, tx, ty);
    ctx.fillStyle = PAL.woodLine; ctx.fillRect(x, y, T, T);
    const ph = 12, plen = 72;
    for (let row = 0; row < 4; row++) {
      const gr = ty * 4 + row, py = y + row * ph, off = (hash(gr, 7, 3) % plen);
      const i0 = Math.floor((x - off) / plen), i1 = Math.floor((x + T - off) / plen);
      for (let i = i0; i <= i1; i++) {
        const r = rnd(i, gr, 5);
        const px = off + i * plen;
        ctx.fillStyle = mix(PAL.wood, PAL.woodDark, r() * 0.45);
        roundRect(ctx, px + 0.8, py + 0.8, plen - 1.6, ph - 1.6, 2.5); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(px + 3, py + 1.6, plen - 6, 1.4);
        if (r() < 0.5) { // wood grain
          ctx.beginPath(); const gx = px + 10 + r() * 40;
          ctx.ellipse(gx, py + ph / 2, 6, 1.6, 0, 0, TAU); pen(ctx, 0.8, rgba(PAL.woodLine, 0.6)); ctx.stroke();
        }
      }
    }
    ctx.restore();
  } else if (code === G_TILE) {
    ctx.fillStyle = PAL.tileLine; ctx.fillRect(x, y, T, T);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const alt = ((tx * 2 + i + ty * 2 + j) & 1) === 1;
      const px = x + i * 24, py = y + j * 24;
      ctx.fillStyle = alt ? th.tileAlt : PAL.tile;
      roundRect(ctx, px + 1, py + 1, 22, 22, 5); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; roundRect(ctx, px + 3.5, py + 3, 9, 3, 1.5); ctx.fill();
    }
  }
}

function paintGrass(ctx, tx, ty) {
  const x = tx * T, y = ty * T;
  ctx.fillStyle = PAL.grass; ctx.fillRect(x, y, T, T);
  clipTile(ctx, tx, ty);
  cells(tx, ty, 32, 26, 11, (gx, gy, r) => {
    const cx = gx * 32 + r() * 32, cy = gy * 32 + r() * 32, rad = 12 + r() * 12;
    ctx.fillStyle = r() < 0.5 ? 'rgba(214,239,192,0.55)' : 'rgba(168,212,143,0.38)';
    ctx.beginPath(); ctx.ellipse(cx, cy, rad, rad * 0.7, 0, 0, TAU); ctx.fill();
  });
  cells(tx, ty, 16, 6, 12, (gx, gy, r) => {
    if (r() > 0.32) return;
    const cx = gx * 16 + 3 + r() * 10, cy = gy * 16 + 4 + r() * 10;
    ctx.beginPath();
    ctx.moveTo(cx - 3, cy - 3.5); ctx.quadraticCurveTo(cx - 2, cy - 0.5, cx - 1, cy + 1);
    ctx.moveTo(cx, cy - 5); ctx.lineTo(cx, cy + 1);
    ctx.moveTo(cx + 3, cy - 3.5); ctx.quadraticCurveTo(cx + 2, cy - 0.5, cx + 1, cy + 1);
    pen(ctx, 1.5, PAL.grassDark); ctx.stroke();
  });
  ctx.restore();
}

const FLOWER_COLS = ['#ffffff', PAL.pink, '#fff3a6', PAL.purple, '#bfe0ff', '#ffc4a8'];
function paintFlowers(ctx, tx, ty) {
  const r = rnd(tx, ty, 21), n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const cx = tx * T + 7 + r() * 34, cy = ty * T + 7 + r() * 34, col = FLOWER_COLS[Math.floor(r() * FLOWER_COLS.length)];
    const s = 2 + r() * 0.8;
    dot(ctx, cx + 3, cy + 3.5, 1.8, PAL.leafDark);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + r();
      dot(ctx, cx + Math.cos(a) * s * 1.05, cy + Math.sin(a) * s * 1.05, s * 0.85, col);
    }
    dot(ctx, cx, cy, s * 0.6, col === '#fff3a6' ? PAL.orange : PAL.yellow);
  }
}

function paintPatchDetail(ctx, p, th, tx, ty, nb) {
  const x = tx * T, y = ty * T;
  ctx.save();
  patchPath(ctx, tx, ty, nb, p.inset + p.rim, p.r - p.rim); ctx.clip();
  if (p.code === G_PATH) {
    cells(tx, ty, 12, 0, 31, (gx, gy, r) => {
      if (r() < 0.55) dot(ctx, gx * 12 + r() * 12, gy * 12 + r() * 12, 0.9 + r() * 0.8, PAL.pathEdge);
    });
  } else if (p.code === G_PLAZA) {
    for (let j = 0; j < 2; j++) {
      const gr = ty * 2 + j, off = (gr & 1) * 12, py = y + j * 24;
      const i0 = Math.floor((x - off) / 24), i1 = Math.floor((x + T - off) / 24);
      for (let i = i0; i <= i1; i++) {
        const r = rnd(i, gr, 33), px = off + i * 24;
        ctx.fillStyle = mix(PAL.plaza, r() < 0.5 ? '#ffffff' : PAL.plazaLine, r() * 0.45);
        roundRect(ctx, px + 1.5, py + 1.5, 21, 21, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)'; roundRect(ctx, px + 4.5, py + 4, 8, 2.6, 1.3); ctx.fill();
        ctx.fillStyle = 'rgba(107,87,112,0.06)'; roundRect(ctx, px + 1.5, py + 18, 21, 4.5, 2); ctx.fill();
      }
    }
  } else if (p.code === G_SAND) {
    cells(tx, ty, 8, 0, 41, (gx, gy, r) => {
      if (r() < 0.45) dot(ctx, gx * 8 + r() * 8, gy * 8 + r() * 8, 0.8 + r() * 0.7, PAL.sandDark);
    });
  } else if (p.code === G_SOIL) {
    for (let k = 0; k < 4; k++) {
      const fy = y + k * 12 + 8;
      seg(ctx, x - 2, fy, x + T + 2, fy, 3.2, PAL.soilDark);
      seg(ctx, x - 2, fy - 5, x + T + 2, fy - 5, 1.6, 'rgba(255,240,225,0.28)');
    }
    cells(tx, ty, 12, 0, 43, (gx, gy, r) => { if (r() < 0.3) dot(ctx, gx * 12 + r() * 12, gy * 12 + 2 + r() * 3, 1.1, PAL.soilDark); });
  } else if (p.code === G_WATER) {
    cells(tx, ty, 40, 30, 51, (gx, gy, r) => {
      ctx.fillStyle = 'rgba(140,203,230,0.55)';
      ctx.beginPath(); ctx.ellipse(gx * 40 + r() * 40, gy * 40 + r() * 40, 14 + r() * 10, 9 + r() * 6, 0, 0, TAU); ctx.fill();
    });
    cells(tx, ty, 24, 10, 52, (gx, gy, r) => {
      if (r() < 0.45) return;
      const cx = gx * 24 + 4 + r() * 16, cy = gy * 24 + 4 + r() * 16, w = 4 + r() * 4;
      ctx.beginPath(); ctx.moveTo(cx - w, cy); ctx.quadraticCurveTo(cx - w / 2, cy - 2.4, cx, cy); ctx.quadraticCurveTo(cx + w / 2, cy - 2.4, cx + w, cy);
      pen(ctx, 1.5, 'rgba(255,255,255,0.75)'); ctx.stroke();
    });
  } else if (p.code === G_CARPET) {
    cells(tx, ty, 12, 0, 61, (gx, gy) => {
      if (((gx + gy) & 1) === 0) dot(ctx, gx * 12 + 6, gy * 12 + 6, 1.6, 'rgba(255,255,255,0.55)');
      else { heartPath(ctx, gx * 12 + 6, gy * 12 + 6, 1.8); ctx.fillStyle = rgba(th.carpetEdge, 0.7); ctx.fill(); }
    });
  }
  ctx.restore();
  // edge decoration on exposed sides
  if (p.code === G_PATH || p.code === G_WATER || p.code === G_CARPET) {
    const r = rnd(tx, ty, 71);
    const sides = [['n', 0, 1], ['s', 0, 1], ['w', 1, 0], ['e', 1, 0]];
    for (const [side] of sides) {
      if (nb[side]) continue;
      if (p.code === G_CARPET) {
        // stitched border
        ctx.save(); ctx.setLineDash([3, 3]);
        const k = p.inset + 5;
        const pts = { n: [x + (nb.w ? 0 : k + 4), y + k, x + T - (nb.e ? 0 : k + 4), y + k], s: [x + (nb.w ? 0 : k + 4), y + T - k, x + T - (nb.e ? 0 : k + 4), y + T - k],
          w: [x + k, y + (nb.n ? 0 : k + 4), x + k, y + T - (nb.s ? 0 : k + 4)], e: [x + T - k, y + (nb.n ? 0 : k + 4), x + T - k, y + T - (nb.s ? 0 : k + 4)] }[side];
        seg(ctx, pts[0], pts[1], pts[2], pts[3], 1.3, 'rgba(255,255,255,0.8)');
        ctx.restore();
        continue;
      }
      const n = p.code === G_PATH ? (r() < 0.4 ? 1 : 0) : 1;
      for (let i = 0; i < n; i++) {
        const along = 8 + r() * 32, d = p.code === G_PATH ? p.inset + 2 + r() * 2 : p.inset + 7;
        const px = side === 'w' ? x + d : side === 'e' ? x + T - d : x + along;
        const py = side === 'n' ? y + d : side === 's' ? y + T - d : y + along;
        if (p.code === G_PATH) { oval(ctx, px, py, 3 + r(), 2.2 + r() * 0.6, '#efe6dc', 0); ctx.strokeStyle = PAL.outlineSoft; ctx.lineWidth = 1; ctx.stroke(); }
        else { // shoreline sparkle
          ctx.beginPath(); const hz = side === 'n' || side === 's';
          ctx.moveTo(px - (hz ? 5 : 0), py - (hz ? 0 : 5)); ctx.lineTo(px + (hz ? 5 : 0), py + (hz ? 0 : 5));
          pen(ctx, 1.8, 'rgba(255,255,255,0.8)'); ctx.stroke();
        }
      }
    }
  }
}

function hedgeBumps(nb, tx, ty) {
  const x = tx * T, y = ty * T, out = [];
  for (let k = 0; k < 4; k++) {
    const a = 6 + k * 12;
    if (!nb.n) out.push(x + a, y + 7);
    if (!nb.s) out.push(x + a, y + T - 7);
    if (!nb.w) out.push(x + 7, y + a);
    if (!nb.e) out.push(x + T - 7, y + a);
  }
  return out;
}
function paintHedge(ctx, at, tx, ty, pass) {
  const nb = neighbours(at, tx, ty, (c) => c === G_HEDGE || c === G_VOID);
  const bumps = hedgeBumps(nb, tx, ty);
  if (pass === 0) { // outline silhouette
    patchPath(ctx, tx, ty, nb, 4.5, 16); ctx.fillStyle = PAL.outline; ctx.fill();
    for (let i = 0; i < bumps.length; i += 2) dot(ctx, bumps[i], bumps[i + 1], 9.2, PAL.outline);
    return;
  }
  if (pass === 1) {
    patchPath(ctx, tx, ty, nb, 6.7, 14); ctx.fillStyle = PAL.hedgeDark; ctx.fill();
    for (let i = 0; i < bumps.length; i += 2) dot(ctx, bumps[i], bumps[i + 1], 7, PAL.hedgeDark);
    return;
  }
  // leafy volume
  ctx.save();
  patchPath(ctx, tx, ty, nb, 6.7, 14);
  for (let i = 0; i < bumps.length; i += 2) { ctx.moveTo(bumps[i] + 7, bumps[i + 1]); ctx.arc(bumps[i], bumps[i + 1], 7, 0, TAU); }
  ctx.clip();
  const bottom = ty * T + T;
  cells(tx, ty, 14, 12, 81, (gx, gy, r) => {
    const cx = gx * 14 + 2 + r() * 10, cy = gy * 14 + 2 + r() * 10;
    const front = !nb.s && cy > bottom - 13;
    dot(ctx, cx, cy, 8, front ? dk(PAL.hedgeDark, 0.12) : PAL.hedge);
    dot(ctx, cx - 2.6, cy - 2.8, 3.6, front ? PAL.hedgeDark : lt(PAL.hedge, 0.28));
  });
  cells(tx, ty, 16, 4, 82, (gx, gy, r) => {
    if (r() < 0.6) dot(ctx, gx * 16 + r() * 16, gy * 16 + r() * 16, 1.4, 'rgba(255,255,255,0.55)');
  });
  ctx.restore();
}

/** 'face' (wall with floor below), 'upper' (wallpaper above a face) or 'cap' (wall top seen from above). */
function wallKind(at, tx, ty, depth = 0) {
  const b = at(tx, ty + 1);
  if (isFloor(b)) return 'face';
  if (isFloor(at(tx - 1, ty)) || isFloor(at(tx + 1, ty))) return 'cap';
  if (b === G_VOID) return 'cap';
  if (depth < 24 && wallKind(at, tx, ty + 1, depth + 1) === 'cap') return 'cap';
  return 'upper';
}

function paintWallpaper(ctx, th, tx, ty) {
  const x = tx * T, y = ty * T;
  ctx.fillStyle = th.wall; ctx.fillRect(x, y, T, T);
  const m = th.motif;
  if (m === 'hearts') {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const cx = x + 12 + i * 24, cy = y + 12 + j * 24;
      if (((i + j + tx + ty) & 1) === 0) heart(ctx, cx, cy, 2.6, rgba(PAL.roofPink, 0.55));
      else dot(ctx, cx, cy, 1.7, rgba(PAL.wallTrim, 0.9));
    }
  } else if (m === 'stripes') {
    ctx.fillStyle = rgba(PAL.carpet, 0.65);
    for (let i = 0; i < 3; i++) ctx.fillRect(x + i * 16 + 4, y, 8, T);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) dot(ctx, x + i * 16 + 14, y + j * 12 + 6, 1, 'rgba(255,255,255,0.7)');
  } else if (m === 'rail') {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const cx = x + 12 + i * 24, cy = y + 12 + j * 24;
      if (((i + j) & 1) === 0) star(ctx, cx, cy, 3, 'rgba(255,255,255,0.75)');
      else dot(ctx, cx, cy, 1.6, rgba(PAL.roofMint, 0.9));
    }
  } else { // paws
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const cx = x + 12 + i * 24 + (j ? 6 : -2), cy = y + 12 + j * 24;
      if (((i + j) & 1) === 0) paw(ctx, cx, cy, 3.4, rgba(PAL.roofBlue, 0.7));
      else dot(ctx, cx, cy, 1.5, 'rgba(255,255,255,0.9)');
    }
  }
}

function paintWall(ctx, th, at, tx, ty) {
  const x = tx * T, y = ty * T;
  const kind = wallKind(at, tx, ty);
  const above = at(tx, ty - 1);
  if (kind === 'cap') {
    const isCap = (c, ox, oy) => c === G_WALL && wallKind(at, tx + ox, ty + oy) === 'cap';
    const nb = { n: isCap(above, 0, -1) || above === G_VOID, s: isCap(at(tx, ty + 1), 0, 1) || at(tx, ty + 1) === G_VOID,
      w: isCap(at(tx - 1, ty), -1, 0) || at(tx - 1, ty) === G_VOID, e: isCap(at(tx + 1, ty), 1, 0) || at(tx + 1, ty) === G_VOID };
    const capC = mix(th.wall, PAL.wallTrim, 0.75);
    ctx.fillStyle = dk(capC, 0.1); ctx.fillRect(x, y, T, T);
    patchPath(ctx, tx, ty, nb, 5, 6); ctx.fillStyle = capC; ctx.fill();
    patchPath(ctx, tx, ty, nb, 9, 5); ctx.fillStyle = lt(capC, 0.35); ctx.fill();
    // outline along sides that meet floor / wallpaper
    const edges = { n: [x, y, x + T, y], s: [x, y + T, x + T, y + T], w: [x, y, x, y + T], e: [x + T, y, x + T, y + T] };
    for (const k of ['n', 's', 'w', 'e']) if (!nb[k]) { const e = edges[k]; seg(ctx, e[0], e[1], e[2], e[3], 2.4); }
    return;
  }
  paintWallpaper(ctx, th, tx, ty);
  if (above === G_VOID || (above !== G_WALL && !isFloor(above))) {
    // cornice at the very top
    ctx.fillStyle = PAL.wallTrim; ctx.fillRect(x, y, T, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x, y + 2, T, 2);
    seg(ctx, x - 1, y + 9, x + T + 1, y + 9, 1.6);
    ctx.fillStyle = 'rgba(107,87,112,0.10)'; ctx.fillRect(x, y + 9.8, T, 5);
  } else if (above === G_WALL && wallKind(at, tx, ty - 1) === 'cap') {
    seg(ctx, x - 1, y, x + T + 1, y, 2.4);
  }
  if (kind === 'face') {
    if (th.motif === 'rail') {
      ctx.fillStyle = mix(th.wall, PAL.roofMint, 0.55); ctx.fillRect(x, y + 20, T, T - 20);
      for (let i = 0; i < 4; i++) seg(ctx, x + 6 + i * 12, y + 26, x + 6 + i * 12, y + T - 12, 1.2, 'rgba(107,87,112,0.12)');
      ctx.fillStyle = PAL.woodDark; ctx.fillRect(x, y + 17, T, 5); seg(ctx, x - 1, y + 22, x + T + 1, y + 22, 1.4);
      seg(ctx, x - 1, y + 17, x + T + 1, y + 17, 1.4);
      const r = rnd(tx, ty, 91);
      if (r() < 0.6) { const cx = x + 8 + r() * 28; rbox(ctx, cx, y + 13.5, 9, 3.4, 1.5, ['#ffffff', PAL.yellow, PAL.pink, PAL.blue][Math.floor(r() * 4)], 0.9); }
    }
    ctx.fillStyle = PAL.wallTrim; ctx.fillRect(x, y + T - 9, T, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(x, y + T - 7.5, T, 1.6);
    seg(ctx, x - 1, y + T - 9, x + T + 1, y + T - 9, 1.5);
    seg(ctx, x - 1, y + T, x + T + 1, y + T, 2);
  }
}

function paintDoormat(ctx, th, tx, ty) {
  const x = tx * T, y = ty * T;
  paintFloorBase(ctx, th, th.floor, tx, ty);
  ctx.fillStyle = 'rgba(107,87,112,0.12)'; roundRect(ctx, x + 4, y + 7, 41, 38, 8); ctx.fill();
  rbox(ctx, x + 4, y + 4, 40, 38, 8, PAL.doormat, 2);
  ctx.save(); roundRect(ctx, x + 8, y + 8, 32, 30, 5); ctx.clip();
  ctx.fillStyle = dk(PAL.doormat, 0.06); ctx.fillRect(x + 8, y + 8, 32, 30);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    if ((i + j) & 1) { ctx.fillStyle = lt(PAL.doormat, 0.25); ctx.fillRect(x + 8 + i * 4, y + 8 + j * 4, 4, 4); }
  }
  ctx.restore();
  pen(ctx, 1.2, 'rgba(255,255,255,0.6)'); roundRect(ctx, x + 8, y + 8, 32, 30, 5); ctx.stroke();
  // arrow hint (points out of the room = down)
  ctx.beginPath();
  ctx.moveTo(x + 16, y + 16); ctx.lineTo(x + 24, y + 23); ctx.lineTo(x + 32, y + 16);
  ctx.moveTo(x + 16, y + 24); ctx.lineTo(x + 24, y + 31); ctx.lineTo(x + 32, y + 24);
  pen(ctx, 3.6, PAL.cream); ctx.stroke();
}

function paintVoid(ctx, tx, ty) {
  ctx.fillStyle = PAL.wallCream; ctx.fillRect(tx * T, ty * T, T, T);
  ctx.fillStyle = 'rgba(91,74,94,0.78)'; ctx.fillRect(tx * T, ty * T, T, T);
}

// The town pond follows the water cells in town.txt. Draw its continuous bank in
// world coordinates so neighbouring ground chunks clip exactly the same curve.
function paintTownPond(ctx, water) {
  ctx.save();
  ctx.scale(T, T);
  ctx.beginPath();
  ctx.moveTo(36.45, 10.15);
  ctx.bezierCurveTo(37.20, 9.80, 37.95, 10.04, 38.30, 10.83);
  ctx.bezierCurveTo(38.68, 11.38, 39.03, 11.85, 38.84, 12.65);
  ctx.bezierCurveTo(38.72, 13.37, 38.78, 13.80, 38.14, 14.31);
  ctx.bezierCurveTo(37.38, 14.85, 37.36, 15.72, 36.61, 15.82);
  ctx.bezierCurveTo(35.83, 15.92, 35.70, 15.16, 35.39, 14.64);
  ctx.bezierCurveTo(35.05, 13.96, 35.27, 13.60, 34.68, 13.26);
  ctx.bezierCurveTo(33.89, 12.88, 34.04, 12.27, 34.78, 11.86);
  ctx.bezierCurveTo(35.62, 11.43, 35.57, 10.53, 36.45, 10.15);
  ctx.closePath();
  ctx.strokeStyle = PAL.sandDark;
  ctx.lineWidth = 0.13;
  ctx.stroke();
  ctx.clip();
  if (water) {
    for (let y = 9; y < 16; y++) for (let x = 33; x < 39; x++) {
      const w = water.width / 4, h = water.height / 4;
      ctx.drawImage(water, x % 4 * w, y % 4 * h, w, h, x, y, 1, 1);
    }
  } else {
    ctx.fillStyle = PAL.water;
    ctx.fill();
  }
  ctx.strokeStyle = PAL.waterLight;
  ctx.lineWidth = 0.10;
  ctx.stroke();
  ctx.restore();
}

export function paintGround(ctx, scene, getTile, tx0, ty0, tx1, ty1) {
  const th = THEMES[scene] || THEMES.town;
  const pond = scene === 'town' && tx0 < 40 && tx1 > 33 && ty0 < 17 && ty1 > 9;
  const tiles = new Map();
  let complete = true;
  for (let y=ty0; y<ty1; y++) for (let x=tx0; x<tx1; x++) {
    const code=getTile(x,y);
    if (code<0 || code===G_VOID || tiles.has(code)) continue;
    const id=code===G_WALL && scene!=='town' && THEMES[scene] ? 'wall.'+scene : GROUND[code];
    const tile=bitmap('ground.'+id);
    tiles.set(code,tile);
    if (!tile) complete=false;
  }
  if (complete) {
    for (let y=ty0; y<ty1; y++) for (let x=tx0; x<tx1; x++) {
      const code=getTile(x,y), im=pond && code === G_WATER ? bitmap('ground.grass') : tiles.get(code);
      if (!im) { paintVoid(ctx,x,y); continue; }
      if (code===G_MAT) {
        ctx.fillStyle=th.wall; ctx.fillRect(x*T,y*T,T,T);
        ctx.drawImage(im,x*T+3,y*T+4,T-6,T-8);
      } else {
        const sw=im.width/4, sh=im.height/4;
        ctx.drawImage(im,((x%4+4)%4)*sw,((y%4+4)%4)*sh,sw,sh,x*T,y*T,T,T);
      }
    }
    if (pond) paintTownPond(ctx, bitmap('ground.water'));
    return;
  }
  const at = (x, y) => { const v = getTile(x, y); return v >= 0 && v <= 13 ? v : G_VOID; };
  const each = (fn) => { for (let ty = ty0; ty < ty1; ty++) for (let tx = tx0; tx < tx1; tx++) fn(at(tx, ty), tx, ty); };
  const floorNear = (tx, ty) => {
    for (const [ox, oy] of [[0, 1], [0, -1], [-1, 0], [1, 0]]) { const c = at(tx + ox, ty + oy); if (c === G_WOOD || c === G_TILE) return c; }
    return th.floor;
  };
  ctx.save();
  // 1. base layer
  each((c, tx, ty) => {
    if (OUTDOOR(c)) {
      const sandy = c === G_WATER && [at(tx, ty - 1), at(tx, ty + 1), at(tx - 1, ty), at(tx + 1, ty)].includes(G_SAND);
      if (sandy) { ctx.fillStyle = PAL.sand; ctx.fillRect(tx * T, ty * T, T, T); } else paintGrass(ctx, tx, ty);
    } else if (c === G_WOOD || c === G_TILE) paintFloorBase(ctx, th, c, tx, ty);
    else if (c === G_CARPET) paintFloorBase(ctx, th, floorNear(tx, ty), tx, ty);
    else if (c === G_MAT) paintDoormat(ctx, th, tx, ty);
    else if (c === G_VOID) paintVoid(ctx, tx, ty);
  });
  each((c, tx, ty) => { if (c === G_FLOWERS) paintFlowers(ctx, tx, ty); });
  // 2. rounded patches (outer edge pass over all tiles, then fill pass, then detail)
  for (const p of PATCHES) {
    if (pond && p.code === G_WATER) continue;
    const edge = p.code === G_CARPET ? th.carpetEdge : p.edge, fill = p.code === G_CARPET ? th.carpet : p.fill;
    if (p.bank) each((c, tx, ty) => { if (c === p.code) { patchPath(ctx, tx, ty, neighbours(at, tx, ty, p.conn), p.inset - 2.5, p.r + 2.5); ctx.fillStyle = p.bank; ctx.fill(); } });
    each((c, tx, ty) => { if (c === p.code) { patchPath(ctx, tx, ty, neighbours(at, tx, ty, p.conn), p.inset, p.r); ctx.fillStyle = edge; ctx.fill(); } });
    if (p.rim) each((c, tx, ty) => { if (c === p.code) { patchPath(ctx, tx, ty, neighbours(at, tx, ty, p.conn), p.inset + p.rim, p.r - p.rim); ctx.fillStyle = fill; ctx.fill(); } });
    each((c, tx, ty) => { if (c === p.code) paintPatchDetail(ctx, p, th, tx, ty, neighbours(at, tx, ty, p.conn)); });
  }
  if (pond) paintTownPond(ctx, tiles.get(G_WATER));
  // 3. hedges
  for (let pass = 0; pass < 3; pass++) each((c, tx, ty) => { if (c === G_HEDGE) paintHedge(ctx, at, tx, ty, pass); });
  // 4. walls
  each((c, tx, ty) => { if (c === G_WALL) paintWall(ctx, th, at, tx, ty); });
  // 5. contact shadows cast onto walkable ground
  each((c, tx, ty) => {
    if (c === G_WALL || c === G_HEDGE || c === G_VOID || c === G_WATER) return;
    const x = tx * T, y = ty * T, n = at(tx, ty - 1);
    ctx.fillStyle = 'rgba(86,64,104,0.13)';
    if (n === G_HEDGE) { ctx.beginPath(); ctx.ellipse(x + T / 2, y, T * 0.62, 7, 0, 0, Math.PI); ctx.fill(); }
    if (n === G_WALL) { ctx.fillRect(x, y, T, 7); ctx.fillRect(x, y, T, 3); }
    if (!OUTDOOR(c)) {
      if (at(tx - 1, ty) === G_WALL) ctx.fillRect(x, y, 5, T);
      if (at(tx + 1, ty) === G_WALL) ctx.fillRect(x + T - 5, y, 5, T);
    }
  });
  ctx.restore();
}

// ───────────────────────────────────── props ─────────────────────────────────────

function arcTrap(ctx, yb, yt, hb, ht, r) {
  ctx.beginPath();
  ctx.moveTo(0, yb);
  ctx.arcTo(-hb, yb, -ht, yt, r); ctx.arcTo(-ht, yt, ht, yt, r * 1.6);
  ctx.arcTo(ht, yt, hb, yb, r * 1.6); ctx.arcTo(hb, yb, 0, yb, r);
  ctx.closePath();
}
/** Hip roof seen from the front: trapezoid with scalloped shingles, lit from the top-left. */
function roof(ctx, yb, yt, hb, ht, col) {
  arcTrap(ctx, yb, yt, hb, ht, 10); fs(ctx, col, 2.6);
  ctx.save(); arcTrap(ctx, yb, yt, hb, ht, 10); ctx.clip();
  const line = dk(col, 0.16);
  for (let y = yb - 12, row = 0; y > yt + 6; y -= 15, row++) {
    ctx.beginPath();
    for (let x = -hb - (row & 1) * 9; x < hb + 18; x += 18) { ctx.moveTo(x + 9, y); ctx.arc(x, y, 9, 0, Math.PI); }
    pen(ctx, 1.6, line); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(-hb * 0.45, yt + (yb - yt) * 0.35, hb * 0.45, (yb - yt) * 0.4, -0.3, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(107,87,112,0.10)'; ctx.fillRect(-hb, yb - 12, hb * 2, 12);
  ctx.fillStyle = 'rgba(107,87,112,0.08)'; ctx.beginPath(); ctx.moveTo(ht * 0.55, yt); ctx.lineTo(ht + 4, yt); ctx.lineTo(hb + 4, yb); ctx.lineTo(hb * 0.7, yb); ctx.closePath(); ctx.fill();
  ctx.restore();
  // ridge + eave trim
  rbox(ctx, -ht + 6, yt - 5, (ht - 6) * 2, 10, 5, lt(col, 0.25), 2.2);
  rbox(ctx, -hb - 2, yb - 7, hb * 2 + 4, 9, 4.5, dk(col, 0.1), 2.2);
}
function walls(ctx, hw, h, col) {
  shadow(ctx, 0, -4, hw + 18, 12);
  rbox(ctx, -hw, -h, hw * 2, h, 6, col, 2.6);
  ctx.save(); roundRect(ctx, -hw, -h, hw * 2, h, 6); ctx.clip();
  ctx.fillStyle = 'rgba(107,87,112,0.07)'; ctx.fillRect(hw - 14, -h, 14, h);
  ctx.fillStyle = 'rgba(107,87,112,0.12)'; ctx.fillRect(-hw, -h, hw * 2, 16); // eave shadow
  ctx.restore();
  rbox(ctx, -hw - 3, -11, hw * 2 + 6, 11, 4, mix(col, PAL.brick, 0.55), 2.2);
}
function win(ctx, x, y, w, h, frame = PAL.white, glass = PAL.window, cross = true) {
  rbox(ctx, x - 3, y - 3, w + 6, h + 6, 6, frame, 2.2);
  rbox(ctx, x + 1, y + 1, w - 2, h - 2, 4, glass, 1.4);
  ctx.save(); roundRect(ctx, x + 1, y + 1, w - 2, h - 2, 4); ctx.clip();
  ctx.beginPath(); ctx.moveTo(x + w * 0.2, y + h); ctx.lineTo(x + w * 0.55, y); ctx.lineTo(x + w * 0.75, y); ctx.lineTo(x + w * 0.4, y + h);
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
  ctx.restore();
  if (cross) { seg(ctx, x + w / 2, y + 1, x + w / 2, y + h - 1, 3, frame); seg(ctx, x + 1, y + h / 2, x + w - 1, y + h / 2, 3, frame); }
}
function roundWin(ctx, cx, cy, r, frame = PAL.white) {
  oval(ctx, cx, cy, r + 3.5, r + 3.5, frame, 2.2);
  oval(ctx, cx, cy, r, r, PAL.window, 1.4);
  seg(ctx, cx - r, cy, cx + r, cy, 3, frame); seg(ctx, cx, cy - r, cx, cy + r, 3, frame);
  gleam(ctx, cx, cy, r * 0.65, Math.PI * 1.1, Math.PI * 1.4, 2.6);
}
function door(ctx, w, h, col, knobLeft = false) {
  const x = -w / 2;
  ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, -h + w / 2); ctx.arc(0, -h + w / 2, w / 2, Math.PI, 0); ctx.lineTo(-x, 0); ctx.closePath();
  fs(ctx, col, 2.4);
  rbox(ctx, x + 6, -h + w / 2 + 4, w / 2 - 9, h - w / 2 - 14, 3, lt(col, 0.18), 1.2);
  rbox(ctx, 3, -h + w / 2 + 4, w / 2 - 9, h - w / 2 - 14, 3, lt(col, 0.18), 1.2);
  dot(ctx, knobLeft ? x + 6 : -x - 6, -h * 0.42, 2.6, PAL.yellow);
  gleam(ctx, 0, -h + w / 2, w / 2 - 4, Math.PI * 1.1, Math.PI * 1.45, 2);
}
function flowerBox(ctx, x, y, w) {
  const cols = [PAL.pink, PAL.yellow, PAL.white, PAL.red, PAL.purple];
  for (let i = 0; i < Math.floor(w / 9); i++) {
    const fx = x + 6 + i * 9;
    dot(ctx, fx, y - 3, 4.5, PAL.leaf);
  }
  for (let i = 0; i < Math.floor(w / 9); i++) {
    const fx = x + 6 + i * 9 + 2, fy = y - 6 - (i % 2) * 3;
    dot(ctx, fx, fy, 3, cols[i % cols.length]); dot(ctx, fx, fy, 1.1, PAL.orange);
  }
  rbox(ctx, x, y - 2, w, 9, 3, PAL.brown, 2);
}
function sign(ctx, cx, cy, r, col) {
  seg(ctx, cx - r * 0.5, cy - r - 8, cx - r * 0.5, cy - r + 2, 1.6); seg(ctx, cx + r * 0.5, cy - r - 8, cx + r * 0.5, cy - r + 2, 1.6);
  oval(ctx, cx, cy, r + 3, r + 3, PAL.woodDark, 2.4);
  oval(ctx, cx, cy, r, r, col, 1.4);
}
function cupcake(ctx, cx, cy, s, top = PAL.pink) {
  poly(ctx, [cx - 7 * s, cy - 2 * s, cx + 7 * s, cy - 2 * s, cx + 5 * s, cy + 7 * s, cx - 5 * s, cy + 7 * s], PAL.yellow, 1.4 * s);
  seg(ctx, cx - 2 * s, cy - 1 * s, cx - 1.5 * s, cy + 6 * s, 0.9 * s, dk(PAL.yellow, 0.25)); seg(ctx, cx + 2 * s, cy - 1 * s, cx + 1.5 * s, cy + 6 * s, 0.9 * s, dk(PAL.yellow, 0.25));
  ctx.beginPath(); ctx.moveTo(cx - 8 * s, cy - 2 * s); ctx.quadraticCurveTo(cx - 9 * s, cy - 9 * s, cx, cy - 11 * s); ctx.quadraticCurveTo(cx + 9 * s, cy - 9 * s, cx + 8 * s, cy - 2 * s); ctx.closePath();
  fs(ctx, top, 1.4 * s);
  dot(ctx, cx, cy - 12 * s, 2.4 * s, PAL.red); dot(ctx, cx - 0.8 * s, cy - 12.8 * s, 0.8 * s, 'rgba(255,255,255,0.8)');
  dot(ctx, cx - 4 * s, cy - 6 * s, 0.9 * s, PAL.white); dot(ctx, cx + 3 * s, cy - 5 * s, 0.9 * s, PAL.blue); dot(ctx, cx, cy - 8 * s, 0.9 * s, PAL.yellow);
}
function apple(ctx, cx, cy, s, col = PAL.red) {
  ctx.beginPath(); ctx.moveTo(cx, cy - 4 * s);
  ctx.bezierCurveTo(cx - 9 * s, cy - 9 * s, cx - 9 * s, cy + 7 * s, cx, cy + 6 * s);
  ctx.bezierCurveTo(cx + 9 * s, cy + 7 * s, cx + 9 * s, cy - 9 * s, cx, cy - 4 * s);
  fs(ctx, col, 1.4 * s);
  seg(ctx, cx, cy - 4 * s, cx + 1 * s, cy - 8 * s, 1.4 * s, PAL.brown);
  ctx.beginPath(); ctx.ellipse(cx + 3.5 * s, cy - 7 * s, 3 * s, 1.5 * s, -0.5, 0, TAU); fs(ctx, PAL.green, 1 * s);
  dot(ctx, cx - 3 * s, cy - 1.5 * s, 1.3 * s, 'rgba(255,255,255,0.6)');
}
function txt(ctx, s, x, y, size, col, align = 'center') {
  ctx.font = `700 ${size}px "Arial Rounded MT Bold", "Nunito", "Trebuchet MS", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(s, x, y);
}

function houseHome(ctx) {
  // chimney behind roof
  rbox(ctx, 46, -244, 22, 56, 4, PAL.brick, 2.4);
  rbox(ctx, 42, -248, 30, 10, 4, dk(PAL.brick, 0.12), 2.2);
  walls(ctx, 104, 112, PAL.wallCream);
  roof(ctx, -104, -226, 122, 84, PAL.roofPink);
  roundWin(ctx, 0, -170, 16, PAL.white);
  heart(ctx, 0, -168, 5.5, PAL.red, 1.4);
  roundWin(ctx, -64, -64, 19);
  win(ctx, 44, -86, 44, 36);
  flowerBox(ctx, 40, -44, 52);
  // door (tall enough for grown-ups) with a little heart in its arch + welcome step
  door(ctx, 52, 94, PAL.door);
  heart(ctx, 0, -80, 5, PAL.roofPink, 1.6);
  rbox(ctx, -34, -6, 68, 12, 5, PAL.plaza, 2.2);
  seg(ctx, -28, -3, 10, -3, 1.6, PAL.highlight);
  // tiny lantern by the door
  seg(ctx, 34, -78, 34, -70, 1.6);
  rbox(ctx, 30, -70, 8, 11, 3, PAL.yellow, 1.6);
}
function houseBakery(ctx) {
  walls(ctx, 158, 116, PAL.wallPeach);
  roof(ctx, -108, -226, 176, 128, PAL.roofYellow);
  // windows: cakes left, bread right
  for (const sx of [-1, 1]) {
    const x0 = sx < 0 ? -146 : 48;
    win(ctx, x0, -76, 98, 50, PAL.white, lt(PAL.window, 0.3), false);
    rbox(ctx, x0 + 3, -36, 92, 6, 2, PAL.woodDark, 1.2);
    if (sx < 0) {
      cupcake(ctx, x0 + 20, -44, 1, PAL.pink); cupcake(ctx, x0 + 49, -46, 1.15, PAL.white); cupcake(ctx, x0 + 78, -44, 1, PAL.purple);
    } else {
      for (let i = 0; i < 3; i++) {
        const bx = x0 + 20 + i * 29;
        oval(ctx, bx, -44, 12, 8, i === 1 ? PAL.orange : mix(PAL.orange, PAL.yellow, 0.5), 1.6);
        for (let k = -1; k <= 1; k++) seg(ctx, bx + k * 5 - 2, -48, bx + k * 5 + 2, -41, 1.2, dk(PAL.orange, 0.25));
      }
    }
  }
  // striped scalloped awnings over the two shop windows (the door stays clear)
  for (const cx of [-97, 97]) {
    ctx.save(); ctx.translate(cx, 0);
    const ay = -112, ah = 24, aw = 54;
    const edge = () => {
      ctx.beginPath(); ctx.moveTo(-aw, ay); ctx.lineTo(aw, ay); ctx.lineTo(aw + 6, ay + ah);
      for (let x = aw + 6; x > -aw - 6; x -= 20) ctx.arc(x - 10, ay + ah, 10, 0, Math.PI);
      ctx.closePath();
    };
    ctx.save(); edge(); fs(ctx, PAL.white, 2.4); ctx.clip();
    ctx.fillStyle = PAL.pink;
    for (let x = -aw - 6; x < aw + 6; x += 40) { ctx.beginPath(); ctx.moveTo(x, ay); ctx.lineTo(x + 20, ay); ctx.lineTo(x + 20.6, ay + ah + 12); ctx.lineTo(x + 0.6, ay + ah + 12); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-aw - 6, ay, aw * 2 + 12, 5);
    ctx.restore();
    edge(); pen(ctx, 2.4); ctx.stroke();
    ctx.restore();
  }
  door(ctx, 52, 94, PAL.roofPink);
  win(ctx, -8, -86, 16, 12, PAL.white, PAL.window, false);
  sign(ctx, 0, -146, 22, PAL.cream);
  cupcake(ctx, 0, -144, 1.3, PAL.pink);
  rbox(ctx, -34, -6, 68, 12, 5, PAL.plaza, 2.2);
}
function houseSchool(ctx) {
  // bell tower behind roof ridge
  rbox(ctx, -28, -252, 56, 54, 5, PAL.white, 2.4);
  ctx.beginPath(); ctx.moveTo(-14, -212); ctx.lineTo(-14, -232); ctx.arc(0, -232, 14, Math.PI, 0); ctx.lineTo(14, -212); ctx.closePath(); fs(ctx, dk(PAL.roofMint, 0.35), 1.8);
  ctx.beginPath(); ctx.moveTo(-8, -222); ctx.quadraticCurveTo(-8, -236, 0, -236); ctx.quadraticCurveTo(8, -236, 8, -222); ctx.closePath(); fs(ctx, PAL.yellow, 1.6);
  dot(ctx, 0, -220, 2.4, dk(PAL.yellow, 0.3));
  poly(ctx, [-36, -248, 0, -284, 36, -248], PAL.roofMint, 2.4);
  rbox(ctx, -38, -254, 76, 9, 4, dk(PAL.roofMint, 0.1), 2.2);
  seg(ctx, 0, -284, 0, -294, 1.8); star(ctx, 0, -296, 5, PAL.yellow, 1.4);
  walls(ctx, 158, 120, PAL.wallCream);
  roof(ctx, -112, -214, 176, 124, PAL.roofMint);
  // clock in the roof
  const cy = -182;
  oval(ctx, 0, cy, 18, 18, PAL.white, 2.4);
  oval(ctx, 0, cy, 13.5, 13.5, PAL.cream, 1.2);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; dot(ctx, Math.cos(a) * 11, cy + Math.sin(a) * 11, i % 3 ? 0.8 : 1.4, PAL.outline); }
  seg(ctx, 0, cy, 0, cy - 9, 2); seg(ctx, 0, cy, 6, cy, 2); dot(ctx, 0, cy, 2, PAL.red);
  // windows (blue frames)
  for (const x of [-142, -96, 58, 104]) win(ctx, x, -88, 38, 42, PAL.blue);
  // apple ABC sign on the roof, above the tall door
  rbox(ctx, -44, -148, 88, 26, 7, PAL.cream, 2.4);
  apple(ctx, -28, -135, 0.95);
  txt(ctx, 'A', -10, -134, 15, PAL.red); txt(ctx, 'B', 8, -134, 15, PAL.blue); txt(ctx, 'C', 25, -134, 15, PAL.green);
  door(ctx, 52, 94, PAL.blue);
  rbox(ctx, -34, -6, 68, 12, 5, PAL.plaza, 2.2);
}
function houseClinic(ctx) {
  walls(ctx, 158, 116, PAL.white);
  roof(ctx, -108, -224, 176, 124, PAL.roofBlue);
  roundWin(ctx, 0, -190, 15, PAL.white);
  for (const x of [-140, -84, 46, 102]) {
    win(ctx, x, -84, 38, 40, PAL.roofBlue);
    flowerBox(ctx, x - 4, -40, 46);
  }
  // paw-in-heart sign, hung on the roof above the tall door
  sign(ctx, 0, -136, 22, PAL.cream);
  heart(ctx, 0, -135, 14, PAL.pink, 1.8);
  paw(ctx, 0, -136, 7, PAL.white);
  door(ctx, 52, 94, PAL.roofBlue);
  rbox(ctx, -34, -6, 68, 12, 5, PAL.plaza, 2.2);
}

function blobs(ctx, list, base, dark, light) {
  for (const [x, y, r] of list) dot(ctx, x, y, r + 2.4, PAL.outline);
  for (const [x, y, r] of list) dot(ctx, x, y, r, base);
  ctx.save(); ctx.beginPath();
  for (const [x, y, r] of list) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
  ctx.clip();
  for (const [x, y, r] of list) dot(ctx, x + r * 0.35, y + r * 0.4, r * 0.75, dark);
  for (const [x, y, r] of list) dot(ctx, x - r * 0.1, y - r * 0.1, r * 0.72, base);
  for (const [x, y, r] of list) dot(ctx, x - r * 0.35, y - r * 0.4, r * 0.36, light);
  ctx.restore();
}
function trunk(ctx, top, w = 7) {
  ctx.beginPath(); ctx.moveTo(-w - 3, 0); ctx.quadraticCurveTo(-w + 1, -10, -w + 2, top); ctx.lineTo(w - 2, top); ctx.quadraticCurveTo(w - 1, -10, w + 3, 0); ctx.closePath();
  fs(ctx, PAL.trunk, 2.2);
  seg(ctx, 2, -6, 2, top + 6, 1.4, dk(PAL.trunk, 0.15));
}
const ROUND_CANOPY = [[-28, -84, 26], [28, -84, 26], [0, -72, 28], [-14, -112, 30], [16, -114, 28], [0, -128, 22]];
function treeRound(ctx, variant) {
  shadow(ctx, 0, -2, 34, 10);
  trunk(ctx, -60);
  blobs(ctx, ROUND_CANOPY, PAL.leaf, PAL.leafDark, lt(PAL.leaf, 0.35));
  if (variant === 'apple') for (const [x, y] of [[-30, -80], [20, -100], [6, -70], [-12, -118], [32, -78], [-34, -102], [10, -132]]) apple(ctx, x, y, 0.6);
  else for (const [x, y] of [[-22, -96], [14, -78], [24, -120]]) { ctx.beginPath(); ctx.arc(x, y, 5, Math.PI * 0.1, Math.PI * 0.9); pen(ctx, 1.4, PAL.leafDark); ctx.stroke(); }
}
function treeBlossom(ctx) {
  shadow(ctx, 0, -2, 34, 10);
  for (const [x, y] of [[-26, -4], [22, 0], [-8, 4], [30, -8]]) oval(ctx, x, y, 2.6, 1.6, PAL.blossom, 0);
  trunk(ctx, -64);
  blobs(ctx, [[-26, -86, 24], [26, -86, 24], [0, -76, 26], [-14, -112, 28], [16, -114, 26], [0, -128, 20]], PAL.blossom, mix(PAL.blossom, PAL.roofPink, 0.7), '#fff0f5');
  const r = seeded(77);
  for (let i = 0; i < 16; i++) {
    const x = -40 + r() * 80, y = -134 + r() * 70;
    for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; dot(ctx, x + Math.cos(a) * 2, y + Math.sin(a) * 2, 1.5, '#ffffff'); }
    dot(ctx, x, y, 1.1, PAL.pink);
  }
}
function roundTri(ctx, yb, yt, hw, r) {
  ctx.beginPath(); ctx.moveTo(0, yb);
  ctx.arcTo(-hw, yb, 0, yt, r); ctx.arcTo(0, yt, hw, yb, r * 0.8); ctx.arcTo(hw, yb, 0, yb, r);
  ctx.closePath();
}
function treePine(ctx) {
  shadow(ctx, 0, -2, 30, 9);
  trunk(ctx, -30, 6);
  const g = mix(PAL.leafDark, '#7fbfa6', 0.6), gd = dk(g, 0.14), gl = lt(g, 0.3);
  for (const [yb, yt, hw] of [[-24, -96, 42], [-60, -130, 34], [-94, -166, 26]]) {
    roundTri(ctx, yb, yt, hw, 12); fs(ctx, g, 2.4);
    ctx.save(); roundTri(ctx, yb, yt, hw, 12); ctx.clip();
    ctx.fillStyle = gd; ctx.beginPath(); ctx.moveTo(4, yt); ctx.lineTo(hw + 4, yb); ctx.lineTo(4, yb); ctx.fill();
    ctx.fillStyle = gl; ctx.beginPath(); ctx.ellipse(-hw * 0.35, yb - (yb - yt) * 0.4, hw * 0.18, (yb - yt) * 0.22, 0.5, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.beginPath(); for (let x = -hw + 12; x < hw - 8; x += 12) { ctx.moveTo(x - 4, yb - 4); ctx.quadraticCurveTo(x, yb - 1, x + 4, yb - 4); }
    pen(ctx, 1.4, gd); ctx.stroke();
  }
}
function bush(ctx, variant) {
  shadow(ctx, 0, -3, 26, 7);
  blobs(ctx, [[-12, -16, 13], [12, -16, 13], [0, -27, 15], [0, -12, 14]], PAL.leaf, PAL.leafDark, lt(PAL.leaf, 0.35));
  if (variant === 'berry') for (const [x, y] of [[-14, -20], [-6, -30], [6, -18], [14, -26], [2, -38], [-16, -9], [16, -11]]) {
    oval(ctx, x, y, 3.2, 3.2, x % 3 ? PAL.red : PAL.blue, 1.2); dot(ctx, x - 1, y - 1, 0.9, 'rgba(255,255,255,0.8)');
  }
}
function flowerbed(ctx) {
  rbox(ctx, -44, -38, 88, 34, 14, PAL.soil, 2.2);
  rbox(ctx, -38, -33, 76, 24, 10, PAL.soilDark, 0);
  const cols = [PAL.red, PAL.pink, PAL.yellow, PAL.purple, PAL.orange, PAL.white];
  const r = seeded(19);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 6; i++) {
    const x = -32 + i * 13 + row * 6, y = -26 + row * 11;
    dot(ctx, x + 2, y + 3, 3, PAL.leafDark);
    const c = cols[(i + row * 3) % cols.length], s = 2.1 + r() * 0.5;
    for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; dot(ctx, x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.8, c); }
    dot(ctx, x, y, s * 0.55, c === PAL.yellow ? PAL.orange : PAL.yellow);
  }
  // stone border
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, x = Math.cos(a) * 44, y = -21 + Math.sin(a) * 18;
    oval(ctx, x, y, 5.5, 3.8, i % 2 ? '#e9e1dc' : '#ddd3d8', 1.4);
  }
}
/** Park bench for two: seat at child-hip height, front legs at y -2, back legs at y -12. */
function bench(ctx) {
  shadow(ctx, 0, -7, 42, 8);
  const leg = dk(PAL.woodDark, 0.2);
  for (const x of [-30, 30]) rbox(ctx, x - 2.5, -37, 5, 25, 2, leg, 1.8); // back posts (feet y -12)
  rbox(ctx, -38, -38, 76, 8, 4, PAL.woodDark, 2.2);
  rbox(ctx, -38, -28, 76, 6, 3, PAL.woodDark, 2.2);
  seg(ctx, -32, -36, 0, -36, 1.4, PAL.highlight);
  for (const x of [-20, 20]) heart(ctx, x, -34, 2, PAL.pink);
  for (const x of [-30, 30]) rbox(ctx, x - 2.5, -16, 5, 14, 2, leg, 1.8); // front legs (feet y -2)
  block(ctx, -38, -21, 76, 9, 5, 3, PAL.wood, PAL.woodDark);
}
/** Street lamp ≈120 tall: slim pole, small base, lantern head above grown-up height. */
function lamp(ctx) {
  ctx.fillStyle = 'rgba(255,226,140,0.16)'; ctx.beginPath(); ctx.arc(0, -95, 24, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,236,170,0.22)'; ctx.beginPath(); ctx.arc(0, -95, 16, 0, TAU); ctx.fill();
  shadow(ctx, 0, -2, 10, 3.5);
  rbox(ctx, -7, -8, 14, 8, 3, dk(PAL.roofLilac, 0.2), 2);
  rbox(ctx, -3, -86, 6, 80, 3, dk(PAL.roofLilac, 0.2), 2);
  seg(ctx, -1, -80, -1, -12, 1.2, PAL.highlight);
  rbox(ctx, -9, -88, 18, 5, 2.5, dk(PAL.roofLilac, 0.25), 1.8);
  rbox(ctx, -9, -105, 18, 19, 6, '#fff4c4', 2.2);
  dot(ctx, -3, -98, 2.4, '#ffffff');
  ctx.beginPath(); ctx.moveTo(-12, -104); ctx.quadraticCurveTo(0, -118, 12, -104); ctx.closePath(); fs(ctx, dk(PAL.roofLilac, 0.2), 2.2);
  dot(ctx, 0, -113, 2.4, dk(PAL.roofLilac, 0.2));
}
/** Fountain basin on a ground ellipse centred (0,-48) rx 62 ry 34, rim 22 high, small top bowl. */
function fountain(ctx, frame) {
  const gy = -48, rx = 62, ry = 34, ty = gy - 22; // ground ellipse centre, rim-top plane
  shadow(ctx, 0, gy + 4, rx + 4, ry + 2);
  // rim cylinder
  ctx.beginPath(); ctx.ellipse(0, gy, rx, ry, 0, 0, Math.PI); ctx.lineTo(-rx, ty); ctx.ellipse(0, ty, rx, ry, 0, Math.PI, 0, true); ctx.closePath();
  fs(ctx, '#dcd3e3', 2.6);
  for (let i = -3; i <= 3; i++) { const x = i * 16, y = gy + ry * Math.sqrt(1 - (x / rx) ** 2); seg(ctx, x, y - 22, x, y, 1.3, '#c9bed3'); }
  oval(ctx, 0, ty, rx, ry, '#ece6f1', 2.6);
  oval(ctx, 0, ty, rx - 9, ry - 7, PAL.water, 2);
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, ty, rx - 9, ry - 7, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = PAL.waterDeep; ctx.beginPath(); ctx.ellipse(5, ty + 7, rx - 16, ry - 15, 0, 0, TAU); ctx.fill();
  for (let k = 0; k < 2; k++) { // expanding ripples
    const t = ((frame + k * 2) % 4) / 4, r = 14 + t * 30;
    ctx.beginPath(); ctx.ellipse(0, ty + 2, r, r * 0.52, 0, 0, TAU); pen(ctx, 2, `rgba(255,255,255,${0.85 - t * 0.6})`); ctx.stroke();
  }
  ctx.restore();
  // pedestal + top bowl (≈48 above the basin floor)
  const by = -96;
  rbox(ctx, -6, by, 12, ty - by + 3, 4, '#e6def0', 2.2);
  ctx.beginPath(); ctx.ellipse(0, by, 20, 7, 0, 0, Math.PI); ctx.lineTo(-20, by - 2); ctx.ellipse(0, by - 2, 20, 7, 0, Math.PI, 0, true); ctx.closePath(); fs(ctx, '#ece6f1', 2.2);
  oval(ctx, 0, by - 3, 20, 6.5, '#ece6f1', 2.2); oval(ctx, 0, by - 3, 15.5, 4.2, PAL.waterLight, 1.4);
  // spout + falling water
  rbox(ctx, -2.5, by - 14, 5, 12, 2.5, '#e6def0', 1.8);
  const ph = frame / 4;
  pen(ctx, 2.6, 'rgba(255,255,255,0.9)');
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(0, by - 16); ctx.quadraticCurveTo(s * 13, by - 28, s * 17, by - 5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 19, by + 3); ctx.quadraticCurveTo(s * 25, by + 12, s * 28, ty - 1); pen(ctx, 2.2, 'rgba(230,248,255,0.9)'); ctx.stroke();
    for (let k = 0; k < 3; k++) {
      const t = (k / 3 + ph) % 1, x = s * (19 + t * 10), y = by + t * t * (ty - by - 2);
      dot(ctx, x, y, 1.8 - t * 0.5, '#ffffff');
    }
    pen(ctx, 2.6, 'rgba(255,255,255,0.9)');
  }
  dot(ctx, 0, by - 18, 2.8, '#ffffff');
}
function boardArrow(ctx, x, y, w, dir, col, h, tip) {
  const pts = dir > 0 ? [x, y, x + w, y, x + w + tip, y + h / 2, x + w, y + h, x, y + h] : [x + w, y, x, y, x - tip, y + h / 2, x, y + h, x + w, y + h];
  ctx.save(); ctx.lineJoin = 'round'; poly(ctx, pts, col, 2.2); ctx.restore();
  seg(ctx, x + 3, y + 3, x + w - 3, y + 3, 1.2, PAL.highlight);
}
/** Signpost ≈72 tall (child height); arrow boards at child eye level. */
function signpost(ctx) {
  shadow(ctx, 0, -2, 10, 3.5);
  rbox(ctx, -3, -70, 6, 70, 3, PAL.woodDark, 2.2);
  dot(ctx, 0, -71, 3.2, PAL.woodDark);
  boardArrow(ctx, 0, -66, 22, 1, PAL.wood, 12, 6);
  boardArrow(ctx, -22, -53, 22, -1, PAL.wood, 12, 6);
  boardArrow(ctx, 0, -40, 22, 1, PAL.wood, 12, 6);
  // icons: house, cupcake, apple
  poly(ctx, [6, -60, 11, -64, 16, -60], PAL.roofPink, 1.1); rbox(ctx, 7.5, -60.5, 7, 5, 1, PAL.white, 1.1);
  cupcake(ctx, -11, -46, 0.42, PAL.pink);
  apple(ctx, 11, -33.5, 0.46);
}
function fence(ctx) {
  ctx.fillStyle = PAL.shadow; ctx.fillRect(-24, -4, 48, 6);
  for (const y of [-30, -16]) {
    ctx.fillStyle = '#f2ecf2'; ctx.fillRect(-24, y, 48, 6);
    seg(ctx, -24, y, 24, y, 1.8); seg(ctx, -24, y + 6, 24, y + 6, 1.8);
  }
  for (const x of [-12, 12]) {
    ctx.beginPath(); ctx.moveTo(x - 5, 0); ctx.lineTo(x - 5, -36); ctx.quadraticCurveTo(x - 5, -44, x, -46); ctx.quadraticCurveTo(x + 5, -44, x + 5, -36); ctx.lineTo(x + 5, 0); ctx.closePath();
    fs(ctx, PAL.white, 2);
    seg(ctx, x - 2, -38, x - 2, -4, 1.4, 'rgba(201,190,211,0.7)');
  }
}
/** Slide: platform ≈76 up, rails ≈92; ladder on the left, chute lands at the right. */
function slide(ctx) {
  shadow(ctx, 0, -6, 66, 12);
  const post = PAL.blue, postD = dk(PAL.blue, 0.15);
  // ladder
  for (const x of [-64, -42]) rbox(ctx, x, -80, 6, 80, 3, postD, 2);
  for (let y = -66; y < -4; y += 13) rbox(ctx, -60, y, 20, 4, 2, PAL.yellow, 1.4);
  // platform support + platform
  rbox(ctx, -12, -70, 6, 70, 3, postD, 2);
  block(ctx, -66, -80, 60, 12, 7, 4, PAL.orange);
  // rails
  for (const x of [-64, -12]) rbox(ctx, x - 1, -92, 5, 14, 2.5, post, 1.8);
  rbox(ctx, -66, -95, 58, 6, 3, post, 1.8);
  // chute
  ctx.beginPath();
  ctx.moveTo(-10, -80); ctx.bezierCurveTo(18, -70, 30, -16, 70, -12);
  ctx.lineTo(70, 0); ctx.bezierCurveTo(24, -4, 14, -62, -10, -66); ctx.closePath();
  fs(ctx, PAL.pink, 2.4);
  ctx.beginPath(); ctx.moveTo(-6, -76); ctx.bezierCurveTo(18, -66, 30, -15, 66, -10); pen(ctx, 3, 'rgba(255,255,255,0.6)'); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10, -80); ctx.bezierCurveTo(18, -70, 30, -16, 70, -12); pen(ctx, 5, lt(PAL.pink, 0.2)); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10, -82.5); ctx.bezierCurveTo(18, -72.5, 30, -18.5, 70, -14.5); pen(ctx, 1.8); ctx.stroke();
  star(ctx, -36, -75, 3.5, PAL.yellow, 1.2);
}
/** Swing set: bar ≈128 up, seats hang at child-hip height (≈18). */
function swings(ctx, state, frame) {
  shadow(ctx, 0, -4, 66, 10);
  const col = PAL.purple, colD = dk(col, 0.15);
  for (const s of [-1, 1]) {
    poly(ctx, [s * 58, -124, s * 70, 0, s * 62, 0, s * 54, -120], colD, 2);
    poly(ctx, [s * 58, -124, s * 46, 0, s * 54, 0, s * 62, -120], col, 2);
  }
  rbox(ctx, -66, -128, 132, 9, 4.5, col, 2.2);
  seg(ctx, -60, -126, 40, -126, 1.6, PAL.highlight);
  for (const [i, x] of [[0, -26], [1, 26]]) {
    const ang = state ? Math.sin((frame / 4) * TAU) * 0.3 : 0;
    const L = 104, sx = x + Math.sin(ang) * L, sy = -120 + Math.cos(ang) * L;
    shadow(ctx, sx, -5, 12, 3);
    seg(ctx, x - 9, -120, sx - 9, sy, 1.6, dk(PAL.trunk, 0.25)); seg(ctx, x + 9, -120, sx + 9, sy, 1.6, dk(PAL.trunk, 0.25));
    rbox(ctx, sx - 13, sy - 2, 26, 7, 3.5, i ? PAL.yellow : PAL.pink, 2);
  }
}
/** Seesaw: pivot ≈20 up; the low end rests near the ground. */
function seesaw(ctx, state, frame) {
  shadow(ctx, 0, -4, 66, 9);
  const ang = state ? Math.sin((frame / 4) * TAU) * 0.2 : 0.12;
  poly(ctx, [-11, 0, 11, 0, 4, -18, -4, -18], PAL.purple, 2.2);
  ctx.save(); ctx.translate(0, -20); ctx.rotate(ang);
  rbox(ctx, -68, -4, 136, 9, 4.5, PAL.yellow, 2.2);
  seg(ctx, -62, -2, 50, -2, 1.4, PAL.highlight);
  for (const s of [-1, 1]) {
    rbox(ctx, s * 56 - 10, -9, 20, 7, 3.5, s < 0 ? PAL.pink : PAL.blue, 1.8);
    seg(ctx, s * 42, -4, s * 42, -16, 2.4, dk(PAL.purple, 0.15));
    oval(ctx, s * 42, -17, 5, 2.4, dk(PAL.purple, 0.15), 1.6);
  }
  ctx.restore();
  dot(ctx, 0, -20, 3.2, PAL.white);
}
function sandboxToys(ctx) {
  shadow(ctx, 0, -2, 22, 5);
  // spade
  ctx.save(); ctx.translate(13, -6); ctx.rotate(0.5);
  rbox(ctx, -2, -26, 4, 20, 2, PAL.blue, 1.6);
  ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(6, -8); ctx.quadraticCurveTo(6, 4, 0, 6); ctx.quadraticCurveTo(-6, 4, -6, -8); fs(ctx, PAL.blue, 1.8);
  ctx.restore();
  // bucket
  ctx.beginPath(); ctx.arc(-6, -24, 11, Math.PI, 0); pen(ctx, 1.8); ctx.stroke();
  poly(ctx, [-18, -24, 6, -24, 3, -2, -15, -2], PAL.pink, 2);
  oval(ctx, -6, -24, 12, 3.6, dk(PAL.pink, 0.15), 1.8);
  oval(ctx, -6, -24.5, 9, 2.2, PAL.sand, 0);
  star(ctx, -6, -12, 4, PAL.yellow, 1);
}
function rainbow(ctx, cx, cy, r, w) {
  const cols = [PAL.red, PAL.orange, PAL.yellow, PAL.green, PAL.blue, PAL.purple];
  cols.forEach((c, i) => { ctx.beginPath(); ctx.arc(cx, cy, r - i * w, Math.PI, 0); pen(ctx, w + 0.4, c); ctx.lineCap = 'butt'; ctx.stroke(); });
  ctx.lineCap = 'round';
}
/** Tripod easel ≈70 tall: front feet (±14,0), back foot (0,-9); canvas ledge at y -33. */
function easelFrame(ctx) {
  shadow(ctx, 0, -3, 18, 5);
  seg(ctx, 0, -9, 0, -70, 4.2); seg(ctx, 0, -9, 0, -70, 2.2, dk(PAL.woodDark, 0.1));
  seg(ctx, -14, 0, -5, -68, 4.2); seg(ctx, -14, 0, -5, -68, 2.2, PAL.woodDark);
  seg(ctx, 14, 0, 5, -68, 4.2); seg(ctx, 14, 0, 5, -68, 2.2, PAL.woodDark);
  rbox(ctx, -20, -34, 40, 5, 2.5, PAL.woodDark, 1.8);
}
function easel(ctx) {
  easelFrame(ctx);
  rbox(ctx, -18, -63, 36, 30, 3, PAL.white, 2.2);
  ctx.save(); roundRect(ctx, -16, -61, 32, 26, 2); ctx.clip();
  ctx.fillStyle = lt(PAL.sky, 0.3); ctx.fillRect(-16, -61, 32, 26);
  rainbow(ctx, 0, -37, 14, 2.2);
  oval(ctx, -10, -37, 5.5, 2.8, PAL.white, 0); oval(ctx, 10, -37, 5.5, 2.8, PAL.white, 0);
  ctx.restore();
  // little palette hooked on the ledge
  ctx.beginPath(); ctx.ellipse(18, -27, 5, 3.6, -0.3, 0, TAU); fs(ctx, PAL.wood, 1.6);
  dot(ctx, 16, -28, 1.1, PAL.red); dot(ctx, 19, -29.5, 1.1, PAL.yellow); dot(ctx, 21, -26.5, 1.1, PAL.blue);
}
function soilMound(ctx) { oval(ctx, 0, -6, 18, 6, PAL.soilDark, 1.8); oval(ctx, -3, -7.5, 9, 2.4, rgba(PAL.soil, 0.9), 0); }
function vegCarrot(ctx) {
  shadow(ctx, 0, -3, 18, 4);
  soilMound(ctx);
  for (const [a, l] of [[-0.6, 18], [-0.2, 22], [0.25, 20], [0.65, 16]]) {
    ctx.save(); ctx.translate(0, -12); ctx.rotate(a);
    ctx.beginPath(); ctx.ellipse(0, -l / 2, 4, l / 2, 0, 0, TAU); fs(ctx, PAL.green, 1.6);
    seg(ctx, 0, -2, 0, -l + 3, 1, dk(PAL.green, 0.2)); ctx.restore();
  }
  ctx.beginPath(); ctx.moveTo(-6, -12); ctx.quadraticCurveTo(0, -16, 6, -12); ctx.lineTo(4, -5); ctx.quadraticCurveTo(0, -2, -4, -5); ctx.closePath(); fs(ctx, PAL.orange, 1.8);
  seg(ctx, -3, -9, 0, -9, 1, dk(PAL.orange, 0.2));
}
function vegCabbage(ctx) {
  shadow(ctx, 0, -3, 18, 4);
  soilMound(ctx);
  const g = mix(PAL.green, PAL.leaf, 0.5);
  for (const [x, y, r] of [[-11, -12, 9], [11, -12, 9], [0, -9, 10]]) oval(ctx, x, y, r, r * 0.8, dk(g, 0.05), 1.8);
  oval(ctx, 0, -17, 12, 10, lt(g, 0.25), 1.8);
  oval(ctx, 0, -18, 7, 6, lt(g, 0.5), 1.4);
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 2, -15, 7, s < 0 ? Math.PI * 0.9 : Math.PI * 1.6, s < 0 ? Math.PI * 1.4 : Math.PI * 2.1); pen(ctx, 1.1, dk(g, 0.2)); ctx.stroke(); }
}
function vegTomato(ctx) {
  shadow(ctx, 0, -3, 18, 4);
  soilMound(ctx);
  rbox(ctx, -2, -48, 4, 44, 2, PAL.woodDark, 1.6);
  blobs(ctx, [[-8, -20, 8], [8, -26, 8], [-6, -34, 7], [7, -40, 6]], PAL.green, dk(PAL.green, 0.12), lt(PAL.green, 0.3));
  for (const [x, y, r] of [[-10, -16, 5], [10, -22, 5.5], [-6, -36, 4.5], [4, -11, 4]]) {
    oval(ctx, x, y, r, r, PAL.red, 1.6); dot(ctx, x - r * 0.35, y - r * 0.35, r * 0.3, 'rgba(255,255,255,0.7)');
    star(ctx, x, y - r + 0.5, 2.2, PAL.green);
  }
}
/** Mailbox at child-chest height: box top ≈ -50, flag ≤ -58. */
function mailbox(ctx) {
  shadow(ctx, 0, -2, 11, 3.5);
  rbox(ctx, -3, -28, 6, 28, 2.5, PAL.woodDark, 2);
  const body = () => { ctx.beginPath(); ctx.moveTo(-13, -26); ctx.lineTo(-13, -37); ctx.arc(0, -37, 13, Math.PI, 0); ctx.lineTo(13, -26); ctx.closePath(); };
  body(); fs(ctx, PAL.roofPink, 2.4);
  ctx.save(); body(); ctx.clip();
  ctx.fillStyle = 'rgba(107,87,112,0.10)'; ctx.fillRect(7, -52, 7, 28); ctx.restore();
  rbox(ctx, -7, -38, 14, 3.5, 1.75, dk(PAL.roofPink, 0.25), 1.2);
  heart(ctx, 0, -31, 3, PAL.white);
  gleam(ctx, 0, -37, 9.5, Math.PI * 1.15, Math.PI * 1.45, 2.2);
  // flag
  seg(ctx, 15, -26, 15, -54, 2.2);
  poly(ctx, [15, -57, 24, -54, 15, -51], PAL.red, 1.8);
}
function rock(ctx) {
  shadow(ctx, 0, -3, 24, 6);
  ctx.beginPath(); ctx.moveTo(-22, -4); ctx.bezierCurveTo(-26, -24, -12, -36, 2, -34); ctx.bezierCurveTo(18, -33, 26, -20, 22, -4); ctx.quadraticCurveTo(0, 2, -22, -4); ctx.closePath();
  fs(ctx, '#d8d0de', 2.4);
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#c5bbcd'; ctx.beginPath(); ctx.ellipse(12, -6, 18, 12, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = PAL.leaf; ctx.beginPath(); ctx.ellipse(-4, -32, 20, 7, -0.15, 0, TAU); ctx.fill();
  dot(ctx, -16, -26, 4, PAL.leaf); dot(ctx, 9, -29, 4.5, PAL.leaf);
  dot(ctx, -12, -20, 3, 'rgba(255,255,255,0.45)');
  ctx.restore();
  dot(ctx, 6, -14, 1.6, '#c5bbcd'); dot(ctx, -8, -10, 1.2, '#c5bbcd');
}
function duck(ctx, frame) {
  const b = frame ? -1.5 : 0;
  ctx.beginPath(); ctx.ellipse(0, 0, 20, 5, 0, 0, TAU); pen(ctx, 1.8, 'rgba(255,255,255,0.75)'); ctx.stroke();
  ctx.fillStyle = 'rgba(86,64,104,0.12)'; ctx.beginPath(); ctx.ellipse(0, 1, 16, 3.5, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(0, b);
  ctx.beginPath(); ctx.moveTo(-17, -10); ctx.quadraticCurveTo(-20, -20, -12, -16); ctx.quadraticCurveTo(-4, -18, 6, -14);
  ctx.quadraticCurveTo(16, -12, 14, -4); ctx.quadraticCurveTo(0, 2, -14, -2); ctx.closePath(); fs(ctx, PAL.white, 2.2);
  ctx.beginPath(); ctx.ellipse(-2, -9, 7, 4, -0.2, 0, TAU); fs(ctx, '#f1ecf4', 1.4);
  oval(ctx, 8, -22, 8, 8, PAL.white, 2.2);
  ctx.beginPath(); ctx.ellipse(17, -21, 5, 2.6, 0.1, 0, TAU); fs(ctx, PAL.orange, 1.6);
  dot(ctx, 9, -24, 1.4, PAL.eye); dot(ctx, 5, -20, 1.6, PAL.cheek);
  ctx.restore();
}
function lilypad(ctx) {
  ctx.fillStyle = 'rgba(86,64,104,0.12)'; ctx.beginPath(); ctx.ellipse(1, -21, 19, 11, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -24, 18, 11, 0, 0.18, TAU - 0.18); ctx.lineTo(0, -24); ctx.closePath(); fs(ctx, PAL.green, 2);
  seg(ctx, 0, -24, -12, -30, 1.1, dk(PAL.green, 0.2)); seg(ctx, 0, -24, -10, -17, 1.1, dk(PAL.green, 0.2)); seg(ctx, 0, -24, 4, -33, 1.1, dk(PAL.green, 0.2));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; ctx.beginPath(); ctx.ellipse(-4 + Math.cos(a) * 4, -27 + Math.sin(a) * 2.6, 3.6, 2.2, a, 0, TAU); fs(ctx, PAL.pink, 1); }
  dot(ctx, -4, -27, 2, PAL.yellow);
}
function picnicFruit(ctx, fruit) {
  shadow(ctx, 0, -2, 22, 4);
  rbox(ctx, -21, -20, 42, 17, 5, '#bb8a5d', 1.6);
  for (const x of [-15, -2, 10]) {
    ctx.save(); ctx.translate(x - 6, -29); paintProduce(ctx, fruit || 'strawberry', 21); ctx.restore();
  }
  rbox(ctx, -22, -13, 44, 9, 3, '#e0ae76', 1.4);
  seg(ctx, -14, -9, 13, -9, 1, '#a67958');
}

function houseMarket(ctx) {
  const frame = '#a27555', plaster = '#f6e5bc', green = '#84a985';
  shadow(ctx, 0, -4, 119, 9);
  rbox(ctx, -109, -144, 218, 139, 7, plaster, 2.8);
  rbox(ctx, -109, -22, 218, 18, 4, '#d5ac79', 2);
  rbox(ctx, -26, -87, 52, 83, 12, frame, 2.4);
  rbox(ctx, -20, -79, 40, 73, 7, '#d8b37d', 1.8);
  rbox(ctx, -14, -71, 28, 39, 6, '#a9cac3', 1.6);
  seg(ctx, 0, -71, 0, -33, 1.5, frame);
  dot(ctx, 11, -23, 2.6, '#8d6448');
  for (const x of [-69, 69]) {
    rbox(ctx, x - 26, -81, 52, 50, 5, '#9abfb5', 2.2);
    seg(ctx, x, -80, x, -31, 2, frame);
    seg(ctx, x - 24, -54, x + 24, -54, 2, frame);
    rbox(ctx, x - 29, -34, 58, 7, 2, frame, 1.5);
    ctx.save(); ctx.translate(x, -19); picnicFruit(ctx, x < 0 ? 'apple' : 'carrot'); ctx.restore();
  }
  poly(ctx, [-131,-110, -106,-157, 106,-157, 131,-110], '#ead3a5', 2.6);
  for (let i = 0; i < 9; i += 2) {
    poly(ctx, [-106 + i * 23.55,-156, -106 + (i + 1) * 23.55,-156,
      -129 + (i + 1) * 28.67,-111, -129 + i * 28.67,-111], green, 0);
  }
  for (let i = 0; i < 9; i++) {
    rbox(ctx, -130 + i * 29, -112, 28, 12, 5, i % 2 ? '#ead3a5' : green, 1.3);
  }
  rbox(ctx, -36, -185, 72, 36, 8, '#72977d', 2.5);
  rbox(ctx, -31, -180, 62, 26, 6, '#fff0d2', 1.5);
  ctx.save(); ctx.translate(-15, -183); paintProduce(ctx, 'apple', 31); ctx.restore();
}

function marketTable(ctx, crops) {
  shadow(ctx, 0, 0, 65, 4);
  for (const x of [-56, 49]) rbox(ctx, x, -31, 8, 29, 2, '#a77f5d', 1.4);
  rbox(ctx, -66, -42, 132, 19, 5, '#d5aa75', 1.8);
  rbox(ctx, -64, -29, 128, 8, 2, '#a77956', 1.1);
  for (const [i, crop] of crops.entries()) {
    const x = (i - 1) * 40;
    ctx.save();
    ctx.translate(x, -27);
    ctx.scale(.88, 1);
    picnicFruit(ctx, crop);
    ctx.restore();
  }
}

function marketDelivery(ctx) {
  shadow(ctx, 0, -1, 46, 5);
  rbox(ctx, -41, -36, 82, 33, 4, '#b88b66', 1.7);
  rbox(ctx, -36, -27, 72, 18, 3, '#d2aa7c', 1.25);
  for (const y of [-22, -16]) seg(ctx, -35, y, 35, y, 1, '#ae835f');
  rbox(ctx, -46, -39, 92, 10, 3, '#eac795', 1.8);
  ctx.save(); ctx.translate(7, -31); ctx.scale(.82, .73); harvestBasket(ctx, '', 0); ctx.restore();
}

function picnicPack(ctx) {
  harvestBasket(ctx, '', 0);
  rbox(ctx, -12, -20, 24, 13, 3, '#fff0c9', 1.15);
  ctx.save(); ctx.translate(-9, -21); paintDish(ctx, 'board', ['bread', 'strawberry', 'banana'], ['cut'], 19, { plate: true }); ctx.restore();
}

function pondPicnic(ctx) {
  ctx.save(); ctx.translate(1, 1); ctx.scale(.58, .31);
  picnicBlanket(ctx); ctx.restore();
}

function picnicBlanket(ctx) {
  ctx.fillStyle = 'rgba(86,64,104,0.10)'; roundRect(ctx, -44, -88, 90, 86, 8); ctx.fill();
  rbox(ctx, -46, -92, 90, 86, 8, PAL.white, 2.2);
  ctx.save(); roundRect(ctx, -46, -92, 90, 86, 8); ctx.clip();
  ctx.fillStyle = rgba(PAL.red, 0.35);
  for (let i = 0; i < 8; i++) ctx.fillRect(-46 + i * 12 + 3, -92, 6, 86);
  for (let j = 0; j < 8; j++) ctx.fillRect(-46, -92 + j * 12 + 3, 90, 6);
  ctx.restore();
  // basket
  ctx.beginPath(); ctx.arc(20, -66, 10, Math.PI, 0); pen(ctx, 2.4, PAL.brown); ctx.stroke();
  rbox(ctx, 8, -66, 24, 16, 5, mix(PAL.wood, PAL.brown, 0.4), 2);
  for (let i = 0; i < 3; i++) seg(ctx, 11, -61 + i * 4, 29, -61 + i * 4, 1, dk(PAL.brown, 0.1));
  apple(ctx, -22, -36, 0.65);
  oval(ctx, -8, -64, 8, 3, PAL.white, 1.4); // plate
  cupcake(ctx, -8, -66, 0.4, PAL.pink);
}

// ── interiors ──
function legs(ctx, xs, y, h, col = PAL.woodDark) { for (const x of xs) rbox(ctx, x - 2.5, y, 5, h, 2, col, 1.6); }
/** Child's bed ≈100 long (ground y -102..0): mattress top 18 up, headboard at the back. */
function bed(ctx, state) {
  shadow(ctx, 0, -8, 52, 10);
  rbox(ctx, -46, -142, 92, 30, 14, PAL.wood, 2.4);
  heart(ctx, 0, -129, 6, PAL.carpet, 1.6);
  rbox(ctx, -44, -118, 88, 104, 10, PAL.white, 2.2);
  rbox(ctx, -30, -113, 60, 20, 10, PAL.cream, 2);
  seg(ctx, -22, -109, 0, -109, 1.6, '#ffffff');
  // quilt
  const q = '#cfe3f8';
  rbox(ctx, -47, -86, 94, 74, 10, q, 2.2);
  ctx.save(); roundRect(ctx, -47, -86, 94, 74, 10); ctx.clip();
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) if ((i + j) & 1) { ctx.fillStyle = rgba(PAL.carpet, 0.8); ctx.fillRect(-47 + i * 19, -74 + j * 19, 19, 19); }
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) if (!((i + j) & 1)) star(ctx, -37.5 + i * 19, -64.5 + j * 19, 3, 'rgba(255,255,255,0.8)');
  ctx.fillStyle = lt(q, 0.4); ctx.fillRect(-47, -86, 94, 12);
  ctx.restore();
  seg(ctx, -46, -74, 46, -74, 1.6);
  if (state) {
    ctx.save(); roundRect(ctx, -47, -86, 94, 74, 10); ctx.clip();
    ctx.beginPath(); ctx.ellipse(-2, -52, 24, 28, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(6, -45, 20, 22, 0, -0.4, Math.PI * 0.9); ctx.fillStyle = 'rgba(107,87,112,0.12)'; ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(-2, -52, 24, 28, 0, Math.PI * 0.95, Math.PI * 2.05); pen(ctx, 2); ctx.stroke();
    gleam(ctx, -2, -52, 18, Math.PI * 1.15, Math.PI * 1.45, 2.6);
  }
  rbox(ctx, -48, -18, 96, 18, 7, PAL.woodDark, 2.4);
  seg(ctx, -42, -14, 30, -14, 1.4, PAL.highlight);
}
function cabinet(ctx, hw, h, col, top = 8) {
  shadow(ctx, 0, -3, hw + 6, 6);
  block(ctx, -hw, -h, hw * 2, h - 4, top, 6, lt(col, 0.2), col);
  legs(ctx, [-hw + 7, hw - 7], -6, 6, dk(col, 0.25));
}
function clothes(ctx, x, y, col, kind) {
  seg(ctx, x, y - 4, x, y, 1.2);
  if (kind) poly(ctx, [x - 4, y, x + 4, y, x + 8, y + 26, x - 8, y + 26], col, 1.6); // dress
  else { poly(ctx, [x - 9, y + 2, x + 9, y + 2, x + 11, y + 9, x + 7, y + 10, x + 7, y + 24, x - 7, y + 24, x - 7, y + 10, x - 11, y + 9], col, 1.6); }
}
/** Wardrobe ≈104 tall (1.45× child). */
function wardrobe(ctx, state) {
  cabinet(ctx, 44, 104, PAL.roofLilac);
  rbox(ctx, -40, -94, 80, 82, 4, mix(PAL.roofLilac, PAL.white, 0.35), 1.6);
  if (state) {
    rbox(ctx, -38, -92, 76, 78, 3, mix(PAL.roofLilac, PAL.outline, 0.22), 1.4);
    ctx.fillStyle = 'rgba(107,87,112,0.15)'; ctx.fillRect(-37, -91, 74, 8);
    seg(ctx, -36, -84, 36, -84, 2.4, PAL.woodDark);
    clothes(ctx, -24, -84, PAL.pink, 1); clothes(ctx, -6, -84, PAL.yellow, 0); clothes(ctx, 12, -84, PAL.blue, 0); clothes(ctx, 28, -84, PAL.green, 1);
    for (const s of [-1, 1]) {
      poly(ctx, [s * 40, -94, s * 58, -88, s * 58, -18, s * 40, -12], mix(PAL.roofLilac, PAL.white, 0.25), 2);
      heart(ctx, s * 50, -54, 3, PAL.pink);
    }
  } else {
    seg(ctx, 0, -94, 0, -12, 1.8);
    for (const s of [-1, 1]) {
      rbox(ctx, s * 20 - 13, -88, 26, 30, 6, lt(PAL.roofLilac, 0.5), 1.2);
      rbox(ctx, s * 20 - 13, -52, 26, 34, 6, lt(PAL.roofLilac, 0.5), 1.2);
      dot(ctx, s * 5, -55, 2.6, PAL.yellow);
    }
    heart(ctx, 0, -100, 3.5, PAL.pink, 1.4);
  }
}
/** Toy box: lid at ≈28 (below child waist), toys peeking out. */
function toybox(ctx) {
  shadow(ctx, 0, -3, 24, 6);
  // toys peeking out
  oval(ctx, -9, -31, 7.5, 7.5, PAL.red, 2); ctx.beginPath(); ctx.arc(-9, -31, 7.5, Math.PI * 1.1, Math.PI * 1.9); pen(ctx, 1.3, '#ffffff'); ctx.stroke();
  oval(ctx, 7, -37, 3.8, 3.8, PAL.brown, 1.6); oval(ctx, 14, -37, 3.8, 3.8, PAL.brown, 1.6); oval(ctx, 10.5, -32, 7.5, 6.5, PAL.brown, 2);
  dot(ctx, 8, -33, 1, PAL.eye); dot(ctx, 13, -33, 1, PAL.eye); oval(ctx, 10.5, -30, 2.6, 1.8, lt(PAL.brown, 0.4), 0);
  seg(ctx, 0, -28, -3, -43, 2.2); star(ctx, -3, -45, 5, PAL.yellow, 1.6);
  block(ctx, -22, -28, 44, 28, 6, 6, PAL.wallSchool, mix(PAL.blue, PAL.white, 0.45));
  rbox(ctx, -22, -28, 44, 7, 3.5, mix(PAL.blue, PAL.white, 0.25), 2);
  star(ctx, 0, -11, 6, PAL.yellow, 1.6);
}
/** Bookshelf ≈96 tall (+ little plant ≈110). */
function bookshelf(ctx) {
  cabinet(ctx, 44, 96, PAL.wood, 6);
  const cols = [PAL.red, PAL.blue, PAL.yellow, PAL.green, PAL.purple, PAL.orange, PAL.pink];
  const r = seeded(5);
  for (let s = 0; s < 3; s++) {
    const y0 = -86 + s * 27;
    rbox(ctx, -38, y0, 76, 24, 3, dk(PAL.wood, 0.3), 1.2);
    let x = -36;
    while (x < 34) {
      const w = 5 + Math.floor(r() * 4), h = 14 + r() * 6, c = cols[Math.floor(r() * cols.length)];
      if (x + w > 36) break;
      if (r() < 0.12 && x < 24) { ctx.save(); ctx.translate(x, y0 + 22); ctx.rotate(-0.35); rbox(ctx, 0, -h, w, h, 1.5, c, 1.3); ctx.restore(); x += w + 6; continue; }
      rbox(ctx, x, y0 + 22 - h, w, h, 1.5, c, 1.3);
      seg(ctx, x + 2, y0 + 26 - h, x + w - 2, y0 + 26 - h, 1, 'rgba(255,255,255,0.6)');
      x += w + 0.5;
    }
    seg(ctx, -38, y0 + 24, 38, y0 + 24, 2.4, PAL.woodDark);
  }
  // little plant on top
  poly(ctx, [21, -100, 31, -100, 29, -94, 23, -94], PAL.roofPink, 1.4);
  dot(ctx, 23, -103, 3, PAL.leaf); dot(ctx, 29, -104, 3, PAL.leaf); dot(ctx, 26, -107, 3, PAL.leafDark);
}
/** Fridge ≈98 tall. */
function fridge(ctx) {
  shadow(ctx, 0, -3, 24, 5);
  const c = mix(PAL.wallSchool, PAL.white, 0.2);
  rbox(ctx, -21, -98, 42, 96, 12, c, 2.4);
  ctx.save(); roundRect(ctx, -21, -98, 42, 96, 12); ctx.clip();
  ctx.fillStyle = 'rgba(107,87,112,0.08)'; ctx.fillRect(13, -98, 8, 96); ctx.restore();
  seg(ctx, -21, -68, 21, -68, 1.8);
  rbox(ctx, 12, -88, 4, 14, 2, PAL.white, 1.4); rbox(ctx, 12, -60, 4, 18, 2, PAL.white, 1.4);
  gleam(ctx, -8, -85, 8, Math.PI, Math.PI * 1.5, 2.4);
  // kid drawings + magnets
  rbox(ctx, -15, -60, 18, 20, 1.5, PAL.white, 1.2);
  dot(ctx, -9, -54, 3, PAL.yellow); seg(ctx, -14, -44, 2, -44, 2, PAL.green); poly(ctx, [-3, -45, 1, -51, 5, -45], PAL.red, 0);
  dot(ctx, -6, -60, 1.8, PAL.red);
  ctx.save(); ctx.translate(-4, -27); ctx.rotate(0.12);
  rbox(ctx, -9, -10, 20, 16, 1.5, lt(PAL.yellow, 0.6), 1.2); heart(ctx, 1, -2, 4, PAL.pink); ctx.restore();
  dot(ctx, -3, -38, 1.8, PAL.blue);
  rbox(ctx, -17, -6, 34, 4, 2, dk(c, 0.2), 1.2);
}
function stove(ctx) {
  shadow(ctx, 0, -3, 24, 5);
  block(ctx, -22, -56, 44, 54, 10, 5, '#f3eef5', PAL.cream);
  oval(ctx, -9, -51, 6, 2.6, '#cfc5d6', 1.2); oval(ctx, 9, -51, 6, 2.6, '#cfc5d6', 1.2);
  rbox(ctx, -16, -36, 32, 22, 5, '#efe4ec', 1.8);
  rbox(ctx, -12, -32, 24, 13, 4, '#ffd8a8', 1.2);
  rbox(ctx, -8, -40, 16, 2.5, 1.2, '#cfc5d6', 1);
  for (const x of [-12, -4, 4, 12]) dot(ctx, x, -44, 1.8, PAL.outline);
  // pot with steam
  ctx.beginPath(); ctx.moveTo(-14, -66); ctx.lineTo(14, -66); ctx.lineTo(12, -51); ctx.quadraticCurveTo(0, -47, -12, -51); ctx.closePath(); fs(ctx, PAL.red, 2);
  oval(ctx, 0, -66, 15, 4, lt(PAL.red, 0.25), 2);
  rbox(ctx, -3, -73, 6, 4, 2, PAL.white, 1.4);
  for (const s of [-1, 1]) rbox(ctx, s * 15 - 3, -63, 6, 4, 2, dk(PAL.red, 0.15), 1.4);
  ctx.beginPath(); ctx.moveTo(-5, -76); ctx.quadraticCurveTo(-9, -80, -5, -84); ctx.quadraticCurveTo(-1, -88, -5, -92);
  ctx.moveTo(5, -78); ctx.quadraticCurveTo(1, -82, 5, -86); pen(ctx, 2, 'rgba(255,255,255,0.9)'); ctx.stroke();
}
function sinkCounter(ctx, top, front, basinCol) {
  shadow(ctx, 0, -3, 25, 5);
  block(ctx, -23, -58, 46, 56, 12, 5, top, front);
  oval(ctx, 0, -52, 15, 5, basinCol, 1.6);
  oval(ctx, 1, -51, 11, 3.2, dk(basinCol, 0.12), 0);
  ctx.beginPath(); ctx.moveTo(0, -55); ctx.lineTo(0, -66); ctx.quadraticCurveTo(0, -72, 7, -72); ctx.lineTo(9, -66); pen(ctx, 5); ctx.stroke(); pen(ctx, 2.6, '#e6e1ec'); ctx.stroke();
  dot(ctx, -6, -59.5, 2.6, PAL.blue); dot(ctx, 6, -59.5, 2.6, PAL.red);
  seg(ctx, 0, -34, 0, -4, 1.4);
  dot(ctx, -4, -20, 1.8, PAL.outline); dot(ctx, 4, -20, 1.8, PAL.outline);
}
function kitchenSink(ctx) { sinkCounter(ctx, PAL.wood, mix(PAL.wallSchool, PAL.leaf, 0.3), '#e9eef6'); }
/** Side-on dining chair: front feet (x±8, fy), back feet (x±8, fy-10); seat 18 up, backrest 36 up on side `s`. */
function chair(ctx, x, fy, col, s) {
  const leg = dk(col, 0.25);
  legs(ctx, [x - 8, x + 8], fy - 28, 18, dk(leg, 0.1));
  rbox(ctx, x + s * 10 - 3, fy - 46, 6, 34, 3, dk(col, 0.1), 1.8);
  legs(ctx, [x - 8, x + 8], fy - 18, 18, leg);
  rbox(ctx, x - 12, fy - 28, 24, 9, 4, col, 2);
}
/** Round dining table: pedestal foot at (0,-18), top 34 up (front edge y≈-34), chairs either side. */
function diningTable(ctx) {
  shadow(ctx, 0, -12, 56, 11);
  chair(ctx, -44, -2, PAL.roofPink, -1);
  chair(ctx, 44, -2, PAL.roofBlue, 1);
  oval(ctx, 0, -18, 13, 4, PAL.woodDark, 1.8);
  rbox(ctx, -4.5, -50, 9, 32, 3, PAL.woodDark, 2);
  ctx.beginPath(); ctx.ellipse(0, -48, 30, 17, 0, 0, Math.PI); ctx.lineTo(-30, -51); ctx.ellipse(0, -51, 30, 17, 0, Math.PI, 0, true); ctx.closePath(); fs(ctx, PAL.woodDark, 2.2);
  oval(ctx, 0, -51, 30, 17, PAL.wood, 2.2);
  oval(ctx, 0, -51, 21, 11.5, '#ffffff', 1.2); // doily
  ctx.save(); ctx.setLineDash([2, 3]); oval(ctx, 0, -51, 17, 9, null, 1); ctx.restore();
  // vase + flower
  seg(ctx, 0, -56, -2, -67, 1.3, PAL.green);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; dot(ctx, -2 + Math.cos(a) * 2.4, -69 + Math.sin(a) * 2.4, 2, PAL.pink); }
  dot(ctx, -2, -69, 1.3, PAL.yellow);
  ctx.beginPath(); ctx.moveTo(-3.5, -59); ctx.quadraticCurveTo(-7, -53, -4, -50); ctx.lineTo(4, -50); ctx.quadraticCurveTo(7, -53, 3.5, -59); ctx.closePath(); fs(ctx, PAL.roofBlue, 1.5);
}
/** Three-seat sofa: seat ≈20 up, arms ≈30, back ≈44. */
function sofa(ctx) {
  shadow(ctx, 0, -3, 70, 7);
  const c = mix(PAL.roofMint, PAL.green, 0.2), cd = dk(c, 0.12);
  rbox(ctx, -64, -44, 128, 28, 12, c, 2.4);
  for (const x of [-22, 22]) seg(ctx, x, -40, x, -26, 1.4, cd);
  rbox(ctx, -58, -25, 116, 13, 6, lt(c, 0.2), 2.2);
  seg(ctx, 0, -25, 0, -12, 1.6);
  rbox(ctx, -62, -14, 124, 10, 5, cd, 2.2);
  for (const s of [-1, 1]) {
    rbox(ctx, s * 62 - 9, -32, 18, 28, 8, c, 2.4);
    gleam(ctx, s * 62, -25, 4, Math.PI * 1.1, Math.PI * 1.5, 2);
  }
  legs(ctx, [-56, 56], -6, 6);
  // cushions
  ctx.save(); ctx.translate(-34, -29); ctx.rotate(-0.15); rbox(ctx, -9, -9, 18, 16, 6, PAL.carpet, 2); dot(ctx, 0, -1, 1.6, PAL.white); ctx.restore();
  heart(ctx, 32, -30, 8, PAL.yellow, 2);
  seg(ctx, -48, -41, -10, -41, 1.6, PAL.highlight);
}
function leaf(ctx, x, y, len, w, ang, col) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(w, -len * 0.5, 0, -len); ctx.quadraticCurveTo(-w, -len * 0.5, 0, 0); fs(ctx, col, 1.8);
  seg(ctx, 0, -2, 0, -len + 4, 1, dk(col, 0.2)); ctx.restore();
}
function pot(ctx, w, h, col, faceOn = false) {
  poly(ctx, [-w / 2, -h, w / 2, -h, w / 2 - 4, -2, -w / 2 + 4, -2], col, 2.2);
  rbox(ctx, -w / 2 - 3, -h - 4, w + 6, 8, 4, lt(col, 0.15), 2.2);
  if (faceOn) face(ctx, 0, -h * 0.48, 1.1);
}
function plantPot(ctx) {
  shadow(ctx, 0, -3, 18, 5);
  for (const [a, l] of [[-0.9, 22], [-0.45, 30], [0, 34], [0.45, 30], [0.9, 22]]) leaf(ctx, 0, -24, l, 7.5, a, a === 0 ? PAL.leaf : PAL.leafDark);
  leaf(ctx, -2, -24, 26, 6.5, -0.2, PAL.leaf); leaf(ctx, 2, -24, 26, 6.5, 0.25, lt(PAL.leaf, 0.15));
  pot(ctx, 28, 24, PAL.roofPink);
}
function decoPlant(ctx) {
  shadow(ctx, 0, -3, 22, 6);
  const big = (x, y, ang, s) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(16, -6, 16, -30, 0, -36); ctx.bezierCurveTo(-16, -30, -16, -6, 0, 0); fs(ctx, PAL.leaf, 2 / s);
    seg(ctx, 0, -3, 0, -32, 1.2 / s, PAL.leafDark);
    for (const k of [-1, 1]) for (const yy of [-12, -22]) seg(ctx, 0, yy + 3, k * 8, yy - 2, 1 / s, PAL.leafDark);
    ctx.restore();
  };
  big(-12, -26, -0.75, 0.78); big(12, -26, 0.75, 0.78); big(-5, -28, -0.25, 0.86); big(7, -28, 0.3, 0.82);
  seg(ctx, 0, -26, 0, -32, 2, PAL.leafDark);
  pot(ctx, 30, 26, mix(PAL.roofBlue, PAL.white, 0.2), true);
}
function fishbowl(ctx, frame) {
  shadow(ctx, 0, -3, 16, 4);
  legs(ctx, [-10, 10], -20, 18);
  rbox(ctx, -16, -24, 32, 6, 3, PAL.wood, 1.8);
  oval(ctx, 0, -44, 19, 18, rgba(PAL.window, 0.7), 2.2);
  ctx.save(); ctx.beginPath(); ctx.arc(0, -44, 19, 0, TAU); ctx.clip();
  ctx.fillStyle = PAL.water; ctx.fillRect(-20, -48, 40, 30);
  seg(ctx, -20, -48, 20, -48, 1.4, '#ffffff');
  ctx.fillStyle = PAL.sand; ctx.fillRect(-20, -32, 40, 10);
  ctx.restore();
  seg(ctx, -6, -30, -8, -44, 2, PAL.green); seg(ctx, -9, -30, -12, -40, 2, PAL.green);
  const fx = frame ? 4 : -3, dir = frame ? -1 : 1;
  ctx.save(); ctx.translate(fx, -39); ctx.scale(dir, 1);
  poly(ctx, [-6, 0, -11, -4, -11, 4], PAL.orange, 1.2);
  oval(ctx, 0, 0, 6.5, 4.5, PAL.orange, 1.5); dot(ctx, 3, -1, 1, PAL.eye);
  ctx.restore();
  dot(ctx, 5 - fx * 0.5, -52 + frame * 2, 1.8, 'rgba(255,255,255,0.9)'); dot(ctx, 8, -58 + frame * 3, 1.2, 'rgba(255,255,255,0.9)');
  oval(ctx, 0, -61, 10, 2.8, rgba(PAL.window, 0.8), 1.6);
  gleam(ctx, 0, -44, 14, Math.PI * 1.05, Math.PI * 1.4, 2.6);
}
function glow(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(255,226,140,0.16)'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,236,170,0.22)'; ctx.beginPath(); ctx.arc(x, y, r * 0.66, 0, TAU); ctx.fill();
}
/** Star night-lamp ≈80 tall. */
function starLamp(ctx) {
  glow(ctx, 0, -60, 24);
  shadow(ctx, 0, -3, 12, 3.5);
  oval(ctx, 0, -5, 10, 4, PAL.roofLilac, 2);
  rbox(ctx, -2.5, -46, 5, 41, 2.5, dk(PAL.roofLilac, 0.15), 1.8);
  ctx.save(); starPath(ctx, 0, -60, 17, 8.5); ctx.lineJoin = 'round'; fs(ctx, PAL.yellow, 2.4);
  starPath(ctx, -1.3, -61.3, 10, 5); ctx.fillStyle = '#fff4c4'; ctx.fill(); ctx.restore();
  face(ctx, 0, -60, 0.8);
}
/** Sitting teddy ≈36 tall. */
function teddy(ctx) {
  const k = 0.66, b = PAL.brown, bl = lt(b, 0.45);
  const o = (x, y, rx, ry, fill, lw) => oval(ctx, x * k, y * k, rx * k, ry * k, fill, lw);
  shadow(ctx, 0, -2, 15, 4);
  o(0, -18, 17, 15, b, 2);
  o(0, -16, 9, 9, bl, 0);
  for (const s of [-1, 1]) { o(s * 18, -20, 6, 9, b, 1.8); o(s * 10, -5, 8, 6, b, 1.8); o(s * 10, -5, 4.5, 3.5, bl, 0); }
  for (const s of [-1, 1]) { o(s * 12, -50, 6, 6, b, 2); o(s * 12, -50, 3, 3, bl, 0); }
  o(0, -40, 15, 13, b, 2);
  o(0, -36, 6, 4.5, bl, 1.1); dot(ctx, 0, -38 * k, 1.3, PAL.eye);
  dot(ctx, -5.5 * k, -43 * k, 1.2, PAL.eye); dot(ctx, 5.5 * k, -43 * k, 1.2, PAL.eye); dot(ctx, -9 * k, -38 * k, 1.4, PAL.cheek); dot(ctx, 9 * k, -38 * k, 1.4, PAL.cheek);
  // bow
  const by = -27 * k;
  poly(ctx, [0, by, -5.5, by - 2.6, -5.5, by + 2.6], PAL.red, 1.2); poly(ctx, [0, by, 5.5, by - 2.6, 5.5, by + 2.6], PAL.red, 1.2); dot(ctx, 0, by, 1.4, PAL.red);
}
function wallFrame(ctx, x, y, w, h, col) {
  ctx.fillStyle = 'rgba(86,64,104,0.14)'; roundRect(ctx, x + 2, y + 4, w, h, 6); ctx.fill();
  rbox(ctx, x, y, w, h, 6, col, 2.2);
}
function hills(ctx, x, y, w, h) {
  ctx.fillStyle = lt(PAL.sky, 0.2); ctx.fillRect(x, y, w, h);
  dot(ctx, x + w * 0.75, y + h * 0.3, h * 0.16, PAL.yellow);
  oval(ctx, x + w * 0.25, y + h * 0.28, h * 0.18, h * 0.08, PAL.white, 0);
  ctx.fillStyle = PAL.hillFar; ctx.beginPath(); ctx.ellipse(x + w * 0.72, y + h, w * 0.5, h * 0.55, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = PAL.hill; ctx.beginPath(); ctx.ellipse(x + w * 0.2, y + h * 1.05, w * 0.55, h * 0.5, 0, 0, TAU); ctx.fill();
}
function windowProp(ctx) {
  seg(ctx, -50, -96, 50, -96, 3.4, PAL.woodDark);
  wallFrame(ctx, -36, -92, 72, 58, PAL.white);
  ctx.save(); roundRect(ctx, -32, -88, 64, 50, 4); ctx.clip(); hills(ctx, -32, -88, 64, 50); ctx.restore();
  pen(ctx, 1.4); roundRect(ctx, -32, -88, 64, 50, 4); ctx.stroke();
  seg(ctx, 0, -88, 0, -38, 3.6, PAL.white); seg(ctx, -32, -63, 32, -63, 3.6, PAL.white);
  // curtains
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * 48, -96); ctx.lineTo(s * 28, -96); ctx.quadraticCurveTo(s * 30, -66, s * 40, -50); ctx.quadraticCurveTo(s * 46, -40, s * 46, -30); ctx.lineTo(s * 52, -30); ctx.quadraticCurveTo(s * 52, -60, s * 48, -96); ctx.closePath();
    fs(ctx, PAL.carpet, 2);
    rbox(ctx, s * 44 - 5, -56, 10, 5, 2.5, PAL.roofPink, 1.4);
    for (let i = 0; i < 3; i++) seg(ctx, s * (35 + i * 5), -92, s * (37 + i * 4.5), -60, 1, dk(PAL.carpet, 0.12));
  }
  rbox(ctx, -42, -34, 84, 8, 4, PAL.wood, 2.2);
  dot(ctx, -52, -96, 3.4, PAL.woodDark); dot(ctx, 52, -96, 3.4, PAL.woodDark);
}
/** Wall painting, frame 48×40 hanging on the wall row. */
function paintingProp(ctx) {
  seg(ctx, -9, -68, 0, -78, 1.3); seg(ctx, 9, -68, 0, -78, 1.3); dot(ctx, 0, -78, 2, PAL.outline);
  wallFrame(ctx, -24, -70, 48, 40, mix(PAL.yellow, PAL.wood, 0.55));
  ctx.save(); roundRect(ctx, -20, -66, 40, 32, 3); ctx.clip(); hills(ctx, -20, -66, 40, 32);
  for (const [x, c] of [[-11, PAL.pink], [-5, PAL.white], [10, PAL.yellow]]) dot(ctx, x, -37, 1.5, c);
  ctx.restore();
  pen(ctx, 1.3); roundRect(ctx, -20, -66, 40, 32, 3); ctx.stroke();
  for (const [x, y] of [[-22, -68], [22, -68], [-22, -32], [22, -32]]) dot(ctx, x, y, 1.4, lt(PAL.yellow, 0.4));
}

// ── bakery ──
function jar(ctx, x, y, w, h, fill, lid) {
  rbox(ctx, x - w / 2, y - h, w, h, 4, rgba(PAL.window, 0.7), 1.8);
  rbox(ctx, x - w / 2 + 2, y - h * 0.7, w - 4, h * 0.7 - 2, 3, fill, 0);
  rbox(ctx, x - w / 2 - 1, y - h - 4, w + 2, 5, 2, lid, 1.6);
  seg(ctx, x - w / 2 + 3, y - h + 3, x - w / 2 + 3, y - h + 7, 1.4, 'rgba(255,255,255,0.9)');
}
function counter(ctx) {
  shadow(ctx, 0, -3, 172, 8);
  block(ctx, -168, -58, 336, 56, 20, 6, lt(PAL.wood, 0.45), mix(PAL.carpet, PAL.white, 0.15));
  for (let i = 0; i < 6; i++) rbox(ctx, -160 + i * 54, -34, 50, 26, 5, lt(PAL.carpet, 0.35), 1.4);
  for (let i = 0; i < 6; i++) dot(ctx, -135 + i * 54, -30, 2, PAL.white);
  // mixing bowl + whisk
  seg(ctx, -128, -66, -114, -86, 2.6, '#cfc5d6');
  ctx.beginPath(); ctx.ellipse(-114, -88, 4, 7, 0.6, 0, TAU); pen(ctx, 1.4, '#a99fb3'); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-144, -64); ctx.quadraticCurveTo(-142, -42, -124, -42); ctx.quadraticCurveTo(-106, -42, -104, -64); ctx.closePath(); fs(ctx, PAL.roofBlue, 2.2);
  oval(ctx, -124, -64, 20, 5, PAL.cream, 2);
  dot(ctx, -132, -48, 2, PAL.white); dot(ctx, -120, -50, 2, PAL.white); dot(ctx, -112, -47, 2, PAL.white);
  // cutting board + rolling pin
  rbox(ctx, -82, -58, 58, 14, 6, PAL.woodDark, 2); dot(ctx, -28, -51, 2.4, PAL.wood);
  rbox(ctx, -74, -64, 40, 8, 4, PAL.wood, 1.8); rbox(ctx, -80, -62, 7, 4, 2, PAL.woodDark, 1.2); rbox(ctx, -35, -62, 7, 4, 2, PAL.woodDark, 1.2);
  // eggs
  for (const x of [-8, 2, 12]) oval(ctx, x, -51, 4.5, 6, '#fff7ec', 1.6);
  // jars of ingredients
  jar(ctx, 40, -44, 20, 26, PAL.white, PAL.roofPink);
  jar(ctx, 66, -44, 18, 22, '#ffffff', PAL.roofMint);
  jar(ctx, 90, -44, 18, 24, PAL.orange, PAL.roofYellow);
  ctx.save(); roundRect(ctx, 107, -66, 16, 18, 3); ctx.clip();
  for (let i = 0; i < 10; i++) dot(ctx, 109 + (i * 7) % 13, -64 + (i * 5) % 16, 1.4, [PAL.red, PAL.blue, PAL.yellow, PAL.green][i % 4]);
  ctx.restore();
  jar(ctx, 115, -44, 16, 22, 'rgba(0,0,0,0)', PAL.roofLilac);
  ctx.save(); roundRect(ctx, 108, -62, 14, 16, 3); ctx.clip();
  for (let i = 0; i < 12; i++) dot(ctx, 109 + (i * 7) % 13, -61 + (i * 5) % 15, 1.3, [PAL.red, PAL.blue, PAL.yellow, PAL.green][i % 4]);
  ctx.restore();
  // butter + strawberry bowl
  rbox(ctx, 132, -58, 18, 10, 3, PAL.yellow, 1.6);
  oval(ctx, 158, -50, 10, 4, PAL.white, 1.6);
  for (const [x, y] of [[153, -54], [159, -56], [164, -53]]) { oval(ctx, x, y, 3.4, 3.6, PAL.red, 1.2); dot(ctx, x, y - 3.2, 1.4, PAL.green); }
}
function oven(ctx, frame) {
  shadow(ctx, 0, -3, 50, 8);
  if (frame) glow(ctx, 0, -46, 44);
  // chimney pipe
  rbox(ctx, 18, -110, 12, 20, 3, '#cfc5d6', 2);
  ctx.beginPath(); ctx.moveTo(-44, -2); ctx.lineTo(-44, -66); ctx.quadraticCurveTo(-44, -100, 0, -100); ctx.quadraticCurveTo(44, -100, 44, -66); ctx.lineTo(44, -2); ctx.closePath();
  fs(ctx, PAL.brick, 2.6);
  ctx.save(); ctx.clip();
  for (let row = 0; row < 9; row++) {
    const y = -98 + row * 11, off = (row & 1) * 9;
    seg(ctx, -50, y, 50, y, 1.2, dk(PAL.brick, 0.12));
    for (let x = -50 + off; x < 50; x += 18) seg(ctx, x, y, x, y + 11, 1.2, dk(PAL.brick, 0.12));
  }
  ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.ellipse(-20, -80, 18, 12, -0.4, 0, TAU); ctx.fill();
  ctx.restore();
  // opening with fire glow
  ctx.beginPath(); ctx.moveTo(-26, -20); ctx.lineTo(-26, -42); ctx.arc(0, -42, 26, Math.PI, 0); ctx.lineTo(26, -20); ctx.closePath(); fs(ctx, '#fff0e0', 2.4);
  ctx.beginPath(); ctx.moveTo(-21, -22); ctx.lineTo(-21, -42); ctx.arc(0, -42, 21, Math.PI, 0); ctx.lineTo(21, -22); ctx.closePath(); fs(ctx, frame ? '#ffcf7a' : '#ffbc6e', 1.6);
  const fl = frame ? 1 : 0.8;
  for (const [x, h] of [[-10, 14], [0, 18], [10, 13]]) { ctx.beginPath(); ctx.moveTo(x - 5, -23); ctx.quadraticCurveTo(x - 5, -23 - h * fl * 0.6, x, -23 - h * fl); ctx.quadraticCurveTo(x + 5, -23 - h * fl * 0.6, x + 5, -23); ctx.closePath(); ctx.fillStyle = frame ? PAL.yellow : PAL.orange; ctx.fill(); }
  oval(ctx, 0, -27, 13, 6, mix(PAL.orange, PAL.yellow, 0.4), 1.6);
  for (const x of [-5, 0, 5]) seg(ctx, x - 1.5, -30, x + 1.5, -25, 1, dk(PAL.orange, 0.3));
  rbox(ctx, -30, -22, 60, 8, 4, dk(PAL.brick, 0.15), 2);
  heart(ctx, 0, -84, 6, PAL.white, 1.6);
}
function shelfFrame(ctx, h, col) {
  shadow(ctx, 0, -3, 50, 6);
  rbox(ctx, -44, -h, 88, h - 2, 6, col, 2.4);
  rbox(ctx, -38, -h + 6, 76, h - 14, 3, dk(col, 0.28), 1.2);
}
function shelfBoard(ctx, y, col) { rbox(ctx, -40, y, 80, 5, 2, col, 1.6); }
/** Bakery shelf ≈104 tall. */
function flourShelf(ctx) {
  shelfFrame(ctx, 104, PAL.wood);
  for (const y of [-72, -40]) shelfBoard(ctx, y, PAL.woodDark);
  // fruit baskets (top)
  for (const [x, f] of [[-18, PAL.red], [18, PAL.yellow]]) {
    for (let i = 0; i < 3; i++) dot(ctx, x - 7 + i * 7, -84 + (i % 2) * -3, 4.6, f);
    for (let i = 0; i < 3; i++) dot(ctx, x - 8.5 + i * 7, -86 + (i % 2) * -3, 1.4, 'rgba(255,255,255,0.6)');
    rbox(ctx, x - 14, -82, 28, 10, 4, mix(PAL.wood, PAL.brown, 0.4), 1.8);
    seg(ctx, x - 10, -77, x + 10, -77, 1, dk(PAL.brown, 0.1));
  }
  // jars (middle)
  jar(ctx, -24, -40, 16, 18, PAL.yellow, PAL.roofPink);
  jar(ctx, -4, -40, 16, 22, PAL.brown, PAL.roofMint);
  jar(ctx, 16, -40, 14, 16, PAL.red, PAL.roofBlue);
  jar(ctx, 32, -40, 10, 13, PAL.white, PAL.roofLilac);
  // flour sacks (bottom)
  for (const [x, w] of [[-18, 30], [16, 34]]) {
    ctx.beginPath(); ctx.moveTo(x - w / 2, -8); ctx.quadraticCurveTo(x - w / 2 - 2, -25, x - w / 2 + 5, -30); ctx.lineTo(x + w / 2 - 5, -30); ctx.quadraticCurveTo(x + w / 2 + 2, -25, x + w / 2, -8); ctx.closePath();
    fs(ctx, '#f7f1e6', 2);
    poly(ctx, [x - 5, -30, x, -34.5, x + 5, -30], '#f7f1e6', 1.6);
    seg(ctx, x - 5, -29, x + 5, -29, 2, PAL.roofPink);
    dot(ctx, x, -18, 4, PAL.roofYellow);
    for (let k = 0; k < 4; k++) seg(ctx, x, -18, x + Math.cos(k * 1.57) * 3, -18 + Math.sin(k * 1.57) * 3, 1, dk(PAL.roofYellow, 0.25));
  }
}
function cake(ctx, x, y, s, col) {
  rbox(ctx, x - 10 * s, y - 12 * s, 20 * s, 12 * s, 3 * s, col, 1.4 * s);
  ctx.beginPath(); ctx.moveTo(x - 10 * s, y - 9 * s);
  for (let i = 0; i <= 4; i++) ctx.quadraticCurveTo(x - 10 * s + i * 5 * s - 2.5 * s, y - 5 * s, x - 10 * s + i * 5 * s, y - 9 * s);
  ctx.lineTo(x + 10 * s, y - 12 * s); ctx.lineTo(x - 10 * s, y - 12 * s); ctx.closePath(); fs(ctx, PAL.white, 1.1 * s);
  dot(ctx, x, y - 15 * s, 3 * s, PAL.red);
}
function displayCase(ctx) {
  shadow(ctx, 0, -3, 50, 7);
  block(ctx, -46, -36, 92, 34, 6, 5, lt(PAL.wood, 0.3), mix(PAL.carpet, PAL.white, 0.2));
  heart(ctx, 0, -16, 6, PAL.white, 1.4);
  rbox(ctx, -44, -68, 88, 36, 6, 'rgba(220,243,251,0.55)', 2.2);
  seg(ctx, -42, -50, 42, -50, 1.6);
  cupcake(ctx, -28, -57, 0.6, PAL.pink); cupcake(ctx, -10, -57, 0.6, PAL.white); cupcake(ctx, 8, -57, 0.6, PAL.purple); cupcake(ctx, 26, -57, 0.6, PAL.yellow);
  cake(ctx, -22, -35, 0.9, PAL.carpet); cake(ctx, 20, -35, 0.9, mix(PAL.brown, PAL.white, 0.25));
  ctx.beginPath(); ctx.moveTo(-34, -66); ctx.lineTo(-40, -36); ctx.moveTo(-26, -66); ctx.lineTo(-30, -48); pen(ctx, 2.4, 'rgba(255,255,255,0.75)'); ctx.stroke();
  rbox(ctx, -46, -72, 92, 6, 3, lt(PAL.wood, 0.3), 2);
}
/** Café stool: ground centre (x,-6), seat 18 up (front edge y≈-19). */
function stool(ctx, x, col) {
  legs(ctx, [x - 6, x + 6], -20, 18, PAL.woodDark);
  ctx.beginPath(); ctx.ellipse(x, -21, 10, 5, 0, 0, Math.PI); ctx.lineTo(x - 10, -24); ctx.ellipse(x, -24, 10, 5, 0, Math.PI, 0, true); ctx.closePath(); fs(ctx, dk(col, 0.12), 2);
  oval(ctx, x, -24, 10, 5, col, 2);
}
/** Café table: pedestal foot at (0,-10), top r 20 at 32 up (front edge y≈-32); stools at x ±48. */
function cafeTable(ctx) {
  shadow(ctx, -48, -5, 12, 4); shadow(ctx, 48, -5, 12, 4); shadow(ctx, 0, -8, 20, 6);
  stool(ctx, -48, PAL.roofPink); stool(ctx, 48, PAL.roofBlue);
  oval(ctx, 0, -10, 10, 3, '#cfc5d6', 1.8);
  rbox(ctx, -2.5, -40, 5, 30, 2.5, '#cfc5d6', 1.8);
  ctx.beginPath(); ctx.ellipse(0, -40, 20, 10, 0, 0, Math.PI); ctx.lineTo(-20, -42); ctx.ellipse(0, -42, 20, 10, 0, Math.PI, 0, true); ctx.closePath(); fs(ctx, dk(PAL.white, 0.1), 2);
  oval(ctx, 0, -42, 20, 10, PAL.white, 2);
  ctx.save(); ctx.setLineDash([2, 2.5]); oval(ctx, 0, -42, 15, 7, null, 1); ctx.restore();
  seg(ctx, 0, -47, 0, -56, 1.2, PAL.green);
  heart(ctx, 0, -58, 2.8, PAL.red);
  ctx.beginPath(); ctx.moveTo(-2.5, -50); ctx.quadraticCurveTo(-5, -45, -2.5, -42); ctx.lineTo(2.5, -42); ctx.quadraticCurveTo(5, -45, 2.5, -50); ctx.closePath(); fs(ctx, PAL.roofMint, 1.3);
}

// ── school ──
/** Wall blackboard, board ≈106×50 inside a 116×60 frame. */
function blackboard(ctx) {
  wallFrame(ctx, -58, -90, 116, 60, PAL.woodDark);
  const g = '#6d9a87';
  rbox(ctx, -53, -85, 106, 50, 3, g, 1.4);
  ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.beginPath(); ctx.ellipse(-24, -72, 24, 10, -0.2, 0, TAU); ctx.fill();
  const chalk = 'rgba(255,255,255,0.9)';
  txt(ctx, '1 2 3', -24, -72, 12, chalk);
  txt(ctx, 'ABC', -24, -50, 12, rgba(PAL.yellow, 0.95));
  ctx.beginPath(); ctx.arc(26, -62, 7, 0, TAU); pen(ctx, 1.8, rgba(PAL.yellow, 0.95)); ctx.stroke();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; seg(ctx, 26 + Math.cos(a) * 10, -62 + Math.sin(a) * 10, 26 + Math.cos(a) * 13, -62 + Math.sin(a) * 13, 1.8, rgba(PAL.yellow, 0.95)); }
  heart(ctx, 42, -43, 3.2, null); pen(ctx, 1.4, rgba(PAL.pink, 0.95)); ctx.stroke();
  rbox(ctx, -48, -32, 96, 5, 2.5, PAL.woodDark, 2);
  rbox(ctx, -32, -35.5, 10, 3.5, 1.75, PAL.white, 1); rbox(ctx, -18, -35.5, 8, 3.5, 1.75, PAL.pink, 1); rbox(ctx, 24, -37, 12, 5, 2, PAL.roofLilac, 1);
}
function desk(ctx, hw, top, h, col) {
  shadow(ctx, 0, -3, hw + 4, 6);
  legs(ctx, [-hw + 6, hw - 6], -h + 10, h - 10, dk(col, 0.3));
  block(ctx, -hw, -h, hw * 2, 18, top, 5, lt(col, 0.2), col);
}
function teacherDesk(ctx) {
  desk(ctx, 44, 12, 52, PAL.wood);
  rbox(ctx, -42, -36, 34, 34, 4, PAL.woodDark, 2);
  rbox(ctx, -38, -30, 26, 10, 3, lt(PAL.woodDark, 0.25), 1.2); dot(ctx, -25, -25, 1.8, PAL.yellow);
  rbox(ctx, -38, -16, 26, 10, 3, lt(PAL.woodDark, 0.25), 1.2); dot(ctx, -25, -11, 1.8, PAL.yellow);
  apple(ctx, 26, -56, 0.9);
  rbox(ctx, -30, -54, 30, 6, 2, PAL.blue, 1.4); rbox(ctx, -27, -60, 26, 6, 2, PAL.yellow, 1.4); rbox(ctx, -29, -66, 28, 6, 2, PAL.red, 1.4);
  seg(ctx, 4, -50, 14, -56, 2.4, PAL.yellow);
}
/** Kid desk (top 28 up) set back to feet y -12/-22, two little chairs (seat 16 up) in front at y 0/-8. */
function kidDesk(ctx) {
  ctx.save(); ctx.translate(0, -12);
  desk(ctx, 42, 10, 38, PAL.roofYellow);
  rbox(ctx, -28, -36, 18, 6, 1.5, PAL.white, 1.2); seg(ctx, -24, -33, -14, -33, 1, PAL.blue);
  for (const [x, c] of [[8, PAL.red], [13, PAL.blue], [18, PAL.green]]) seg(ctx, x, -37, x + 4, -31, 2.2, c);
  ctx.restore();
  for (const [x, c] of [[-22, PAL.roofPink], [22, PAL.roofBlue]]) {
    legs(ctx, [x - 8, x + 8], -10, 10, dk(c, 0.25));
    rbox(ctx, x - 12, -30, 24, 15, 6, c, 2.2);
    rbox(ctx, x - 13, -17, 26, 6, 3, dk(c, 0.1), 1.8);
    gleam(ctx, x - 2, -23, 5, Math.PI * 1.1, Math.PI * 1.5, 1.6);
  }
}
function colorEasel(ctx) {
  easelFrame(ctx);
  rbox(ctx, -18, -63, 36, 30, 3, PAL.white, 2.2);
  ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'brown'].forEach((c, i) => {
    const x = -10 + (i % 3) * 10, y = -56 + Math.floor(i / 3) * 9;
    const xx = i >= 6 ? x + 5 : x;
    ctx.beginPath(); ctx.ellipse(xx, y, 4, 3.3, i * 0.3, 0, TAU); fs(ctx, PAL[c], 1.1);
  });
  seg(ctx, 13, -28, 21, -44, 2.2, PAL.woodDark); seg(ctx, 20, -42, 22, -46, 3, PAL.red);
}
/** Shape table, top 30 up. */
function shapeTable(ctx) {
  desk(ctx, 44, 14, 44, PAL.roofMint);
  oval(ctx, -30, -40, 8, 6, PAL.red, 1.8);
  rbox(ctx, -18, -52, 14, 14, 2, PAL.blue, 1.8);
  ctx.save(); ctx.lineJoin = 'round'; poly(ctx, [2, -38, 10, -52, 18, -38], PAL.yellow, 1.8); ctx.restore();
  rbox(ctx, 22, -48, 20, 10, 2, PAL.green, 1.8);
  for (const [x, y] of [[-32, -42], [-14, -49], [7, -44], [26, -46]]) dot(ctx, x, y, 1.4, 'rgba(255,255,255,0.7)');
}
function abacus(ctx) {
  shadow(ctx, 0, -3, 20, 5);
  for (const s of [-1, 1]) { seg(ctx, s * 18, 0, s * 18, -66, 6); seg(ctx, s * 18, 0, s * 18, -66, 3.6, PAL.woodDark); rbox(ctx, s * 18 - 6, -4, 12, 4, 2, PAL.woodDark, 1.6); }
  rbox(ctx, -20, -70, 40, 6, 3, PAL.wood, 1.8); rbox(ctx, -20, -18, 40, 6, 3, PAL.wood, 1.8);
  const cols = [PAL.red, PAL.orange, PAL.yellow, PAL.green, PAL.blue];
  for (let r = 0; r < 5; r++) {
    const y = -59 + r * 9;
    seg(ctx, -16, y, 16, y, 1.2, '#a99fb3');
    for (let b = 0; b < 4; b++) { const x = (r & 1 ? 6 : -12) + b * 5 - (r === 2 ? 4 : 0); oval(ctx, x, y, 2.8, 3.6, cols[r], 1.1); }
  }
}
function letterTile(ctx, x, y, s, ch, col) {
  rbox(ctx, x - s / 2, y - s / 2, s, s, 4, col, 1.8);
  seg(ctx, x - s / 2 + 3, y - s / 2 + 2.5, x + s / 2 - 5, y - s / 2 + 2.5, 1.2, PAL.highlight);
  txt(ctx, ch, x, y + 1, s * 0.7, PAL.white);
}
/** Letter board on short legs, board centred near child eye level. */
function letterBoard(ctx) {
  shadow(ctx, 0, -3, 18, 5);
  seg(ctx, -12, 0, -8, -26, 4.2); seg(ctx, -12, 0, -8, -26, 2.2, PAL.woodDark);
  seg(ctx, 12, 0, 8, -26, 4.2); seg(ctx, 12, 0, 8, -26, 2.2, PAL.woodDark);
  rbox(ctx, -22, -78, 44, 54, 6, PAL.wood, 2.4);
  rbox(ctx, -18, -74, 36, 46, 4, PAL.cream, 1.2);
  letterTile(ctx, -8, -63, 14, 'A', PAL.red); letterTile(ctx, 8, -63, 14, 'B', PAL.blue); letterTile(ctx, 0, -42, 14, 'C', PAL.green);
}

// ── clinic ──
/** Reception desk, worktop front edge 40 up (grown-up height). */
function receptionDesk(ctx) {
  shadow(ctx, 0, -3, 74, 7);
  block(ctx, -70, -56, 140, 54, 16, 6, PAL.white, mix(PAL.roofBlue, PAL.white, 0.45));
  rbox(ctx, -60, -34, 120, 26, 6, lt(PAL.roofBlue, 0.6), 1.4);
  heart(ctx, 0, -21, 10, PAL.pink, 1.8); paw(ctx, 0, -22, 5, PAL.white);
  ctx.save(); ctx.translate(0, 6);
  // bell
  oval(ctx, 34, -50, 10, 3, '#cfc5d6', 1.6);
  ctx.beginPath(); ctx.moveTo(26, -51); ctx.quadraticCurveTo(26, -62, 34, -62); ctx.quadraticCurveTo(42, -62, 42, -51); ctx.closePath(); fs(ctx, PAL.yellow, 1.8);
  dot(ctx, 34, -64, 2, PAL.yellow); gleam(ctx, 34, -53, 5, Math.PI * 1.1, Math.PI * 1.5, 1.6);
  // clipboard + pencil cup
  rbox(ctx, -44, -60, 22, 14, 2, PAL.woodDark, 1.6); rbox(ctx, -41, -58, 16, 10, 1, PAL.white, 1);
  rbox(ctx, -6, -62, 10, 12, 3, PAL.roofMint, 1.6); seg(ctx, -3, -62, -5, -70, 1.8, PAL.red); seg(ctx, 1, -62, 3, -71, 1.8, PAL.blue);
  ctx.restore();
}
/** Two waiting chairs on a bar: seat 20 up, back 40 up. */
function waitingChairs(ctx) {
  shadow(ctx, 0, -3, 48, 6);
  rbox(ctx, -44, -10, 88, 5, 2.5, '#cfc5d6', 1.6);
  for (const [x, c] of [[-22, PAL.roofBlue], [22, PAL.roofMint]]) {
    legs(ctx, [x - 14, x + 14], -10, 10, '#a99fb3');
    rbox(ctx, x - 18, -40, 36, 22, 9, c, 2.2);
    rbox(ctx, x - 19, -21, 38, 11, 5.5, lt(c, 0.25), 2.2);
    gleam(ctx, x - 4, -33, 6, Math.PI * 1.1, Math.PI * 1.5, 1.8);
  }
}
/** Exam table, pad ≈32–36 up. */
function examTable(ctx) {
  shadow(ctx, 0, -3, 48, 6);
  legs(ctx, [-36, 36], -20, 18, '#a99fb3');
  rbox(ctx, -42, -24, 84, 7, 3.5, '#e6e1ec', 2);
  rbox(ctx, -44, -36, 88, 14, 7, mix(PAL.roofMint, PAL.white, 0.15), 2.2);
  rbox(ctx, -40, -42, 24, 10, 5, PAL.white, 1.8);
  seg(ctx, -8, -34, 36, -34, 1.6, PAL.highlight);
  // stethoscope
  ctx.beginPath(); ctx.moveTo(4, -31); ctx.quadraticCurveTo(12, -21, 20, -31); ctx.moveTo(12, -25); ctx.quadraticCurveTo(14, -12, 26, -14); pen(ctx, 2.4, PAL.blue); ctx.stroke();
  oval(ctx, 28, -14, 3.5, 3.5, '#cfc5d6', 1.4);
}
const PETS = {
  kitten: { col: '#f6c79a', ear: 'tri' },
  puppy: { col: '#e2bf98', ear: 'flop' },
  bunny: { col: '#f4eef4', ear: 'long' },
  chick: { col: PAL.yellow, ear: 'none' },
};
function farmPlot(ctx, variant, stage) {
  shadow(ctx, 0, -2, 19, 4);
  rbox(ctx, -22, -15, 44, 15, 6, '#bb885b', 1.2);
  rbox(ctx, -19, -15, 38, 9, 5, '#926348', 0.8);
  if (stage === 0) {
    for (const [x, y] of [[-12, -11], [6, -9], [15, -12]]) oval(ctx, x, y, 2.2, 1.4, '#bd8e63', 0);
    return;
  }
  for (const y of [-13, -10, -7]) seg(ctx, -13, y, 13, y, 0.85, '#a7805a');
  if (stage === 2) {
    for (const x of [-10, 0, 10]) oval(ctx, x, -12, 1.2, 0.8, '#e5bc79', 0);
  }
  if (stage < 3) return;
  for (const x of [-11, 0, 11]) {
    const height = stage === 3 ? 6 : stage === 4 ? 13 : 18;
    const base = -12 + Math.abs(x) * .10;
    seg(ctx, x, base, x, base - height, 1.3, '#629060');
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(x + side * height * .21, base - height * .61);
      ctx.rotate(side * .52);
      oval(ctx, 0, 0, height * .19, height * .32, side > 0 ? '#91ad68' : '#78a066', .55);
      ctx.restore();
    }
    if (stage === 5) oval(ctx, x, base - 1, 3.6, 2.1, '#e79555', .65);
  }
}

export function paintFarmTool(ctx, key, size) {
  ctx.save();
  ctx.scale(size / 46, size / 46);
  if (key === 'carrot') {
    rbox(ctx, 10, 4, 26, 37, 4, '#ead7a7', 1.6);
    seg(ctx, 11, 10, 35, 10, 1.2, '#a98963');
    ctx.translate(14, 13);
    paintProduce(ctx, 'carrot', 19);
  } else if (key === 'prepare') {
    seg(ctx, 14, 34, 31, 12, 3.4, '#ae825d');
    rbox(ctx, 27, 5, 9, 10, 4, '#e5caa0', 1.3);
    ctx.translate(13, 33);
    ctx.rotate(.70);
    rbox(ctx, -6, -4, 12, 12, 4, '#a5b9bd', 1.4);
  } else {
    oval(ctx, 11, 24, 7, 8, '#b3d4dc', 1.5);
    oval(ctx, 11, 24, 4, 5, '#f4f5e5', 0);
    seg(ctx, 29, 24, 40, 13, 5, '#92bbc6');
    oval(ctx, 40, 13, 3, 4, '#91b6bd', 1.3);
    rbox(ctx, 12, 16, 21, 19, 5, '#a5cbd1', 1.5);
    oval(ctx, 22, 16, 7, 3, '#8db5bd', 1);
    oval(ctx, 42, 23, 1.6, 2.5, '#78b3c8', 0);
  }
  ctx.restore();
}

// Feet share the same ground line throughout a stride. Head and neck rotate into
// the feed and water dishes while the torso settles instead of moving as a cutout.
export function paintFarmAnimal(ctx, animal, { stride = 0, step = 0, dip = 0, blink = false } = {}) {
  const sheep = animal === 'sheep', duck = animal === 'duck';
  const body = sheep ? '#ede0ca' : duck ? '#f8ebd9' : '#c8794c';
  const face = sheep ? '#78665a' : duck ? '#fff3dd' : '#e6aa69';
  const feet = sheep ? '#75645b' : '#be7e46';
  const sway = Math.abs(stride) * step * 1.2;
  shadow(ctx, 0, -1, sheep ? 20 : 14, 3);
  for (const [i, x] of (sheep ? [-13, 9, -9, 13] : [-3, 5]).entries()) {
    const travel = (i % 2 ? -stride : stride) * step;
    const lift = Math.max(0, travel) * 2.4;
    const knee = x + travel * 2;
    const toe = x + travel * 4.4;
    seg(ctx, x, sheep ? -13 : -8, knee, -4.8 - lift, sheep ? 3.5 : 2.1, feet);
    seg(ctx, knee, -4.8 - lift, toe, -1.8 - lift, sheep ? 3 : 1.7, feet);
    oval(ctx, toe + (sheep ? 0 : 1.5), -1.3 - lift, sheep ? 2.5 : 3.2, 1.5, feet, .45);
  }

  ctx.save(); ctx.translate(0, -sway);
  if (sheep) {
    oval(ctx, -17, -16, 4.8, 3.6, '#d8c4a9', .8);
    ctx.beginPath(); ctx.moveTo(-18, -12);
    ctx.bezierCurveTo(-24,-14,-22,-22,-17,-23);
    ctx.bezierCurveTo(-17,-29,-8,-32,-5,-28);
    ctx.bezierCurveTo(-1,-33,7,-32,9,-27);
    ctx.bezierCurveTo(17,-29,22,-21,17,-17);
    ctx.bezierCurveTo(20,-11,13,-7,7,-9);
    ctx.bezierCurveTo(3,-4,-3,-4,-6,-8);
    ctx.bezierCurveTo(-13,-5,-18,-7,-18,-12);
    ctx.closePath(); fs(ctx, body, 1.05);
    for (const [x, y, r] of [[-13,-20,3.1],[-4,-24,3.3],[6,-21,3.5],[-7,-13,3.4],[6,-13,2.9]]) {
      ctx.beginPath(); ctx.arc(x,y,r,Math.PI*.9,Math.PI*1.86); pen(ctx,.85,'#ceba9e'); ctx.stroke();
    }
  } else {
    poly(ctx, [-7,-12, -18,duck ? -16 : -21, -14,duck ? -9 : -23, -8,-17],
      duck ? '#d9d1c0' : '#97543c', .9);
    oval(ctx, -1, -12, duck ? 14 : 13, duck ? 8.6 : 10.5, body, 1);
    ctx.save(); ctx.translate(-3, -13); ctx.rotate(-.24 + stride * step * .09);
    oval(ctx, 0, 0, 8.5, 4.9, duck ? '#e9d9c2' : '#b56844', .65);
    seg(ctx, -5, 1, 1, 2, .55, duck ? '#c6b7a2' : '#8e543e');
    ctx.restore();
  }

  ctx.save(); ctx.translate(sheep ? 12 : 7, sheep ? -23 : -17);
  ctx.rotate(dip * (sheep ? .99 : 1.08));
  oval(ctx, 2, -1, sheep ? 5.8 : 4.7, sheep ? 7 : 6.8, face, .65);
  if (sheep) {
    oval(ctx, -2.7, -7, 4.4, 2.3, '#a88d78', .65);
    oval(ctx, 5, -5, 7, 5.6, face, .85);
    oval(ctx, 8.4, -2.5, 4.2, 3.2, '#9b8272', .55);
    oval(ctx, 1, -9, 4.9, 3.1, body, .6);
  } else {
    oval(ctx, 4, -7, duck ? 5.7 : 5.4, duck ? 5.1 : 6, face, .9);
    if (duck) {
      ctx.beginPath(); ctx.moveTo(8.1, -8.1);
      ctx.bezierCurveTo(10.4, -7.8, 13.5, -6.4, 16.6, -6.7);
      ctx.quadraticCurveTo(18.2, -6.5, 17.4, -5.1);
      ctx.bezierCurveTo(15.7, -3.1, 10.2, -3.5, 8.1, -4.8);
      ctx.quadraticCurveTo(7.4, -6.4, 8.1, -8.1);
      ctx.closePath(); fs(ctx, '#e8a152', .76);
      ctx.beginPath(); ctx.moveTo(8.6, -5.9);
      ctx.quadraticCurveTo(13, -4.8, 17, -5.6);
      pen(ctx, .46, '#9e633c'); ctx.stroke();
      oval(ctx, 11.15, -6.55, .4, .28, '#92583a', 0);
    } else {
      oval(ctx, 6.6, -2.8, 1.75, 2.15, '#aa5b51', .55);
      ctx.beginPath(); ctx.moveTo(8.1, -8.75);
      ctx.quadraticCurveTo(10.3, -8.6, 12.8, -7.15);
      ctx.quadraticCurveTo(13.3, -6.8, 13.1, -6.05);
      ctx.lineTo(12.4, -6.24);
      ctx.quadraticCurveTo(10.8, -4.98, 8.2, -5.42);
      ctx.quadraticCurveTo(7.7, -7, 8.1, -8.75);
      ctx.closePath(); fs(ctx, '#efb766', .69);
      ctx.beginPath(); ctx.moveTo(8.5, -6.73);
      ctx.quadraticCurveTo(10.3, -7.03, 12.4, -6.24);
      pen(ctx, .43, '#97633c'); ctx.stroke();
      for (const [x, y] of [[1,-12],[3.8,-14],[6,-12.8]]) oval(ctx, x, y, 1.65, 2.8, '#bf6758', .48);
    }
  }
  oval(ctx, 6.1, -7.5, 1.05, blink ? .25 : 1.25, '#493a34', 0);
  if (!blink) oval(ctx, 6.4, -7.8, .32, .4, '#fff9eb', 0);
  ctx.restore(); ctx.restore();
}

function farmNest(ctx, eggs) {
  oval(ctx, 0, 0, 13, 5.2, '#bd9562', .85);
  for (const [x, y] of [[-8,0],[-2,2],[5,1],[8,-1]]) seg(ctx, x-3, y+1, x+3, y-1, .75, '#e3bb80');
  for (let i = 0; i < eggs; i++) oval(ctx, -4 + i*7, -3, 3.5, 4.5, '#fff0d0', .65);
}

export function paintFarmYard(ctx, animal = 'hen', state = 0, time = 0, remaining = 0, still = false) {
  shadow(ctx, 0, -3, 43, 7);
  oval(ctx, 0, -18, 45, 20, animal === 'sheep' ? '#b5ba7b' : '#d6c18e', 0);
  for (const y of [-49, -41]) rbox(ctx, -44, y, 88, 5.3, 2, '#c19464', .75);
  for (const x of [-43,-20,20,43]) rbox(ctx, x-2, -55, 4.7, 20, 2, '#d5ab76', .7);
  for (const [x,y] of [[-36,-29],[-19,-34],[18,-35],[40,-15]]) {
    seg(ctx, x, y, x-2, y-4, .8, '#83936c'); seg(ctx, x, y, x+2, y-5, .8, '#83936c');
  }
  if (animal === 'hen') {
    ctx.save(); ctx.translate(30,-30); farmNest(ctx, Math.max(0, 2 - ((state >> 2) & 3))); ctx.restore();
  }
  const motion = state >> 4;
  const elapsed = remaining > 0 ? 2.4 - remaining : 0;
  const progress = motion ? Math.max(0, Math.min(1, elapsed / .48, remaining / .48)) : 0;
  const blend = progress * progress * (3 - 2 * progress);
  const clock = still ? 0 : time - elapsed;
  const phase = clock * .92 + (animal === 'duck' ? 1.3 : animal === 'sheep' ? 2.7 : 0);
  const pace = still ? 0 : Math.abs(Math.cos(phase)) * (1 - blend);
  const facing = blend > .4 ? (motion === 2 ? -1 : 1) : Math.cos(phase) < 0 ? -1 : 1;
  const x = Math.sin(phase) * 15 * (1 - blend) + (motion === 2 ? -14 : 14) * blend;
  const dip = blend * (still ? .65 : .64 + .30 * Math.sin(elapsed * 10));
  ctx.save(); ctx.translate(x, -15); ctx.scale(facing, 1);
  paintFarmAnimal(ctx, animal, { stride: still ? 0 : Math.sin(time * 12), step: pace, dip, blink: !still && time % 4.7 > 4.59 });
  ctx.restore();

  rbox(ctx, -42, -12, 25, 10, 3, '#89a8aa', 1);
  oval(ctx, -29.5, -11.6, 10.8, 3.1, state & 2 ? '#9bd1e7' : '#a8cbd3', .7);
  if ((state & 2) || motion === 2) seg(ctx, -35, -11, -25, -11, .8, '#e4f5f1');
  rbox(ctx, 19, -11, 22, 9, 3, '#be925c', 1);
  oval(ctx, 30, -10.4, 9.2, 2.8, '#8d6747', .75);
  if (state & 1) for (const x of [24,28,31,35]) oval(ctx, x, -11, 1.55, .8, animal === 'sheep' ? '#dac27b' : '#eac38c', 0);
}

export function paintCareFeed(ctx, feed, size) {
  ctx.save(); ctx.scale(size / 46, size / 46);
  if (feed === 'hay') {
    rbox(ctx, 5, 13, 36, 24, 5, '#e1c375', 1.5);
    for (const y of [19,24,31]) seg(ctx, 7, y, 39, y - 2, .95, '#a98446');
    for (const x of [15,31]) seg(ctx, x, 13, x, 36, 1.85, '#b0805a');
  } else {
    rbox(ctx, 9, 5, 28, 36, 6, feed === 'hen_feed' ? '#e9c6a3' : '#bdd9dc', 1.55);
    seg(ctx, 10, 12, 36, 12, 1.2, '#967c62');
    ctx.translate(22, 34); ctx.scale(.56,.56);
    paintFarmAnimal(ctx, feed === 'hen_feed' ? 'hen' : 'duck');
  }
  ctx.restore();
}

function harvestBasket(ctx, variant, contents) {
  const wicker = '#cc9658', edge = '#805131';
  shadow(ctx, 0, -2, 20, 4);
  ctx.beginPath();
  ctx.moveTo(-17, -17); ctx.bezierCurveTo(-17, -43, 17, -43, 17, -17);
  pen(ctx, 4, edge); ctx.stroke(); pen(ctx, 2, '#dfb780'); ctx.stroke();
  oval(ctx, 0, -17, 22, 7, '#815337', 1.5);
  for (const [i, crop] of ['carrot','tomato','cabbage','apple'].entries()) {
    const count = (contents >> (2*i)) & 3;
    for (let j = 0; j < count; j++) {
      ctx.save(); ctx.translate(-22 + (contents >= 64 ? 9 : 13)*i + 3*j, -30 - 3*j);
      paintProduce(ctx, crop, 18); ctx.restore();
    }
  }
  ctx.beginPath(); ctx.moveTo(-22,-17);
  ctx.bezierCurveTo(-14,-10,14,-10,22,-17);
  ctx.lineTo(18,-5); ctx.bezierCurveTo(12,1,-12,1,-18,-5); ctx.closePath();
  fs(ctx, wicker, 1.4);
  ctx.save(); ctx.clip();
  for (let x=-24; x<=24; x+=5) seg(ctx,x,-17,x+5,1,.8,'#ac7846');
  for (const y of [-12,-7]) {
    ctx.beginPath(); ctx.moveTo(-22,y); ctx.quadraticCurveTo(0,y+9,22,y);
    pen(ctx,1.4,'#ecc394'); ctx.stroke();
  }
  ctx.restore();
}

function petBasket(ctx, variant, state) {
  const p = PETS[variant] || PETS.kitten;
  shadow(ctx, 0, -3, 26, 6);
  oval(ctx, 0, -22, 24, 9, dk(PAL.wood, 0.25), 2.2);
  oval(ctx, 0, -22, 19, 6, PAL.carpet, 1.4);
  // pet
  const hy = -30;
  if (p.ear === 'tri') for (const s of [-1, 1]) { poly(ctx, [s * 4, hy - 9, s * 12, hy - 18, s * 13, hy - 5], p.col, 1.8); poly(ctx, [s * 6, hy - 9, s * 11, hy - 14, s * 11.5, hy - 7], PAL.pink, 0); }
  if (p.ear === 'long') for (const s of [-1, 1]) { ctx.save(); ctx.translate(s * 5, hy - 8); ctx.rotate(s * 0.25); oval(ctx, 0, -10, 4, 11, p.col, 1.8); oval(ctx, 0, -10, 2, 7, PAL.pink, 0); ctx.restore(); }
  oval(ctx, 0, hy, 13, 11, p.col, 2);
  if (p.ear === 'flop') for (const s of [-1, 1]) { ctx.save(); ctx.translate(s * 11, hy - 4); ctx.rotate(s * -0.35); oval(ctx, 0, 4, 4.5, 8, dk(p.col, 0.2), 1.8); ctx.restore(); }
  if (p.ear === 'none') { poly(ctx, [-3, hy + 2, 3, hy + 2, 0, hy + 6], PAL.orange, 1.2); seg(ctx, 0, hy - 11, -2, hy - 15, 1.6); seg(ctx, 0, hy - 11, 3, hy - 14, 1.6); }
  if (p.ear === 'tri') for (const s of [-1, 1]) { seg(ctx, s * 8, hy + 3, s * 16, hy + 2, 0.9, PAL.outlineSoft); seg(ctx, s * 8, hy + 4.5, s * 16, hy + 6, 0.9, PAL.outlineSoft); }
  if (p.ear === 'flop' || p.ear === 'tri' || p.ear === 'long') dot(ctx, 0, hy + 1.5, 1.5, p.ear === 'flop' ? PAL.eye : PAL.pink);
  face(ctx, 0, hy - 2, 0.9, !!state, true);
  if (!state) { ctx.save(); ctx.translate(5, hy - 8); ctx.rotate(-0.5); rbox(ctx, -6, -2.5, 12, 5, 2.5, '#fff7ec', 1.1); dot(ctx, -1, 0, 0.6, PAL.outlineSoft); dot(ctx, 1.5, 0, 0.6, PAL.outlineSoft); ctx.restore(); }
  else heart(ctx, 15, hy - 14, 4.5, PAL.pink, 1.4);
  // basket front
  ctx.beginPath(); ctx.moveTo(24, -22); ctx.lineTo(20, -6); ctx.quadraticCurveTo(0, 2, -20, -6); ctx.lineTo(-24, -22);
  ctx.ellipse(0, -22, 24, 9, 0, Math.PI, 0, true); ctx.closePath();
  fs(ctx, PAL.wood, 2.2);
  ctx.save(); ctx.clip();
  for (let x = -24; x < 26; x += 6) seg(ctx, x, -14, x + 1, 0, 1.1, dk(PAL.wood, 0.18));
  ctx.beginPath(); ctx.ellipse(0, -14, 24, 8, 0, 0, Math.PI); pen(ctx, 1.1, dk(PAL.wood, 0.18)); ctx.stroke();
  ctx.fillStyle = 'rgba(107,87,112,0.10)'; ctx.fillRect(10, -30, 16, 32);
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(0, -22, 24, 9, 0, 0, Math.PI); pen(ctx, 4.6); ctx.stroke(); pen(ctx, 2.6, lt(PAL.wood, 0.2)); ctx.stroke();
}
function clinicSink(ctx) {
  sinkCounter(ctx, PAL.white, mix(PAL.roofBlue, PAL.white, 0.45), '#f1f4fa');
  rbox(ctx, 13, -70, 8, 12, 3, PAL.pink, 1.6);
  seg(ctx, 17, -70, 17, -75, 1.6); seg(ctx, 17, -75, 20, -75, 1.6);
  heart(ctx, 17, -64, 1.8, PAL.white);
}
/** Medicine shelf ≈104 tall. */
function medShelf(ctx) {
  shelfFrame(ctx, 104, PAL.white);
  for (const y of [-72, -40]) shelfBoard(ctx, y, mix(PAL.roofBlue, PAL.white, 0.2));
  // top: bottles
  for (const [x, c, h] of [[-28, PAL.pink, 14], [-16, PAL.blue, 18], [-4, PAL.green, 12], [8, PAL.yellow, 16], [22, PAL.purple, 14]]) {
    rbox(ctx, x - 5, -72 - h, 10, h, 3, c, 1.6); rbox(ctx, x - 3, -76 - h, 6, 5, 1.5, PAL.white, 1.2);
    rbox(ctx, x - 3.5, -69 - h * 0.6, 7, 5, 1.2, PAL.white, 0);
  }
  // middle: bandage rolls + box
  for (const x of [-26, -12]) { oval(ctx, x, -48, 7, 8, '#fff7ec', 1.8); oval(ctx, x, -48, 2.5, 3, '#e9dccb', 1); }
  rbox(ctx, 2, -62, 30, 22, 3, PAL.white, 1.8); heart(ctx, 17, -52, 5, PAL.pink, 1.2);
  // bottom: little teddy + towels
  const b = PAL.brown;
  oval(ctx, -20, -12, 10, 8, b, 1.8);
  for (const s of [-1, 1]) oval(ctx, -20 + s * 7, -30, 3.6, 3.6, b, 1.6);
  oval(ctx, -20, -24, 9, 8, b, 1.8); dot(ctx, -23, -25, 1.2, PAL.eye); dot(ctx, -17, -25, 1.2, PAL.eye); oval(ctx, -20, -21, 3, 2, lt(b, 0.4), 0);
  for (let i = 0; i < 3; i++) rbox(ctx, 4, -16 - i * 8, 30, 8, 3, [PAL.roofMint, PAL.carpet, PAL.roofBlue][i], 1.6);
}
/** Wall poster 52×44 with farm friends. */
function animalPoster(ctx) {
  wallFrame(ctx, -26, -76, 52, 44, PAL.cream);
  for (const x of [-20, 20]) dot(ctx, x, -73, 2.2, PAL.red);
  ctx.save(); roundRect(ctx, -22, -71, 44, 35, 3); ctx.fillStyle = lt(PAL.roofMint, 0.5); ctx.fill(); ctx.clip();
  // picture drawn at 0.6 scale around the poster centre
  ctx.translate(0, -53.5); ctx.scale(0.6, 0.6); ctx.translate(0, 66);
  ctx.fillStyle = PAL.hill; ctx.beginPath(); ctx.ellipse(0, -41, 50, 12, 0, Math.PI, 0); ctx.fill();
  // cow
  oval(ctx, -22, -66, 9, 8, PAL.white, 1.6);
  oval(ctx, -25, -70, 3, 2.5, PAL.outline, 0); for (const s of [-1, 1]) oval(ctx, -22 + s * 9, -71, 3, 1.8, PAL.white, 1.2);
  oval(ctx, -22, -61, 6, 3.5, PAL.pink, 1.2); dot(ctx, -24, -61, 0.8, PAL.eye); dot(ctx, -20, -61, 0.8, PAL.eye);
  dot(ctx, -25, -67, 1, PAL.eye); dot(ctx, -19, -67, 1, PAL.eye);
  // duck
  oval(ctx, 0, -58, 8, 7, PAL.yellow, 1.6); oval(ctx, 0, -70, 6.5, 6, PAL.yellow, 1.6);
  oval(ctx, 5, -68, 4, 2, PAL.orange, 1.1); dot(ctx, 1, -72, 1, PAL.eye);
  // frog
  for (const s of [-1, 1]) { oval(ctx, 22 + s * 5, -72, 3.6, 3.6, PAL.green, 1.3); dot(ctx, 22 + s * 5, -72, 1.2, PAL.eye); }
  oval(ctx, 22, -63, 10, 7, PAL.green, 1.6);
  ctx.beginPath(); ctx.arc(22, -64, 4, 0.2 * Math.PI, 0.8 * Math.PI); pen(ctx, 1, PAL.eye); ctx.stroke();
  heart(ctx, -10, -82, 3, PAL.pink); heart(ctx, 12, -84, 2.6, PAL.pink);
  ctx.restore();
  pen(ctx, 1.3); roundRect(ctx, -22, -71, 44, 35, 3); ctx.stroke();
}

// ── prop table ──
// [w, h, ax, ay, frames, flat, painter(ctx, variant, state, frame)]
const P = (w, h, ay, painter, frames = 1, flat = false, ax = w / 2) => ({ w, h, ax, ay, frames, flat, painter });

function fishingSpot(ctx) {
  shadow(ctx, 0, 0, 22, 5);
  rbox(ctx, -3, -34, 6, 35, 2, '#986d4e', .9);
  rbox(ctx, -20, -36, 40, 25, 7, '#b4d1ca', 1.35);
  oval(ctx, -2, -23.7, 8.4, 4.5, '#638c8b', .7);
  poly(ctx, [4,-24, 11,-28, 11,-19], '#638c8b', .7);
  dot(ctx, -6, -24.8, .83, '#fff8e5');
  seg(ctx, -15, -31, 15, -31, .6, '#e4e8d7');
}
function trailGate(ctx) {
  shadow(ctx, 0, -5, 25, 5);
  for (const x of [-19, 15]) rbox(ctx, x, -43, 5, 39, 2, '#ab805c', 1.7);
  rbox(ctx, -26, -54, 52, 31, 6, '#e7c790', 2);
  rbox(ctx, -22, -50, 44, 23, 4, '#fcf0ce', 1.1);
  ctx.save(); ctx.translate(-12, -51); trailButterfly(ctx, 'orange', 24); ctx.restore();
}

function trailBridge(ctx) {
  rbox(ctx, -53, -46, 106, 46, 4, '#c49a70', 2);
  for (let x = -43; x < 53; x += 10) {
    seg(ctx, x, -45, x, -1, 1.2, '#a47858');
    seg(ctx, x + 2.5, -43, x + 2.5, -5, .7, '#dfba91');
  }
  for (const y of [-43, -5]) {
    rbox(ctx, -54, y - 3, 108, 6, 2.5, '#936c4f', 1.3);
    for (const x of [-44, -16, 16, 44]) rbox(ctx, x - 2, y - 4, 4, 8, 2, '#744f40', 1);
  }
}

function trailFlowers(ctx, count = 3) {
  shadow(ctx, 0, -3, 25, 4);
  for (let i = 0; i < count; i++) {
    const x = (i - 1) * 15;
    ctx.save();
    ctx.translate(x - 12, -29 - (i % 2) * 8);
    trailFlower(ctx, 26);
    ctx.restore();
  }
}

function trailWings(ctx, id, frame) {
  trailFlowers(ctx);
  const phase = frame * Math.PI / 6;
  ctx.save();
  ctx.translate(-16 + Math.sin(phase) * 7, -53 + Math.cos(phase) * 3);
  trailButterfly(ctx, id, 34, { frame });
  ctx.restore();
}

function trailBird(ctx, variant, state, frame) {
  shadow(ctx, 0, -5, 21, 4);
  rbox(ctx, -5, -48, 7, 45, 3, '#aa805c', 1.8);
  rbox(ctx, -19, -50, 37, 7, 3, '#c49a71', 1.6);
  ctx.save();
  ctx.translate(0, -3 + (frame === 2 ? -2 : frame === 3 ? -4 : 0));
  poly(ctx, [-7,-51, -21,-47, -16,-54, -6,-58], '#534750', 1.4);
  oval(ctx, -2, -56, 13, 8, '#d7b686', 1.45);
  oval(ctx, -5, -57, 9, 5, '#574b52', 1.2);
  seg(ctx, -11, -58, -3, -57, 2, '#e7bd59');
  oval(ctx, 6, -64, 7, 7.3, '#fff0d2', 1.4);
  oval(ctx, 8.3, -64.3, 5, 4.3, '#c66e58', 0);
  poly(ctx, [12,-66, 18,-63, 12,-61], '#dec99a', 1.1);
  dot(ctx, 8, -66.2, 1.2, '#3c3340');
  ctx.restore();
}

function libraryBook(ctx, x, y, size, colour) {
  ctx.save(); ctx.translate(x, y);
  rbox(ctx, -size * .46, -size * .60, size * .92, size * 1.18, 3, colour, 1.5);
  rbox(ctx, -size * .31, -size * .41, size * .58, size * .67, 2, '#f5e6bc', 1);
  seg(ctx, -size * .28, size * .45, size * .37, size * .45, .8, '#fff0d2');
  ctx.restore();
}

function houseLibrary(ctx) {
  const wall = '#eaddbb', wood = '#9e735e', blue = '#8698b0';
  shadow(ctx, 0, -3, 117, 8);
  rbox(ctx, -112, -143, 224, 138, 6, wall, 2.5);
  rbox(ctx, -112, -22, 224, 16, 4, '#c8a384', 1.8);
  poly(ctx, [-130,-130, -103,-183, 96,-183, 130,-130], blue, 2.8);
  for (const y of [-167, -149]) seg(ctx, -102 - (y + 167) * .49, y, 102 + (y + 167) * .49, y, 2, '#71859f');
  rbox(ctx, -130, -137, 260, 10, 4, '#adb9cb', 2);
  for (const x of [-70, 70]) {
    rbox(ctx, x - 25, -99, 50, 66, 12, wood, 2);
    rbox(ctx, x - 20, -94, 40, 56, 9, '#a4c4bc', 1.5);
    seg(ctx, x, -94, x, -38, 1.5, wood);
    seg(ctx, x - 19, -65, x + 20, -65, 1.5, wood);
    for (const [dx, color] of [[-12, '#b47570'], [0, '#839e8b'], [12, '#dba773']]) {
      libraryBook(ctx, x + dx, -50, 11, color);
    }
    rbox(ctx, x - 28, -37, 56, 7, 2, '#b78c73', 1.3);
  }
  door(ctx, 55, 108, blue);
  rbox(ctx, -35, -8, 70, 9, 3, '#dac6ab', 2);
  rbox(ctx, -24, -197, 48, 35, 6, '#f3e5c7', 2);
  libraryBook(ctx, 0, -180, 17, '#a780a0');
}

function libraryShelf(ctx, width, height) {
  const side = width / 2;
  shadow(ctx, 0, -2, side, 3);
  rbox(ctx, -side + 4, -height, width - 8, height - 2, 5, '#c49670', 1.8);
  rbox(ctx, -side + 10, -height + 7, width - 20, height - 10, 3, '#92684f', 1.3);
  const colours = ['#c98980', '#8ca997', '#92a8c2', '#d8af72', '#ad92b2'];
  const rows = height > 90 ? 3 : 2;
  for (let row = 0; row < rows; row++) {
    const y = -12 - row * 33;
    const count = Math.floor((width - 22) / 15);
    for (let i = 0; i < count; i++) {
      const size = 12 + (i + row) % 4;
      libraryBook(ctx, (i - (count - 1) / 2) * 15, y - size * .6, size, colours[(i + row * 2) % colours.length]);
    }
    rbox(ctx, -side + 8, y, width - 16, 4, 1.5, '#e0b48d', 1);
  }
}

function libraryCart(ctx) {
  shadow(ctx, 0, 0, 39, 4);
  for (const x of [-27, 27]) {
    dot(ctx, x, -6, 4, '#6f646a');
    rbox(ctx, x - 2, -38, 4, 28, 1.5, '#916e67', 1.2);
  }
  rbox(ctx, -37, -26, 74, 15, 3, '#b68d9f', 1.5);
  rbox(ctx, -41, -41, 82, 6, 2, '#d8adb6', 1.4);
  for (const [x, color] of [[-20, '#bc807e'], [0, '#85a58c'], [20, '#8b9ebe']]) {
    libraryBook(ctx, x, -45, 11, color);
  }
}

function libraryRug(ctx) {
  rbox(ctx, -68, -91, 136, 89, 14, '#a4b7c9', 2);
  rbox(ctx, -63, -86, 126, 79, 11, '#c2d1dc', 1.2);
  for (const x of [-42, 0, 42]) for (const y of [-67, -28]) star(ctx, x, y, 6, '#eae7db', 1);
}

function houseWorkshop(ctx) {
  const wood = '#b88b64', roof = '#809d8c';
  shadow(ctx, 0, -2, 115, 6);
  rbox(ctx, -110, -96, 220, 92, 7, '#e4c79e', 2.5);
  for (const y of [-31, -53, -75]) seg(ctx, -108, y, 108, y, 1.3, '#bc9673');
  poly(ctx, [-122, -92, -102, -128, 0, -158, 102, -128, 122, -92], roof, 2.9);
  seg(ctx, -117, -97, 117, -97, 2, '#a7b6a0');
  for (const x of [-73, 73]) {
    rbox(ctx, x - 25, -81, 50, 56, 7, wood, 2);
    rbox(ctx, x - 21, -77, 42, 45, 5, '#a7bfb7', 1.2);
    seg(ctx, x - 20, -54, x + 20, -54, 1.5, wood);
    seg(ctx, x, -77, x, -32, 1.5, wood);
  }
  door(ctx, 56, 88, roof);
  rbox(ctx, -35, -7, 70, 8, 2, '#e3cba2', 1.8);
  rbox(ctx, -28, -172, 56, 39, 6, '#f1dfb8', 2.1);
  ctx.save(); ctx.translate(-24, -166); paintCraftPiece(ctx, 'hull', 48); ctx.restore();
}

function workshopBench(ctx) {
  shadow(ctx, 0, -1, 65, 4);
  for (const x of [-53, 46]) rbox(ctx, x, -32, 8, 29, 2, '#a88164', 1.5);
  rbox(ctx, -61, -68, 122, 35, 5, '#cda77e', 1.6);
  rbox(ctx, -63, -46, 126, 14, 4, '#e2b989', 1.6);
  rbox(ctx, -65, -36, 130, 9, 3, '#bc8f69', 1.4);
  for (const [part,x] of [['hull',-48],['mast',-15],['sail',18]]) {
    ctx.save(); ctx.translate(x, -72); paintCraftPiece(ctx, part, 33); ctx.restore();
  }
}

function workshopParts(ctx) {
  shadow(ctx, 0, -2, 44, 4);
  rbox(ctx, -43, -46, 86, 42, 5, '#c2a488', 1.8);
  rbox(ctx, -39, -40, 78, 11, 3, '#9a755f', 1.1);
  for (const [part,x] of [['arch',-35],['roof',-9],['wheels',16]]) {
    ctx.save(); ctx.translate(x, -52); paintCraftPiece(ctx, part, 25); ctx.restore();
  }
  seg(ctx, -36, -22, 36, -22, 1, '#ab876c');
}

function boatLaunch(ctx) {
  shadow(ctx, 8, -3, 19, 4);
  rbox(ctx, 5, -43, 7, 39, 2, '#a88261', 1.5);
  rbox(ctx, -15, -53, 44, 27, 6, '#dfc395', 1.95);
  ctx.save(); ctx.translate(-12, -52); paintCraftPiece(ctx, 'hull', 35); ctx.restore();
  seg(ctx, -3, -33, 17, -33, 1, '#879ca5');
}

function activitySign(ctx, kind) {
  shadow(ctx, 0, -3, 19, 4);
  rbox(ctx, -4, -26, 8, 23, 2, '#ae8965', 1.5);
  const panel = { garden: '#dbe3b2', nature: '#d4e9ee', leader: '#f1d9b0' };
  rbox(ctx, -21, -43, 42, 29, 6, panel[kind], 1.6);
  ctx.save();
  if (kind === 'garden') {
    ctx.translate(-18, -47); paintSoil(ctx, 36, true);
  } else if (kind === 'nature') {
    ctx.translate(-14, -43); trailButterfly(ctx, 'orange', 28);
  } else {
    dot(ctx, 0, -35, 3.8, '#917065');
    seg(ctx, 0, -28, 0, -23, 3, '#917065');
    seg(ctx, -8, -32, 0, -26, 2.5, '#917065');
    seg(ctx, 0, -26, 8, -32, 2.5, '#917065');
    seg(ctx, -5, -18, 0, -23, 2.5, '#917065');
    seg(ctx, 0, -23, 5, -18, 2.5, '#917065');
  }
  ctx.restore();
}

function activityMusic(ctx) {
  shadow(ctx, 0, -3, 23, 5);
  for (const x of [-20, 15]) rbox(ctx, x, -26, 5, 22, 2, '#ad8965', 1.5);
  rbox(ctx, -25, -37, 50, 19, 5, '#e2c39e', 1.7);
  for (const [i, id] of ['low', 'middle', 'high'].entries()) {
    ctx.save();
    ctx.translate(-15 + i * 12, -28);
    ctx.rotate(-Math.PI / 2);
    ctx.translate(-11, -11);
    paintNoteBar(ctx, id, 22);
    ctx.restore();
  }
  seg(ctx, 15, -24, 18, -32, 1.3, '#7b6660');
  dot(ctx, 18, -32, 2.25, '#92727c');
}

function activityBasket(ctx, laundry) {
  shadow(ctx, 0, -3, 23, 5);
  rbox(ctx, -23, -27, 46, 22, 7, laundry ? '#a2bec5' : '#bd9468', 1.7);
  rbox(ctx, -22, -30, 44, 12, 5, laundry ? '#6c909a' : '#8e6e51', 1.5);
  ctx.save();
  if (laundry) {
    ctx.translate(-20, -42); paintLaundryItem(ctx, 'striped_shirt', 26);
    ctx.translate(17, 2); paintLaundryItem(ctx, 'pink_towel', 21);
  } else {
    ctx.translate(-19, -35); paintProduce(ctx, 'apple', 23);
    ctx.translate(16, -6); paintProduce(ctx, 'carrot', 25);
  }
  ctx.restore();
  rbox(ctx, -23, -20, 46, 15, 5, laundry ? '#b7cfd2' : '#dbb98b', 1.6);
  for (const x of [-13, -4, 5, 14]) seg(ctx, x, -16, x, -9, 1.3, laundry ? '#83a5af' : '#b69066');
}

const PROPS = {
  mini_garden: P(46, 49, 45, c => activitySign(c, 'garden')),
  mini_nature: P(46, 49, 45, c => activitySign(c, 'nature')),
  mini_leader: P(46, 49, 45, c => activitySign(c, 'leader')),
  mini_music: P(54, 50, 46, activityMusic),
  mini_grocery: P(50, 47, 43, c => activityBasket(c, false)),
  mini_laundry: P(50, 44, 40, c => activityBasket(c, true)),
  house_workshop: P(248, 180, 176, houseWorkshop),
  workshop_bench: P(140, 83, 79, workshopBench),
  workshop_parts: P(96, 64, 60, workshopParts),
  boat_launch: P(117, 74, 66, boatLaunch, 1, false, 86),
  house_library: P(264, 203, 199, houseLibrary),
  library_books: P(146, 89, 85, c => libraryShelf(c, 144, 82)),
  library_bookcase: P(104, 119, 114, c => libraryShelf(c, 101, 109)),
  library_cart: P(94, 56, 52, libraryCart),
  library_rug: P(144, 99, 95, libraryRug, 1, true),
  trail_gate: P(56, 61, 57, trailGate),
  trail_bridge: P(110, 51, 47, trailBridge, 1, true),
  trail_orange: P(60, 63, 59, (c, v, s, f) => trailWings(c, 'orange', f), 12),
  trail_blue: P(60, 63, 59, (c, v, s, f) => trailWings(c, 'blue', f), 12),
  trail_yellow: P(60, 63, 59, (c, v, s, f) => trailWings(c, 'yellow', f), 12),
  trail_bird: P(52, 83, 79, trailBird, 10),
  trail_flower: P(60, 48, 44, (c) => trailFlowers(c)),
  trail_leaf: P(42, 22, 18, c => {
    c.save(); c.translate(-9, -17); trailLeaf(c, 19); c.restore();
  }),
  house_market: P(268, 191, 188, houseMarket),
  market_apples: P(48, 35, 31, (ctx) => picnicFruit(ctx, 'apple')),
  market_carrots: P(48, 35, 31, (ctx) => picnicFruit(ctx, 'carrot')),
  market_tomatoes: P(48, 35, 31, (ctx) => picnicFruit(ctx, 'tomato')),
  market_sort: P(138, 64, 60, (ctx) => marketTable(ctx, ['apple', 'carrot', 'tomato'])),
  market_display: P(138, 64, 60, (ctx) => marketTable(ctx, ['strawberry', 'cucumber', 'potato'])),
  market_delivery: P(96, 66, 62, marketDelivery),
  house_home: P(254, 260, 251, houseHome),
  house_bakery: P(362, 243, 234, houseBakery),
  house_school: P(362, 312, 303, houseSchool),
  house_clinic: P(362, 241, 232, houseClinic),
  tree_round: P(116, 163, 154, (c, v) => treeRound(c, v)),
  tree_pine: P(72, 158, 150, treePine),
  tree_blossom: P(108, 161, 152, treeBlossom),
  bush: P(58, 52, 46, (c, v) => bush(c, v)),
  flowerbed: P(104, 48, 45, flowerbed, 1, true),
  bench: P(86, 43, 41, bench),
  lamp: P(50, 123, 120, lamp),
  fountain: P(134, 112, 119, (c, v, s, f) => fountain(c, f), 4),
  signpost: P(62, 79, 76, signpost),
  fence: P(52, 51, 48, fence),
  slide: P(143, 104, 97, slide, 1, false, 69),
  swings: P(144, 138, 131, (c, v, s, f) => swings(c, s, f), 4),
  seesaw: P(142, 56, 50, (c, v, s, f) => seesaw(c, s, f), 4),
  sandbox_toys: P(52, 41, 37, sandboxToys, 1, false, 23),
  easel: P(47, 78, 74, easel, 1, false, 22),
  harvest_basket: P(50, 42, 40, harvestBasket),
  farm_plot: P(46, 37, 34, farmPlot),
  farm_yard: P(94, 60, 56, (c, v) => paintFarmYard(c, v || 'hen', 0, 0, 0, true)),
  fishing_spot: P(50, 49, 42, fishingSpot),
  hiding_spot: P(48, 44, 40, paintHideMarker),
  veg_carrot: P(40, 38, 36, vegCarrot),
  veg_cabbage: P(44, 31, 29, vegCabbage),
  veg_tomato: P(40, 52, 50, vegTomato),
  mailbox: P(42, 62, 59, mailbox, 1, false, 16),
  rock: P(51, 41, 37, rock, 1, false, 25),
  duck: P(46, 41, 34, (c, v, s, f) => duck(c, f), 2, false, 22),
  lilypad: P(41, 37, 37, lilypad, 1, true, 20),
  picnic_blanket: P(96, 95, 95, picnicBlanket, 1, true, 49),
  picnic_fruit: P(48, 35, 31, picnicFruit),
  picnic_pack: P(52, 52, 48, picnicPack),
  pond_picnic: P(58, 36, 30, pondPicnic),
  bed: P(106, 148, 145, (c, v, s) => bed(c, s)),
  wardrobe: P(120, 111, 107, (c, v, s) => wardrobe(c, s)),
  floor_toy: P(26, 24, 23, (ctx, toy) => {
    shadow(ctx, 0, -2, 9, 2);
    ctx.translate(-11, -22);
    picture(ctx, 'obj.' + toy, 22);
  }),
  toybox: P(50, 56, 52, toybox),
  bookshelf: P(102, 115, 111, bookshelf),
  fridge: P(50, 104, 101, fridge),
  stove: P(50, 97, 94, stove),
  kitchen_sink: P(52, 79, 76, kitchenSink),
  dining_table: P(118, 75, 75, diningTable),
  sofa: P(148, 52, 47, sofa),
  plant_pot: P(40, 63, 60, plantPot),
  window: P(114, 78, 101, windowProp),
  deco_plant: P(70, 64, 60, decoPlant),
  deco_fishbowl: P(44, 68, 66, (c, v, s, f) => fishbowl(c, f), 2),
  deco_starlamp: P(50, 87, 85, starLamp),
  deco_teddy: P(36, 42, 39, teddy),
  deco_painting: P(54, 56, 81, paintingProp),
  counter: P(346, 102, 96, counter),
  oven: P(102, 118, 112, (c, v, s, f) => oven(c, f), 2),
  flour_shelf: P(102, 111, 107, flourShelf),
  display_case: P(102, 79, 74, displayCase),
  cafe_table: P(122, 61, 61, cafeTable),
  blackboard: P(122, 68, 93, blackboard),
  teacher_desk: P(98, 72, 68, teacherDesk),
  kid_desk: P(94, 55, 53, kidDesk),
  color_easel: P(47, 78, 74, colorEasel, 1, false, 22),
  shape_table: P(98, 58, 54, shapeTable),
  abacus: P(52, 76, 72, abacus),
  letter_board: P(50, 85, 81, letterBoard),
  reception_desk: P(150, 72, 67, receptionDesk),
  waiting_chairs: P(98, 47, 43, waitingChairs),
  exam_table: P(98, 48, 44, examTable),
  pet_basket: P(56, 65, 61, (c, v, s) => petBasket(c, v, s)),
  clinic_sink: P(52, 80, 77, clinicSink),
  med_shelf: P(102, 111, 107, medShelf),
  animal_poster: P(58, 52, 79, animalPoster),
};
export const PROP_ART = Object.fromEntries(Object.entries(PROPS).map(([k, p]) => [k, { w: p.w, h: p.h, ax: p.ax, ay: p.ay, flat: p.flat, ...FRAMES[k], frames: motionFrames[k] || p.frames }]));

PROP_ART.apple_tree = PROP_ART.tree_round;

export function paintProp(ctx, kind, variant, state, frame) {
  if (kind === 'apple_tree') kind = 'tree_round';
  const p = PROPS[kind];
  if (!p) return;
  let id = 'prop.' + kind;
  if (kind === 'pet_basket') id += '.' + (variant || 'kitten') + (state ? '' : '.unwell');
  else if (variant && LAYOUT[id+'.'+variant]) id += '.'+variant;

  else if (state && kind === 'bed') id += '.occupied';

  const im = bitmap(id);
  if (im) {
    const [x,y,w,h] = LAYOUT[id];
    const open = kind === 'wardrobe' && state ? bitmap('prop.wardrobe.open') : null;
    if (paintObjectMotion(ctx,kind,im,LAYOUT[id],state,frame,open)) return;
    if (kind === 'dining_table') {
      const chair = bitmap('prop.dining_chair');
      const [, , cw,ch] = LAYOUT['prop.dining_chair'];
      if (chair) for (const offset of [-44,44]) ctx.drawImage(chair,offset-cw/2,-ch-2,cw,ch);
    }
    ctx.save();
    ctx.drawImage(im,x,y,w,h);
    if (kind === 'toybox' && state) {
      for (const [i, toy] of ['ball', 'teddy', 'bus'].entries()) {
        if (!(state & (1 << i))) continue;
        ctx.save(); ctx.translate(-20 + i*12, -29);
        picture(ctx, 'obj.' + toy, 15); ctx.restore();
      }
    }
    if (kind === 'oven' && frame) {
      ctx.fillStyle='rgba(255,192,96,.2)';
      ctx.beginPath(); ctx.ellipse(x+w*.5,y+h*.59,w*.13,h*.045,0,0,Math.PI*2); ctx.fill();
    }
    if ((kind==='fountain' || kind==='deco_fishbowl') && frame) {
      ctx.strokeStyle='rgba(255,255,255,.65)'; ctx.lineWidth=1;
      ctx.beginPath(); ctx.ellipse(x+w*.51,y+h*(kind==='fountain'?.76:.37),2+frame*1.4,1+frame*.4,0,0,Math.PI*2); ctx.stroke();
    }
    ctx.restore(); return;
  }
  ctx.save();
  pen(ctx);
  p.painter(ctx, variant || '', state | 0, ((frame | 0) % p.frames + p.frames) % p.frames);
  ctx.restore();
}

// ─────────────────────────────────── collectibles ───────────────────────────────────

export const COLLECTIBLES = ['shell', 'leaf', 'feather', 'pinecone', 'ladybug', 'acorn', 'snail', 'butterfly', 'starstone', 'bluebell'];
export const COLLECT_ART = { w: 40, h: 40, ax: 20, ay: 34, frames: 2 };

function sparkle(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s);
  ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s); ctx.closePath();
  ctx.fillStyle = '#ffffff'; ctx.fill(); pen(ctx, 0.8, rgba(PAL.yellow, 0.9)); ctx.stroke();
}
const COLLECT = {
  shell(ctx) {
    ctx.beginPath(); ctx.moveTo(0, -3);
    ctx.lineTo(-12, -12); ctx.arc(0, -13, 12, Math.PI * 1.03, Math.PI * 1.97); ctx.closePath(); fs(ctx, '#fbd0d8', 1.8);
    for (const a of [-0.75, -0.38, 0, 0.38, 0.75]) seg(ctx, 0, -4, Math.sin(a) * 11, -13 - Math.cos(a) * 11, 1.1, '#e9a7b6');
    poly(ctx, [-5, -2, 5, -2, 3, 1, -3, 1], '#f6b8c5', 1.4);
    gleam(ctx, 0, -13, 8, Math.PI * 1.15, Math.PI * 1.45, 1.8);
  },
  leaf(ctx) {
    ctx.save(); ctx.translate(0, -2); ctx.rotate(-0.4);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(12, -6, 10, -20, 0, -26); ctx.bezierCurveTo(-10, -20, -12, -6, 0, 0); fs(ctx, PAL.orange, 1.8);
    seg(ctx, 0, 2, 0, -22, 1.2, dk(PAL.orange, 0.25));
    for (const y of [-8, -14]) { seg(ctx, 0, y, 5, y - 4, 1, dk(PAL.orange, 0.25)); seg(ctx, 0, y, -5, y - 4, 1, dk(PAL.orange, 0.25)); }
    ctx.restore();
  },
  feather(ctx) {
    ctx.save(); ctx.translate(-2, -2); ctx.rotate(0.45);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(9, -6, 7, -20, 1, -27); ctx.bezierCurveTo(-7, -20, -8, -6, 0, 0); fs(ctx, PAL.blue, 1.8);
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.bezierCurveTo(4, -21, 4, -24, 1, -27); ctx.bezierCurveTo(-3, -24, -4, -21, 0, -18); ctx.fillStyle = lt(PAL.blue, 0.5); ctx.fill();
    seg(ctx, 0, 3, 0.5, -24, 1.3, PAL.white);
    seg(ctx, 5, -10, 7.5, -11, 1.6, PAL.white);
    ctx.restore();
  },
  pinecone(ctx) {
    oval(ctx, 0, -12, 9, 12, PAL.brown, 1.8);
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, -12, 9, 12, 0, 0, TAU); ctx.clip();
    for (let r = 0; r < 5; r++) for (let i = -2; i <= 2; i++) {
      const x = i * 5 + (r & 1) * 2.5, y = -21 + r * 5;
      ctx.beginPath(); ctx.arc(x, y, 3.6, 0.1 * Math.PI, 0.9 * Math.PI); pen(ctx, 1.2, dk(PAL.brown, 0.3)); ctx.stroke();
    }
    ctx.restore();
    rbox(ctx, -2, -27, 4, 4, 1.5, dk(PAL.brown, 0.2), 1.2);
    dot(ctx, -3, -17, 1.6, 'rgba(255,255,255,0.45)');
  },
  ladybug(ctx) {
    oval(ctx, 0, -9, 9, 8, PAL.red, 1.8);
    seg(ctx, 0, -16, 0, -2, 1.2);
    for (const [x, y] of [[-4, -11], [4, -11], [-4.5, -5], [4.5, -5]]) dot(ctx, x, y, 1.7, PAL.eye);
    oval(ctx, 0, -18, 5, 3.5, PAL.eye, 1.4);
    dot(ctx, -1.8, -18.5, 0.9, '#ffffff'); dot(ctx, 1.8, -18.5, 0.9, '#ffffff');
    gleam(ctx, 0, -9, 6, Math.PI * 1.1, Math.PI * 1.4, 1.6);
  },
  acorn(ctx) {
    ctx.beginPath(); ctx.moveTo(-8, -13); ctx.quadraticCurveTo(-8, -1, 0, 0); ctx.quadraticCurveTo(8, -1, 8, -13); ctx.closePath(); fs(ctx, mix(PAL.orange, PAL.brown, 0.4), 1.8);
    ctx.beginPath(); ctx.moveTo(-10, -12); ctx.quadraticCurveTo(-10, -22, 0, -22); ctx.quadraticCurveTo(10, -22, 10, -12); ctx.closePath(); fs(ctx, dk(PAL.brown, 0.1), 1.8);
    for (const x of [-5, 0, 5]) seg(ctx, x - 2, -20, x + 2, -14, 0.9, dk(PAL.brown, 0.35));
    seg(ctx, 0, -22, 2, -26, 2);
    dot(ctx, -3.5, -8, 1.6, 'rgba(255,255,255,0.55)');
  },
  snail(ctx) {
    ctx.beginPath(); ctx.moveTo(-12, -1); ctx.lineTo(10, -1); ctx.quadraticCurveTo(14, -1, 13, -7); ctx.lineTo(13, -12); ctx.quadraticCurveTo(9, -14, 8, -8); ctx.lineTo(-10, -4); ctx.closePath(); fs(ctx, '#fbe7b0', 1.6);
    seg(ctx, 11, -12, 9, -18, 1.2); seg(ctx, 13, -12, 15, -17, 1.2); dot(ctx, 9, -18.5, 1.3, PAL.eye); dot(ctx, 15, -17.5, 1.3, PAL.eye);
    oval(ctx, -2, -11, 9, 9, PAL.roofLilac, 1.8);
    ctx.beginPath(); for (let t = 0; t < 12; t += 0.3) { const r = 7 - t * 0.55, a = t * 0.9; ctx[t ? 'lineTo' : 'moveTo'](-2 + Math.cos(a) * r, -11 + Math.sin(a) * r); }
    pen(ctx, 1.3, dk(PAL.roofLilac, 0.3)); ctx.stroke();
    dot(ctx, 12, -8, 1.2, PAL.cheek);
  },
  butterfly(ctx, frame) {
    const sx = frame ? 0.55 : 1;
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(0, -12); ctx.scale(s * sx, 1);
      ctx.beginPath(); ctx.ellipse(6, -5, 7, 6, -0.4, 0, TAU); fs(ctx, PAL.pink, 1.6 / sx);
      ctx.beginPath(); ctx.ellipse(5, 4, 5, 4.5, 0.4, 0, TAU); fs(ctx, PAL.purple, 1.6 / sx);
      dot(ctx, 7, -6, 1.8, '#ffffff');
      ctx.restore();
    }
    oval(ctx, 0, -12, 1.8, 7, PAL.outline, 0);
    seg(ctx, 0, -19, -3, -23, 1); seg(ctx, 0, -19, 3, -23, 1);
  },
  starstone(ctx) {
    ctx.save(); starPath(ctx, 0, -11, 11, 6); ctx.lineJoin = 'round'; fs(ctx, PAL.yellow, 2);
    starPath(ctx, -1, -12, 5.5, 3); ctx.fillStyle = '#fff4c4'; ctx.fill(); ctx.restore();
    dot(ctx, 3, -8, 1.2, 'rgba(240,160,60,0.6)');
  },
  bluebell(ctx) {
    ctx.beginPath(); ctx.moveTo(-1, 0); ctx.quadraticCurveTo(-3, -24, 7, -27); pen(ctx, 1.8, dk(PAL.green, 0.1)); ctx.stroke();
    seg(ctx, -2.2, -14, 3, -14, 1.4, dk(PAL.green, 0.1)); seg(ctx, -1.5, -6, -6, -6, 1.4, dk(PAL.green, 0.1));
    leaf(ctx, -1, 0, 12, 4, 0.5, PAL.green);
    for (const [x, y, s] of [[7, -27, 0.8], [3.5, -14, 0.75], [-6.5, -6, 0.7]]) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.beginPath(); ctx.moveTo(-3, 0); ctx.quadraticCurveTo(-5, 4, -5, 8); ctx.lineTo(-6.5, 10); ctx.quadraticCurveTo(-3, 9, -2, 10.5);
      ctx.quadraticCurveTo(0, 8.5, 2, 10.5); ctx.quadraticCurveTo(3, 9, 6.5, 10); ctx.lineTo(5, 8); ctx.quadraticCurveTo(5, 4, 3, 0); ctx.quadraticCurveTo(0, -2.5, -3, 0); ctx.closePath();
      fs(ctx, PAL.blue, 1.4 / s);
      seg(ctx, -2, 1.5, -3, 6, 1.2 / s, 'rgba(255,255,255,0.6)');
      ctx.restore();
    }
  },
};
export function paintCollectible(ctx, kind, frame) {
  const im=bitmap('collect.'+kind);
  if (im) {
    const scale=26/Math.max(im.width,im.height), w=im.width*scale,h=im.height*scale;
    ctx.drawImage(im,-w/2,-h-(frame&1),w,h);
    sparkle(ctx,11,-22,frame&1?5:3); return;
  }
  const fn = COLLECT[kind];
  if (!fn) return;
  ctx.save();
  shadow(ctx, 0, 0, 11, 3.5);
  ctx.translate(0, frame & 1 ? -1 : 0);
  fn(ctx, frame & 1);
  ctx.restore();
  ctx.save();
  sparkle(ctx, 11, -22, frame & 1 ? 5 : 3);
  if (frame & 1) sparkle(ctx, -11, -6, 2.2);
  ctx.restore();
}

// ───────────────────────────────────── backdrop ─────────────────────────────────────

function ridge(ctx, w, h, base, amps, seed, fill, line) {
  const r = seeded(seed), waves = amps.map((a) => [a, 0.004 + r() * 0.01, r() * TAU]);
  ctx.beginPath(); ctx.moveTo(0, h);
  for (let x = 0; x <= w + 8; x += 8) {
    let y = base;
    for (const [a, f, p] of waves) y -= a * (0.5 + 0.5 * Math.sin(x * f + p));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (line) { pen(ctx, 2, line); ctx.stroke(); }
}
export function paintBackdrop(ctx, w, h) {
  const im=bitmap('backdrop');
  if (im) { ctx.drawImage(im,0,0,w,h); return; }
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, mix(PAL.sky, PAL.blue, 0.18)); sky.addColorStop(0.6, lt(PAL.sky, 0.45)); sky.addColorStop(1, '#fff8ec');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  // soft sun
  const sx = w * 0.8, sy = h * 0.2, sr = Math.min(h * 0.08, 40);
  dot(ctx, sx, sy, sr * 2.2, 'rgba(255,240,190,0.25)'); dot(ctx, sx, sy, sr * 1.5, 'rgba(255,236,170,0.35)'); dot(ctx, sx, sy, sr, '#fff1b3');
  // clouds
  const r = seeded(4242), n = Math.max(2, Math.ceil(w / 230));
  for (let i = 0; i < n; i++) {
    const cx = (i + 0.2 + r() * 0.6) * (w / n), cy = h * (0.12 + r() * 0.3), s = (0.7 + r() * 0.5) * Math.min(1, h / 260);
    const puffs = [[-26, 4, 14], [-10, -6, 18], [10, -9, 20], [28, 2, 14], [0, 6, 16]];
    for (const [x, y, rr] of puffs) dot(ctx, cx + x * s, cy + y * s + 2.5, rr * s + 1.5, 'rgba(180,200,230,0.35)');
    for (const [x, y, rr] of puffs) dot(ctx, cx + x * s, cy + y * s, rr * s, PAL.cloud);
    dot(ctx, cx - 10 * s, cy - 10 * s, 7 * s, 'rgba(255,255,255,0.9)');
  }
  // far hills, near hills
  ridge(ctx, w, h, h * 0.66, [h * 0.14, h * 0.08], 11, PAL.hillFar, 'rgba(107,87,112,0.18)');
  ridge(ctx, w, h, h * 0.8, [h * 0.12, h * 0.05], 23, PAL.hill, 'rgba(107,87,112,0.22)');
  // distant tree line
  const tr = seeded(99), step = 26, ty = h * 0.86;
  const trees = [];
  for (let x = -step; x < w + step; x += step) trees.push([x + tr() * 10, ty - tr() * h * 0.05, 15 + tr() * 7, tr() < 0.5]);
  for (const [x, y, rr] of trees) dot(ctx, x, y, rr + 2, 'rgba(107,87,112,0.45)');
  for (const [x, y, rr, alt] of trees) { dot(ctx, x, y, rr, alt ? PAL.leafDark : PAL.hedge); dot(ctx, x - rr * 0.35, y - rr * 0.4, rr * 0.4, lt(PAL.hedge, 0.25)); }
  ctx.fillStyle = PAL.hedgeDark; ctx.fillRect(0, ty + 6, w, h - ty);
  for (let x = 0; x < w + 14; x += 14) dot(ctx, x, ty + 8, 9, PAL.hedgeDark);
  ctx.restore();
}
