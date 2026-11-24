// Hair is modelled ONCE in 3D around an ellipsoid skull and projected into every view, so the
// hairstyle (clumps, parting, ties, accessories) is guaranteed consistent across all five views.
// Axes: x = character's left (screen-right in the front view), y = screen down, z = toward the
// viewer in the front view. View rotation: front 0°, three-quarter 45°, right 90°, back 180°, left -90°.
import { OL, OLW, blob, f, uid, line, path, shaded, clipTo } from './lib.mjs';
const D = Math.PI / 180;
export const SKULL = { cy: -480, cz: -8, rx: 102, ry: 100, rz: 100 };
export const ANGLE = { front: 0, tq: 45, right: 90, left: -90, back: 180 };

export function sph(phi, e, h = 0) {
  const p = phi * D, q = e * D;
  return [(SKULL.rx + h) * Math.cos(q) * Math.sin(p), SKULL.cy - (SKULL.ry + h) * Math.sin(q), SKULL.cz + (SKULL.rz + h) * Math.cos(q) * Math.cos(p)];
}
export function proj(P, view) {
  const t = ANGLE[view] * D, [x, y, z] = P;
  return { x: x * Math.cos(t) + z * Math.sin(t), y, d: -x * Math.sin(t) + z * Math.cos(t) };
}
const pt = (a) => (a.s ? sph(...a.s) : a);

// Hairline as elevation (deg) per |azimuth| (piecewise linear table [[phi, e], ...]).
export const hairlineAt = (tbl, phi) => {
  let a = Math.abs(((phi + 540) % 360) - 180);
  for (let i = 1; i < tbl.length; i++) if (a <= tbl[i][0]) { const [p0, e0] = tbl[i - 1], [p1, e1] = tbl[i]; return e0 + (e1 - e0) * (a - p0) / (p1 - p0); }
  return tbl[tbl.length - 1][1];
};

// Polygon of the screen region ABOVE the visible part of the hairline.
function capPolygon(view, tbl) {
  const vis = [];
  for (let phi = -180; phi <= 180; phi += 2) {
    const p = proj(sph(phi, hairlineAt(tbl, phi), 0), view);
    if (p.d >= -1) vis.push({ ...p, phi });
  }
  // the visible arc is contiguous in phi except when it wraps through ±180 (back view): rotate list
  let k = 0; for (let i = 1; i < vis.length; i++) if (vis[i].phi - vis[i - 1].phi > 3) k = i;
  const arc = vis.slice(k).concat(vis.slice(0, k));
  const a = arc[0], b = arc[arc.length - 1], dir = Math.sign(b.x - a.x) || 1;
  const poly = arc.map((p) => [p.x, p.y]);
  const out = [...poly, [b.x + dir * 60, b.y - 90], [b.x + dir * 300, -1000], [a.x - dir * 300, -1000], [a.x - dir * 60, a.y - 90]];
  return { closed: 'M' + out.map(f).join(' L') + ' Z', line: 'M' + poly.map(f).join(' L') };
}

// Main hair mass: the view's head silhouette, enlarged, kept only above the hairline.
export function cap(view, headPts, tbl, col, { kx = 1.08, ky = 1.1, cx = 0 } = {}) {
  const big = blob(headPts.map(([x, y, t]) => [cx + (x - cx) * kx, -480 + (y + 480) * ky, t]));
  const poly = capPolygon(view, tbl);
  const k1 = uid('hp');
  let o = `<clipPath id="${k1}"><path d="${poly.closed}"/></clipPath>`;
  o += `<g clip-path="url(#${k1})">${shaded(big, col.hair, col.hairS, { dx: -10, dy: -10 })}</g>`;
  o += clipTo(big, path(poly.line, 'none', OL, OLW));
  return { svg: o, big };
}

