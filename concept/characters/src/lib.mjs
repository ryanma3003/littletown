// Shared vector helpers for the Little Town Adventures character concept art.
// Coordinates: origin = ground contact point (feet, centre). y grows downward, art sits at y < 0.
export const OL = '#5a3a30';          // universal warm outline colour
export const OLW = 3.4;               // outline weight (concept scale: ~600 units tall)
export const f = (p) => `${+p[0].toFixed(2)} ${+p[1].toFixed(2)}`;
let UID = 0, PFX = 'x';
export const uid = (p = 'u') => `${PFX}${p}${++UID}`;
export const resetIds = (prefix = 'x') => { UID = 0; PFX = prefix.replace(/[^a-z0-9]/gi, ''); };

// Smooth closed (or open) Catmull-Rom path through points [x, y, tension?]; tension 0 = sharp corner.
export function blob(pts, closed = true) {
  const n = pts.length;
  const at = (i) => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  let d = `M${f(pts[0])}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const t1 = p1[2] ?? 1, t2 = p2[2] ?? 1;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6 * t1, p1[1] + (p2[1] - p0[1]) / 6 * t1];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6 * t2, p2[1] - (p3[1] - p1[1]) / 6 * t2];
    d += ` C${f(c1)} ${f(c2)} ${f(p2)}`;
  }
  return closed ? d + ' Z' : d;
}

// Tapered limb outline from centre-line points [x, y, radius].
export function limb(pts) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const r = pts[i][2];
    L.push([pts[i][0] - ty * r, pts[i][1] + tx * r]);
    R.push([pts[i][0] + ty * r, pts[i][1] - tx * r]);
  }
  const open = (P) => blob(P, false).replace(/^M[^C]*/, '');
  const rE = pts[n - 1][2], rS = pts[0][2];
  return `M${f(L[0])}${open(L)} A${rE} ${rE} 0 0 0 ${f(R[n - 1])}${open(R.slice().reverse())} A${rS} ${rS} 0 0 0 ${f(L[0])} Z`;
}

// Mirror / move point lists.
export const mx = (pts, s = -1) => pts.map(([x, y, t]) => t === undefined ? [x * s, y] : [x * s, y, t]);
export const mv = (pts, dx, dy = 0) => pts.map(([x, y, t]) => t === undefined ? [x + dx, y + dy] : [x + dx, y + dy, t]);
export const sc = (pts, k, kx = k) => pts.map(([x, y, t]) => t === undefined ? [x * kx, y * k] : [x * kx, y * k, t]);

export const path = (d, fill = 'none', stroke = OL, sw = OLW, extra = '') =>
  `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"` : ''} ${extra}/>`;
export const line = (d, color = OL, w = 2.2, extra = '') => path(d, 'none', color, w, extra);

// Soft cel shading lit from the TOP-LEFT of the screen in every view: the shape is filled with the
// shade colour, then a copy shifted up-left (clipped to the shape) is filled with the base colour,
// leaving a soft crescent of shade on the lower-right. Because it is computed in screen space,
// mirrored geometry still gets correct, non-mirrored lighting.
export function shaded(d, base, shade, { dx = -7, dy = -6, sw = OLW, stroke = OL, hi = null } = {}) {
  const id = uid('c');
  let s = `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
  s += `<path d="${d}" fill="${shade}"/>`;
  s += `<g clip-path="url(#${id})"><path d="${d}" fill="${base}" transform="translate(${dx} ${dy})"/>`;
  if (hi) s += `<path d="${d}" fill="${hi}" transform="translate(${dx * 2.6} ${dy * 2.6})" opacity=".0"/>`;
  s += `</g>`;
  if (stroke) s += path(d, 'none', stroke, sw);
  return s;
}
// Clip arbitrary inner content to a shape (for patterns, highlights inside a fill).
export function clipTo(d, inner) {
  const id = uid('k');
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`;
}
export const ell = (cx, cy, rx, ry, fill, extra = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
