// Boy: "Theo" — curious, playful. Soft messy warm-brown hair with a cowlick, sky-blue hooded jacket
// with rolled sleeves (so elbows read), cream tee, navy turn-up shorts, white socks, blue sneakers.
// One-sided detail: yellow star badge on HIS LEFT chest (visible in front, 3/4, left profile only).
import { OL, OLW, blob, limb, mx, mv, path, line, shaded, clipTo, ell } from './lib.mjs';
import * as B from './body.mjs';
import * as H from './hair3d.mjs';

const C = {
  hair: '#7b4a2d', hairS: '#5a321d', hairH: '#b07a50',
  jacket: '#8fbde9', jacketS: '#6e9dd3', jacketD: '#5a85bd',
  cream: '#fbf1de', creamS: '#e6d3b6', tee: '#fff7e8', teeS: '#ecdcc2',
  shorts: '#5a74a2', shortsS: '#46608c',
  sock: '#fbfaf6', sockS: '#dcd7cc',
  shoe: '#5f8dcd', shoeS: '#4a74b1', sole: '#f6f2ea', soleS: '#d8d0c2',
  star: '#ffd45e', starS: '#efb53a',
};
const SP = { dx: -7, dy: -6 };
const star = (cx, cy, r, kx = 1) => {
  const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .5 : r; p.push([cx + Math.cos(a) * rr * kx, cy + Math.sin(a) * rr, .35]); }
  return shaded(blob(p), C.star, C.starS, { dx: -1.5, dy: -1.5, sw: 2.2 });
};
const strands = (ds, col = C.hairS, w = 2.4) => ds.map((d) => line(d, col, w)).join('');
const shine = (ds) => ds.map((d) => line(d, C.hairH, 5.5, 'opacity=".9"')).join('');

// ---------------------------------------------------------------- shoes
function shoeFront(cx) {
  const up = [[cx-25,-8],[cx-26,-26],[cx-19,-41],[cx-7,-48],[cx+8,-48],[cx+20,-41],[cx+26,-26],[cx+25,-8],[cx,-4]];
  let o = shaded(blob(up), C.shoe, C.shoeS, { dx: -4, dy: -4 });
  o += shaded(blob([[cx-19,-10],[cx-18,-24],[cx,-29],[cx+18,-24],[cx+19,-10],[cx,-7]]), C.sole, C.soleS, { dx: -2, dy: -2, sw: 2.4 });
  o += shaded(blob([[cx-28,-12,.3],[cx+28,-12,.3],[cx+29,-4],[cx+22,1,.5],[cx-22,1,.5],[cx-29,-4]]), C.sole, C.soleS, { dx: -2, dy: -3, sw: 2.8 });
  o += line(`M${cx-9} -36 L${cx+9} -36 M${cx-8} -42 L${cx+8} -42`, '#fff', 3) + line(`M${cx} -48 L${cx} -32`, C.shoeS, 1.6);
  return o;
}
function shoeBack(cx) {
  const up = [[cx-25,-8],[cx-26,-28],[cx-18,-44],[cx,-48],[cx+18,-44],[cx+26,-28],[cx+25,-8],[cx,-4]];
  let o = shaded(blob(up), C.shoe, C.shoeS, { dx: -4, dy: -4 });
  o += shaded(blob([[cx-10,-14],[cx-10,-40],[cx,-43],[cx+10,-40],[cx+10,-14]]), C.sole, C.soleS, { dx: -2, dy: -2, sw: 2.2 }); // heel tab
  o += shaded(blob([[cx-28,-12,.3],[cx+28,-12,.3],[cx+29,-4],[cx+22,1,.5],[cx-22,1,.5],[cx-29,-4]]), C.sole, C.soleS, { dx: -2, dy: -3, sw: 2.8 });
  return o;
}
function shoeSide(x0, s, dark = false) {
  const P = [[-28,-6],[-31,-24],[-25,-42],[-8,-50],[10,-48],[26,-40],[44,-28],[56,-16],[56,-6],[40,-3]];
  const m = (pts) => mv(mx(pts, s), x0);
  let o = shaded(blob(m(P)), dark ? C.shoeS : C.shoe, dark ? C.jacketD : C.shoeS, { dx: -4, dy: -4 });
  o += shaded(blob(m([[24,-12],[30,-26],[44,-26],[56,-16],[57,-10]])), C.sole, C.soleS, { dx: -2, dy: -2, sw: 2.2 }); // toe cap
  o += shaded(blob(m([[-32,-12,.4],[57,-12,.4],[60,-5],[54,1,.5],[-26,1,.5],[-33,-4]])), dark ? C.soleS : C.sole, C.soleS, { dx: -2, dy: -3, sw: 2.8 });
  if (!dark) o += line(blob(m([[6,-46],[12,-36],[20,-30]]), false), '#fff', 3) + line(blob(m([[-14,-30],[-4,-28],[8,-22]]), false), C.shoeS, 1.8);
  return o;
}
function shoeTQ(cx, dark = false) {
  const P = [[-24,-6],[-27,-24],[-21,-42],[-6,-50],[10,-48],[24,-40],[36,-28],[40,-14],[38,-4],[10,-2]].map(([x, y]) => [cx + x, y]);
  let o = shaded(blob(P), dark ? C.shoeS : C.shoe, dark ? C.jacketD : C.shoeS, { dx: -4, dy: -4 });
  o += shaded(blob([[cx+10,-12],[cx+16,-26],[cx+30,-28],[cx+39,-16],[cx+38,-10]]), C.sole, C.soleS, { dx: -2, dy: -2, sw: 2.2 });
  o += shaded(blob([[cx-28,-12,.4],[cx+40,-12,.4],[cx+42,-5],[cx+36,1,.5],[cx-22,1,.5],[cx-29,-4]]), C.sole, C.soleS, { dx: -2, dy: -3, sw: 2.8 });
  o += line(`M${cx-2} -40 L${cx+14} -36 M${cx-1} -34 L${cx+16} -30`, '#fff', 3);
  return o;
}
const sock = (pts) => shaded(limb(pts), C.sock, C.sockS, { dx: -4, dy: -3, sw: 2.8 });
const sockRib = (cx, y, w = 11) => line(`M${cx - w} ${y} Q${cx} ${y + 3} ${cx + w} ${y}`, C.sockS, 2);

