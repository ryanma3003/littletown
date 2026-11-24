// Girl: "Mia" — curious, playful. Chestnut hair with soft rounded bangs, face-framing locks and two
// low pigtails tied with yellow bobbles; mint flower clip on HER LEFT side. Cream puff-sleeve blouse
// with a Peter Pan collar (bare elbows read clearly), pink pinafore dress, frilled socks, Mary Janes.
import { OL, blob, limb, mx, mv, path, line, shaded, clipTo, ell } from './lib.mjs';
import * as B from './body.mjs';
import * as H from './hair3d.mjs';

const C = {
  hair: '#8c4a2a', hairS: '#66311a', hairH: '#c2825a',
  blouse: '#fff7ea', blouseS: '#eadcc5', collar: '#fffcf6',
  dress: '#f5a9bc', dressS: '#e08aa2', dressD: '#c9728b',
  sock: '#fbfaf6', sockS: '#dcd7cc',
  shoe: '#ec8ba2', shoeS: '#d06c86', sole: '#fbf1e2', soleS: '#dccdb6',
  bob: '#ffd35e', bobS: '#eeb23a', mint: '#a3e0c9', mintS: '#73c1a6',
};
const SP = { dx: -7, dy: -6 };

// ---------------------------------------------------------------- hair (3D)
const HL = [[0, 22], [40, 18], [66, 8], [80, 0], [94, 8], [110, 2], [130, -16], [150, -34], [165, -44], [180, -48]];
const c = (r, m, t, w, x = {}) => ({ r: { s: r }, m: { s: m }, t: { s: t }, w, plain: true, ...x });
function pigtail(k) {
  const [x, y, z] = H.sph(k * 125, -16, 8);
  const P = (dx, dy, dz) => [x + k * dx, y + dy, z + dz];
  return [
    { r: P(0, 0, 0), m: P(14, 40, -24), t: P(6, 92, -28), w: 13, full: 1.2 },
    { r: P(0, 0, 0), m: P(26, 44, -16), t: P(24, 100, -20), w: 19, full: 1.25, plain: false },
    { r: P(0, 0, 0), m: P(34, 36, -10), t: P(42, 86, -12), w: 15, full: 1.2 },
    { r: P(22, 78, -20), m: P(34, 102, -20), t: P(48, 94, -16), w: 9, full: 1.1, plain: true },
    { at: H.sph(k * 125, -16, 16), bias: 40, draw: (p) => H.ballSvg(p, 13, C.bob, C.bobS) },
  ];
}
const flower = (p) => {
  let o = '';
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; o += shaded(`M${p.x + Math.cos(a) * 8.5 - 6.5} ${p.y + Math.sin(a) * 8.5} a6.5 6.5 0 1 0 13 0 a6.5 6.5 0 1 0 -13 0 Z`, C.mint, C.mintS, { dx: -1.5, dy: -1.5, sw: 2.2 }); }
  return o + ell(p.x, p.y, 4.5, 4.5, C.bob, `stroke="${OL}" stroke-width="2"`);
};
const CLUMPS = [
  // smooth crown (hair is pulled back, so calmer than the boy's)
  // back: centre parting, each half swept to its pigtail tie
  ...[1, -1].flatMap((k) => [
    c([k * 172, 66, 2], [k * 150, 24, 9], [k * 125, -12, 8], 22, { plain: false }), c([k * 173, 30, 2], [k * 156, -6, 8], [k * 127, -16, 8], 18), c([k * 174, -10, 2], [k * 158, -30, 6], [k * 128, -18, 8], 14), c([k * 174, -30, 2], [k * 160, -44, 5], [k * 130, -20, 8], 11),
    c([k * 40, 70, 1], [k * 96, 40, 7], [k * 122, -8, 8], 22), c([k * 84, 58, 1], [k * 108, 22, 7], [k * 124, -12, 8], 18), c([k * 120, 62, 1], [k * 124, 30, 7], [k * 125, -10, 8], 18),
    // face-framing locks in front of the ears
    c([k * 62, 46, 3], [k * 72, 14, 10], [k * 77, -16, 8], 13, { full: 1.2 }),
  ]),
  // rounded bangs from a soft parting on her left
  c([-20, 60, 2], [-58, 30, 10], [-66, 6, 6], 14, { full: 1.2 }), c([40, 60, 2], [64, 30, 10], [70, 7, 6], 14, { full: 1.2 }),
  c([0, 64, 2], [-34, 34, 12], [-50, 11, 7], 16, { full: 1.3 }), c([24, 64, 2], [42, 34, 12], [52, 12, 7], 16, { full: 1.3 }),
  c([4, 66, 2], [-18, 36, 12], [-30, 8, 7], 17, { full: 1.35 }), c([22, 66, 2], [28, 38, 12], [30, 10, 7], 17, { full: 1.35 }),
  c([12, 67, 2], [2, 38, 12], [-8, 9, 7], 18, { full: 1.35, plain: false }),
  ...pigtail(1), ...pigtail(-1),
  { at: H.sph(50, 40, 12), hideBehind: true, draw: flower },   // clip on her left side
];
const HCOL = { hair: C.hair, hairS: C.hairS };
function parting(view) {
  const pts = []; for (let e = 74; e >= -44; e -= 4) { const p = H.proj(H.sph(180, e, 3), view); if (p.d > 5) pts.push([p.x, p.y]); }
  return pts.length > 2 ? line(blob(pts, false), C.hairS, 2.6) : '';
}
export function hairLayers(view, headPts) {
  const cx = view === 'tq' ? -5 : 0;
  const cp = H.cap(view, headPts, HL, HCOL, { cx, kx: 1.12, ky: 1.12 });
  const L = H.clumps(view, CLUMPS, HCOL);
  return { back: L.back, front: cp.svg + H.shine(cp.big, cx, -478, 94, C.hairH) + L.front + parting(view) };
}

