// Shared child anatomy for both characters (identical rig => identical proportions in every view).
// Heights (y, ground = 0): hair top ~-608, skull top -580, eye line -446, nose tip -421, mouth -396,
// chin -362, shoulders -340, waist -255, crotch -200, knee -120, ankle -56, sole 0.
import { OL, OLW, blob, limb, mx, mv, path, line, shaded, ell, uid } from './lib.mjs';

// Head group transform (v2): the whole head (skull, face, ears, hair) is scaled 0.93 about the chin
// line and lifted 8 units, so the head sits on a visible neck instead of resting on the collar.
export const HEAD_K = .93, HEAD_LIFT = 8, HEAD_PIVOT = -372;
export const headY = (y) => HEAD_PIVOT + HEAD_K * (y - HEAD_PIVOT) - HEAD_LIFT;   // for guides / measurements
export const HT = (svg) => `<g transform="translate(0 ${HEAD_PIVOT - HEAD_LIFT}) scale(${HEAD_K}) translate(0 ${-HEAD_PIVOT})">${svg}</g>`;
export const SKIN = { base: '#ffe1cd', shade: '#f4c0a4', deep: '#e3a487', blush: '#ff9d8a', line: '#d98f74' };
const S = (pts, s) => mx(pts, s);

// ---------------------------------------------------------------- heads
export const HEAD = {
  front: [[0,-580],[56,-572],[92,-542],[102,-492],[101,-446],[95,-414],[80,-390],[54,-372],[26,-364],[0,-362],[-26,-364],[-54,-372],[-80,-390],[-95,-414],[-101,-446],[-102,-492],[-92,-542],[-56,-572]],
  back: [[0,-580],[56,-572],[92,-542],[102,-492],[101,-448],[94,-422],[76,-404],[44,-395],[0,-392],[-44,-395],[-76,-404],[-94,-422],[-101,-448],[-102,-492],[-92,-542],[-56,-572]],
  // three-quarter, turned toward screen-right: far contour shows brow ridge, eye-socket dip, cheekbone.
  tq: [[4,-580],[58,-569],[90,-538],[101,-496],[99,-468,.7],[94,-452,.6],[99,-433],[97,-410],[86,-388],[66,-370],[44,-362],[20,-366],[-18,-378],[-56,-396],[-84,-424],[-97,-460],[-101,-502],[-88,-545],[-52,-573]],
  // true profile facing +x: forehead, brow, nose bridge, protruding nose tip, nose base, philtrum,
  // upper lip, mouth corner, lower lip, chin crease, chin, under-chin, jaw, back of skull.
  side: [[0,-581],[52,-571],[82,-543],[93,-506],[94,-478],[90,-460,.7],[87,-450,.5],[93,-439],[102,-427,.8],[106,-421,.35],[102,-415,.5],[94,-413,.15],[93,-407,.6],[96,-402,.5],[91,-398,.15],[93,-393,.5],[88,-388,.3],[90,-378],[84,-367],[66,-361],[40,-364],[14,-376],[-14,-386],[-56,-398],[-90,-424],[-106,-462],[-108,-505],[-94,-547],[-54,-574]],
};

export function head(view, s = 1) {
  if (view === 'side') return shaded(blobS(HEAD.side, s), SKIN.base, SKIN.shade, { dx: -6, dy: -5 });
  if (view === 'tq') return shaded(blob(HEAD.tq), SKIN.base, SKIN.shade, { dx: -6, dy: -5 });
  return shaded(blob(HEAD[view]), SKIN.base, SKIN.shade, { dx: -6, dy: -5 });
}
const blobS = (pts, s) => blob(S(pts, s));