// ---------------------------------------------------------------- arms (skin + pushed-up jacket sleeve)
// full-length sleeve bending at the elbow (fold creases mark the joint) with a ribbed cream cuff
function sleeve(P, crease = 'front') {
  let o = shaded(limb(P), C.jacket, C.jacketS, SP);
  const n = P.length, e = P[n - 1], q = P[n - 2];
  const dx = e[0] - q[0], dy = e[1] - q[1], l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
  o += shaded(limb([[e[0] - ux * 4, e[1] - uy * 4, e[2] + .5], [e[0] + ux * 9, e[1] + uy * 9, e[2] - .5]]), C.cream, C.creamS, { dx: -2.5, dy: -2.5, sw: 2.8 });
  const el = P[2];
  if (crease === 'front') o += line(`M${el[0] - 7} ${el[1] - 2} q6 5 13 1 M${el[0] - 4} ${el[1] + 7} q4 3 8 0`, C.jacketD, 2.2);
  else if (crease === 'back') o += line(`M${el[0] - 8} ${el[1] + 2} q8 -6 16 0`, C.jacketD, 2.2);
  else o += line(`M${el[0] + crease * 10} ${el[1] - 6} q${crease * 5} 6 ${crease * 1} 12 M${el[0] - crease * 9} ${el[1] - 2} q${-crease * 4} 4 ${-crease * 2} 9`, C.jacketD, 2.2);
  return o;
}
const SLEEVE_F = (k) => [[62 * k, -338, 18], [71 * k, -306, 16], [76 * k, -272, 14.5], [79 * k, -240, 13.5], [80 * k, -226, 13]];
const SLEEVE_SIDE = (s) => [[-5 * s, -338, 18], [-6 * s, -306, 16], [-7 * s, -272, 14.5], [-3 * s, -240, 13.5], [1 * s, -226, 13]];
const SLEEVE_TQN = [[-58, -338, 18], [-66, -306, 16], [-70, -272, 14.5], [-70, -240, 13.5], [-70, -226, 13]];
const SLEEVE_TQF = [[56, -338, 16.5], [63, -306, 15], [69, -272, 13.5], [72, -240, 12.5], [73, -228, 12]];