// ---------------------------------------------------------------- legs, socks, shoes
const sock = (pts) => shaded(limb(pts), C.sock, C.sockS, { dx: -4, dy: -3, sw: 2.8 });
function frill(cx, y, w = 16) {
  let d = `M${cx - w} ${y}`; const n = 4;
  for (let i = 0; i < n; i++) d += ` q${w / n} 9 ${2 * w / n} 0`;
  return path(d + ` L${cx + w} ${y - 7} L${cx - w} ${y - 7} Z`, C.sock, OL, 2.4);
}
function shoeFront(cx) {
  let o = shaded(blob([[cx-25,-7],[cx-26,-21],[cx-19,-33],[cx-7,-38],[cx+7,-38],[cx+19,-33],[cx+26,-21],[cx+25,-7],[cx,-4]]), C.shoe, C.shoeS, { dx: -4, dy: -4 });
  o += shaded(blob([[cx-21,-38,.3],[cx+21,-38,.3],[cx+22,-31],[cx-22,-31]]), C.shoe, C.shoeS, { dx: -2, dy: -2, sw: 2.6 });   // strap
  o += ell(cx + 15, -34.5, 3.2, 3.2, C.sole, `stroke="${OL}" stroke-width="1.8"`);
  o += shaded(blob([[cx-28,-10,.3],[cx+28,-10,.3],[cx+29,-3],[cx+22,1,.5],[cx-22,1,.5],[cx-29,-3]]), C.sole, C.soleS, { dx: -2, dy: -3, sw: 2.8 });
  o += ell(cx - 7, -24, 6, 3, '#fff', 'opacity=".5"');
  return o;
}
function shoeBack(cx) {
  let o = shaded(blob([[cx-25,-7],[cx-26,-22],[cx-18,-36],[cx,-40],[cx+18,-36],[cx+26,-22],[cx+25,-7],[cx,-4]]), C.shoe, C.shoeS, { dx: -4, dy: -4 });
  o += line(`M${cx - 14} -30 Q${cx} -24 ${cx + 14} -30`, C.shoeS, 2);
  o += shaded(blob([[cx-28,-10,.3],[cx+28,-10,.3],[cx+29,-3],[cx+22,1,.5],[cx-22,1,.5],[cx-29,-3]]), C.sole, C.soleS, { dx: -2, dy: -3, sw: 2.8 });
  return o;
}
function shoeSide(x0, s, dark = false) {
  const m = (pts) => mv(mx(pts, s), x0);
  let o = shaded(blob(m([[-28,-6],[-31,-20],[-25,-34],[-10,-39],[10,-36],[30,-30],[48,-20],[54,-9],[44,-3]])), dark ? C.shoeS : C.shoe, dark ? C.dressD : C.shoeS, { dx: -4, dy: -4 });
  o += shaded(blob(m([[-3,-38],[9,-40],[13,-32],[1,-30]])), dark ? C.shoeS : C.shoe, C.shoeS, { dx: -1.5, dy: -1.5, sw: 2.4 });
  o += shaded(blob(m([[-32,-10,.4],[55,-10,.4],[58,-4],[52,1,.5],[-26,1,.5],[-33,-3]])), C.sole, C.soleS, { dx: -2, dy: -3, sw: 2.8 });
  if (!dark) o += ell(x0 + 30 * s, -22, 7, 3, '#fff', 'opacity=".45"');
  return o;
}
function shoeTQ(cx, dark = false) {
  const P = (pts) => pts.map(([x, y, t]) => [cx + x, y, t]);
  let o = shaded(blob(P([[-24,-6],[-27,-20],[-21,-34],[-6,-39],[10,-37],[24,-31],[34,-21],[38,-10],[34,-3],[10,-2]])), dark ? C.shoeS : C.shoe, dark ? C.dressD : C.shoeS, { dx: -4, dy: -4 });
  o += shaded(blob(P([[-16,-38,.3],[16,-36,.3],[17,-30],[-17,-31]])), C.shoe, C.shoeS, { dx: -2, dy: -2, sw: 2.6 });
  o += shaded(blob(P([[-28,-10,.4],[39,-10,.4],[41,-4],[35,1,.5],[-22,1,.5],[-29,-3]])), C.sole, C.soleS, { dx: -2, dy: -3, sw: 2.8 });
  return o;
}