// ---------------------------------------------------------------- ears
const EAR_R = [[93,-470],[107,-477],[117,-463],[117,-441],[110,-424],[98,-420],[92,-430]];
export function ears(view, s = 1) {
  let o = '';
  const earFront = (pts, inner) => shaded(blob(pts), SKIN.base, SKIN.shade, { dx: -3, dy: -3 }) + line(inner, SKIN.line, 2.4);
  if (view === 'front') {
    o += earFront(mx(EAR_R, -1), 'M-107 -462 Q-113 -450 -106 -436');
    o += earFront(EAR_R, 'M107 -462 Q113 -450 106 -436');
  } else if (view === 'back') {
    // seen from behind: the backs of the ears, crease at the skull
    const L = [[-93,-468],[-108,-478],[-119,-462],[-118,-438],[-110,-423],[-97,-420],[-94,-432]];
    o += shaded(blob(L), SKIN.base, SKIN.shade, { dx: -3, dy: -3 }) + line('M-99 -462 Q-104 -444 -99 -428', SKIN.line, 2);
    o += shaded(blob(mx(L, -1)), SKIN.base, SKIN.shade, { dx: -3, dy: -3 }) + line('M99 -462 Q104 -444 99 -428', SKIN.line, 2);
  } else if (view === 'tq') {
    const E = [[-66,-468],[-82,-478],[-96,-466],[-98,-442],[-91,-424],[-78,-418],[-70,-428]];
    o += shaded(blob(E), SKIN.base, SKIN.shade, { dx: -3, dy: -3 });
    o += line('M-86 -464 Q-93 -450 -88 -434 Q-84 -428 -79 -432', SKIN.line, 2.4) + line('M-80 -452 q4 6 0 12', SKIN.line, 2);
  } else if (view === 'side') {
    // ear: behind the jaw, top level with the brow, lobe level with the nose base, tilted ~15° back.
    // Only the outer helix is outlined; the front edge blends into the cheek like a real attachment.
    const E = [[-6,-466],[-15,-474],[-28,-472],[-37,-460],[-39,-444],[-35,-430],[-28,-420],[-20,-414],[-12,-415],[-8,-421],[-6,-440]];
    const d = blob(mx(E, s));
    const id = uid('ear');
    o += `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${SKIN.shade}"/><g clip-path="url(#${id})"><path d="${d}" fill="${SKIN.base}" transform="translate(-3 -3)"/></g>`;
    o += path(blob(mx(E.slice(0, 10), s), false), 'none', OL, OLW * .85);
    o += path(blob(mx([[-14,-461],[-25,-461],[-31,-452],[-31,-440],[-26,-431],[-18,-427],[-13,-433],[-12,-446]], s)), SKIN.shade, null, 0, 'opacity=".75"'); // concha
    o += line(`M${-13 * s} -464 Q${-27 * s} -466 ${-32 * s} -452 Q${-34 * s} -436 ${-25 * s} -426`, SKIN.line, 2.4);          // inner helix rim
    o += line(`M${-9 * s} -446 q${-6 * s} 3 ${-1 * s} 9`, SKIN.line, 2.2);                                                     // tragus
    o += line(`M${-22 * s} -451 q${-4 * s} 6 ${0} 12`, SKIN.line, 1.8);                                                         // antihelix
  }
  return o;
}

// ---------------------------------------------------------------- faces
// e: { look, lookY, big, pupil, sparkle, lid: 'normal'|'sad', smile }  (front-view expression controls)
function eye(cx, cy, { w = 1, o = 1, lash = false, look = 0, lookY = 0, big = 1, pupil = 1, sparkle = false, lidShape = 'normal', smile = false, iris = '#7a4a2c', irisDark = '#3e2416', lid = '#3a2219' } = {}) {
  if (smile) {   // closed, upturned "smiling" eye - keeps the same eye position and width
    let s = path(`M${cx - 15 * w} ${cy + 4} Q${cx} ${cy - 16} ${cx + 15 * w} ${cy + 4}`, 'none', lid, 5);
    if (lash) s += path(`M${cx + o * 14 * w} ${cy} l${o * 7} -4`, 'none', lid, 2.8);
    return s;
  }
  const rx = 14 * w * big, ry = 18 * big, g = uid('g');
  let s = `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset=".15" stop-color="${irisDark}"/><stop offset="1" stop-color="${iris}"/></linearGradient></defs>`;
  const ix = cx + look * .55, iy = cy + lookY * .55;
  s += ell(ix, iy, rx, ry, `url(#${g})`);
  s += ell(cx + look, cy + 1.5 + lookY, 7.2 * w * pupil, 9.5 * pupil, '#26150d');
  s += ell(ix - 5.2 * w, iy - 7, 5.4 * Math.max(w, .7) * big, 5.8 * big, '#fff');
  s += ell(ix + 5 * w, iy + 8, 2.3, 2.3, '#fff', 'opacity=".85"');
  if (sparkle) s += path(`M${ix + 6} ${iy - 6} l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6 Z`, '#fff', null) + ell(ix - 6, iy + 6, 1.8, 1.8, '#fff');
  const [inY, outY, cY] = lidShape === 'sad' ? [-12, -3, -24] : [-4, -8, -26];
  s += path(`M${cx - o * 15 * w * big} ${cy + inY * big} Q${cx - o * 3 * w} ${cy + cY * big} ${cx + o * 17 * w * big} ${cy + outY * big}`, 'none', lid, 4.6);
  if (lash) s += path(`M${cx + o * 15 * w * big} ${cy + (outY - 3) * big} l${o * 7} -6 M${cx + o * 17 * w * big} ${cy + (outY + 2) * big} l${o * 7.5} -1.5`, 'none', lid, 2.8);
  return s;
}
const brow = (cx, cy, w, col, tilt = 0) => path(`M${cx - 12 * w} ${cy + 2 - tilt} Q${cx} ${cy - 6} ${cx + 12 * w} ${cy + 1 + tilt}`, 'none', col, 5);
// expressive brow: o = direction of the outer end; inner/outer = vertical offsets of the ends
const brow2 = (cx, cy, o, inner, outer, col) => path(`M${cx - o * 12} ${cy + 2 + inner} Q${cx} ${cy - 6 + (inner + outer) / 2} ${cx + o * 12} ${cy + 1 + outer}`, 'none', col, 5);