// ---------------------------------------------------------------- hair (3D, see hair3d.mjs)
const HL = [[0, 22], [40, 17], [72, 0], [82, -3], [92, 6], [106, 0], [128, -22], [150, -42], [180, -52]];
const c = (r, m, t, w, x = {}) => ({ r: { s: r }, m: { s: m }, t: { s: t }, w, plain: true, ...x });
const CLUMPS = [
  // crown: a loose ring of roots (no single pole) falling outward
  ...[-150, -100, -50, 0, 50, 100, 150, 180].map((p) => c([p, 80, 0], [p, 62, 7], [p, 42, 8], 26)),
  // back and nape, falling from the whorl at the back of the crown
  c([170, 66, 2], [-150, 20, 14], [-146, -26, 8], 22), c([170, 66, 2], [150, 18, 14], [148, -28, 8], 22),
  c([170, 66, 2], [180, 14, 14], [184, -46, 8], 22, { plain: false }), c([170, 66, 2], [-122, 22, 14], [-118, -12, 8], 19), c([170, 66, 2], [124, 22, 14], [120, -12, 8], 19),
  c([-160, 20, 6], [-165, -20, 12], [-172, -50, 10], 17), c([162, 20, 6], [166, -20, 12], [168, -48, 10], 17),
  // temples / sideburns, in front of and above the ears
  c([-86, 48, 2], [-94, 24, 12], [-100, 4, 8], 15), c([88, 48, 2], [96, 24, 12], [101, 5, 8], 15),
  c([-62, 54, 2], [-72, 28, 12], [-80, -4, 5], 15), c([64, 54, 2], [74, 28, 12], [81, -3, 5], 15),
  // fringe over the forehead, swept toward his right, varied lengths (lock ends below the hairline)
  c([-30, 62, 2], [-44, 34, 13], [-54, 6, 6], 16, { full: 1.25 }), c([48, 60, 2], [54, 32, 13], [60, 7, 6], 15, { full: 1.25 }),
  c([30, 64, 2], [30, 36, 13], [27, 9, 7], 16, { full: 1.3 }), c([-8, 66, 2], [-18, 36, 13], [-30, 4, 7], 18, { full: 1.3 }), c([14, 66, 2], [8, 36, 13], [2, 8, 7], 17, { full: 1.3, plain: false }),
  // messy accents: cowlick + flicks
  c([150, 80, 2], [158, 88, 14], [176, 82, 24], 9), c([-108, 30, 8], [-112, 22, 14], [-116, 16, 22], 8), c([128, 20, 8], [133, 12, 16], [139, 4, 28], 9),
  c([-140, 2, 8], [-144, -8, 16], [-148, -18, 28], 8),
];
const HCOL = { hair: C.hair, hairS: C.hairS };
export function hairLayers(view, headPts, s = 1) {
  const cx = view === 'tq' ? -5 : 0;
  const cp = H.cap(view, headPts, HL, HCOL, { cx, kx: 1.12, ky: 1.1 });
  const L = H.clumps(view, CLUMPS, HCOL);
  return { back: L.back, front: cp.svg + L.front + H.shine(cp.big, cx, -478, 94, C.hairH) };
}