// ---------------------------------------------------------------- clothes
const puff = (x, y, k = 1, sc = 1) => {
  const P = [[-17,-12],[-4,-21],[12,-18],[21,-4],[18,12,.5],[-14,13,.5],[-21,0]].map(([a, b, t]) => [x + a * k * sc, y + b * sc, t]);
  let o = shaded(blob(P), C.blouse, C.blouseS, { dx: -5, dy: -5 });
  o += line(`M${x - 13 * k * sc} ${y + 6 * sc} Q${x + 2 * k * sc} ${y + 11 * sc} ${x + 16 * k * sc} ${y + 5 * sc}`, C.blouseS, 2.2);
  o += line(`M${x - 2 * k * sc} ${y - 16 * sc} Q${x + 4 * k * sc} ${y - 4 * sc} ${x + 2 * k * sc} ${y + 8 * sc}`, C.blouseS, 1.8);
  return o;
};
const BLOUSE = {
  front: [[-24,-366],[-48,-359],[-62,-348],[-67,-326],[-65,-292],[-62,-262],[62,-262],[65,-292],[67,-326],[62,-348],[48,-359],[24,-366],[0,-356]],
  tq: [[-20,-367],[-46,-359],[-60,-348],[-65,-324],[-63,-290],[-60,-262],[60,-262],[62,-290],[62,-324],[56,-344],[42,-360],[22,-367],[2,-356]],
  side: [[-14,-368],[-38,-360],[-52,-342],[-55,-302],[-54,-262],[48,-262],[46,-300],[42,-332],[30,-356],[16,-366]],
};
const SKIRT = {
  front: [[-58,-268],[58,-268],[70,-222],[84,-166,.4],[66,-152],[34,-147],[0,-149],[-34,-147],[-66,-152],[-84,-166,.4],[-70,-222]],
  tq: [[-54,-268],[60,-268],[72,-222],[84,-166,.4],[68,-152],[40,-147],[10,-149],[-24,-147],[-58,-152],[-80,-166,.4],[-66,-222]],
  side: [[-52,-268],[46,-268],[58,-222],[70,-166,.4],[50,-152],[10,-148],[-34,-150],[-62,-156],[-76,-168,.4],[-62,-222]],
};
const pocket = (cx, cy, k = 1) => shaded(blob([[cx - 19 * k, cy - 14, .3], [cx + 19 * k, cy - 14, .3], [cx + 18 * k, cy + 8], [cx, cy + 15], [cx - 18 * k, cy + 8]]), C.dress, C.dressS, { dx: -2, dy: -2, sw: 2.4 })
  + line(`M${cx - 17 * k} ${cy - 8} L${cx + 17 * k} ${cy - 8}`, C.dressD, 1.6, 'stroke-dasharray="3 3"') + flower({ x: cx, y: cy + 2 });