// A hair clump: a curved leaf from root to tip bending through mid, fullest ~55% of the way to a
// soft point (so fringe clumps read as locks, not spikes); returns fill + open stroke (root unstroked).
function leaf(r, m, t, w, full = 1) {
  const dx = t.x - r.x, dy = t.y - r.y, l = Math.hypot(dx, dy) || 1, n = [-dy / l, dx / l];
  const bv = [(m.x - (r.x + t.x) / 2) * 1.33, (m.y - (r.y + t.y) / 2) * 1.33];
  const P = (k, side, wk) => [r.x + dx * k + bv[0] * (k < .6 ? k / .6 : (1 - k) / .4) + n[0] * w * wk * side, r.y + dy * k + bv[1] * (k < .6 ? k / .6 : (1 - k) / .4) + n[1] * w * wk * side];
  const a = P(0, 1, .55), b = P(0, -1, .55), tip = [t.x, t.y];
  const a1 = P(.3, 1, 1.05 * full), a2 = P(.78, 1, .95 * full), b2 = P(.78, -1, .95 * full), b1 = P(.3, -1, 1.05 * full);
  const side = `M${f(a)} C${f(a1)} ${f(a2)} ${f(tip)} C${f(b2)} ${f(b1)} ${f(b)}`;
  return { fill: side + ' Z', stroke: side, len: l, c: [m.x, m.y] };
}

// clumps: [{r, m, t, w, col?}] with points as {s:[phi,e,h]} or [x,y,z]. Returns layers split by depth.
export function clumps(view, list, col, { split = -18 } = {}) {
  const items = list.map((cl) => {
    if (cl.at) { const p = proj(pt(cl.at), view); return { cl, p, depth: p.d + (cl.bias || 0) }; }
    const r = proj(pt(cl.r), view), m = proj(pt(cl.m), view), t = proj(pt(cl.t), view);
    return { cl, r, m, t, depth: (m.d * 2 + t.d + r.d) / 4 + (cl.bias || 0) };
  }).sort((a, b) => a.depth - b.depth);
  const layers = { back: '', front: '' };
  for (const it of items) {
    if (it.cl.at) { if (it.cl.hideBehind && it.p.d < 0) continue; layers[it.depth < split ? 'back' : 'front'] += it.cl.draw(it.p); continue; }
    const L = leaf(it.r, it.m, it.t, it.cl.w, it.cl.full);
    if (L.len < 3) continue;
    const base = it.cl.col || col.hair, shade = it.cl.colS || col.hairS;
    const id = uid('q');
    let o = `<clipPath id="${id}"><path d="${L.fill}"/></clipPath><path d="${L.fill}" fill="${shade}"/>`;
    o += `<g clip-path="url(#${id})"><path d="${L.fill}" fill="${base}" transform="translate(-4 -4)"/>`;
    if (!it.cl.plain) o += path(`M${f([it.r.x, it.r.y])} Q${f(L.c)} ${f([it.t.x * .75 + it.r.x * .25, it.t.y * .75 + it.r.y * .25])}`, 'none', shade, 2.2, 'opacity=".8"');
    o += `</g>` + path(L.stroke, 'none', OL, it.cl.sw || 2.9);
    layers[it.depth < split ? 'back' : 'front'] += o;
  }
  return layers;
}

// A projected sphere (hair bobble etc.).
export function ballSvg(p, r, base, shade) {
  return (shaded(`M${p.x - r} ${p.y} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`, base, shade, { dx: -2.5, dy: -2.5, sw: 2.6 }) + `<ellipse cx="${p.x - r * .35}" cy="${p.y - r * .4}" rx="${r * .28}" ry="${r * .22}" fill="#fff" opacity=".7"/>`);
}

// Screen-space shine (top-left light) clipped into a hair path.
export function shine(d, cx, cy, r, col) {
  const arc = (a0, a1, rr) => { const p0 = [cx + Math.cos(a0 * D) * rr, cy + Math.sin(a0 * D) * rr], p1 = [cx + Math.cos(a1 * D) * rr, cy + Math.sin(a1 * D) * rr]; return `M${f(p0)} A${rr} ${rr} 0 0 1 ${f(p1)}`; };
  return clipTo(d, line(arc(204, 250, r), col, 7, 'opacity=".55"') + line(arc(258, 274, r - 2), col, 5, 'opacity=".45"'));
}