// ---------------------------------------------------------------- clothes
const SHORTS = {
  front: [[-66,-256],[66,-256],[69,-228],[67,-196],[62,-160,.4],[6,-162,.4],[0,-198,.2],[-6,-162,.4],[-62,-160,.4],[-67,-196],[-69,-228]],
  tq: [[-66,-256],[64,-256],[67,-228],[65,-196],[61,-162,.4],[12,-164,.4],[6,-198,.2],[0,-164,.4],[-58,-160,.4],[-65,-196],[-69,-228]],
  side: [[-52,-258],[42,-258],[46,-228],[44,-196],[38,-162,.4],[-30,-160,.4],[-46,-184],[-54,-226]],
};
function shorts(view, s = 1) {
  let o = '';
  if (view === 'side') {
    o += shaded(blob(mx(SHORTS.side, s)), C.shorts, C.shortsS, SP);
    o += shaded(blob(mx([[-32,-178],[40,-180],[40,-162,.4],[-30,-159,.4]], s)), C.shorts, C.shortsS, { dx: -3, dy: -3 });
    o += line(blob(mx([[-20,-246],[-26,-224],[-38,-214]], s), false), C.shortsS, 2);
    return o;
  }
  const P = view === 'tq' ? SHORTS.tq : SHORTS.front;
  o += shaded(blob(P), C.shorts, C.shortsS, SP);
  const cuffs = view === 'tq' ? [[-58, 0], [10, 61]] : [[-62, -6], [6, 62]];
  for (const [a, b] of cuffs) o += shaded(blob([[a, -178], [b, -178], [b, -162, .4], [a, -160, .4]]), C.shorts, C.shortsS, { dx: -3, dy: -3 });
  if (view === 'back') o += line('M-48 -246 Q-28 -240 -14 -246 L-16 -222 Q-32 -218 -46 -224 Z', C.shortsS, 2) + line('M48 -246 Q28 -240 14 -246 L16 -222 Q32 -218 46 -224 Z', C.shortsS, 2) + line('M0 -256 L0 -212', C.shortsS, 2);
  else o += line(view === 'tq' ? 'M8 -232 L8 -212' : 'M0 -236 L0 -212', C.shortsS, 2);
  return o;
}