function clothes(view, s = 1) {
  let o = '';
  if (view === 'front' || view === 'back') {
    o += shaded(blob(BLOUSE.front), C.blouse, C.blouseS, SP);
    o += shaded(blob([[-52,-334],[52,-334],[55,-298],[58,-262],[-58,-262],[-55,-298]]), C.dress, C.dressS, SP);
    o += shaded(blob(SKIRT.front), C.dress, C.dressS, SP);
    o += line('M-30 -246 Q-38 -200 -46 -152 M30 -246 Q38 -200 46 -152 M0 -250 L0 -150', C.dressD, 2, 'opacity=".7"');
    o += line('M-80 -166 Q-40 -156 0 -158 Q40 -156 80 -166', C.dressD, 2, 'stroke-dasharray="4 4"');
    if (view === 'front') {
      for (const k of [-1, 1]) { o += shaded(blob([[k * 34,-334],[k * 48,-334],[k * 50,-362],[k * 38,-364]]), C.dress, C.dressS, { dx: -2, dy: -2, sw: 2.6 }); o += ell(k * 41, -340, 4, 4, C.sole, `stroke="${OL}" stroke-width="2"`); }
      o += pocket(0, -212);
      for (const k of [-1, 1]) o += shaded(blob([[k * 2,-360],[k * 20,-368],[k * 37,-360],[k * 37,-345],[k * 22,-338],[k * 5,-345]].map(([a, b]) => [a, b])), C.collar, C.blouseS, { dx: -2, dy: -2, sw: 2.6 });
    } else {
      // straps cross on the back
      o += shaded(blob([[-44,-362],[-32,-364],[46,-266],[32,-264]]), C.dress, C.dressS, { dx: -2, dy: -2, sw: 2.6 });
      o += shaded(blob([[44,-362],[32,-364],[-46,-266],[-32,-264]]), C.dress, C.dressS, { dx: -2, dy: -2, sw: 2.6 });
      o += ell(-38, -276, 4, 4, C.sole, `stroke="${OL}" stroke-width="2"`) + ell(38, -276, 4, 4, C.sole, `stroke="${OL}" stroke-width="2"`);
      o += shaded(blob([[-34,-362],[0,-370],[34,-362],[30,-350],[0,-356],[-30,-350]]), C.collar, C.blouseS, { dx: -2, dy: -2, sw: 2.6 });
    }
  } else if (view === 'tq') {
    o += shaded(blob(BLOUSE.tq), C.blouse, C.blouseS, SP);
    o += shaded(blob([[-40,-334],[56,-334],[58,-298],[60,-262],[-52,-262],[-48,-298]]), C.dress, C.dressS, SP);
    o += shaded(blob(SKIRT.tq), C.dress, C.dressS, SP);
    o += line('M-12 -246 Q-20 -200 -26 -150 M46 -246 Q54 -200 60 -152 M18 -250 L18 -150', C.dressD, 2, 'opacity=".7"');
    o += line('M-76 -166 Q-30 -156 10 -158 Q46 -156 80 -166', C.dressD, 2, 'stroke-dasharray="4 4"');
    o += shaded(blob([[-20,-334],[-6,-334],[-6,-362],[-18,-364]]), C.dress, C.dressS, { dx: -2, dy: -2, sw: 2.6 }) + ell(-13, -340, 4, 4, C.sole, `stroke="${OL}" stroke-width="2"`);
    o += shaded(blob([[40,-334],[52,-334],[52,-360],[42,-362]]), C.dress, C.dressS, { dx: -2, dy: -2, sw: 2.6 }) + ell(46, -340, 3.4, 4, C.sole, `stroke="${OL}" stroke-width="2"`);
    o += pocket(18, -212, .85);
    o += shaded(blob([[20,-360],[2,-369],[-16,-361],[-16,-346],[-2,-339],[14,-345]]), C.collar, C.blouseS, { dx: -2, dy: -2, sw: 2.6 });
    o += shaded(blob([[22,-360],[36,-368],[48,-360],[48,-347],[38,-340],[25,-346]]), C.collar, C.blouseS, { dx: -2, dy: -2, sw: 2.6 });
  } else {
    o += shaded(blob(mx(BLOUSE.side, s)), C.blouse, C.blouseS, SP);
    o += shaded(blob(mx([[-52,-332],[42,-334],[46,-298],[48,-262],[-55,-262],[-54,-298]], s)), C.dress, C.dressS, SP);
    o += shaded(blob(mx(SKIRT.side, s)), C.dress, C.dressS, SP);
    o += line(blob(mx([[20,-250],[30,-200],[38,-152]], s), false) + ' ' + blob(mx([[-20,-250],[-34,-200],[-46,-152]], s), false), C.dressD, 2, 'opacity=".7"');
    o += line(blob(mx([[-72,-168],[-30,-157],[20,-157],[66,-166]], s), false), C.dressD, 2, 'stroke-dasharray="4 4"');
    o += shaded(blob(mx([[16,-370],[34,-362],[40,-348],[26,-342],[12,-352]], s)), C.collar, C.blouseS, { dx: -2, dy: -2, sw: 2.6 });
  }
  return o;
}

// mint bead bracelet on HER RIGHT wrist (front, 3/4, right profile and back only)
const bracelet = (x, y, rx = 12) => {
  let o = `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="4.5" fill="none" stroke="${C.mintS}" stroke-width="4.5"/>`;
  for (let i = -2; i <= 2; i++) o += `<circle cx="${x + i * rx * .42}" cy="${y + 4 - Math.abs(i) * .9}" r="3.4" fill="${i ? C.mint : C.bob}" stroke="${OL}" stroke-width="1.4"/>`;
  return o;
};