// Front-view expressions. Only eyes, brows, mouth and blush change - head shape and nose never do.
export const EXPRESSIONS = ['neutral', 'happy', 'sad', 'surprised', 'curious', 'excited', 'thinking'];
const MOUTH_DARK = '#9b4038', TONGUE = '#ee8e86';
function openMouth(w, depth, top = -400) {
  const d = `M${-w} ${top} Q0 ${top + depth} ${w} ${top} Q0 ${top + 4} ${-w} ${top} Z`;
  return path(d, MOUTH_DARK, OL, 2.8) + clipToShape(d, ell(0, top + depth * .62, w * .5, depth * .3, TONGUE));
}
function clipToShape(d, inner) { const id = uid('m'); return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`; }
function frontExpr(expr, { lash, browCol, iris }) {
  const E = {
    neutral:   { eye: {}, brows: [0, 0, 0, 0], blush: .38, mouth: line('M-12 -397 Q0 -388 12 -397', OL, 3) + line('M-4 -388 Q0 -386 4 -388', SKIN.line, 2) },
    happy:     { eye: { smile: true }, brows: [-5, -3, -5, -3], blush: .55, mouth: openMouth(17, 24) },
    sad:       { eye: { lidShape: 'sad', lookY: 4 }, brows: [-9, 3, -9, 3], blush: .22, mouth: line('M-10 -389 Q0 -398 10 -389', OL, 3) },
    surprised: { eye: { big: 1.12, pupil: .72 }, brows: [-11, -9, -11, -9], blush: .3, mouth: ell(0, -392, 6.5, 8.5, MOUTH_DARK, `stroke="${OL}" stroke-width="2.8"`) },
    curious:   { eye: { look: 8, lookY: -2, pupil: 1.05 }, brows: [1, 2, -12, -15], blush: .4, mouth: ell(3, -393, 4.5, 5.5, MOUTH_DARK, `stroke="${OL}" stroke-width="2.6"`) },
    excited:   { eye: { big: 1.08, sparkle: true }, brows: [-12, -8, -12, -8], blush: .65, mouth: openMouth(22, 31, -403) },
    thinking:  { eye: { look: -8, lookY: -9 }, brows: [2, -2, -7, -3], blush: .3, mouth: line('M-1 -395 Q6 -398 12 -393', OL, 3) + line('M10 -392 l3 -3', SKIN.line, 2) },
  }[expr];
  let o = ell(-58, -411, 16, 9, SKIN.blush, `opacity="${E.blush}"`) + ell(58, -411, 16, 9, SKIN.blush, `opacity="${E.blush}"`);
  o += eye(-40, -446, { o: -1, lash, iris, ...E.eye }) + eye(40, -446, { o: 1, lash, iris, ...E.eye });
  const [li, lo, ri, ro] = E.brows;
  o += brow2(-40, -481, -1, li, lo, browCol) + brow2(40, -481, 1, ri, ro, browCol);
  o += path('M2 -444 Q10 -431 10 -419 Q6 -412 -1 -413 Q6 -420 2 -444 Z', SKIN.shade, null);
  o += line('M-8 -415 Q-6 -409 -1 -410 Q4 -408 7 -411 Q11 -414 9 -419', SKIN.line, 2.8);
  o += ell(-2, -424, 4, 3, '#fff', 'opacity=".6"');
  return o + E.mouth;
}

export function face(view, s = 1, { lash = false, browCol = '#5c3420', iris = '#7a4a2c', expr = 'neutral' } = {}) {
  let o = '';
  if (view === 'front') {
    o += frontExpr(expr, { lash, browCol, iris });
  } else if (view === 'tq') {
    o += ell(-20, -412, 17, 9, SKIN.blush, 'opacity=".38"') + ell(84, -414, 9, 7, SKIN.blush, 'opacity=".32"');
    o += eye(4, -446, { o: -1, lash, look: 2, iris }) + eye(73, -445, { w: .72, o: 1, lash, look: 2, iris });
    o += brow(4, -481, 1, browCol) + brow(73, -480, .72, browCol);
    // nose: bridge + tip turned toward the far cheek, outlined on its shadow side, nostril beneath
    o += path('M56 -452 Q68 -436 74 -423 Q71 -414 60 -414 Q64 -432 56 -452 Z', SKIN.shade, null);
    o += line('M59 -450 Q69 -435 75 -424 Q75 -416 68 -414', '#b27560', 2.8);
    o += line('M53 -416 Q57 -412 62 -414', '#b27560', 2.4);
    o += ell(64, -426, 3.4, 2.4, '#fff', 'opacity=".6"');
    o += line('M38 -398 Q48 -389 62 -396', OL, 3);
    o += line('M46 -388 q4 1.5 7 -.5', SKIN.line, 2);
  } else if (view === 'side') {
    // only the near eye; set back from the facial plane, outer corner toward the back of the head
    o += ell(54 * s, -413, 15, 9, SKIN.blush, 'opacity=".38"');
    o += eye(66 * s, -446, { w: .62, o: -s, lash, look: 2.5 * s, iris });
    o += brow(64 * s, -481, .7, browCol);
    o += line(`M${97 * s} -419 Q${92 * s} -418 ${92 * s} -422`, SKIN.line, 2.4);   // nostril wing
    o += line(`M${91 * s} -398 Q${85 * s} -397 ${81 * s} -401`, OL, 2.8);          // mouth line
  }
  return o;
}

// ---------------------------------------------------------------- neck
export function neck(view, s = 1) {
  let o;
  if (view === 'side') {
    // front edge from under the jaw, back edge rising to the nape under the skull, slight forward tilt
    const P = [[22,-396],[26,-372],[30,-344,.6],[-6,-338],[-40,-344,.6],[-40,-372],[-38,-404]];
    o = shaded(blob(mx(P, s)), SKIN.base, SKIN.shade, { dx: -5, dy: -6 });
    o += path(`M${22 * s} -386 Q${2 * s} -380 ${-30 * s} -392 L${-30 * s} -384 Q${2 * s} -372 ${24 * s} -378 Z`, SKIN.shade, null);
  } else if (view === 'tq') {
    o = shaded(limb([[0, -398, 23.5], [0, -344, 25]]), SKIN.base, SKIN.shade, { dx: -5, dy: -6 });
    o += path('M-22 -384 Q4 -358 24 -380 L24 -372 Q4 -350 -22 -376 Z', SKIN.shade, null);
  } else {
    o = shaded(limb([[0, -398, 23.5], [0, -344, 25]]), SKIN.base, SKIN.shade, { dx: -5, dy: -6 });
    if (view === 'front') o += path('M-23 -384 Q0 -356 23 -384 L23 -374 Q0 -348 -23 -374 Z', SKIN.shade, null);
  }
  return o;
}

// ---------------------------------------------------------------- hands (wrist at origin, fingers down)
const HAND = [[-10,0],[-12.5,10],[-12.5,22],[-8.5,31],[0,34.5],[7.5,31],[10.5,22],[10.5,17,.6],[15.5,12],[15.5,6],[11,1.5],[5,0]];
export function hand(x, y, { thumb = 1, view = 'front', rot = 0 } = {}) {
  // thumb = +1: thumb toward +x (screen)
  const pts = mv(mx(HAND.map(([a, b, t]) => t === undefined ? [a * 1.12, b * 1.1] : [a * 1.12, b * 1.1, t]), thumb), x, y);
  let o = shaded(blob(pts), SKIN.base, SKIN.shade, { dx: -3.5, dy: -3.5, sw: 2.8 });
  if (view !== 'back') o += line(`M${x + thumb * 9} ${y + 10} Q${x + thumb * 6} ${y + 15} ${x + thumb * 7} ${y + 19}`, SKIN.line, 2);
  o += line(`M${x - thumb * 3} ${y + 21} Q${x - thumb * 2} ${y + 28} ${x} ${y + 33}`, SKIN.line, 1.8);
  return rot ? `<g transform="rotate(${rot} ${x} ${y})">${o}</g>` : o;
}
export function handSide(x, y, s) {
  // profile hand: thumb toward the facing direction
  const P = [[-8,-1],[-11,10],[-11,22],[-6,31],[2,34],[8.5,29],[10.5,20],[11,13],[14.5,7,.6],[10.5,1.5],[4,0]];
  const pts = mv(mx(P, s), x, y);
  let o = shaded(blob(pts), SKIN.base, SKIN.shade, { dx: -3.5, dy: -3.5, sw: 2.8 });
  o += line(`M${x + 6 * s} ${y + 6} Q${x + 11 * s} ${y + 12} ${x + 8 * s} ${y + 19}`, SKIN.line, 2);
  o += line(`M${x - 2 * s} ${y + 20} Q${x} ${y + 27} ${x + 2 * s} ${y + 31}`, SKIN.line, 1.8);
  return o;
}

// ---------------------------------------------------------------- arms (skin part below the sleeve)
// front/back: shoulder (±70,-336) -> elbow (±84,-268) -> wrist (±88,-204)
export const ARM_F = (k) => [[74 * k, -310, 15.5], [78 * k, -270, 13.5], [80 * k, -238, 12.5], [81 * k, -210, 11]];
export const ARM_SIDE = (s) => [[-6 * s, -310, 15.5], [-7 * s, -270, 13.5], [-2 * s, -238, 12.5], [3 * s, -210, 11]];
export const ARM_TQ_NEAR = [[-66, -310, 15.5], [-71, -270, 13.5], [-71, -238, 12.5], [-70, -210, 11]];
export const ARM_TQ_FAR = [[64, -310, 14.5], [70, -270, 12.5], [72, -238, 11.5], [73, -212, 10.2]];
export function arm(pts, { elbow = 'out', s = 1 } = {}) {
  let o = shaded(limb(pts), SKIN.base, SKIN.shade, { dx: -4, dy: -4 });
  const e = pts[1];
  if (elbow === 'front') o += line(`M${e[0] - 5} ${e[1] - 2} q5 4 10 0`, SKIN.line, 1.8);           // inner-elbow crease
  if (elbow === 'back') o += line(`M${e[0] - 4} ${e[1] - 1} q4 -3 8 0 M${e[0] - 3} ${e[1] + 4} q3 -2 6 0`, SKIN.line, 1.6);
  if (elbow === 'side') o += line(`M${e[0] - 9 * s} ${e[1] - 6} q${-4 * s} 6 ${0} 12`, SKIN.line, 1.8);
  return o;
}

// ---------------------------------------------------------------- legs
// front/back view: hip -> knee (-120) -> calf -> ankle (-56)
export const LEG_F = (cx) => [[cx - 1, -190, 21], [cx, -160, 19], [cx, -122, 16.5], [cx + .5, -94, 18.5], [cx + 1, -60, 13]];
export const LEG_SIDE = (s, dx = 0) => [[(2 + dx) * s, -190, 21], [(4 + dx) * s, -160, 19], [(6 + dx) * s, -122, 16.5], [(-1 + dx) * s, -94, 18.5], [(-1 + dx) * s, -60, 13]];
export function leg(pts, { knee = 'front', s = 1, dark = false } = {}) {
  let o = shaded(limb(pts), dark ? SKIN.shade : SKIN.base, dark ? SKIN.deep : SKIN.shade, { dx: -5, dy: -4 });
  const k = pts[2];
  if (knee === 'front') o += line(`M${k[0] - 7} ${k[1] + 2} Q${k[0]} ${k[1] + 8} ${k[0] + 7} ${k[1] + 2}`, SKIN.line, 2) + line(`M${k[0] - 5} ${k[1] - 8} Q${k[0]} ${k[1] - 11} ${k[0] + 5} ${k[1] - 8}`, SKIN.line, 1.6);
  if (knee === 'back') o += line(`M${k[0] - 8} ${k[1]} Q${k[0]} ${k[1] - 4} ${k[0] + 8} ${k[1]}`, SKIN.line, 2);
  if (knee === 'side' && !dark) o += line(`M${(k[0]) + 12 * s} ${k[1] - 10} Q${k[0] + 17 * s} ${k[1]} ${k[0] + 12 * s} ${k[1] + 9}`, SKIN.line, 2);
  return o;
}