const TORSO = {
  front: [[-24,-366],[-48,-359],[-64,-348],[-71,-326],[-71,-290],[-73,-252],[-75,-226,.3],[0,-223],[75,-226,.3],[73,-252],[71,-290],[71,-326],[64,-348],[48,-359],[24,-366],[0,-354]],
  tq: [[-20,-367],[-46,-359],[-62,-348],[-68,-324],[-68,-288],[-70,-252],[-71,-226,.3],[0,-223],[68,-226,.3],[67,-252],[65,-290],[64,-324],[58,-344],[42,-360],[22,-367],[2,-356]],
  side: [[-14,-368],[-38,-360],[-52,-342],[-57,-302],[-57,-262],[-59,-226,.3],[0,-224],[50,-226,.3],[49,-262],[47,-302],[43,-334],[30,-356],[16,-366]],
};
function torso(view, s = 1) {
  let o = '';
  if (view === 'front' || view === 'back') {
    o += shaded(blob(TORSO.front), C.jacket, C.jacketS, SP);
    if (view === 'front') {
      o += shaded(blob([[-22,-362],[0,-350],[22,-362],[20,-300],[18,-238,0],[-18,-238,0],[-20,-300]]), C.tee, C.teeS, { dx: -3, dy: -4, sw: 2.6 });
      o += line('M-19 -360 Q0 -344 19 -360', C.teeS, 2.4);
      o += line('M-21 -360 L-18 -238 M21 -360 L18 -238', OL, 2.6);
      o += shaded(blob([[-74,-246],[-19,-246],[-18,-226,.3],[-73,-224,.3]]), C.jacket, C.jacketD, { dx: -3, dy: -3 }); // ribbed hem
      o += shaded(blob([[19,-246],[74,-246],[73,-224,.3],[18,-226,.3]]), C.jacket, C.jacketD, { dx: -3, dy: -3 });
      o += line('M-58 -276 L-40 -270 M58 -276 L40 -270', C.jacketD, 2.6);            // pocket slits
      o += star(44, -310, 11);                                                    // badge on his left chest
    } else {
      o += shaded(blob([[-74,-246],[74,-246],[73,-224,.3],[-73,-224,.3]]), C.jacket, C.jacketD, { dx: -3, dy: -3 });
      o += line('M0 -300 L0 -248', C.jacketS, 2) + line('M-40 -340 Q-50 -300 -46 -256 M40 -340 Q50 -300 46 -256', C.jacketS, 1.8);
    }
  } else if (view === 'tq') {
    o += shaded(blob(TORSO.tq), C.jacket, C.jacketS, SP);
    o += shaded(blob([[-2,-362],[18,-350],[38,-364],[36,-300],[34,-238,0],[4,-238,0],[2,-300]]), C.tee, C.teeS, { dx: -3, dy: -4, sw: 2.6 });
    o += line('M0 -360 Q18 -346 37 -362', C.teeS, 2.4) + line('M0 -360 L4 -238 M38 -362 L34 -238', OL, 2.6);
    o += shaded(blob([[-71,-246],[4,-246],[4,-226,.3],[-70,-224,.3]]), C.jacket, C.jacketD, { dx: -3, dy: -3 });
    o += shaded(blob([[34,-246],[67,-246],[66,-224,.3],[34,-226,.3]]), C.jacket, C.jacketD, { dx: -3, dy: -3 });
    o += line('M-54 -276 L-34 -270 M46 -276 L60 -272', C.jacketD, 2.6);
    o += star(52, -310, 10, .74);
  } else if (view === 'side') {
    o += shaded(blob(mx(TORSO.side, s)), C.jacket, C.jacketS, SP);
    o += shaded(blob(mx([[30,-356],[44,-334],[48,-300],[48,-240,0],[41,-240,0],[38,-300],[32,-340]], s)), C.tee, C.teeS, { dx: -2, dy: -3, sw: 2.4 });
    o += shaded(blob(mx([[-58,-246],[42,-246],[42,-226,.3],[-59,-224,.3]], s)), C.jacket, C.jacketD, { dx: -3, dy: -3 });
    o += line(`M${20 * s} -276 L${38 * s} -270`, C.jacketD, 2.6);
    if (s < 0) o += star(28 * s, -312, 10, .55);   // his left side faces us only when he faces left
  }
  return o;
}
function hood(view, s = 1) {
  if (view === 'front') return shaded(blob([[-56,-348],[-52,-372],[-28,-386],[0,-389],[28,-386],[52,-372],[56,-348],[0,-340]]), C.cream, C.creamS, { dx: -4, dy: -4 });
  if (view === 'tq') return shaded(blob([[-54,-348],[-50,-372],[-26,-386],[4,-390],[32,-384],[50,-368],[52,-346],[0,-340]]), C.cream, C.creamS, { dx: -4, dy: -4 });
  if (view === 'side') {
    let o = shaded(blob(mx([[-8,-374],[-32,-380],[-54,-370],[-63,-348],[-58,-330],[-42,-332],[-24,-346],[-12,-356]], s)), C.jacket, C.jacketS, SP);
    o += shaded(blob(mx([[-8,-376],[-32,-380],[-54,-368],[-40,-360],[-22,-356],[-10,-362]], s)), C.cream, C.creamS, { dx: -3, dy: -3, sw: 2.6 });
    o += shaded(blob(mx([[-14,-378],[24,-370],[30,-356],[-4,-356],[-20,-362]], s)), C.cream, C.creamS, { dx: -3, dy: -3, sw: 2.6 }); // collar band
    return o;
  }
  if (view === 'back') {
    let o = shaded(blob([[-56,-362],[-30,-378],[0,-382],[30,-378],[56,-362],[60,-334],[44,-302],[0,-288],[-44,-302],[-60,-334]]), C.jacket, C.jacketS, SP);
    o += shaded(blob([[-52,-362],[-28,-376],[0,-380],[28,-376],[52,-362],[38,-352],[0,-358],[-38,-352]]), C.cream, C.creamS, { dx: -3, dy: -3, sw: 2.6 });
    o += line('M0 -356 L0 -292', C.jacketS, 2);
    return o;
  }
  return '';
}