// ---------------------------------------------------------------- assembly
export function draw(view, pose = {}) {
  const s = view === 'left' ? -1 : 1;
  const v = view === 'left' || view === 'right' ? 'side' : view;
  // pose: { bob, head, legs: {a,b,near,far}, arms: {a,b,near,far}, expr } - transforms come from poses.mjs
  const U = (x) => pose.bob ? `<g transform="translate(0 ${pose.bob})">${x}</g>` : x;
  const HH = (x) => U(pose.head ? `<g transform="translate(0 ${pose.head})">${B.HT(x)}</g>` : B.HT(x));
  const LG = (k, x) => pose.legs?.[k] ? `<g transform="${pose.legs[k]}">${x}</g>` : x;
  const AR = (k, x) => U(pose.arms?.[k] ? `<g transform="${pose.arms[k]}">${x}</g>` : x);
  const fc = { browCol: C.hairS, lash: true, expr: pose.expr };
  let o = '';
  if (v === 'front' || v === 'back') {
    const back = v === 'back';
    const hl = hairLayers(view, back ? B.HEAD.back : B.HEAD.front);
    o += HH(hl.back);
    o += U(B.neck('front'));
    for (const cx of [-25, 25]) o += LG(cx < 0 ? 'a' : 'b', B.leg(B.LEG_F(cx), { knee: back ? 'back' : 'front' }) + sock([[cx + 1, -74, 14], [cx + 1, -36, 14.5]]) + frill(cx + 1, -70) + (back ? shoeBack(cx + 1) : shoeFront(cx + 1)));
    o += U(clothes(v));
    for (const k of [-1, 1]) o += AR(k < 0 ? 'a' : 'b', B.arm(B.ARM_F(k), { elbow: back ? 'back' : 'front' }) + B.hand(81 * k, -214, { thumb: back ? k : -k, view: v }) + ((back ? k : -k) > 0 ? bracelet(81 * k, -220) : '') + puff(66 * k, -330, k));
    if (back) o += HH(B.head('back') + B.ears('back') + hl.front);
    else o += HH(B.ears('front')) + HH(B.head('front') + B.face('front', 1, fc) + hl.front);
  } else if (v === 'tq') {
    const hl = hairLayers('tq', B.HEAD.tq);
    o += HH(hl.back);
    o += AR('far', B.arm(B.ARM_TQ_FAR, { elbow: 'front' }) + B.hand(74, -216, { thumb: -1 }) + puff(60, -330, 1, .9));
    o += U(B.neck('tq'));
    o += LG('far', B.leg(B.LEG_F(30), { knee: 'front' }) + sock([[31, -74, 14], [31, -36, 14.5]]) + frill(31, -70) + shoeTQ(28));
    o += LG('near', B.leg(B.LEG_F(-22), { knee: 'front' }) + sock([[-21, -74, 14], [-21, -36, 14.5]]) + frill(-21, -70) + shoeTQ(-24));
    o += U(clothes('tq'));
    o += AR('near', B.arm(B.ARM_TQ_NEAR, { elbow: 'front' }) + B.hand(-70, -214, { thumb: 1 }) + bracelet(-70, -220) + puff(-62, -330, -1));
    o += HH(B.head('tq') + B.face('tq', 1, fc) + hl.front + B.ears('tq'));
  } else {
    const hl = hairLayers(view, mx(B.HEAD.side, s));
    o += HH(hl.back);
    o += LG('far', B.leg(B.LEG_SIDE(s, -7), { knee: 'side', s, dark: true }) + sock([[-8 * s, -74, 14], [-8 * s, -36, 14.5]]) + shoeSide(-8 * s, s, true));
    o += LG('near', B.leg(B.LEG_SIDE(s), { knee: 'side', s }) + sock([[-1 * s, -74, 14], [-1 * s, -36, 14.5]]) + frill(-1 * s, -70) + shoeSide(0, s));
    o += U(B.neck('side', s)) + U(clothes('side', s));
    o += HH(B.head('side', s) + B.face('side', s, fc) + B.ears('side', s) + hl.front);
    o += AR('near', B.arm(B.ARM_SIDE(s), { elbow: 'side', s }) + B.handSide(3 * s, -214, s) + (s > 0 ? bracelet(3, -220, 10) : '') + puff(-6 * s, -330, s));
  }
  return o;
}
export const name = 'girl';