// sticking plaster on HIS RIGHT knee (front, 3/4 and right profile only) - a second one-sided cue
const plaster = (x, y, rot) => `<g transform="rotate(${rot} ${x} ${y})">` + shaded(blob([[x - 10, y - 5, .5], [x + 10, y - 5, .5], [x + 11, y + 5, .5], [x - 11, y + 5, .5]]), '#f6d6a6', '#e4bb84', { dx: -1.5, dy: -1.5, sw: 2 })
  + `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" rx="2" fill="#fbe8c8"/>` + [[-7, -2], [-7, 2], [7, -2], [7, 2]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r=".9" fill="#d9a56a"/>`).join('') + '</g>';

// ---------------------------------------------------------------- assembly
export function draw(view, pose = {}) {
  const s = view === 'left' ? -1 : 1;
  const v = view === 'left' || view === 'right' ? 'side' : view;
  // pose: { bob, head, legs: {a,b,near,far}, arms: {a,b,near,far}, expr } - transforms come from poses.mjs
  const U = (x) => pose.bob ? `<g transform="translate(0 ${pose.bob})">${x}</g>` : x;
  const HH = (x) => U(pose.head ? `<g transform="translate(0 ${pose.head})">${B.HT(x)}</g>` : B.HT(x));
  const LG = (k, x) => pose.legs?.[k] ? `<g transform="${pose.legs[k]}">${x}</g>` : x;
  const AR = (k, x) => U(pose.arms?.[k] ? `<g transform="${pose.arms[k]}">${x}</g>` : x);
  const fc = { browCol: C.hairS, expr: pose.expr };
  let o = '';
  if (v === 'front' || v === 'back') {
    const back = v === 'back';
    const hl = hairLayers(view, back ? B.HEAD.back : B.HEAD.front);
    o += HH(hl.back);
    if (!back) o += U(hood('front'));
    o += U(B.neck('front'));
    for (const cx of [-25, 25]) {
      let g = B.leg(B.LEG_F(cx), { knee: back ? 'back' : 'front' });
      if (!back && cx < 0) g += plaster(cx, -128, -14);
      g += sock([[cx + 1, -72, 14], [cx + 1, -44, 14.5]]) + sockRib(cx + 1, -68, 12);
      g += back ? shoeBack(cx + 1) : shoeFront(cx + 1);
      o += LG(cx < 0 ? 'a' : 'b', g);
    }
    o += U(shorts(v)) + U(torso(v));
    for (const k of [-1, 1]) o += AR(k < 0 ? 'a' : 'b', B.hand(81 * k, -214, { thumb: back ? k : -k, view: v }) + sleeve(SLEEVE_F(k), back ? 'back' : 'front'));
    if (back) o += U(hood('back')) + HH(B.head('back') + B.ears('back') + hl.front);
    else o += HH(B.ears('front')) + HH(B.head('front') + B.face('front', 1, fc) + hl.front);
  } else if (v === 'tq') {
    const hl = hairLayers('tq', B.HEAD.tq);
    o += HH(hl.back);
    o += AR('far', B.hand(74, -216, { thumb: -1 }) + sleeve(SLEEVE_TQF));
    o += U(hood('tq')) + U(B.neck('tq'));
    o += LG('far', B.leg(B.LEG_F(30), { knee: 'front' }) + sock([[31, -72, 14], [31, -44, 14.5]]) + sockRib(31, -68, 12) + shoeTQ(28));
    o += LG('near', B.leg(B.LEG_F(-22), { knee: 'front' }) + plaster(-20, -128, -10) + sock([[-21, -72, 14], [-21, -44, 14.5]]) + sockRib(-21, -68, 12) + shoeTQ(-24));
    o += U(shorts('tq') + torso('tq'));
    o += AR('near', B.hand(-70, -214, { thumb: 1 }) + sleeve(SLEEVE_TQN));
    o += HH(B.head('tq') + B.face('tq', 1, fc) + hl.front + B.ears('tq'));
  } else {
    const hl = hairLayers(view, mx(B.HEAD.side, s), s);
    o += HH(hl.back);
    o += LG('far', B.leg(B.LEG_SIDE(s, -7), { knee: 'side', s, dark: true }) + sock([[-8 * s, -72, 14], [-8 * s, -44, 14.5]]) + shoeSide(-8 * s, s, true));
    o += LG('near', B.leg(B.LEG_SIDE(s), { knee: 'side', s }) + (s > 0 ? plaster(15, -128, 72) : '') + sock([[-1 * s, -72, 14], [-1 * s, -44, 14.5]]) + sockRib(-1 * s, -68, 12) + shoeSide(0, s));
    o += U(shorts('side', s)) + U(B.neck('side', s)) + U(torso('side', s)) + U(hood('side', s));
    o += HH(B.head('side', s) + B.face('side', s, fc) + hl.front + B.ears('side', s));
    o += AR('near', B.handSide(3 * s, -214, s) + sleeve(SLEEVE_SIDE(s), -s));
  }
  return o;
}
export const name = 'boy';
