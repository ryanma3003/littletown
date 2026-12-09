import { paintProduce } from './food.js';
import { approvedHead } from './player-head.js';
import { animalProfile, sideStride } from './animal-profile.js';
import { residentArm, residentLeg, townLeg, emmaProfile } from './resident-anatomy.js';
import { paintBenny } from './benny.js';
import { bitmap, picture } from './raster.js';
import { articulateResidentWalk } from './resident-gait.js';
import { NPC } from './atlas.js';
/**
 * characters.js — procedural chibi characters for Little Town Adventures (Canvas 2D, no assets).
 *
 * World units (1 tile = 48). Every sprite is painted with its anchor (feet / ground contact) at (0,0),
 * art extending upward into negative y. dir: 0 front (down), 1 back (up), 2 right, 3 left.
 * All four directions are painted as their own views (never by flipping another sprite): the left
 * view shows the character's left side, keeps the scene's top-left light, and places one-sided
 * accessories (bow, hat ribbon) on the side they are really worn. See CHARACTER_SPEC.
 *
 * Exports
 *   CHARACTER_SPEC                sprite specification shared by every character (frame, anchor,
 *                                 scale, directions, animations, layer order). docs/CHARACTERS.md.
 *   CHAR_BOUNDS = CHARACTER_SPEC.frame   bake box; anchor at (ax, ay) inside it.
 *   ANIMS                         [{name, frames, fps}], index = anim id (matches docs/ARCHITECTURE.md).
 *   PLAYER_OPTIONS, CLOTHING      customisation ids in display order.
 *   DEFAULT_OUTFIT                complete default player outfit object.
 *   NPC_IDS                       ['benny','mimi','oliver','luna','emma','max','pip','coco','kiki','bun'].
 *   paintPlayer(ctx, outfit, dir, anim, frame)   player from modular layers on the shared rig.
 *   paintNpc(ctx, id, dir, anim, frame)          NPC on the same rig.
 *   carryPoint(dir, frame) -> {x, y}             dish centre for carry_idle / carry_walk (player).
 *                                                For dir 1 the dish is held in front (away from the
 *                                                viewer): draw it BEFORE the character for dir 1.
 *   headTop(id) -> number                        top of head incl. ears / hat allowance (negative y);
 *                                                id 'player' or an NPC id.
 *   paintOutfitIcon(ctx, slot, id, size)         item centred in a size×size box (origin top-left).
 *   paintPortrait(ctx, id, size, outfit)         smiling head-and-shoulders in a size×size box.
 *   rigFor(dir, anim, frame, build?)             shared pose rig (body bob, lift, head, feet, arms,
 *                                                mouth / eye overrides). All layers read only the rig.
 *   Player layers, each (ctx, rig, item, look) in draw order:
 *     layerBackItems, layerBody, layerShoes, layerBottom | layerDress, layerTop, layerBackpackStraps,
 *     layerHead, layerFace, layerHairFront, layerGlasses, layerHat, layerHands, layerAccessory,
 *     layerBackpackTop (dir 1 only).   `look` = resolveLook(outfit).
 *   resolveLook(outfit)                          normalised outfit with colours.
 *
 * Painters are pure: no DOM, no globals, deterministic, ctx state restored.
 */
import { PAL, seeded } from './palette.js';

export const DIRS = ['front', 'back', 'right', 'left'];
/**
 * Sprite specification every character follows (player bodies and NPCs share the rig).
 * frame: bake box in world units with the ground anchor (bottom-centre of the feet) at (ax, ay).
 * Measured over every direction × animation × frame × wardrobe item for both bodies (player)
 * and every NPC, plus 2 units of margin: nothing clips, no idle padding. Re-measure with
 * /dev/gallery-characters.html?sec=bounds after changing the art.
 */
export const CHARACTER_SPEC = {
  frame: { w: 64, h: 98, ax: 32, ay: 92 },
  npcFrame: { w: 78, h: 130, ax: 38, ay: 122 },
  tile: 48,
  /** Standing height (feet to top of hair) and head-to-height ratio, identical in all views. */
  height: 72,
  headRatio: 0.47,
  collisionRadius: 10,
  directions: DIRS,
  layers: ['shadow', 'backItems', 'body', 'shoes', 'bottom|dress', 'top', 'backpackStraps', 'head', 'face', 'hairFront', 'glasses', 'hat', 'hands', 'accessory', 'backpackTop'],
};
export const CHAR_BOUNDS = CHARACTER_SPEC.frame;
export const NPC_BOUNDS = CHARACTER_SPEC.npcFrame;
export const ANIMS = [
  { name: 'idle', frames: 2, fps: 2 }, { name: 'walk', frames: 4, fps: 8 }, { name: 'interact', frames: 2, fps: 6 },
  { name: 'happy', frames: 2, fps: 5 }, { name: 'surprised', frames: 2, fps: 4 }, { name: 'eat', frames: 2, fps: 4 },
  { name: 'wave', frames: 2, fps: 5 }, { name: 'carry_idle', frames: 2, fps: 2 }, { name: 'carry_walk', frames: 4, fps: 8 },
  { name: 'work', frames: 2, fps: 3 }, { name: 'sit', frames: 2, fps: 2 },
];
export const PROTOTYPE_ACTIONS = {
  pickup: { name: 'pickup', frames: 6, fps: 6 },
  give: { name: 'give', frames: 6, fps: 6 },
  receive: { name: 'receive', frames: 6, fps: 6 },
  play: { name: 'play', frames: 6, fps: 8 },
};
export const PLAYER_OPTIONS = {
  body: ['boy', 'girl'],
  skin: ['skin1', 'skin2', 'skin3', 'skin4', 'skin5', 'skin6'],
  hairstyle: ['short', 'bob', 'pigtails', 'curly', 'ponytail', 'bun'],
  haircolor: ['brown', 'dark', 'blonde', 'ginger', 'lavender', 'mint'],
  eyes: ['round', 'sparkle', 'sleepy'],
  expression: ['smile', 'grin', 'calm'],
};
export const CLOTHING = {
  top: ['tee_sun', 'tee_stripe', 'hoodie_mint', 'shirt_star', 'tee_daisy', 'garden_smock', 'pond_vest', 'bakery_apron', 'raincoat_coral', 'pyjama_top', 'reed_vest', 'plum_apron', 'lemon_raincoat'],
  bottom: ['jeans_blue', 'shorts_red', 'skirt_pink', 'skirt_tutu', 'field_trousers', 'pyjama_bottom'],
  dress: ['dress_sun', 'dress_dots'],
  shoes: ['sneakers_white', 'boots_yellow', 'sandals', 'rain_boots', 'slippers'],
  hat: ['hat_sun', 'cap_red', 'beanie_purple', 'crown_flower', 'chef_hat', 'field_hat'],
  glasses: ['glasses_round', 'sunglasses_star'],
  backpack: ['bag_bear', 'bag_star'],
  accessory: ['scarf_teal', 'bow_pink', 'cape_hero', 'garden_bandana', 'berry_scarf'],
};
export const DEFAULT_OUTFIT = {
  body: 'boy', skin: 'skin2', hairstyle: 'short', haircolor: 'brown', eyes: 'round', expression: 'smile',
  top: 'tee_sun', bottom: 'jeans_blue', dress: 'none', shoes: 'sneakers_white',
  hat: 'none', glasses: 'none', backpack: 'none', accessory: 'none',
};
export const NPC_IDS = ['benny', 'mimi', 'oliver', 'luna', 'emma', 'max', 'pip', 'coco', 'kiki', 'bun', 'leo'];

const HAIR_COLORS = { brown: '#9b6b4a', dark: '#5a4250', blonde: '#f3d38a', ginger: '#e99a5c', lavender: '#c9a8e8', mint: '#9fdcc4' };

// ---------------------------------------------------------------- helpers
const TAU = Math.PI * 2;
let LW = 2.2;
let OUT = PAL.outline;
const SHADE = 'rgba(107,87,112,0.17)';
const HL = 'rgba(255,255,255,0.38)';
const MOUTH = '#a35a6e';
const TONGUE = '#f59ab0';

const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
function mix(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  const c = (i) => Math.round(A[i] + (B[i] - A[i]) * t);
  return '#' + ((1 << 24) + (c(0) << 16) + (c(1) << 8) + c(2)).toString(16).slice(1);
}
const dark = (c, t = 0.2) => mix(c, OUT, t);
const light = (c, t = 0.4) => mix(c, '#ffffff', t);
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const quadAt = (p0, c, p1, t) => lerp(lerp(p0, c, t), lerp(c, p1, t), t);
function quadPart(p0, c, p1, t) { const a = lerp(p0, c, t); return { c: a, e: lerp(a, lerp(c, p1, t), t) }; }

function ell(ctx, x, y, rx, ry, rot = 0) {
  rx = Math.max(0.01, rx); ry = Math.max(0.01, ry);
  ctx.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot));
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.closePath();
}
const circ = (ctx, x, y, r) => ell(ctx, x, y, r, r);
function rr(ctx, x, y, w, h, r) {
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + q, y);
  ctx.arcTo(x + w, y, x + w, y + h, q);
  ctx.arcTo(x + w, y + h, x, y + h, q);
  ctx.arcTo(x, y + h, x, y, q);
  ctx.arcTo(x, y, x + w, y, q);
  ctx.closePath();
}
function starPath(ctx, x, y, ro, ri, n = 5, rot = -Math.PI / 2) {
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 ? ri : ro, a = rot + (i * Math.PI) / n;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}
// Light comes from the top-left of the screen in every view. The left view is painted from the
// right-facing pose geometry in a mirrored frame, so lighting details compensate with LIGHT_X
// (set only while a left view is being painted).
let LIGHT_X = 1;
// Bottom-right shade / top-left highlight crescents (path fns add subpaths, never beginPath).
function crescent(ctx, path, dx, dy, col) {
  ctx.save();
  ctx.beginPath(); path(); ctx.clip();
  ctx.beginPath(); path(); ctx.translate(dx * LIGHT_X, dy); path();
  ctx.fillStyle = col; ctx.fill('evenodd');
  ctx.restore();
}
/** Arc between screen angles a0..a1 (light-dependent gleams), mirrored correctly in left views. */
function lightArc(ctx, x, y, r, a0, a1) {
  if (LIGHT_X < 0) ctx.arc(x, y, r, Math.PI - a1, Math.PI - a0);
  else ctx.arc(x, y, r, a0, a1);
}
function blob(ctx, path, fill, o = {}) {
  ctx.beginPath(); path(); ctx.fillStyle = fill; ctx.fill();
  if (o.pattern) { ctx.save(); ctx.beginPath(); path(); ctx.clip(); o.pattern(); ctx.restore(); }
  const sh = o.shade ?? 2.2; if (sh) crescent(ctx, path, -sh, -sh, o.shadeCol || SHADE);
  const hl = o.hl ?? 1.4; if (hl) crescent(ctx, path, hl, hl, o.hlCol || HL);
  const lw = o.lw ?? LW;
  if (lw) { ctx.beginPath(); path(); ctx.lineWidth = lw; ctx.strokeStyle = o.stroke || OUT; ctx.stroke(); }
}
function limb(ctx, path, w, col, lw = LW) {
  ctx.beginPath(); path();
  ctx.lineWidth = w + lw * 2; ctx.strokeStyle = OUT; ctx.stroke();
  ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke();
}
function line(ctx, path, col, w) { ctx.beginPath(); path(); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke(); }
// Union of circles [x, y, r] with one soft outline around the whole cloud.
function union(ctx, list, col, lw = LW) {
  ctx.beginPath(); for (const c of list) circ(ctx, c[0], c[1], c[2] + lw * 0.8);
  ctx.fillStyle = OUT; ctx.fill();
  ctx.beginPath(); for (const c of list) circ(ctx, c[0], c[1], c[2]);
  ctx.fillStyle = col; ctx.fill();
}
function flower(ctx, x, y, pr, petal, center = '#f7c548') {
  const list = [];
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * TAU) / 5; list.push([x + Math.cos(a) * pr, y + Math.sin(a) * pr, pr * 0.78]); }
  union(ctx, list, petal, 1.1);
  ctx.beginPath(); circ(ctx, x, y, pr * 0.62); ctx.fillStyle = center; ctx.fill();
}
function polyLen(p) { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y); return L; }
function cutRange(p, t0, t1) {
  const L = polyLen(p), a = t0 * L, b = t1 * L, out = [];
  let acc = 0;
  for (let i = 1; i < p.length; i++) {
    const seg = Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y) || 1e-6;
    const s0 = acc, s1 = acc + seg;
    if (s1 >= a && s0 <= b) {
      const u0 = Math.max(0, (a - s0) / seg), u1 = Math.min(1, (b - s0) / seg);
      if (!out.length) out.push(lerp(p[i - 1], p[i], u0));
      out.push(lerp(p[i - 1], p[i], u1));
    }
    acc = s1;
  }
  return out.length > 1 ? out : [p[0], p[0]];
}
const polyPath = (ctx, p) => () => { ctx.moveTo(p[0].x, p[0].y); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i].x, p[i].y); };

// ---------------------------------------------------------------- builds + rig
// Base body sprites. Both share the child proportions (head ≈ 0.47 of the height, feet at 0,
// top of hair ≈ -72) so every garment fits both; the girl base is a touch narrower in the
// shoulders and rounder at the hips and has eyelashes.
const CHILD = {
  s: 1, headR: 17, headY: -54, shoulderY: -37, hipY: -18, torsoW: 21, hipW: 22, legGap: 5, legW: 7.5,
  armW: 6, armLen: 14, handR: 3.6, footW: 10, footH: 6, work: 'generic', sitEat: false,
};
const mkBuild = (o) => Object.assign({}, CHILD, o);
const BODY_BUILDS = { boy: mkBuild({ torsoW: 21.5, hipW: 21 }), girl: mkBuild({ torsoW: 20, hipW: 22.5, lashes: true }) };

function carryLocal(d, b) {
  const a = b.armLen / 14;
  if (d === 2 || d === 3) return { x: 13 * a, y: b.shoulderY + 9 * a };
  if (d === 1) return { x: 0, y: b.shoulderY + 1 * a };
  return { x: 0, y: b.shoulderY + 10 * a };
}

function elbowFor(S, H, len, out) {
  const dx = H.x - S.x, dy = H.y - S.y, dist = Math.hypot(dx, dy) || 1;
  const bend = dist < len ? Math.sqrt(len * len - dist * dist) * 0.55 : 0;
  let px = -dy / dist, py = dx / dist;
  if (px * out.x + py * out.y < 0) { px = -px; py = -py; }
  return { x: (S.x + H.x) / 2 + px * bend, y: (S.y + H.y) / 2 + py * bend };
}

function waveArm(sh, restHand, length, frame, gesture) {
  const restElbow = elbowFor(sh, restHand, length, { x: 1, y: .35 });
  const angle = (from, to) => Math.atan2(to.x - from.x, to.y - from.y);
  const reach = (from, a, distance) => ({ x: from.x + Math.sin(a) * distance, y: from.y + Math.cos(a) * distance });
  // Raise the arm, wave from the forearm and wrist, then ease back to rest.
  const t = Math.min(1, frame / 3, (12 - frame) / 3);
  const raised = t * t * (3 - 2 * t);
  const swing = Math.sin((frame - 3) * TAU / 6);
  const aim = (rest, raisedAngle) => rest + (raisedAngle - rest) * raised;
  const upper = aim(angle(sh, restElbow), gesture.upper + .04 * swing);
  const lower = aim(angle(restElbow, restHand), gesture.forearm + .22 * swing);
  const segment = Math.hypot(restElbow.x - sh.x, restElbow.y - sh.y);
  const el = reach(sh, upper, segment);
  return { sh, el, hand: reach(el, lower, segment), layer: raised ? 'front' : 'back',
    handPose: raised > .7 ? 'palm' : null, palmTurn: .14 * swing * raised };
}

function rotateOffset(x, y, angle) {
  return { x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) };
}

const canHandle = [-1, -5.7];
const canSupport = [-7, 1];

/**
 * Pose rig for (dir, anim, frame). Indices [0]/[1] of legs/arms are screen-left/right (dir 0/1) or
 * far/near (side). arm.layer: 'back' (before torso), 'front' (after torso), 'over' (after face).
 */
export function rigFor(dir, anim, frame, b = CHILD, resident = false) {
  const AN = ANIMS[anim] || PROTOTYPE_ACTIONS[anim] || ANIMS[0];
  const name = AN.name, nf = AN.frames;
  const f = (((frame | 0) % nf) + nf) % nf;
  let d = dir === 1 || dir === 2 || dir === 3 ? dir : 0;
  if (name === 'wave' || (!b.sitEat && (name === 'happy' || name === 'surprised'))) d = 0;
  if (name === 'eat') d = b.sitEat && d >= 2 ? d : 0;
  if (name === 'sit' && d === 1) d = 0;
  // Side views share one pose geometry, written facing right; `fx` = -1 paints it as the left
  // view (see paintRigged), with its own lighting and near/far-side details.
  const s = b.s, side = d >= 2, up = d === 1, a = b.armLen / 14;
  const shY = b.shoulderY, tw = b.torsoW, hr = b.headR, hY = b.headY;
  const R = { resident, dir: d, fx: d === 3 ? -1 : 1, anim: name, frame: f, b, s, side, up, mouth: null, eyes: 'open', sit: false, prop: null, wag: f % 2 ? 1 : -1, sway: 0 };
  let bob = 0, lift = 0, torsoX = side ? -0.5 * s : 0, headDX = side ? 1.2 * s : 0, headDY = 0;
  const shDY = shY + 3.5 * s;
  const sh = side ? [{ x: -2 * s, y: shDY }, { x: 0.5 * s, y: shDY }] : [{ x: -(tw / 2 - 1.5 * s), y: shDY }, { x: tw / 2 - 1.5 * s, y: shDY }];
  const restY = shDY + b.armLen * 0.9;
  const hand = side ? [{ x: -1 * s, y: restY }, { x: 2 * s, y: restY }] : [{ x: -(tw / 2 + 3.2 * s), y: restY }, { x: tw / 2 + 3.2 * s, y: restY }];
  const layer = side ? ['back', 'front'] : ['back', 'back'];
  const handPoses = [null, null];
  const elbows = [null, null];
  const g = b.legGap;
  const hip = side ? [{ x: -1.2 * s, y: b.hipY }, { x: 1.2 * s, y: b.hipY }] : [{ x: -g, y: b.hipY }, { x: g, y: b.hipY }];
  const foot = side ? [{ x: -1 * s, y: 0 }, { x: 1.5 * s, y: 0 }] : [{ x: -g, y: 0 }, { x: g, y: 0 }];
  const knee = [null, null];
  const setHands = (h0, h1, l0, l1) => { if (h0) hand[0] = h0; if (h1) hand[1] = h1; if (l0) layer[0] = l0; if (l1) layer[1] = l1; };

  const walkLegs = () => {
    if (resident) {
      const phase = frame % 8 * Math.PI / 4;
      for (let i = 0; i < 2; i++) {
        const stride = Math.cos(phase + i*Math.PI);
        const rise = Math.max(0, Math.sin(phase + i*Math.PI));
        const reach = -b.hipY * .38;
        foot[i].x += stride * (side ? reach : .7*s);
        foot[i].y -= rise * reach * .55;
        knee[i] = { x: (hip[i].x + foot[i].x)/2 + (side ? rise*reach*.58 : (i?1:-1)*s),
          y: (hip[i].y + foot[i].y)/2 };
        hand[i].x -= stride * (side ? b.armLen*.36 : 1.1*s);
        hand[i].y -= (side ? rise : (stride+1)/2) * b.armLen*.20;
      }
      bob = -1.3*s*Math.sin(phase)**2;
      R.wag = Math.sin(phase+.4);
      R.sway = Math.cos(phase)*s;
      return;
    }
    if (side) {
      const st = 6 * s, fx = [st, 0, -st, s], fy = [0, 0, 0, -3 * s], nx = [-st, s, st, 0], ny = [0, -3 * s, 0, 0];
      foot[0] = { x: fx[f] - 0.5 * s, y: fy[f] }; foot[1] = { x: nx[f] + 0.5 * s, y: ny[f] };
      hand[0].x += -fx[f] * 0.6 * a; hand[1].x += -nx[f] * 0.6 * a;
      hand[0].y -= Math.abs(fx[f]) * 0.15; hand[1].y -= Math.abs(nx[f]) * 0.15;
    } else if (f === 0) {
      foot[0].y = -3 * s; hand[1].y += 1.2 * s; hand[1].x += 0.6 * s; hand[0].y -= 1.2 * s; hand[0].x += 0.8 * s;
    } else if (f === 2) {
      foot[1].y = -3 * s; hand[0].y += 1.2 * s; hand[0].x -= 0.6 * s; hand[1].y -= 1.2 * s; hand[1].x -= 0.8 * s;
    }
    bob = f % 2 ? -1.5 * s : 0;
    R.sway = [-1, 0, 1, 0][f] * s;
  };
  const sitLegs = () => {
    R.sit = true; bob = -b.hipY * 0.4;
    const hy2 = b.hipY + bob;
    if (side) {
      torsoX = -2 * s; headDX = -0.5 * s;
      const th = -b.hipY * 0.62;
      hip[0] = { x: -3 * s, y: b.hipY }; hip[1] = { x: -1.5 * s, y: b.hipY };
      knee[0] = { x: hip[0].x + th, y: hy2 + 1 * s }; knee[1] = { x: hip[1].x + th, y: hy2 + 1.5 * s };
      foot[0] = { x: knee[0].x + (f ? 1.5 : 3) * s, y: -1 * s };
      foot[1] = { x: knee[1].x + (f ? 4 : 1.5) * s, y: -1 * s - (f ? 2 : 0) * s };
      setHands({ x: 6 * s, y: b.hipY - 1.5 * s }, { x: 4 * s, y: b.hipY - 1 * s }, 'back', 'front');
    } else {
      foot[0] = { x: -g * 1.15, y: -1 * s - (f ? 2.5 * s : 0) }; foot[1] = { x: g * 1.15, y: -1 * s };
      setHands({ x: -(tw / 2 - 1 * s), y: b.hipY + 0.5 * s }, { x: tw / 2 - 1 * s, y: b.hipY + 0.5 * s }, 'front', 'front');
    }
  };
  const workPose = () => {
    const W = b.work;
    if (W === 'study') {
      const lift = (1 - Math.cos((frame % 12) / 12 * TAU)) * .5;
      const lowered = shY + 13 * s, raised = hY + 2.2 * s;
      const y = lowered + (raised - lowered) * lift;
      if (side) {
        // The far arm stays behind the torso. The visible hand raises the binoculars.
        setHands({ x: torsoX, y: restY }, { x: (9.5 + 3 * lift) * s, y }, 'back', 'over');
        elbows[0] = { x: -3.8 * s, y: shY + 11 * s };
        elbows[1] = { x: (2 + 7 * lift) * s, y: shY + (15 - 13 * lift) * s };
        handPoses[1] = 'grip';
      } else {
        const pass = up ? 'back' : 'over';
        setHands({ x: -5.5 * s, y }, { x: 5.5 * s, y }, pass, pass);
        handPoses.fill('grip');
      }
      headDY += (1 - lift) * 1.2 * s;
      if (!up) R.prop = { kind: 'binoc', followsGrip: true };
    } else if (W === 'hold_ball' || W === 'sketch') {
      const lift = (1 - Math.cos((frame % 12) / 12 * TAU)) * .5;
      const centre = side ? 13 * s : 0;
      const y = shY + (15 - 3 * lift) * s;
      const span = (side ? 2.6 : 4.2) * s;
      const pass = up ? 'back' : 'front';
      const x = W === 'sketch' && !side ? 4 * s : centre;
      if (W === 'sketch' && side) {
        // In profile the far arm rests behind the dress while the near hand draws.
        setHands({ x: -3 * s, y: restY }, { x: (11.5 + 4 * lift) * s, y }, 'back', 'front');
        elbows[0] = { x: -3.8 * s, y: shY + 11 * s };
        elbows[1] = { x: 1.8 * s, y: y + (6 - lift) * s };
        handPoses[1] = 'grip';
      } else {
        setHands({ x: x - span, y: y + (W === 'sketch' ? 3 : 0) * s },
          { x: x + span + (W === 'sketch' ? 5 * lift * s : 0), y }, pass, pass);
      }
      headDY += lift * 1.2 * s;
      if (W === 'hold_ball') R.prop = { kind: 'ball', x, y: y - 3 * s, abs: true };
      if (W === 'sketch') R.prop = { kind: 'brush', profileGrip: side };
    } else if (W === 'fit_block') {
      const fit = (1 - Math.cos(frame % 16 * TAU / 16)) * .5;
      const y = shY + (14 - 6 * fit) * s;
      if (side) {
        setHands({ x: torsoX, y: restY }, { x: (13 + 3 * fit) * s, y }, 'back', 'front');
        elbows[1] = { x: 5 * s, y: shY + 16 * s };
      } else {
        setHands({ x: -7 * s, y }, { x: 7 * s, y }, up ? 'back' : 'front', up ? 'back' : 'front');
      }
      headDY += 1.5 * fit * s;
      if (!up) R.prop = { kind: 'workshop_block' };
    } else if (W === 'shelve_book') {
      const lift = (1 - Math.cos(frame % 16 * TAU / 16)) * .5;
      const y = shY + (13 - 6 * lift) * s;
      if (side) {
        setHands({ x: torsoX, y: restY }, { x: (13 + 3 * lift) * s, y }, 'back', 'front');
        elbows[1] = { x: 4 * s, y: shY + 16 * s };
      } else {
        setHands({ x: -6 * s, y }, { x: 6 * s, y }, up ? 'back' : 'front', up ? 'back' : 'front');
      }
      headDY += lift * 1.6 * s;
      if (!up) R.prop = { kind: 'library_book' };
    } else if (W === 'arrange_produce') {
      const lift = (1 - Math.cos(frame % 16 * TAU / 16)) * .5;
      // Slot 0 is Clara's left arm from behind or when it is the far arm.
      const grip = up || d === 2 ? 0 : 1;
      const facing = up ? -1 : 1;
      const x = (side ? 16 + 3 * lift : 23 + lift) * s * facing;
      hand[grip] = { x, y: shY + (15 - 9 * lift) * s };
      elbows[grip] = { x: (side ? 5 : 14) * s * facing, y: shY + 17 * s };
      layer[grip] = grip === 0 ? 'back' : 'over';
      handPoses[grip] = 'fruit-cradle';
      headDY += 1.4 * lift * s;
      R.prop = { kind: 'market_apple', grip };
    } else if (W === 'knead') {
      bob = f ? 1 * s : 0;
      const dy = shY + 13 * a;
      if (side) { setHands({ x: 14 * a, y: dy - 3 * s + f * 1.5 * s }, { x: 10 * a, y: dy - 2.5 * s + f * 1.5 * s }, 'back', 'front'); R.prop = { kind: 'dough', x: 12 * a, y: dy, sq: f }; }
      else if (up) setHands({ x: -(tw / 2), y: shY + 9 * a }, { x: tw / 2, y: shY + 9 * a });
      else { setHands({ x: -(5 + 1.5 * f) * a, y: dy - 3 * s + f * 1.5 * s }, { x: (5 + 1.5 * f) * a, y: dy - 3 * s + f * 1.5 * s }, 'front', 'front'); R.prop = { kind: 'dough', x: 0, y: dy, sq: f }; }
    } else if (W === 'water') {
      const count = b.smoothPose ? 24 : 12;
      const phase = (frame % count) / count;
      const pour = (1 - Math.cos(phase * TAU)) / 2;
      const twoHanded = b.smoothPose;
      const grip = { x: (side ? 10 * a : twoHanded ? 5 * s : tw / 2) + 3 * pour * s, y: shY + (10 - 5 * pour) * a };
      torsoX += 1.4 * pour * s;
      headDX += 2 * pour * s;
      headDY += pour * s;
      const tilt = .05 + .98 * pour;
      if (twoHanded) {
        const offset = rotateOffset((canSupport[0] - canHandle[0])*s, (canSupport[1] - canHandle[1])*s, tilt);
        const pass = up ? 'back' : 'front';
        setHands({ x: grip.x + offset.x, y: grip.y + offset.y }, grip, pass, pass);
        handPoses.fill('grip');
      } else setHands({ x: grip.x + 3*s, y: grip.y + 6*s }, grip, 'back', 'front');
      R.prop = { kind: 'can', tilt, drops: pour > .45, phase, twoHanded };
    } else if (W === 'binoculars') {
      const sx = f ? 1.5 * s : -1 * s;
      if (side) setHands({ x: headDX + hr * 0.85, y: hY + hr * 0.3 }, { x: headDX + hr * 0.6, y: hY + hr * 0.45 }, 'back', 'over');
      else if (up) setHands({ x: -hr * 0.95, y: hY + hr * 0.5 }, { x: hr * 0.95, y: hY + hr * 0.5 });
      else { setHands({ x: -7 * s + sx, y: hY + hr * 0.45 }, { x: 7 * s + sx, y: hY + hr * 0.45 }, 'over', 'over'); headDX += sx * 0.5; }
      R.prop = { kind: 'binoc', sx: side || up ? 0 : sx * 0.5 };
    } else if (W === 'paint') {
      if (side) setHands({ x: 6 * a, y: shY + 8 * a }, { x: (12 + f * 2) * a, y: shY + (-2 + 5 * f) * a }, 'back', 'front');
      else if (up) setHands(null, { x: tw / 2 + 5 * a, y: shY + (-6 + 4 * f) * a });
      else setHands({ x: -(tw / 2 + 1.5 * a), y: shY + 8 * a }, { x: tw / 2 + (6 + 3 * f) * a, y: shY + (-4 + 5 * f) * a }, 'front', 'front');
      R.prop = { kind: 'brush' };
    } else if (W === 'point') {
      if (side) setHands({ x: 4 * a, y: shY + 9 * a }, { x: 12 * a, y: shY + (-5 + 3 * f) * a }, 'back', 'front');
      else if (up) setHands(null, { x: tw / 2 + 4 * a, y: shY + (-9 + 3 * f) * a });
      else setHands({ x: -3 * a, y: shY + 9 * a }, { x: tw / 2 + (7 + 2 * f) * a, y: shY + (-7 + 3 * f) * a }, 'front', 'front');
      R.prop = { kind: 'point' };
    } else if (W === 'ball') {
      const bx = side ? 13 * a : tw / 2 + 6 * a;
      if (side) setHands(null, { x: (f ? 10 : 9) * a, y: shY + (f ? 1 : 10) * a }, null, 'front');
      else if (up) setHands(null, { x: tw / 2 + 3 * a, y: shY + (f ? 1 : 8) * a });
      else setHands(null, { x: tw / 2 + (f ? 5 : 4) * a, y: shY + (f ? 1 : 10) * a }, null, 'front');
      R.prop = { kind: 'ball', x: bx + (f ? s : 0), y: f ? shY - 6 * a : -4.5 * s, abs: true };
    } else if (W === 'check_crop') {
      const bend = Math.sin(Math.PI * (frame % 16) / 16) ** 2;
      bob = 4.8 * bend * s;
      headDY = 2.4 * bend * s;
      torsoX += (side ? 2.8 : 1) * bend * s;
      headDX += side ? 2 * bend * s : 0;
      for (const i of [0, 1]) {
        knee[i] = { x: hip[i].x + (side ? 3.8 : (i ? 1.2 : -1.2)) * bend * s,
          y: (hip[i].y + foot[i].y) * .5 + bend * s };
      }
      if (side) sh[1].x = tw * .17;
      setHands({ x: (side ? 6 : -9) * s, y: restY - 2 * bend * s },
        { x: (side ? 12 : 10) * s + 2 * bend * s, y: restY - 5 * bend * s }, 'back', up ? 'back' : 'front');
      R.prop = { kind: 'crop' };
    } else if (W === 'rod') {
      const phase = (frame % 24) / 24;
      const ease = t => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
      const windup = ease(phase / .28) - ease((phase - .28) / .17);
      const cast = ease((phase - .28) / .21) - ease((phase - .69) / .31);
      headDY = -.8 * windup + 1.1 * cast;
      if (side) {
        torsoX += 3 * (cast - windup) * s;
        headDX += 2 * (cast - windup) * s;
        sh[1].x = tw * .19;
        setHands({ x: hand[0].x + torsoX + cast * s, y: restY - (1 + 3 * cast) * s },
          { x: torsoX + (18 + 4 * windup + 4 * cast) * s, y: shY + (13 - 9 * windup - 2 * cast) * s });
        handPoses[1] = 'grip';
        R.prop = { kind: 'rod', grip: 1, angle: -.62 - .93 * windup + .42 * cast, reach: 31, cast, lineSide: 1 };
      } else if (up) {
        // The cast goes away from the camera. His casting paw is screen-left here.
        torsoX -= .8 * cast * s;
        setHands({ x: torsoX - (18 + 4 * windup + cast) * s, y: shY + (15 - 4 * windup - 10 * cast) * s },
          { x: hand[1].x + cast * s, y: restY - 2 * cast * s });
        elbows[0] = { x: -(14 + 4 * windup + 2 * cast) * s, y: hand[0].y + 6 * s };
        handPoses[0] = 'rod-grip';
        R.prop = { kind: 'rod', grip: 0, angle: -Math.PI + .68 + .44 * windup + .42 * cast,
          reach: 19 + 3 * windup - 7 * cast, cast, lineSide: -1 };
      } else {
        // Project the rod toward the camera as it pitches forward, with very little side travel.
        torsoX += .7 * cast * s;
        setHands({ x: hand[0].x - 2 * cast * s, y: restY - 5 * cast * s },
          { x: torsoX + (20 + 3 * windup - 2 * cast) * s, y: shY + (13 - 8 * windup + 7 * cast) * s }, 'back', 'front');
        elbows[1] = { x: (14 + 4 * windup + 2 * cast) * s, y: hand[1].y + (6 - 4 * cast) * s };
        handPoses[1] = 'rod-grip';
        R.prop = { kind: 'rod', grip: 1, cast, towardCamera: true, lineSide: 1,
          tip: { x: (4 + windup - 3 * cast) * s, y: (-14 - 8 * windup + 23 * cast) * s } };
      }
    } else {
      bob = f ? 0.6 * s : 0;
      if (side) setHands({ x: (12 - 2 * f) * a, y: shY + (5 + 2 * f) * a }, { x: (10 + 2 * f) * a, y: shY + (7 - 2 * f) * a }, 'back', 'front');
      else if (up) setHands({ x: -(tw / 2 + 3 * s), y: shY + (1 + 3 * f) * a }, { x: tw / 2 + 3 * s, y: shY + (4 - 3 * f) * a });
      else setHands({ x: -(5 + f) * a, y: shY + (9 - 3 * f) * a }, { x: (6 - f) * a, y: shY + (6 + 3 * f) * a }, 'front', 'front');
    }
  };

  switch (name) {
    case 'idle':
      if (b.smoothPose) {
        bob = .38 * Math.sin(frame / 16 * TAU);
        if (frame % 16 === 13) R.eyes = 'blink';
      } else bob = f ? 0.8 * s : 0;
      break;
    case 'walk': walkLegs(); break;
    case 'interact':
      if (resident) R.mouth = f ? 'open' : 'smile';
      headDY = 0.8 * s;
      if (b.work === 'rod') {
        const pulse = Math.sin(Math.PI * (frame % 12) / 12) ** 2;
        if (side) {
          setHands(null, { x: (2 + 11 * pulse) * s, y: restY - 10 * pulse * s });
          if (pulse > .35) handPoses[1] = 'paw-edge';
        } else if (up) {
          setHands({ x: hand[0].x - 3 * pulse * s, y: restY - 5 * pulse * s }, null);
          if (pulse > .35) handPoses[0] = 'paw-back';
        } else {
          const reply = Math.sin(Math.PI * ((frame + 10) % 12) / 12) ** 2 * .65;
          for (const [i, lift] of [reply, pulse].entries()) {
            const sign = i ? 1 : -1;
            const rest = elbowFor(sh[i], hand[i], b.armLen, { x: sign, y: .35 });
            elbows[i] = {
              x: rest.x + (sh[i].x + sign * 2 * s - rest.x) * lift,
              y: rest.y + (shDY + 10 * s - rest.y) * lift,
            };
          }
          setHands({ x: hand[0].x - 4 * reply * s, y: restY - 16 * reply * s },
            { x: hand[1].x + 4 * pulse * s, y: restY - 16 * pulse * s }, 'front', 'front');
          if (reply > .24) handPoses[0] = 'paw-open';
          if (pulse > .35) handPoses[1] = 'paw-open';
        }
      } else if (side) setHands(null, { x: (11 + 3 * f) * a, y: shY + 6 * a }, null, 'front');
      else if (up) setHands(null, { x: Math.max(tw / 2 + 4 * s, hr * 1.05), y: shY - (1 + 2.5 * f) * a });
      else setHands(null, { x: tw * 0.32 + f * 0.5 * s, y: shY + (11 + 2.5 * f) * a }, null, 'front');
      break;
    case 'happy':
      R.eyes = 'happy'; R.mouth = 'grin';
      if (b.sitEat && side) { sitLegs(); headDY = -f * s; break; }
      if (b.smoothPose) {
        const jump = Math.sin(Math.PI * (frame % 12) / 12) ** 2;
        lift = 6 * jump * s;
        bob = 1.6 * (1 - jump) * s;
        setHands({ x: -(tw / 2 + (2 + 4 * jump) * s), y: restY - 12 * jump * s },
          { x: tw / 2 + (2 + 4 * jump) * s, y: restY - 12 * jump * s });
      } else if (f) {
        lift = 9 * s;
        setHands({ x: -(hr + 3 * s), y: shY - 10 * a }, { x: hr + 3 * s, y: shY - 10 * a });
        foot[0] = { x: foot[0].x * 0.8, y: -1.5 * s }; foot[1] = { x: foot[1].x * 0.8, y: -1.5 * s };
      } else {
        bob = 2 * s;
        setHands({ x: -(hr + 2 * s), y: shY - 3 * a }, { x: hr + 2 * s, y: shY - 3 * a });
      }
      break;
    case 'surprised':
      R.eyes = 'wide'; R.mouth = 'o';
      if (b.sitEat && side) { sitLegs(); headDY = -f * s; break; }
      if (f) lift = 2 * s;
      setHands({ x: -(tw / 2 + 8 * a), y: shY + (f ? 1 : 5) * a }, { x: tw / 2 + 8 * a, y: shY + (f ? 1 : 5) * a });
      break;
    case 'eat':
      if (b.sitEat) sitLegs();
      if (f === 0) {
        R.mouth = 'open';
        setHands(null, side ? { x: headDX + hr * 0.72, y: hY + hr * 0.55 } : { x: headDX + 3 * s, y: hY + hr * 0.66 }, null, 'over');
      } else {
        R.mouth = 'chew'; R.eyes = 'happy';
        setHands(null, side ? { x: 7 * a, y: shY + 7 * a } : { x: tw / 2 - 1 * s, y: shY + 7 * a }, null, 'front');
      }
      break;
    case 'wave':
      if (b.wave) {
        const raised = Math.sin(Math.PI * (frame % 12) / 12);
        R.eyes = frame % 12 >= 3 && frame % 12 <= 8 ? 'happy' : 'open';
        headDY = .7 * raised * s;
        headDX = -.9 * raised * s;
        torsoX -= .6 * raised * s;
      } else if (b.smoothPose) {
        const t = (frame % 12) / 12;
        const reach = Math.sin(Math.PI * t) ** .7;
        const wave = Math.sin(t * TAU * 2);
        R.eyes = t > .22 && t < .77 ? 'happy' : 'open';
        headDY = 1.0 * reach * s;
        torsoX -= 1.2 * reach * s;
        setHands(null, { x: hand[1].x + (4 + 2.6 * wave) * reach * s,
          y: restY + (hY - 2 * s - restY + 2.1 * s * wave) * reach }, null, 'front');
      } else {
        R.eyes = f ? 'happy' : 'open';
        setHands(null, { x: hr + (f ? 7 : 3) * s, y: hY + (f ? 0.1 : -0.35) * hr });
      }
      break;
    case 'carry_idle': case 'carry_walk': {
      if (name === 'carry_walk') walkLegs();
      bob = f % 2 ? -1 * s : 0;
      const c = carryLocal(d, b);
      if (side) setHands({ x: c.x + 3 * s, y: c.y + 1.5 * s }, { x: c.x - 4 * s, y: c.y + 2 * s }, 'back', 'front');
      else if (up) setHands({ x: -(tw / 2 + 1.5 * s), y: c.y + 1 * s }, { x: tw / 2 + 1.5 * s, y: c.y + 1 * s }, 'back', 'back');
      else setHands({ x: -10 * a, y: c.y + 1.5 * s }, { x: 10 * a, y: c.y + 1.5 * s }, 'front', 'front');
      break;
    }
    case 'work': workPose(); break;
    case 'sit': sitLegs(); break;
    case 'pickup': case 'give': case 'receive': {
      const p = f / (nf - 1);
      const reach = name === 'pickup' ? Math.sin(p * Math.PI) : name === 'give' ? p : 1 - p;
      bob = reach * (name === 'pickup' ? 10 : 2) * s;
      headDY = bob * .35;
      const x = (side ? 9 : 8) * s + 6 * reach * s;
      const y = shY + (name === 'pickup' ? 14 + 12 * reach : 12 - reach * 4) * s;
      setHands({ x: side ? x - 5 * s : -x, y }, { x, y }, 'back', up ? 'back' : 'front');
      if (name === 'receive' || (name === 'pickup' ? f >= 3 : f < 5)) R.prop = { kind: 'crop' };
      break;
    }
    case 'play': {
      const rise = Math.sin(Math.PI * f / (nf - 1));
      lift = 5 * rise * s;
      if (b.work === 'rod') {
        const x = (side ? 12 : 0) * s;
        const y = shY + (15 - 5 * rise) * s;
        const spread = (5 + 2 * rise) * s;
        const pass = up ? 'back' : 'front';
        setHands({ x: x - spread, y }, { x: x + spread, y }, pass, pass);
        handPoses.fill('palm');
        R.prop = { kind: 'ball', x, y: y - (3 + 11 * rise) * s };
        break;
      }
      const x = (side ? 9 : 12) * s;
      setHands(null, { x, y: shY + (12 - 13 * rise) * s }, null, 'front');
      R.prop = { kind: 'ball', x, y: shY + (7 - 24 * rise) * s, abs: true };
      break;
    }
    default: break;
  }

  const ub = bob - lift;
  R.bob = bob; R.lift = lift; R.torsoX = torsoX;
  R.shoulderY = shY + ub; R.hipY = b.hipY + ub; R.waistY = R.hipY - 5 * s;
  R.torsoW = side ? tw * 0.8 : tw; R.hipW = side ? b.hipW * 0.82 : b.hipW;
  R.head = { x: headDX, y: hY + ub + headDY, r: hr };
  R.legs = [0, 1].map((i) => ({
    hip: { x: hip[i].x + (side ? torsoX : 0), y: hip[i].y + ub },
    knee: knee[i],
    foot: { x: foot[i].x, y: foot[i].y - lift },
  }));
  const outward = (i) => (side ? { x: -0.5, y: 1 } : { x: i ? 1 : -1, y: 0.35 });
  R.arms = [0, 1].map((i) => {
    const S = { x: sh[i].x + torsoX, y: sh[i].y + ub };
    const H = { x: hand[i].x, y: hand[i].y + ub };
    if (i === 1 && name === 'wave' && b.wave) {
      H.x += torsoX;
      return waveArm(S, H, b.armLen, frame % 12, b.wave);
    }
    const casting = R.prop?.kind === 'rod' && i === R.prop.grip;
    const speaking = name === 'interact' && b.work === 'rod';
    const seamlessSleeve = !up && (casting || (handPoses[i] === 'fruit-cradle' && layer[i] === 'over') || (i === 1 && name === 'work' && b.work === 'check_crop'));
    const bend = casting || (speaking && side && i === 1) ? { x: up ? .3 : -.3, y: 1 } : outward(i);
    const el = elbows[i] ? { x: elbows[i].x + torsoX, y: elbows[i].y + ub } : elbowFor(S, H, b.armLen, bend);
    return { sh: S, hand: H, el, layer: layer[i], seamlessSleeve, handPose: handPoses[i] };
  });
  if (R.prop && !R.prop.abs && R.prop.y != null) R.prop.y += ub;
  return R;
}

/** Dish centre for carry poses, in sprite coordinates of `dir` (draw the dish before the
 *  character for dir 1: it is held in front, away from the viewer). */
export function carryPoint(dir, frame) {
  const d = dir === 1 || dir === 2 || dir === 3 ? dir : 0;
  const c = carryLocal(d, storyBuild);
  return { x: d === 3 ? -c.x : c.x, y: c.y + ((frame | 0) % 2 ? -1 : 0) };
}

// ---------------------------------------------------------------- look
export function resolveLook(o) {
  o = o || {};
  const pick = (k, list) => (list.includes(o[k]) ? o[k] : DEFAULT_OUTFIT[k]);
  const opt = (k, list) => (list.includes(o[k]) ? o[k] : 'none');
  const dress = opt('dress', CLOTHING.dress);
  const L = {
    body: pick('body', PLAYER_OPTIONS.body),
    skinId: pick('skin', PLAYER_OPTIONS.skin),
    hairstyle: pick('hairstyle', PLAYER_OPTIONS.hairstyle),
    haircolor: pick('haircolor', PLAYER_OPTIONS.haircolor),
    eyes: pick('eyes', PLAYER_OPTIONS.eyes),
    expression: pick('expression', PLAYER_OPTIONS.expression),
    dress,
    top: dress !== 'none' ? 'none' : pick('top', CLOTHING.top),
    bottom: dress !== 'none' ? 'none' : pick('bottom', CLOTHING.bottom),
    shoes: o.shoes === 'none' ? 'none' : pick('shoes', CLOTHING.shoes),
    hat: opt('hat', CLOTHING.hat), glasses: opt('glasses', CLOTHING.glasses),
    backpack: opt('backpack', CLOTHING.backpack), accessory: opt('accessory', CLOTHING.accessory),
  };
  L.skin = PAL.skin[PLAYER_OPTIONS.skin.indexOf(L.skinId)];
  L.hairColor = HAIR_COLORS[L.haircolor];
  return L;
}

// ---------------------------------------------------------------- shared body parts
function paintShadow(ctx, R) {
  const s = R.s, k = Math.max(0.5, 1 - (R.lift / s) * 0.035);
  ctx.beginPath();
  ell(ctx, R.sit && R.side ? 3 * s : 0, -0.5 * s, (R.b.hipW * 0.62 + 4 * s) * k, 4.6 * s * k);
  ctx.fillStyle = PAL.shadow; ctx.fill();
}
function torsoPath(ctx, R, inf = 0, bot = R.hipY + 2 * R.s, top = R.shoulderY) {
  const s = R.s, x = R.torsoX, wt = R.torsoW / 2 + inf, wb = R.hipW / 2 + inf, t = top - inf, b = bot + inf;
  const rs = Math.min(wt * 0.7, 7 * s), rb = Math.min(wb * 0.5, 4.5 * s, (b - t) / 3);
  const bulge = R.side ? 2 * s : 0.8 * s;
  ctx.moveTo(x, t);
  ctx.lineTo(x + wt - rs, t);
  ctx.quadraticCurveTo(x + wt, t, x + wt, t + rs);
  ctx.quadraticCurveTo(x + wb + bulge, (t + rs + b - rb) / 2, x + wb, b - rb);
  ctx.quadraticCurveTo(x + wb, b, x + wb - rb, b);
  ctx.lineTo(x - wb + rb, b);
  ctx.quadraticCurveTo(x - wb, b, x - wb, b - rb);
  ctx.quadraticCurveTo(x - wb - 0.8 * s, (t + rs + b - rb) / 2, x - wt, t + rs);
  ctx.quadraticCurveTo(x - wt, t, x - wt + rs, t);
  ctx.closePath();
}
function pelvisPath(ctx, R) {
  const s = R.s, x = R.torsoX, w = R.hipW / 2 + 0.6 * s, t = R.waistY, bt = R.hipY + 3.5 * s;
  rr(ctx, x - w, t, 2 * w, bt - t, 4 * s);
}
function legPts(R, i, footTrim = 0) {
  const L = R.legs[i];
  const f = { x: L.foot.x, y: L.foot.y - footTrim };
  return L.knee ? [L.hip, L.knee, f] : [L.hip, f];
}
function paintLegs(ctx, R, col) {
  for (const i of [0, 1]) limb(ctx, polyPath(ctx, legPts(R, i, R.b.footH * 0.45)), R.b.legW, R.side && i === 0 ? dark(col, 0.08) : col);
}
function drawArm(ctx, R, i, skin, sl) {
  const A = R.arms[i], s = R.s, w = R.b.armW;
  const far = R.side && i === 0;
  const sk = far ? dark(skin, 0.08) : skin;
  const full = () => { ctx.moveTo(A.sh.x, A.sh.y); ctx.quadraticCurveTo(A.el.x, A.el.y, A.hand.x, A.hand.y); };
  if (R.resident) return residentArm(ctx,R,i,sk,sl);
  if (!R.icon) limb(ctx, full, w, sk);
  if (sl && sl.len > 0) {
    const t = Math.min(1, sl.len), q = quadPart(A.sh, A.el, A.hand, t);
    const col = far ? dark(sl.color, 0.08) : sl.color;
    limb(ctx, () => { ctx.moveTo(A.sh.x, A.sh.y); ctx.quadraticCurveTo(q.c.x, q.c.y, q.e.x, q.e.y); }, w + 2.4 * s, col);
    if (sl.puff) { const p = quadAt(A.sh, A.el, A.hand, t * 0.5); blob(ctx, () => circ(ctx, p.x, p.y, w * 0.78), col, { shade: 1 * s, hl: 0.8 * s }); }
    if (sl.cuff) {
      const p0 = quadAt(A.sh, A.el, A.hand, Math.max(0, t - 0.13)), p1 = quadAt(A.sh, A.el, A.hand, t);
      limb(ctx, () => { ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); }, w + 3 * s, sl.cuffColor || light(col, 0.3));
    }
  }
  if (!R.icon) {
    ctx.save();
    ctx.translate(A.hand.x, A.hand.y);
    ctx.rotate(Math.atan2(A.hand.y - A.el.y, A.hand.x - A.el.x) - Math.PI / 2);
    const radius = R.b.handR;
    ctx.scale((i ? -1 : 1) * radius, radius);
    const tip = R.crop ? 1.0 : 1.5;
    blob(ctx, () => {
      ctx.moveTo(-.7,-.75); ctx.quadraticCurveTo(-1.05,-.2,-.85,.6);
      ctx.quadraticCurveTo(-.65,tip+.15,-.28,tip-.12);
      ctx.quadraticCurveTo(.08,tip+.23,.34,tip-.12);
      ctx.quadraticCurveTo(.78,tip+.03,.74,.44);
      ctx.quadraticCurveTo(1.42,.42,1.14,-.18);
      ctx.quadraticCurveTo(.78,-.38,.58,-.76); ctx.closePath();
    }, sk, { shade: .12, hl: 0, lw: .22 });
    line(ctx, () => { ctx.moveTo(-.25,tip-.04); ctx.lineTo(-.32,tip-.47);
      ctx.moveTo(.34,tip-.13); ctx.lineTo(.29,tip-.53); }, dark(sk,.27), .14);
    ctx.restore();
  }
}
function armPass(ctx, R, phase, skin, sl) { for (const i of [0, 1]) if (R.arms[i].layer === phase) drawArm(ctx, R, i, skin, sl); }

function paintShoe(ctx, R, i, kind, skin, col) {
  const L = R.legs[i], f = L.foot, s = R.s, b = R.b;
  const far = R.side && i === 0, side = R.side;
  const D = (c) => (far ? dark(c, 0.08) : c);
  const fw = b.footW / 2, fh = b.footH / 2;
  const cx = side ? f.x + 1.8 * s : f.x + (R.up ? 0 : (i ? 0.5 : -0.5) * s), cy = f.y - fh;
  const rx = side ? fw * 1.15 : fw, ry = fh;
  const foot = side
    ? () => {
      ctx.moveTo(cx - rx + ry * 0.5, cy + ry); ctx.lineTo(cx + rx - ry * 0.5, cy + ry);
      ctx.quadraticCurveTo(cx + rx + ry * 0.3, cy + ry, cx + rx, cy + ry * 0.1);
      ctx.quadraticCurveTo(cx + rx * 0.6, cy - ry * 0.7, cx - rx * 0.1, cy - ry * 0.9);
      ctx.quadraticCurveTo(cx - rx - ry * 0.2, cy - ry * 1.2, cx - rx, cy + ry * 0.2);
      ctx.quadraticCurveTo(cx - rx, cy + ry, cx - rx + ry * 0.5, cy + ry); ctx.closePath();
    }
    : () => ell(ctx, cx, cy, rx, ry);
  const sole = (c) => () => { ctx.fillStyle = c; ctx.fillRect(cx - rx - 2, cy + ry * 0.3, rx * 2 + 4, ry * 2); };
  switch (kind) {
    case 'sneakers_white': {
      blob(ctx, foot, D('#ffffff'), { shade: 1.2 * s, hl: 0, pattern: sole(D('#a9cdf0')) });
      if (!R.up) {
        ctx.lineWidth = 1 * s; ctx.strokeStyle = PAL.outlineSoft; ctx.beginPath();
        if (side) { ctx.moveTo(cx - 0.5 * s, cy - ry * 0.6); ctx.lineTo(cx + 0.5 * s, cy - ry * 0.1); ctx.moveTo(cx + 1.8 * s, cy - ry * 0.55); ctx.lineTo(cx + 2.6 * s, cy - ry * 0.05); }
        else { ctx.moveTo(cx - 1.6 * s, cy - ry * 0.45); ctx.lineTo(cx + 1.6 * s, cy - ry * 0.45); ctx.moveTo(cx - 1.4 * s, cy - ry * 0.05); ctx.lineTo(cx + 1.4 * s, cy - ry * 0.05); }
        ctx.stroke();
      }
      break;
    }
    case 'rain_boots':
    case 'boots_yellow': {
      const c = D(kind === 'rain_boots' ? '#579eac' : col || '#f7d859'), bw = b.legW + 2.6 * s, top = f.y - 10.5 * s;
      const bx = f.x - bw / 2 + (side ? 0.3 * s : 0);
      blob(ctx, () => rr(ctx, bx, top, bw, f.y - fh - top + 1.5 * s, 2.4 * s), c, { shade: 1.2 * s, hl: 0.8 * s });
      blob(ctx, foot, c, { shade: 1.2 * s, hl: 0, pattern: sole(dark(c, 0.18)) });
      blob(ctx, () => rr(ctx, bx - 0.6 * s, top - 0.5 * s, bw + 1.2 * s, 2.6 * s, 1.3 * s), kind === 'rain_boots' ? D('#ffd480') : light(c, 0.3), { shade: 0, hl: 0, lw: 1.6 });
      break;
    }
    case 'sandals': {
      blob(ctx, () => ell(ctx, cx, cy + ry * 0.55, rx * 1.08, ry * 0.5), D('#e0bb8a'), { shade: 0, hl: 0, lw: 1.6 });
      blob(ctx, foot, D(skin), { shade: 1 * s, hl: 0 });
      ctx.lineWidth = 1.8 * s; ctx.strokeStyle = D('#c47f5a'); ctx.beginPath();
      if (side) { ctx.moveTo(cx - rx * 0.3, cy - ry * 0.9); ctx.lineTo(cx - rx * 0.1, cy + ry * 0.6); ctx.moveTo(cx + rx * 0.35, cy - ry * 0.7); ctx.lineTo(cx + rx * 0.45, cy + ry * 0.6); }
      else if (R.up) { ctx.moveTo(cx - rx * 0.8, cy + ry * 0.1); ctx.quadraticCurveTo(cx, cy - ry * 0.6, cx + rx * 0.8, cy + ry * 0.1); }
      else { ctx.moveTo(cx - rx * 0.85, cy + ry * 0.2); ctx.quadraticCurveTo(cx, cy - ry * 0.9, cx + rx * 0.85, cy + ry * 0.2); ctx.moveTo(cx - rx * 0.6, cy + ry * 0.6); ctx.quadraticCurveTo(cx, cy + ry * 0.1, cx + rx * 0.6, cy + ry * 0.6); }
      ctx.stroke();
      break;
    }
    case 'slippers':
      blob(ctx, foot, D('#cea7d7'), { shade: s, pattern: sole(D('#efdae6')) });
      blob(ctx, () => ell(ctx, cx - (side ? rx * .32 : 0), cy - ry * .62, rx * .64, ry * .46),
        D('#fff0dc'), { lw: s, hl: 0 });
      break;
    case 'flats': blob(ctx, foot, D(col || '#b88560'), { shade: 1 * s, hl: 0.8 * s }); break;
    case 'paw': {
      blob(ctx, foot, D(col || skin), { shade: 1 * s, hl: 0 });
      if (!R.up && !side) {
        ctx.lineWidth = 1 * s; ctx.strokeStyle = PAL.outlineSoft; ctx.beginPath();
        ctx.moveTo(cx - rx * 0.3, cy - ry * 0.1); ctx.lineTo(cx - rx * 0.3, cy + ry * 0.55);
        ctx.moveTo(cx + rx * 0.3, cy - ry * 0.1); ctx.lineTo(cx + rx * 0.3, cy + ry * 0.55); ctx.stroke();
      }
      break;
    }
    default: blob(ctx, foot, D(skin), { shade: 1 * s, hl: 0 });
  }
}

// ---------------------------------------------------------------- garments (shared with NPCs)
function paintPants(ctx, R, color, { frac = 1, stop = null, cuff = false, stars = false } = {}) {
  const s = R.s, w = R.b.legW + 1.8 * s;
  for (const i of [0, 1]) {
    const pts = legPts(R, i), len = polyLen(pts);
    const t = stop != null ? Math.max(0.25, 1 - (stop * s + w / 2) / len) : frac;
    const c = R.side && i === 0 ? dark(color, 0.08) : color;
    if (R.resident) {
      const leg = cutRange(pts,0,t), hem=leg[leg.length-1];
      const offset = side => leg.map((point,j)=>({
        x:point.x + side*w*(.54-.11*j/(leg.length-1)), y:point.y
      }));
      const left=offset(-1),right=offset(1);
      blob(ctx,()=>{
        ctx.moveTo(left[0].x,left[0].y);
        for(const point of left.slice(1))ctx.lineTo(point.x,point.y);
        for(let j=right.length-1;j>=0;j--)ctx.lineTo(right[j].x,right[j].y);
        ctx.closePath();
      },c,{shade:0,hl:0,lw:.78*s});
      if(cuff)line(ctx,()=>{ctx.moveTo(hem.x-w*.42,hem.y-1.5*s);ctx.lineTo(hem.x+w*.42,hem.y-1.5*s);},light(c,.28),s);
      continue;
    }
    limb(ctx, polyPath(ctx, cutRange(pts, 0, t)), w, c);
    if (stars) {
      const knee = R.legs[i].knee || lerp(pts[0], pts[1], .5);
      blob(ctx, () => starPath(ctx, knee.x, knee.y, 1.8 * s, .8 * s), '#fff1c0', { lw: .5 * s, hl: 0 });
    }
    if (cuff) limb(ctx, polyPath(ctx, cutRange(pts, Math.max(0, t - (2.4 * s) / len), t)), w + 0.8 * s, light(c, 0.28));
  }
  paintPantsWaist(ctx, R, color);
}
function paintPantsWaist(ctx, R, color) {
  blob(ctx, () => pelvisPath(ctx, R), color, { shade: 1.5 * R.s, hl: 0 });
  if (!R.up && !R.side && !R.icon) {
    const s = R.s;
    line(ctx, () => { ctx.moveTo(R.torsoX, R.waistY + 2 * s); ctx.lineTo(R.torsoX, R.hipY + 3 * s); }, dark(color, 0.18), 1 * s);
  }
}
function skirtPath(ctx, R, len, flare, scallop = 0) {
  const s = R.s, x = R.torsoX, top = R.waistY, wt = R.hipW / 2 + 0.6 * s;
  if (R.sit && R.side) {
    const kx = Math.max(R.legs[0].knee.x, R.legs[1].knee.x) + 3 * s, y2 = R.hipY + 4.5 * s;
    ctx.moveTo(x - wt, top); ctx.lineTo(x + wt, top);
    ctx.quadraticCurveTo(kx - 2 * s, R.hipY - 3 * s, kx, R.hipY - 1 * s);
    ctx.quadraticCurveTo(kx + 1.5 * s, y2, kx - 2 * s, y2);
    ctx.lineTo(x - wt - 1.5 * s, y2); ctx.closePath();
    return;
  }
  const hem = R.hipY + len * s, wh = wt + flare * s;
  ctx.moveTo(x - wt, top); ctx.lineTo(x + wt, top);
  ctx.quadraticCurveTo(x + wt + flare * s * 0.3, top + (hem - top) * 0.5, x + wh, hem - 1.5 * s);
  if (scallop) {
    for (let k = 0; k < scallop; k++) {
      const xa = x + wh - (2 * wh * k) / scallop, xb = x + wh - (2 * wh * (k + 1)) / scallop;
      ctx.quadraticCurveTo((xa + xb) / 2, hem + 3.4 * s, xb, hem - 1.5 * s);
    }
  } else ctx.quadraticCurveTo(x, hem + 3 * s, x - wh, hem - 1.5 * s);
  ctx.quadraticCurveTo(x - wt - flare * s * 0.3, top + (hem - top) * 0.5, x - wt, top);
  ctx.closePath();
}
function torsoDeco(ctx, R, kind, s) {
  const x = R.torsoX, y = R.shoulderY;
  if (R.up) return;
  const cx = R.side ? x + R.torsoW * 0.18 : x, cy = y + 9 * s, k = R.side ? 0.8 : 1;
  if (kind === 'sun') {
    ctx.save(); ctx.strokeStyle = '#f7a35c'; ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; ctx.moveTo(cx + Math.cos(a) * 3.6 * s * k, cy + Math.sin(a) * 3.6 * s); ctx.lineTo(cx + Math.cos(a) * 5 * s * k, cy + Math.sin(a) * 5 * s); }
    ctx.stroke(); ctx.restore();
    blob(ctx, () => ell(ctx, cx, cy, 2.8 * s * k, 2.8 * s), '#f7a35c', { shade: 0, hl: 0, lw: 1.2 });
  } else if (kind === 'daisy') {
    flower(ctx, cx, cy, 2.3 * s, '#fff9e8');
  } else if (kind === 'star') {
    blob(ctx, () => starPath(ctx, cx, cy, 4 * s, 1.8 * s), PAL.yellow, { shade: 0, hl: 0, lw: 1.3 });
  }
}

const TOP_SPEC = {
  tee_daisy: { color: '#eebf98', sleeve: { len: .44 }, deco: 'daisy' },
  garden_smock: { color: '#92b494', sleeve: { len: .57, cuff: true }, pockets: '#e7cc98', hem: 4 },
  pond_vest: { color: '#e2bf88', sleeve: { len: .70, color: '#b9d7dc' }, pockets: '#af8d62', buttons: true },
  bakery_apron: { color: '#c78790', sleeve: { len: .55, cuff: true }, apron: '#ffffff' },
  raincoat_coral: { color: '#ed9477', sleeve: { len: .94, cuff: true }, hood: true, buttons: true, hem: 5 },
  pyjama_top: { color: '#afa9d6', sleeve: { len: .9, cuff: true }, collar: true, deco: 'star' },
  tee_sun: { color: '#fde28e', sleeve: { len: 0.45 }, deco: 'sun' },
  tee_stripe: { color: '#ffffff', stripe: '#8dbbee', sleeve: { len: 0.45, color: '#8dbbee' } },
  hoodie_mint: { color: '#a6dcc4', sleeve: { len: 0.86, cuff: true }, hood: true, hem: 2 },
  shirt_star: { color: '#d3bdf0', sleeve: { len: 0.48 }, collar: true, deco: 'star' },
};
// Earned colourways use the same articulated garment and sleeve patterns.
TOP_SPEC.reed_vest = { ...TOP_SPEC.pond_vest, color: '#8da583', pockets: '#c2cc9f' };
TOP_SPEC.plum_apron = { ...TOP_SPEC.bakery_apron, color: '#9881af', apron: '#eddce9' };
TOP_SPEC.lemon_raincoat = { ...TOP_SPEC.raincoat_coral, color: '#edcf74' };
function topSleeve(sp) { return sp.sleeve ? { color: sp.color, ...sp.sleeve } : null; }
function hood(ctx, R, color) {
  const s = R.s, x = R.torsoX, y = R.shoulderY;
  if (R.up) {
    blob(ctx, () => {
      ctx.moveTo(x - R.torsoW * 0.42, y + 0.5 * s);
      ctx.quadraticCurveTo(x - R.torsoW * 0.48, y + 10 * s, x, y + 12 * s);
      ctx.quadraticCurveTo(x + R.torsoW * 0.48, y + 10 * s, x + R.torsoW * 0.42, y + 0.5 * s);
      ctx.closePath();
    }, color, { shade: 1.4 * s, hl: 0 });
    line(ctx, () => { ctx.moveTo(x - R.torsoW * 0.25, y + 2 * s); ctx.quadraticCurveTo(x, y + 9 * s, x + R.torsoW * 0.25, y + 2 * s); }, dark(color, 0.2), 1.2 * s);
  } else if (R.side) {
    blob(ctx, () => ell(ctx, x - R.torsoW * 0.35, y + 1 * s, 5 * s, 5.5 * s), color, { shade: 1.2 * s, hl: 0 });
  } else {
    blob(ctx, () => ell(ctx, x, y - 0.5 * s, R.torsoW * 0.5, 5 * s), color, { shade: 1.2 * s, hl: 0 });
  }
}
function paintTopGarment(ctx, R, sp) {
  const s = R.s, x = R.torsoX, y = R.shoulderY;
  const hem = R.hipY + (sp.hem ?? 0.5) * s;
  blob(ctx, () => torsoPath(ctx, R, 0.6 * s, hem), sp.color, {
    pattern: sp.stripe ? () => { ctx.fillStyle = sp.stripe; for (let yy = y + 1.5 * s; yy < hem + 2; yy += 5 * s) ctx.fillRect(x - 30, yy, 60, 2.5 * s); } : null,
  });
  if (sp.deco) torsoDeco(ctx, R, sp.deco, s);
  if (sp.apron) paintApron(ctx, R, sp.apron);
  if (sp.pockets && !R.up) {
    for (const offset of R.side ? [.2] : [-.25, .25]) {
      const px = x + R.torsoW * offset;
      blob(ctx, () => rr(ctx, px - 2.4 * s, hem - 6 * s, 4.8 * s, 4.2 * s, s), sp.pockets, { lw: s, hl: 0 });
    }
  }
  if (sp.buttons && !R.up) {
    const edge = x + (R.side ? R.torsoW * .32 : 0);
    line(ctx, () => { ctx.moveTo(edge, y + s); ctx.lineTo(edge, hem - s); }, dark(sp.color, .18), s);
    for (const dy of [4, 9, 14]) blob(ctx, () => circ(ctx, edge + s, y + dy * s, s), '#fae6bb', { lw: .65 * s, hl: 0 });
  }
  if (sp.hood && !sp.buttons && !R.up && !R.side && !R.icon) {
    for (const g of [-1, 1]) {
      line(ctx, () => { ctx.moveTo(x + g * 2.5 * s, y + 1 * s); ctx.lineTo(x + g * 2.7 * s, y + 7 * s); }, '#ffffff', 1.2 * s);
      blob(ctx, () => circ(ctx, x + g * 2.7 * s, y + 7.5 * s, 1 * s), '#ffffff', { shade: 0, hl: 0, lw: 1 });
    }
    blob(ctx, () => rr(ctx, x - 6.5 * s, hem - 7 * s, 13 * s, 5.5 * s, 2.5 * s), dark(sp.color, 0.06), { shade: 0, hl: 0, lw: 1.4 });
  }
  if (sp.collar && !R.up) {
    const c = '#ffffff';
    if (R.side) blob(ctx, () => { ctx.moveTo(x + 1 * s, y - 0.5 * s); ctx.lineTo(x + R.torsoW * 0.45, y); ctx.lineTo(x + 2.5 * s, y + 4 * s); ctx.closePath(); }, c, { shade: 0, hl: 0, lw: 1.5 });
    else for (const g of [-1, 1]) blob(ctx, () => { ctx.moveTo(x, y + 0.5 * s); ctx.lineTo(x + g * 6.5 * s, y - 0.3 * s); ctx.lineTo(x + g * 4 * s, y + 4.5 * s); ctx.closePath(); }, c, { shade: 0, hl: 0, lw: 1.5 });
  }
}

const BOTTOM_SPEC = {
  field_trousers: { kind: 'pants', color: '#a08266', stop: 5.8, cuff: true },
  pyjama_bottom: { kind: 'pants', color: '#afa9d6', stop: 4.8, cuff: true, stars: true },
  jeans_blue: { kind: 'pants', color: '#8db3e8', stop: 4.5, cuff: true },
  shorts_red: { kind: 'pants', color: '#f39190', frac: 0.5, cuff: true },
  skirt_pink: { kind: 'skirt', color: '#f8b6d0' },
  skirt_tutu: { kind: 'tutu' },
};
function paintBottomItem(ctx, R, id) {
  const sp = BOTTOM_SPEC[id] || BOTTOM_SPEC.jeans_blue, s = R.s;
  if (sp.kind === 'pants') { paintPants(ctx, R, sp.color, sp); return; }
  if (sp.kind === 'skirt') {
    blob(ctx, () => skirtPath(ctx, R, 7, 5), sp.color, {
      pattern: () => { ctx.fillStyle = '#ffffff'; ctx.fillRect(-40, R.hipY + 3.2 * s, 80, 1.8 * s); },
    });
    return;
  }
  // tutu: lilac back layer + pink front layer, sparkles
  blob(ctx, () => skirtPath(ctx, R, 6, 10, 6), '#dcc6f4', { shade: 1.2 * s, hl: 0 });
  blob(ctx, () => skirtPath(ctx, R, 3.5, 7, 5), '#f9bfd6', {
    shade: 1.2 * s,
    pattern: () => { ctx.fillStyle = '#ffffff'; const rnd = seeded(7); for (let k = 0; k < 6; k++) { ctx.beginPath(); circ(ctx, R.torsoX + (rnd() - 0.5) * 22 * s, R.waistY + 2 * s + rnd() * 7 * s, 0.7 * s); ctx.fill(); } },
  });
  blob(ctx, () => rr(ctx, R.torsoX - R.hipW / 2 - 0.6 * s, R.waistY - 0.5 * s, R.hipW + 1.2 * s, 3 * s, 1.5 * s), '#f59ac0', { shade: 0, hl: 0, lw: 1.6 });
}

const DRESS_SPEC = {
  dress_sun: { color: '#fde28e', straps: true, deco: 'daisies', sash: '#f7a35c' },
  dress_dots: { color: '#93c0f1', sleeve: { len: 0.32, puff: true }, collar: true, deco: 'dots' },
};
function paintDressBody(ctx, R, sp) {
  const s = R.s, x = R.torsoX, y = R.shoulderY;
  const pat = sp.deco === 'dots'
    ? () => { ctx.fillStyle = '#ffffff'; for (let yy = y - 4; yy < 4; yy += 5 * s) for (let xx = -30, k = 0; xx < 30; xx += 5 * s, k++) { ctx.beginPath(); circ(ctx, xx + ((Math.round((yy - y) / (5 * s)) % 2) ? 2.5 * s : 0), yy, 0.95 * s); ctx.fill(); } }
    : sp.deco === 'daisies' ? () => { const rnd = seeded(31); for (let k = 0; k < 7; k++) flower(ctx, x + (rnd() - 0.5) * 26 * s, R.waistY + 3 * s + rnd() * 9 * s, 1.2 * s, '#ffffff'); } : null;
  const top = sp.straps ? y + 3.5 * s : y;
  blob(ctx, () => skirtPath(ctx, R, sp.len ?? 9, sp.flare ?? 6.5), sp.color, { pattern: pat, shade: 1.6 * s });
  blob(ctx, () => torsoPath(ctx, R, 0.6 * s, R.waistY + 2 * s, top), sp.color, { pattern: sp.deco === 'dots' ? pat : null });
  if (sp.sash) blob(ctx, () => rr(ctx, x - R.hipW / 2 - 0.4 * s, R.waistY - 0.5 * s, R.hipW + 0.8 * s, 3 * s, 1.5 * s), sp.sash, { shade: 0, hl: 0, lw: 1.6 });
  if (sp.straps) {
    const sc = light(sp.color, 0.1);
    if (R.side) limb(ctx, () => { ctx.moveTo(x - 1 * s, top + 1 * s); ctx.lineTo(x - 0.5 * s, y + 0.3 * s); }, 2.2 * s, sc, 1.4);
    else for (const g of [-1, 1]) limb(ctx, () => { ctx.moveTo(x + g * (R.torsoW / 2 - 4 * s), top + 1 * s); ctx.lineTo(x + g * (R.torsoW / 2 - 3.5 * s), y + 0.3 * s); }, 2.2 * s, sc, 1.4);
  }
  if (sp.collar && !R.up) {
    if (R.side) blob(ctx, () => ell(ctx, x + R.torsoW * 0.22, y + 1.5 * s, 3.5 * s, 2.4 * s), '#ffffff', { shade: 0, hl: 0, lw: 1.5 });
    else for (const g of [-1, 1]) blob(ctx, () => ell(ctx, x + g * 3.2 * s, y + 1.6 * s, 3.6 * s, 2.6 * s, g * 0.3), '#ffffff', { shade: 0, hl: 0, lw: 1.5 });
  }
}

// ---------------------------------------------------------------- head, face
function eyePositions(R, eyeY) {
  const { x, y, r } = R.head;
  return R.side ? [{ x: x + 0.5 * r, y: y + eyeY * r }] : [{ x: x - 0.37 * r, y: y + eyeY * r }, { x: x + 0.37 * r, y: y + eyeY * r }];
}
function paintEyes(ctx, R, kind, eyeY = 0.1) {
  const k = R.head.r / 17, st = R.eyes;
  eyePositions(R, eyeY).forEach((p, i) => {
    // Outer corner of this eye: screen-left eye / screen-right eye, or the back of the head in
    // a side view.
    const out = R.side ? -1 : i === 0 ? -1 : 1;
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(R.side ? 0.85 : 1, 1);
    ctx.lineCap = 'round'; ctx.strokeStyle = PAL.eye; ctx.fillStyle = PAL.eye;
    const lashes = (y) => {
      if (!R.b.lashes) return;
      ctx.lineWidth = 1.1 * k; ctx.beginPath();
      ctx.moveTo(out * 1.9 * k, y); ctx.lineTo(out * 3.4 * k, y - 1.3 * k);
      ctx.moveTo(out * 0.9 * k, y - 0.5 * k); ctx.lineTo(out * 1.9 * k, y - 2.2 * k);
      ctx.stroke();
    };
    if (st === 'blink') {
      line(ctx, () => { ctx.moveTo(-2.6 * k, 0); ctx.quadraticCurveTo(0, 1.6 * k, 2.6 * k, 0); }, PAL.eye, 1.4 * k);
    } else if (st === 'happy') {
      ctx.lineWidth = 1.8 * k; ctx.beginPath(); ctx.moveTo(-2.6 * k, 0.9 * k); ctx.quadraticCurveTo(0, -3.2 * k, 2.6 * k, 0.9 * k); ctx.stroke();
      lashes(-0.6 * k);
    } else if (kind === 'sleepy' && st === 'open') {
      ctx.lineWidth = 1.8 * k; ctx.beginPath(); ctx.moveTo(-2.6 * k, -0.2 * k); ctx.quadraticCurveTo(0, 2.6 * k, 2.6 * k, -0.2 * k); ctx.stroke();
      ctx.lineWidth = 1.2 * k; ctx.beginPath(); ctx.moveTo(out * 2.4 * k, 0); ctx.lineTo(out * 3.4 * k, -0.9 * k); ctx.stroke();
    } else {
      const big = kind === 'sparkle' || st === 'wide';
      const rx = (big ? 2.8 : 2.3) * k, ry = (big ? 3.4 : 2.8) * k;
      ctx.beginPath(); ell(ctx, 0, 0, rx, ry); ctx.fill();
      lashes(-ry * 0.55);
      // Catchlights stay on the same screen side in every view.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); circ(ctx, 0.8 * k * LIGHT_X, -1.1 * k, (big ? 1.1 : 0.9) * k); ctx.fill();
      if (kind === 'sparkle') { ctx.beginPath(); circ(ctx, -0.9 * k * LIGHT_X, 1.3 * k, 0.55 * k); ctx.fill(); }
      if (st === 'wide') { ctx.lineWidth = 1 * k; ctx.strokeStyle = PAL.eye; ctx.beginPath(); ctx.moveTo(-2.5 * k, -4.6 * k); ctx.lineTo(-1.2 * k, -5.2 * k); ctx.stroke(); }
    }
    ctx.restore();
  });
}
function paintMouth(ctx, R, expr, mx, my) {
  const k = R.head.r / 17, m = R.mouth || expr;
  ctx.save(); ctx.translate(mx, my); ctx.scale(R.side ? 0.75 : 1, 1);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = PAL.eye; ctx.lineWidth = 1.5 * k;
  const tongue = (y, rx) => () => { ctx.beginPath(); ell(ctx, 0, y, rx, 1.3 * k); ctx.fillStyle = TONGUE; ctx.fill(); };
  switch (m) {
    case 'o': blob(ctx, () => ell(ctx, 0, 0.6 * k, 1.7 * k, 2.1 * k), MOUTH, { shade: 0, hl: 0, lw: 1.3 * k }); break;
    case 'open': blob(ctx, () => ell(ctx, 0, 0.8 * k, 2.6 * k, 2.4 * k), MOUTH, { shade: 0, hl: 0, lw: 1.3 * k, pattern: tongue(2.6 * k, 1.8 * k) }); break;
    case 'grin': blob(ctx, () => {
      ctx.moveTo(-3 * k, -0.6 * k); ctx.lineTo(3 * k, -0.6 * k);
      ctx.quadraticCurveTo(2.8 * k, 3.6 * k, 0, 3.6 * k); ctx.quadraticCurveTo(-2.8 * k, 3.6 * k, -3 * k, -0.6 * k); ctx.closePath();
    }, MOUTH, { shade: 0, hl: 0, lw: 1.3 * k, pattern: tongue(3.4 * k, 2 * k) }); break;
    case 'chew': case 'w':
      ctx.beginPath(); ctx.moveTo(-2.4 * k, 0); ctx.quadraticCurveTo(-1.2 * k, 1.8 * k, 0, 0.3 * k); ctx.quadraticCurveTo(1.2 * k, 1.8 * k, 2.4 * k, 0); ctx.stroke(); break;
    case 'calm':
      ctx.beginPath(); ctx.moveTo(-1.6 * k, 0.2 * k); ctx.quadraticCurveTo(0, 1.4 * k, 1.6 * k, 0.2 * k); ctx.stroke(); break;
    default:
      ctx.beginPath(); ctx.moveTo(-2.8 * k, -0.4 * k); ctx.quadraticCurveTo(0, 2.8 * k, 2.8 * k, -0.4 * k); ctx.stroke();
  }
  ctx.restore();
}
function paintCheeks(ctx, R, dy = 0.38) {
  const { x, y, r } = R.head;
  ctx.beginPath();
  if (R.side) ell(ctx, x + 0.33 * r, y + dy * r, 0.15 * r, 0.11 * r);
  else { ell(ctx, x - 0.6 * r, y + dy * r, 0.17 * r, 0.11 * r); ell(ctx, x + 0.6 * r, y + dy * r, 0.17 * r, 0.11 * r); }
  ctx.fillStyle = PAL.cheek; ctx.fill();
}

// ---------------------------------------------------------------- hair
function scallops(ctx, hx, r, xs, y, depth) {
  for (let k = 1; k < xs.length; k++) ctx.quadraticCurveTo(hx + ((xs[k - 1] + xs[k]) / 2) * r, y + depth, hx + xs[k] * r, y);
}
function paintHair(ctx, R, L, phase) {
  const st = L.hairstyle, c = L.hairColor, hat = L.hat && L.hat !== 'none';
  const { x: hx, y: hy, r } = R.head, s = R.s, sw = R.sway || 0;
  const cb = dark(c, 0.1), cd = dark(c, 0.3);
  const Rr = r * 1.08;
  const sh = (path, o) => blob(ctx, path, c, { shade: 1.6 * s, hl: 0, ...o });
  const shb = (path) => blob(ctx, path, cb, { shade: 1.4 * s, hl: 0 });
  const tie = (x, y) => blob(ctx, () => circ(ctx, x, y, 0.15 * r), PAL.pink, { shade: 0.6 * s, hl: 0, lw: 1.6 });
  const shine = () => line(ctx, () => lightArc(ctx, hx - 0.05 * r * LIGHT_X, hy - 0.05 * r, r * 0.84, Math.PI * 1.2, Math.PI * 1.42), 'rgba(255,255,255,0.42)', 0.13 * r);
  const cloud = (list, scale = 1) => union(ctx, list.map(([deg, d, cr]) => [hx + Math.cos((deg * Math.PI) / 180) * d * r, hy + Math.sin((deg * Math.PI) / 180) * d * r, cr * r * scale]), c);
  const curls = (pts) => { for (const [px, py] of pts) line(ctx, () => ctx.arc(hx + px * r, hy + py * r, 0.13 * r, 0.2, 2.6), cd, 1.1 * s); };
  const bunTop = (bx, by, br) => {
    if (st === 'emma') union(ctx, [[bx - br * 0.45, by + br * 0.15, br * 0.62], [bx + br * 0.45, by + br * 0.15, br * 0.62], [bx, by - br * 0.35, br * 0.65]], c);
    else { blob(ctx, () => circ(ctx, bx, by, br), c, { shade: 1.4 * s, hl: 0 }); line(ctx, () => ctx.arc(bx, by, br * 0.5, 3.6, 6.0), cd, 1.1 * s); }
  };
  const curly = st === 'curly' || st === 'emma', cs = st === 'emma' ? 0.62 : 0.78;

  if (R.dir === 0) {
    const cap = (drop, bang, o) => sh(() => { ctx.moveTo(hx - Rr, hy + drop); ctx.arc(hx, hy, Rr, Math.PI, TAU); ctx.lineTo(hx + Rr, hy + drop); bang(); ctx.closePath(); }, o);
    if (phase === 'back') {
      if (st === 'bob') shb(() => { const W = 1.17 * r; ctx.moveTo(hx - W, hy + 0.45 * r); ctx.lineTo(hx - W, hy); ctx.arc(hx, hy, W, Math.PI, TAU); ctx.lineTo(hx + W, hy + 0.45 * r); ctx.quadraticCurveTo(hx + W, hy + 0.76 * r, hx + 0.8 * r, hy + 0.75 * r); ctx.lineTo(hx - 0.8 * r, hy + 0.75 * r); ctx.quadraticCurveTo(hx - W, hy + 0.76 * r, hx - W, hy + 0.45 * r); ctx.closePath(); });
      else if (st === 'pigtails') for (const g of [-1, 1]) {
        const ax = hx + g * 0.9 * r, ay = hy - 0.32 * r;
        shb(() => { ctx.moveTo(ax, ay - 0.22 * r); ctx.quadraticCurveTo(hx + g * 1.85 * r, hy - 0.45 * r, hx + g * 1.5 * r + sw * 0.6, hy + 0.72 * r); ctx.quadraticCurveTo(hx + g * 1.1 * r, hy + 0.3 * r, ax, ay + 0.24 * r); ctx.closePath(); });
      }
      else if (curly) { cloud([[160, 0.95, 0.38], [195, 1.0, 0.42], [228, 1.0, 0.44], [262, 1.02, 0.44], [298, 1.0, 0.44], [332, 1.0, 0.42], [20, 0.95, 0.38], [140, 0.85, 0.3], [40, 0.85, 0.3]], cs); curls([[-1.1, -0.5], [1.05, -0.3], [-0.6, -1.15]]); }
      else if (st === 'ponytail') {
        shb(() => { ctx.moveTo(hx + 0.45 * r, hy - 0.98 * r); ctx.quadraticCurveTo(hx + 1.6 * r + sw, hy - 1.05 * r, hx + 1.52 * r + sw, hy + 0.05 * r); ctx.quadraticCurveTo(hx + 1.48 * r + sw, hy + 0.62 * r, hx + 1.22 * r + sw * 1.4, hy + 0.9 * r); ctx.quadraticCurveTo(hx + 1.2 * r, hy + 0.25 * r, hx + 0.85 * r, hy - 0.35 * r); ctx.closePath(); });
        tie(hx + 0.76 * r, hy - 0.86 * r);
      }
      return;
    }
    if (st === 'short') {
      if (!hat) sh(() => { ctx.moveTo(hx - 0.12 * r, hy - Rr + 0.15 * r); ctx.quadraticCurveTo(hx - 0.05 * r, hy - Rr - 0.42 * r, hx + 0.32 * r, hy - Rr - 0.3 * r); ctx.quadraticCurveTo(hx + 0.12 * r, hy - Rr - 0.12 * r, hx + 0.18 * r, hy - Rr + 0.18 * r); ctx.closePath(); });
      cap(0.1 * r, () => { ctx.quadraticCurveTo(hx + 1.0 * r, hy - 0.2 * r, hx + 0.72 * r, hy - 0.3 * r); scallops(ctx, hx, r, [0.72, 0.25, -0.22, -0.72], hy - 0.32 * r, 0.2 * r); ctx.quadraticCurveTo(hx - 1.0 * r, hy - 0.2 * r, hx - Rr, hy + 0.1 * r); });
    } else if (st === 'bob') {
      sh(() => {
        const W = 1.13 * r; ctx.moveTo(hx - W, hy + 0.6 * r); ctx.lineTo(hx - W, hy); ctx.arc(hx, hy, W, Math.PI, TAU); ctx.lineTo(hx + W, hy + 0.6 * r);
        ctx.quadraticCurveTo(hx + 0.98 * r, hy + 0.72 * r, hx + 0.78 * r, hy + 0.58 * r); ctx.lineTo(hx + 0.74 * r, hy - 0.05 * r);
        ctx.quadraticCurveTo(hx + 0.72 * r, hy - 0.3 * r, hx + 0.5 * r, hy - 0.3 * r); ctx.lineTo(hx - 0.5 * r, hy - 0.3 * r);
        ctx.quadraticCurveTo(hx - 0.72 * r, hy - 0.3 * r, hx - 0.74 * r, hy - 0.05 * r); ctx.lineTo(hx - 0.78 * r, hy + 0.58 * r);
        ctx.quadraticCurveTo(hx - 0.98 * r, hy + 0.72 * r, hx - W, hy + 0.6 * r); ctx.closePath();
      });
      for (const k of [-0.25, 0.1, 0.42]) line(ctx, () => { ctx.moveTo(hx + k * r, hy - 0.32 * r); ctx.lineTo(hx + k * r * 0.9, hy - 0.52 * r); }, cd, 1 * s);
    } else if (st === 'pigtails') {
      cap(0.15 * r, () => {
        ctx.quadraticCurveTo(hx + 0.92 * r, hy - 0.32 * r, hx + 0.32 * r, hy - 0.4 * r); ctx.quadraticCurveTo(hx + 0.06 * r, hy - 0.44 * r, hx, hy - 0.7 * r);
        ctx.quadraticCurveTo(hx - 0.06 * r, hy - 0.44 * r, hx - 0.32 * r, hy - 0.4 * r); ctx.quadraticCurveTo(hx - 0.92 * r, hy - 0.32 * r, hx - Rr, hy + 0.15 * r);
      });
      tie(hx - 0.98 * r, hy - 0.32 * r); tie(hx + 0.98 * r, hy - 0.32 * r);
    } else if (curly) {
      if (st === 'emma' && !hat) bunTop(hx, hy - 1.15 * r, 0.42 * r);
      const bang = (start) => {
        if (start) ctx.moveTo(hx + 1.0 * r, hy + 0.1 * r);
        ctx.quadraticCurveTo(hx + 0.95 * r, hy - 0.3 * r, hx + 0.72 * r, hy - 0.36 * r);
        scallops(ctx, hx, r, [0.72, 0.36, 0, -0.36, -0.72], hy - 0.36 * r, 0.24 * r);
        ctx.quadraticCurveTo(hx - 0.95 * r, hy - 0.3 * r, hx - 1.0 * r, hy + 0.1 * r);
      };
      blob(ctx, () => { ctx.moveTo(hx - Rr, hy + 0.1 * r); ctx.arc(hx, hy, Rr, Math.PI, TAU); ctx.lineTo(hx + Rr, hy + 0.1 * r); ctx.lineTo(hx + 1.0 * r, hy + 0.1 * r); bang(false); ctx.closePath(); }, c, { lw: 0, shade: 0, hl: 0 });
      line(ctx, () => bang(true), OUT, LW);
      curls([[-0.4, -0.75], [0.35, -0.8]]);
    } else if (st === 'ponytail') {
      cap(0.12 * r, () => { ctx.quadraticCurveTo(hx + 0.98 * r, hy - 0.25 * r, hx + 0.55 * r, hy - 0.48 * r); ctx.quadraticCurveTo(hx - 0.1 * r, hy - 0.32 * r, hx - 0.62 * r, hy - 0.06 * r); ctx.quadraticCurveTo(hx - 0.92 * r, hy + 0.06 * r, hx - Rr, hy + 0.12 * r); });
    } else if (st === 'bun') {
      if (!hat) bunTop(hx, hy - 1.02 * r, 0.4 * r);
      cap(0.08 * r, () => { ctx.quadraticCurveTo(hx + 0.95 * r, hy - 0.3 * r, hx + 0.42 * r, hy - 0.44 * r); ctx.quadraticCurveTo(hx, hy - 0.52 * r, hx - 0.42 * r, hy - 0.44 * r); ctx.quadraticCurveTo(hx - 0.95 * r, hy - 0.3 * r, hx - Rr, hy + 0.08 * r); });
      line(ctx, () => { ctx.moveTo(hx - 0.3 * r, hy - 0.62 * r); ctx.quadraticCurveTo(hx - 0.2 * r, hy - 0.9 * r, hx, hy - 1.0 * r); ctx.moveTo(hx + 0.3 * r, hy - 0.62 * r); ctx.quadraticCurveTo(hx + 0.2 * r, hy - 0.9 * r, hx, hy - 1.0 * r); }, cd, 1 * s);
    }
    if (!curly) shine();
    return;
  }

  if (R.side) {
    if (phase === 'back') return;
    const capS = (endA, back, bang, o) => sh(() => { ctx.moveTo(hx + 0.62 * r, hy - 0.4 * r); ctx.arc(hx, hy, Rr, -Math.PI * 0.3, endA, true); back(); bang(); ctx.closePath(); }, o);
    const backDef = () => { ctx.quadraticCurveTo(hx - 0.55 * r, hy + 0.75 * r, hx - 0.42 * r, hy + 0.45 * r); ctx.quadraticCurveTo(hx - 0.38 * r, hy + 0.12 * r, hx - 0.32 * r, hy - 0.08 * r); ctx.quadraticCurveTo(hx - 0.15 * r, hy - 0.25 * r, hx + 0.02 * r, hy - 0.16 * r); };
    const bangDef = () => { ctx.quadraticCurveTo(hx + 0.2 * r, hy - 0.04 * r, hx + 0.3 * r, hy - 0.24 * r); ctx.quadraticCurveTo(hx + 0.45 * r, hy - 0.1 * r, hx + 0.62 * r, hy - 0.4 * r); };
    const bangSmooth = () => { ctx.quadraticCurveTo(hx + 0.3 * r, hy - 0.35 * r, hx + 0.62 * r, hy - 0.4 * r); };
    if (st === 'pigtails') {
      shb(() => { ctx.moveTo(hx - 0.85 * r, hy - 0.45 * r); ctx.quadraticCurveTo(hx - 1.75 * r, hy - 0.35 * r, hx - 1.5 * r - sw * 0.5, hy + 0.65 * r); ctx.quadraticCurveTo(hx - 1.15 * r, hy + 0.2 * r, hx - 0.85 * r, hy - 0.05 * r); ctx.closePath(); });
    } else if (st === 'ponytail') {
      shb(() => { ctx.moveTo(hx - 0.6 * r, hy - 0.85 * r); ctx.quadraticCurveTo(hx - 1.7 * r, hy - 0.9 * r, hx - 1.55 * r - sw, hy + 0.1 * r); ctx.quadraticCurveTo(hx - 1.5 * r - sw, hy + 0.6 * r, hx - 1.25 * r - sw * 1.4, hy + 0.85 * r); ctx.quadraticCurveTo(hx - 1.2 * r, hy + 0.1 * r, hx - 0.85 * r, hy - 0.45 * r); ctx.closePath(); });
    } else if (st === 'bun' && !hat) bunTop(hx - 0.5 * r, hy - 0.95 * r, 0.38 * r);
    if (curly) {
      if (st === 'emma' && !hat) bunTop(hx - 0.45 * r, hy - 1.1 * r, 0.42 * r);
      cloud([[110, 0.95, 0.38], [145, 1.0, 0.42], [180, 1.02, 0.44], [215, 1.0, 0.44], [250, 1.0, 0.44], [285, 0.98, 0.4], [315, 0.92, 0.32]], cs);
      const bang = (start) => { if (start) ctx.moveTo(hx + 0.02 * r, hy - 0.16 * r); ctx.quadraticCurveTo(hx + 0.2 * r, hy - 0.02 * r, hx + 0.3 * r, hy - 0.26 * r); ctx.quadraticCurveTo(hx + 0.48 * r, hy - 0.12 * r, hx + 0.62 * r, hy - 0.4 * r); };
      blob(ctx, () => { ctx.moveTo(hx + 0.62 * r, hy - 0.4 * r); ctx.arc(hx, hy, Rr, -Math.PI * 0.3, -Math.PI * 1.22, true); backDef(); bang(false); ctx.closePath(); }, c, { lw: 0, shade: 0, hl: 0 });
      line(ctx, () => bang(true), OUT, LW);
      curls([[-0.9, -0.5], [-0.3, -1.05], [-1.0, 0.35]]);
      return;
    }
    if (st === 'bob') {
      capS(-Math.PI, () => { ctx.lineTo(hx - 1.1 * r, hy + 0.5 * r); ctx.quadraticCurveTo(hx - 1.08 * r, hy + 0.78 * r, hx - 0.78 * r, hy + 0.76 * r); ctx.lineTo(hx + 0.02 * r, hy + 0.64 * r); ctx.quadraticCurveTo(hx + 0.12 * r, hy + 0.4 * r, hx + 0.05 * r, hy - 0.12 * r); },
        () => { ctx.quadraticCurveTo(hx + 0.3 * r, hy - 0.26 * r, hx + 0.66 * r, hy - 0.26 * r); ctx.lineTo(hx + 0.62 * r, hy - 0.4 * r); });
    } else capS(-Math.PI * 1.22, backDef, st === 'short' || st === 'pigtails' ? bangDef : bangSmooth);
    if (st === 'short' && !hat) sh(() => { ctx.moveTo(hx - 0.25 * r, hy - Rr + 0.15 * r); ctx.quadraticCurveTo(hx - 0.2 * r, hy - Rr - 0.42 * r, hx + 0.18 * r, hy - Rr - 0.3 * r); ctx.quadraticCurveTo(hx, hy - Rr - 0.1 * r, hx + 0.05 * r, hy - Rr + 0.18 * r); ctx.closePath(); });
    if (st === 'pigtails') tie(hx - 0.92 * r, hy - 0.28 * r);
    if (st === 'ponytail') tie(hx - 0.78 * r, hy - 0.72 * r);
    shine();
    return;
  }

  // dir 1 (back of head): everything in front of the head
  if (phase === 'back') return;
  const capU = (W, hem, o) => sh(() => { ctx.moveTo(hx + W, hy + 0.3 * r); ctx.lineTo(hx + W, hy); ctx.arc(hx, hy, W, 0, Math.PI, true); ctx.lineTo(hx - W, hy + 0.3 * r); hem(); ctx.closePath(); }, o);
  const hemShort = () => { ctx.quadraticCurveTo(hx - 0.9 * r, hy + 0.6 * r, hx - 0.45 * r, hy + 0.6 * r); ctx.quadraticCurveTo(hx - 0.2 * r, hy + 0.62 * r, hx, hy + 0.8 * r); ctx.quadraticCurveTo(hx + 0.2 * r, hy + 0.62 * r, hx + 0.45 * r, hy + 0.6 * r); ctx.quadraticCurveTo(hx + 0.9 * r, hy + 0.6 * r, hx + Rr, hy + 0.3 * r); };
  if (st === 'pigtails') for (const g of [-1, 1]) {
    const ax = hx + g * 0.9 * r, ay = hy - 0.32 * r;
    shb(() => { ctx.moveTo(ax, ay - 0.22 * r); ctx.quadraticCurveTo(hx + g * 1.85 * r, hy - 0.45 * r, hx + g * 1.5 * r + sw * 0.6, hy + 0.72 * r); ctx.quadraticCurveTo(hx + g * 1.1 * r, hy + 0.3 * r, ax, ay + 0.24 * r); ctx.closePath(); });
  }
  if (curly) {
    cloud([[150, 1.0, 0.4], [185, 1.02, 0.44], [220, 1.02, 0.44], [255, 1.02, 0.44], [290, 1.02, 0.44], [325, 1.02, 0.44], [0, 1.0, 0.42], [35, 0.95, 0.36], [120, 0.82, 0.4], [60, 0.82, 0.4], [90, 0.72, 0.4]], cs);
    blob(ctx, () => { ctx.moveTo(hx + Rr, hy + 0.3 * r); ctx.lineTo(hx + Rr, hy); ctx.arc(hx, hy, Rr, 0, Math.PI, true); ctx.lineTo(hx - Rr, hy + 0.3 * r); ctx.quadraticCurveTo(hx, hy + 0.85 * r, hx + Rr, hy + 0.3 * r); ctx.closePath(); }, c, { lw: 0, shade: 0, hl: 0 });
    curls([[-0.5, -0.4], [0.4, -0.1], [-0.1, 0.3], [0.6, -0.8], [-0.7, 0.4]]);
    if (st === 'emma' && !hat) bunTop(hx, hy - 0.8 * r, 0.45 * r);
    return;
  }
  if (st === 'bob') capU(1.15 * r, () => { ctx.lineTo(hx - 1.15 * r, hy + 0.55 * r); ctx.quadraticCurveTo(hx - 1.13 * r, hy + 0.8 * r, hx - 0.8 * r, hy + 0.78 * r); ctx.lineTo(hx + 0.8 * r, hy + 0.78 * r); ctx.quadraticCurveTo(hx + 1.13 * r, hy + 0.8 * r, hx + 1.15 * r, hy + 0.55 * r); });
  else capU(Rr, hemShort);
  if (st === 'pigtails') { line(ctx, () => { ctx.moveTo(hx, hy - Rr + 1); ctx.lineTo(hx, hy + 0.55 * r); }, cd, 1.2 * s); tie(hx - 0.98 * r, hy - 0.32 * r); tie(hx + 0.98 * r, hy - 0.32 * r); }
  if (st === 'ponytail') {
    sh(() => { ctx.moveTo(hx - 0.22 * r, hy - 0.5 * r); ctx.quadraticCurveTo(hx - 0.45 * r + sw, hy + 0.3 * r, hx - 0.02 * r + sw * 1.4, hy + 1.15 * r); ctx.quadraticCurveTo(hx + 0.38 * r + sw, hy + 0.3 * r, hx + 0.22 * r, hy - 0.5 * r); ctx.closePath(); });
    tie(hx, hy - 0.55 * r);
  }
  if (st === 'bun' && !hat) bunTop(hx, hy - 0.72 * r, 0.42 * r);
  if (st === 'short' && !hat) line(ctx, () => { ctx.moveTo(hx - 0.1 * r, hy - 0.2 * r); ctx.quadraticCurveTo(hx + 0.2 * r, hy - 0.45 * r, hx + 0.05 * r, hy - 0.6 * r); }, cd, 1.1 * s);
  shine();
}

// ---------------------------------------------------------------- hats, glasses, accessories
function paintHatItem(ctx, R, id, L) {
  const { x: hx, y: hy, r } = R.head, s = R.s;
  const ox = R.side ? 0.05 * r : 0;
  if (id === 'field_hat') return explorerHat(ctx, R);
  if (id === 'chef_hat') return chefHat(ctx, R);
  if (id === 'hat_sun') {
    const straw = '#f6dca0', by = hy - 0.5 * r, cw = 0.7 * r, ct = hy - 1.3 * r;
    blob(ctx, () => ell(ctx, hx + ox, by, 1.55 * r, R.side ? 0.3 * r : 0.42 * r), straw, { shade: 1.4 * s });
    line(ctx, () => ell(ctx, hx + ox, by - 0.02 * r, 1.25 * r, R.side ? 0.22 * r : 0.33 * r), dark(straw, 0.15), 0.9 * s);
    const crown = () => { ctx.moveTo(hx + ox - cw, by); ctx.lineTo(hx + ox - cw, by - 0.25 * r); ctx.ellipse(hx + ox, by - 0.25 * r, cw, by - 0.25 * r - ct, 0, Math.PI, TAU); ctx.lineTo(hx + ox + cw, by); ctx.ellipse(hx + ox, by, cw, 0.2 * r, 0, 0, Math.PI); ctx.closePath(); };
    blob(ctx, crown, straw, { pattern: () => line(ctx, () => ctx.ellipse(hx + ox, by - 0.1 * r, cw, 0.2 * r, 0, 0, Math.PI), PAL.pink, 0.24 * r) });
    if (R.up) for (const g of [-1, 1]) limb(ctx, () => { ctx.moveTo(hx + g * 0.12 * r, by + 0.1 * r); ctx.quadraticCurveTo(hx + g * 0.2 * r, by + 0.4 * r, hx + g * 0.38 * r + (R.sway || 0), by + 0.75 * r); }, 2.2 * s, PAL.pink, 1.4);
    // The ribbon bow sits on the wearer's left: seen from the front, the back and the left
    // view; hidden behind the crown in the right view.
    else if (!R.side || R.fx < 0) { const bx = hx + ox + (R.side ? -0.55 : 0.6) * cw; for (const g of [-1, 1]) blob(ctx, () => ell(ctx, bx + g * 2.2 * s, by - 0.1 * r, 2.2 * s, 1.5 * s, g * 0.4), PAL.pink, { shade: 0, hl: 0, lw: 1.3 }); }
  } else if (id === 'cap_red') {
    const red = '#f07c7a';
    const dome = () => { ctx.moveTo(hx + ox - 1.05 * r, hy - 0.22 * r); ctx.ellipse(hx + ox, hy - 0.25 * r, 1.05 * r, 0.95 * r, 0, Math.PI, TAU); ctx.quadraticCurveTo(hx + ox, hy - 0.05 * r, hx + ox - 1.05 * r, hy - 0.22 * r); ctx.closePath(); };
    if (R.up) blob(ctx, dome, red, {});
    else blob(ctx, dome, red, {});
    line(ctx, () => { ctx.moveTo(hx + ox, hy - 1.18 * r); ctx.quadraticCurveTo(hx + ox - 0.55 * r, hy - 0.8 * r, hx + ox - 0.55 * r, hy - 0.2 * r); ctx.moveTo(hx + ox, hy - 1.18 * r); ctx.quadraticCurveTo(hx + ox + 0.55 * r, hy - 0.8 * r, hx + ox + 0.55 * r, hy - 0.2 * r); }, dark(red, 0.2), 1 * s);
    blob(ctx, () => circ(ctx, hx + ox, hy - 1.2 * r, 0.12 * r), dark(red, 0.1), { shade: 0, hl: 0, lw: 1.3 });
    if (R.up) {
      blob(ctx, () => { ctx.moveTo(hx - 0.32 * r, hy - 0.16 * r); ctx.ellipse(hx, hy - 0.16 * r, 0.32 * r, 0.26 * r, 0, Math.PI, TAU); ctx.closePath(); }, L ? L.hairColor : '#9b6b4a', { shade: 0, hl: 0, lw: 1.5 });
    } else if (R.side) {
      blob(ctx, () => { ctx.moveTo(hx + 0.55 * r, hy - 0.35 * r); ctx.quadraticCurveTo(hx + 1.2 * r, hy - 0.4 * r, hx + 1.5 * r, hy - 0.2 * r); ctx.quadraticCurveTo(hx + 1.1 * r, hy - 0.06 * r, hx + 0.6 * r, hy - 0.16 * r); ctx.closePath(); }, dark(red, 0.1), { shade: 0.8 * s, hl: 0 });
    } else {
      blob(ctx, () => circ(ctx, hx, hy - 0.68 * r, 0.22 * r), '#ffffff', { shade: 0, hl: 0, lw: 1.4, pattern: () => { ctx.beginPath(); starPath(ctx, hx, hy - 0.68 * r, 0.16 * r, 0.07 * r); ctx.fillStyle = PAL.yellow; ctx.fill(); } });
      blob(ctx, () => { ctx.moveTo(hx - 0.85 * r, hy - 0.22 * r); ctx.quadraticCurveTo(hx, hy + 0.05 * r, hx + 0.85 * r, hy - 0.22 * r); ctx.quadraticCurveTo(hx, hy - 0.16 * r, hx - 0.85 * r, hy - 0.22 * r); ctx.closePath(); }, dark(red, 0.1), { shade: 0, hl: 0 });
    }
  } else if (id === 'beanie_purple') {
    const pur = '#c3a3ea', px = hx + (R.side ? -0.15 * r : 0);
    blob(ctx, () => { ctx.moveTo(hx + ox - 1.08 * r, hy - 0.3 * r); ctx.ellipse(hx + ox, hy - 0.3 * r, 1.08 * r, 0.9 * r, 0, Math.PI, TAU); ctx.closePath(); }, pur, {});
    line(ctx, () => { for (const k of [-0.5, 0, 0.5]) { ctx.moveTo(hx + ox + k * r, hy - 0.45 * r); ctx.quadraticCurveTo(hx + ox + k * 0.8 * r, hy - 0.9 * r, hx + ox + k * 0.3 * r, hy - 1.12 * r); } }, dark(pur, 0.15), 1 * s);
    blob(ctx, () => circ(ctx, px, hy - 1.18 * r, 0.3 * r), light(pur, 0.35), { shade: 1 * s });
    blob(ctx, () => rr(ctx, hx + ox - 1.12 * r, hy - 0.52 * r, 2.24 * r, 0.42 * r, 0.2 * r), dark(pur, 0.1), { shade: 0.8 * s, hl: 0,
      pattern: () => line(ctx, () => { for (let k = -1; k <= 1.01; k += 0.2) { ctx.moveTo(hx + ox + k * r, hy - 0.5 * r); ctx.lineTo(hx + ox + k * r, hy - 0.12 * r); } }, dark(pur, 0.25), 0.9 * s) });
  } else if (id === 'crown_flower') {
    const cy = hy - 0.62 * r, ex = R.side ? 0.85 * r : 1.0 * r, ey = 0.32 * r;
    const cols = ['#f59ac0', '#ffffff', '#f7d859', '#c9a8e8', '#9fcbea', '#f7a35c', '#ffffff'];
    const pts = cols.map((col, i) => { const a = -Math.PI / 2 + (i * TAU) / 7 + 0.2; return { x: hx + ox + Math.cos(a) * ex, y: cy + Math.sin(a) * ey, front: Math.sin(a) > -0.2, col }; });
    const vine = (a0, a1) => line(ctx, () => ctx.ellipse(hx + ox, cy, ex, ey, 0, a0, a1), '#86c372', 1.8 * s);
    vine(Math.PI, TAU);
    for (const p of pts) if (!p.front) flower(ctx, p.x, p.y, 0.13 * r, p.col);
    vine(0, Math.PI);
    for (const p of pts) if (p.front) { blob(ctx, () => ell(ctx, p.x + 0.15 * r, p.y + 0.02 * r, 0.12 * r, 0.06 * r, 0.5), PAL.leaf, { shade: 0, hl: 0, lw: 1 }); flower(ctx, p.x, p.y, 0.15 * r, p.col); }
  }
}
function paintGlassesItem(ctx, R, id) {
  if (R.up) return;
  const { x: hx, y: hy, r } = R.head, s = R.s;
  const eyes = eyePositions(R, 0.1);
  const star = id === 'sunglasses_star';
  const frame = star ? '#f27fae' : '#7e6a8c';
  const lens = star ? 'rgba(92,68,110,0.72)' : 'rgba(220,240,255,0.35)';
  const gr = 0.27 * r;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = frame; ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  if (R.side) { ctx.moveTo(eyes[0].x - gr, eyes[0].y - 0.05 * r); ctx.lineTo(hx - 0.15 * r, hy - 0.02 * r); }
  else {
    ctx.moveTo(eyes[0].x + gr * 0.9, eyes[0].y - 0.08 * r); ctx.quadraticCurveTo(hx, eyes[0].y - 0.22 * r, eyes[1].x - gr * 0.9, eyes[1].y - 0.08 * r);
    ctx.moveTo(eyes[0].x - gr, eyes[0].y - 0.05 * r); ctx.lineTo(hx - 0.98 * r, hy - 0.02 * r);
    ctx.moveTo(eyes[1].x + gr, eyes[1].y - 0.05 * r); ctx.lineTo(hx + 0.98 * r, hy - 0.02 * r);
  }
  ctx.stroke();
  for (const e of eyes) {
    const k = R.side ? 0.8 : 1;
    const path = () => { if (star) { ctx.save(); ctx.translate(e.x, e.y); ctx.scale(k, 1); starPath(ctx, 0, 0, 0.36 * r, 0.19 * r); ctx.restore(); } else ell(ctx, e.x, e.y, gr * k, gr); };
    ctx.beginPath(); path(); ctx.fillStyle = lens; ctx.fill(); ctx.lineWidth = 1.5 * s; ctx.strokeStyle = frame; ctx.stroke();
    line(ctx, () => lightArc(ctx, e.x, e.y, gr * 0.6, 3.6, 4.4), 'rgba(255,255,255,0.8)', 1 * s);
  }
  ctx.restore();
}
function paintScarf(ctx, R, col, stripe) {
  const s = R.s, x = R.torsoX, y = R.shoulderY, w = R.torsoW / 2 + 1 * s;
  const pat = () => { ctx.fillStyle = stripe; for (let xx = x - w; xx < x + w + 8 * s; xx += 4 * s) ctx.fillRect(xx, y - 20, 1.6 * s, 50); };
  const tailRect = (tx, ty, ang) => () => { ctx.save(); ctx.translate(tx, ty); ctx.rotate(ang); rr(ctx, -2.8 * s, 0, 5.6 * s, 11 * s, 2.4 * s); ctx.restore(); };
  const fl = R.anim === 'walk' || R.anim === 'carry_walk' ? (R.frame % 2 ? 0.25 : 0) : 0;
  if (R.side) blob(ctx, tailRect(x - R.torsoW * 0.3, y + 0.5 * s, 0.9 + fl), col, { shade: 1 * s, hl: 0, pattern: () => { ctx.fillStyle = stripe; ctx.fillRect(x - 40, y + 8 * s, 40, 1.6 * s); } });
  blob(ctx, () => rr(ctx, x - w, y - 2.5 * s, 2 * w, 6.5 * s, 3.2 * s), col, { shade: 1.2 * s, hl: 0.8 * s, pattern: pat });
  if (!R.side) {
    const tx = x + (R.up ? -3 : 4) * s;
    blob(ctx, tailRect(tx, y + 2 * s, R.up ? 0.08 : -0.08), col, { shade: 1 * s, hl: 0, pattern: () => { ctx.fillStyle = stripe; ctx.fillRect(tx - 10, y + 6 * s, 20, 1.6 * s); ctx.fillRect(tx - 10, y + 9.5 * s, 20, 1.6 * s); } });
    if (!R.up) blob(ctx, () => ell(ctx, tx, y + 1.6 * s, 3 * s, 2.6 * s), col, { shade: 0.8 * s, hl: 0 });
  }
}
/** Hair bow worn on the child's left. In the left view it is on the near side of the head;
 *  in the right view it is on the far side, so only its top peeks out behind the head
 *  (painted in the back pass, before the head). */
function paintBow(ctx, R, hat) {
  const { x: hx, y: hy, r } = R.head, s = R.s;
  let bx, by;
  if (R.side && R.fx < 0) { bx = hx - (hat ? 0.5 : 0.08) * r; by = hy - (hat ? 0.3 : 0.78) * r; }
  else if (R.side) { bx = hx - 0.3 * r; by = hy - 1.02 * r; }
  else { const g = R.up ? -1 : 1; bx = hx + g * (hat ? 0.98 : 0.62) * r; by = hy - (hat ? 0.18 : 0.8) * r; }
  const col = '#f59ac0';
  ctx.save(); ctx.translate(bx, by); ctx.rotate(-0.25);
  for (const g of [-1, 1]) blob(ctx, () => { ctx.moveTo(0, 0); ctx.quadraticCurveTo(g * 4 * s, -5 * s, g * 6.5 * s, -2.5 * s); ctx.quadraticCurveTo(g * 7.5 * s, 1 * s, g * 6 * s, 3 * s); ctx.quadraticCurveTo(g * 3.5 * s, 3.5 * s, 0, 0); ctx.closePath(); }, col, { shade: 1 * s, hl: 0.8 * s, lw: 1.8 });
  blob(ctx, () => circ(ctx, 0, 0, 2 * s), dark(col, 0.1), { shade: 0, hl: 0, lw: 1.6 });
  ctx.restore();
}
function paintCape(ctx, R, phase) {
  const s = R.s, x = R.torsoX, y = R.shoulderY, tw = R.torsoW, red = '#ef6f6c';
  const bottom = Math.min(R.legs[0].foot.y, R.legs[1].foot.y) - 5 * s - (R.sit ? 0 : 0);
  const fl = R.anim === 'walk' || R.anim === 'carry_walk' ? (R.frame % 2 ? 2.5 : 0.5) * s : 0;
  if (phase === 'up') {
    blob(ctx, () => {
      ctx.moveTo(x - tw / 2 + 1 * s, y + 0.5 * s); ctx.lineTo(x + tw / 2 - 1 * s, y + 0.5 * s);
      ctx.quadraticCurveTo(x + tw / 2 + 4 * s, y + 12 * s, x + tw / 2 + 6 * s + fl, bottom);
      ctx.quadraticCurveTo(x + tw / 4, bottom + 2.5 * s, x, bottom); ctx.quadraticCurveTo(x - tw / 4, bottom + 2.5 * s, x - tw / 2 - 6 * s + fl, bottom);
      ctx.quadraticCurveTo(x - tw / 2 - 4 * s, y + 12 * s, x - tw / 2 + 1 * s, y + 0.5 * s); ctx.closePath();
    }, red, { shade: 1.8 * s });
    blob(ctx, () => starPath(ctx, x, y + 12 * s, 4.5 * s, 2 * s), PAL.yellow, { shade: 0, hl: 0, lw: 1.5 });
    blob(ctx, () => rr(ctx, x - tw / 2 + 1 * s, y - 1 * s, tw - 2 * s, 3 * s, 1.5 * s), dark(red, 0.1), { shade: 0, hl: 0, lw: 1.6 });
  } else if (phase === 'back') {
    if (R.side) {
      blob(ctx, () => {
        ctx.moveTo(x + 1 * s, y + 0.5 * s);
        ctx.quadraticCurveTo(x - tw * 0.6 - 6 * s, y + 8 * s, x - tw * 0.5 - 11 * s - fl * 1.5, bottom - 2 * s);
        ctx.quadraticCurveTo(x - tw * 0.4 - 4 * s, bottom + 1 * s, x - 1 * s, bottom - 1 * s);
        ctx.quadraticCurveTo(x - 1 * s, y + 10 * s, x + 1 * s, y + 0.5 * s); ctx.closePath();
      }, red, { shade: 1.6 * s });
    } else {
      blob(ctx, () => {
        ctx.moveTo(x - tw / 2 + 2 * s, y + 0.5 * s); ctx.lineTo(x + tw / 2 - 2 * s, y + 0.5 * s);
        ctx.quadraticCurveTo(x + tw / 2 + 5 * s, y + 12 * s, x + tw / 2 + 7 * s, bottom);
        ctx.quadraticCurveTo(x, bottom + 3 * s, x - tw / 2 - 7 * s, bottom);
        ctx.quadraticCurveTo(x - tw / 2 - 5 * s, y + 12 * s, x - tw / 2 + 2 * s, y + 0.5 * s); ctx.closePath();
      }, dark(red, 0.12), { shade: 1.4 * s, hl: 0 });
    }
  } else {
    // front clasp
    if (R.side) blob(ctx, () => circ(ctx, x + R.torsoW * 0.25, y + 1.5 * s, 1.8 * s), PAL.yellow, { shade: 0, hl: 0, lw: 1.5 });
    else {
      for (const g of [-1, 1]) blob(ctx, () => { ctx.moveTo(x + g * 1 * s, y + 0.5 * s); ctx.lineTo(x + g * (tw / 2 - 1 * s), y - 0.5 * s); ctx.lineTo(x + g * (tw / 2 - 3 * s), y + 3.5 * s); ctx.closePath(); }, red, { shade: 0, hl: 0, lw: 1.6 });
      blob(ctx, () => circ(ctx, x, y + 1.5 * s, 2 * s), PAL.yellow, { shade: 0, hl: 0, lw: 1.5 });
    }
  }
}
function paintBackpackItem(ctx, R, id, phase, colOverride) {
  const s = R.s, x = R.torsoX, y = R.shoulderY, tw = R.torsoW;
  const bear = id === 'bag_bear';
  const col = colOverride || (bear ? '#c99a72' : '#8fb8ec');
  const ear = (ex, ey, er) => { blob(ctx, () => circ(ctx, ex, ey, er), col, { shade: 0.8 * s, hl: 0 }); ctx.beginPath(); circ(ctx, ex, ey, er * 0.5); ctx.fillStyle = light(col, 0.35); ctx.fill(); };
  if (phase === 'back') {
    if (R.side) {
      const bx = x - tw / 2 - 7 * s, by = y + 1 * s;
      if (bear) ear(bx + 2.5 * s, by + 1 * s, 2.8 * s);
      blob(ctx, () => rr(ctx, bx, by, 10 * s, 17 * s, 4 * s), col, { shade: 1.4 * s });
      blob(ctx, () => rr(ctx, bx - 1.2 * s, by + 8 * s, 5 * s, 7 * s, 2 * s), dark(col, 0.08), { shade: 0, hl: 0, lw: 1.5 });
    } else {
      if (bear) for (const g of [-1, 1]) ear(x + g * (tw / 2 - 0.5 * s), y - 0.5 * s, 3.2 * s);
      else line(ctx, () => { ctx.moveTo(x - 3 * s, y + 2 * s); ctx.quadraticCurveTo(x, y - 5 * s, x + 3 * s, y + 2 * s); }, OUT, 2.4 * s);
      blob(ctx, () => rr(ctx, x - tw / 2 - 2 * s, y + 1 * s, tw + 4 * s, 18 * s, 5 * s), dark(col, 0.1), { shade: 1 * s, hl: 0 });
    }
  } else if (phase === 'straps') {
    const sc = dark(col, 0.25);
    if (R.side) limb(ctx, () => { ctx.moveTo(x - tw * 0.4, y + 0.5 * s); ctx.quadraticCurveTo(x + tw * 0.15, y - 0.5 * s, x + tw * 0.3, y + 11 * s); }, 2.4 * s, sc, 1.5);
    else for (const g of [-1, 1]) limb(ctx, () => { ctx.moveTo(x + g * (tw / 2 - 4 * s), y + 0.3 * s); ctx.lineTo(x + g * (tw / 2 - 3 * s), y + 12 * s); }, 2.4 * s, sc, 1.5);
  } else {
    const bw = tw + 2 * s, bh = 19 * s, bx = x - bw / 2, by = y + 2 * s;
    for (const g of [-1, 1]) limb(ctx, () => { ctx.moveTo(x + g * (tw / 2 - 4 * s), y - 0.5 * s); ctx.lineTo(x + g * (tw / 2 - 4 * s), by + 3 * s); }, 2.4 * s, dark(col, 0.25), 1.5);
    if (bear) { ear(bx + 3 * s, by + 1.5 * s, 3.3 * s); ear(bx + bw - 3 * s, by + 1.5 * s, 3.3 * s); }
    blob(ctx, () => rr(ctx, bx, by, bw, bh, 6 * s), col, { shade: 1.8 * s });
    if (bear) {
      ctx.fillStyle = PAL.eye; ctx.beginPath(); circ(ctx, x - 3.6 * s, by + 7 * s, 1.1 * s); circ(ctx, x + 3.6 * s, by + 7 * s, 1.1 * s); ctx.fill();
      blob(ctx, () => ell(ctx, x, by + 11 * s, 3.8 * s, 2.8 * s), light(col, 0.45), { shade: 0, hl: 0, lw: 1.4 });
      ctx.fillStyle = PAL.eye; ctx.beginPath(); ell(ctx, x, by + 10 * s, 1.3 * s, 0.9 * s); ctx.fill();
      ctx.beginPath(); ell(ctx, x - 5.5 * s, by + 10 * s, 1.5 * s, 1 * s); ell(ctx, x + 5.5 * s, by + 10 * s, 1.5 * s, 1 * s); ctx.fillStyle = PAL.cheek; ctx.fill();
    } else {
      blob(ctx, () => starPath(ctx, x, by + 8 * s, 5 * s, 2.3 * s), PAL.yellow, { shade: 0, hl: 0, lw: 1.5 });
      blob(ctx, () => rr(ctx, bx + 3 * s, by + bh - 6 * s, bw - 6 * s, 4.5 * s, 2 * s), dark(col, 0.08), { shade: 0, hl: 0, lw: 1.4 });
    }
  }
}

// ---------------------------------------------------------------- player layers
export function layerBackItems(ctx, R, item, L) {
  if (L.accessory === 'cape_hero' && !R.up) paintCape(ctx, R, 'back');
  if (L.backpack !== 'none' && !R.up) paintBackpackItem(ctx, R, L.backpack, 'back');
  if (L.accessory === 'bow_pink' && farSideBow(R) && L.hat === 'none') paintBow(ctx, R, false);
  if (!R.approvedHair) paintHair(ctx, R, L, 'back');
}
const farSideBow = (R) => R.side && R.fx > 0;
export function layerBody(ctx, R, skin) {
  paintLegs(ctx, R, skin);
  blob(ctx, () => torsoPath(ctx, R), skin, { shade: 0, hl: 0 });
}
export function layerShoes(ctx, R, item, L) { for (const i of [0, 1]) paintShoe(ctx, R, i, item, L.skin); }
export function layerBottom(ctx, R, item) { if (item && item !== 'none') paintBottomItem(ctx, R, item); }
export function layerDress(ctx, R, item, L) {
  const sp = DRESS_SPEC[item] || DRESS_SPEC.dress_sun, sl = topSleeve(sp);
  armPass(ctx, R, 'back', L.skin, sl);
  paintDressBody(ctx, R, sp);
  armPass(ctx, R, 'front', L.skin, sl);
}
export function layerTop(ctx, R, item, L) {
  const sp = TOP_SPEC[item] || TOP_SPEC.tee_sun, sl = topSleeve(sp);
  if (sp.hood && !R.up) hood(ctx, R, sp.color);
  armPass(ctx, R, 'back', L.skin, sl);
  paintTopGarment(ctx, R, sp);
  if (sp.hood && R.up) hood(ctx, R, sp.color);
  armPass(ctx, R, 'front', L.skin, sl);
}
export function layerBackpackStraps(ctx, R, item) { if (item && item !== 'none' && !R.up) paintBackpackItem(ctx, R, item, 'straps'); }
export function layerHead(ctx, R, skin) {
  const { x, y, r } = R.head;
  if (!R.side) for (const g of [-1, 1]) blob(ctx, () => ell(ctx, x + g * 0.97 * r, y + 0.12 * r, 0.19 * r, 0.24 * r), skin, { shade: 0, hl: 0 });
  blob(ctx, () => ell(ctx, x, y, r * 1.03, r * 0.97), skin, { shade: 2.6 * R.s, hl: 2 * R.s });
}
export function layerFace(ctx, R, item, L) {
  if (R.up) return;
  const { x, y, r } = R.head;
  if (R.side) {
    blob(ctx, () => ell(ctx, x - 0.14 * r, y + 0.16 * r, 0.14 * r, 0.18 * r), L.skin, { shade: 0, hl: 0, lw: 1.6 });
  }
  paintCheeks(ctx, R);
  paintEyes(ctx, R, L.eyes);
  paintMouth(ctx, R, L.expression, R.side ? x + 0.7 * r : x, y + 0.46 * r);
}
export function layerHairFront(ctx, R, item, L) { paintHair(ctx, R, L, 'front'); }
export function layerGlasses(ctx, R, item) { if (item && item !== 'none') paintGlassesItem(ctx, R, item); }
export function layerHat(ctx, R, item, L) { if (item && item !== 'none') paintHatItem(ctx, R, item, L); }
export function layerHands(ctx, R, item, L) {
  const sp = DRESS_SPEC[item] || TOP_SPEC[item] || null;
  armPass(ctx, R, 'over', L.skin, sp ? topSleeve(sp) : null);
}
export function layerAccessory(ctx, R, item, L) {
  if (item === 'berry_scarf') paintScarf(ctx, R, '#b86880', '#f5c9b8');
  else if (item === 'garden_bandana') bandana(ctx, R);
  else if (item === 'scarf_teal') paintScarf(ctx, R, '#5ec2b5', '#e4f8f2');
  else if (item === 'bow_pink' && !farSideBow(R)) paintBow(ctx, R, L.hat !== 'none');
  else if (item === 'cape_hero') paintCape(ctx, R, R.up ? 'up' : 'front');
}
export function layerBackpackTop(ctx, R, item) { if (item && item !== 'none' && R.up) paintBackpackItem(ctx, R, item, 'top'); }

/**
 * Paint one rigged view. Side poses are written facing right; the left view (R.fx = -1) is painted
 * in a mirrored frame with LIGHT_X compensating lighting, so the left view keeps top-left light,
 * screen-consistent highlights and its own near-side details instead of being a flipped sprite.
 */
function inView(ctx, R, paint) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (R.fx < 0) { ctx.scale(-1, 1); LIGHT_X = -1; }
  const previousInk = OUT, previousWidth = LW;
  if (R.resident || R.b === storyBuild || R.b === storyTurnBuild) { OUT = '#705344'; LW = .88 * R.s; }
  try { paint(); } finally { LIGHT_X = 1; OUT = previousInk; LW = previousWidth; ctx.restore(); }
}

function paintPlayerRig(ctx, L, R, opt = {}) {
  inView(ctx, R, () => {
    if (!opt.noShadow) paintShadow(ctx, R);
    layerBackItems(ctx, R, null, L);
    if (opt.approved) {
      const jawX = R.head.x - (R.side ? 1 : 0);
      const jawY = R.head.y + 5;
      const collarY = R.shoulderY + 2;
      const halfWidth = R.side ? 3.9 : 4.1;
      blob(ctx, () => {
        ctx.moveTo(jawX - halfWidth, jawY);
        ctx.lineTo(jawX + halfWidth, jawY);
        ctx.quadraticCurveTo(jawX + halfWidth - .4, collarY - 1, R.torsoX + halfWidth + .5, collarY);
        ctx.lineTo(R.torsoX - halfWidth - .5, collarY);
        ctx.quadraticCurveTo(jawX - halfWidth + .4, collarY - 1, jawX - halfWidth, jawY);
        ctx.closePath();
      }, L.skin, { shade: .45, hl: 0, lw: .5 });
    }
    layerBody(ctx, R, L.skin, L);
    layerShoes(ctx, R, L.shoes, L);
    if (L.dress !== 'none') layerDress(ctx, R, L.dress, L);
    else { layerBottom(ctx, R, L.bottom, L); layerTop(ctx, R, L.top, L); }
    layerBackpackStraps(ctx, R, L.backpack, L);
    if (opt.approved) {
      const expr = R.anim==='surprised' ? 'surprised' : R.anim==='happy' ? 'happy'
        : L.expression==='grin' ? 'excited' : L.expression==='calm' ? 'thinking' : 'neutral';
      const head=approvedHead(L,DIRS[R.dir],expr,R.approvedHair);
      ctx.save();
      // The master has an independently illustrated left profile.
      if(R.fx<0)ctx.scale(-1,1);
      if(head)ctx.drawImage(head,(R.fx*R.head.x)-152*72/603,
        R.head.y-141*72/603,304*72/603,292*72/603);
      ctx.restore();
      if(!R.approvedHair)layerHairFront(ctx,R,null,L);
    } else {
      layerHead(ctx,R,L.skin,L);layerFace(ctx,R,null,L);layerHairFront(ctx,R,null,L);
    }
    if (R.crop && !R.up) {
      const {x,y} = R.cropCenter;
      ctx.save(); ctx.translate(x-9, y-10);
      if (R.crop.startsWith('obj.')) picture(ctx, R.crop, 18);
      else paintProduce(ctx, R.crop, 18);
      ctx.restore();
    }
    layerGlasses(ctx, R, L.glasses, L);
    layerHat(ctx, R, L.hat, L);
    opt.held?.(ctx);
    layerHands(ctx, R, L.dress !== 'none' ? L.dress : L.top, L);
    layerAccessory(ctx, R, L.accessory, L);
    layerBackpackTop(ctx, R, L.backpack, L);
  });
}

/** Base-body build for a look (boy / girl). */
export const buildFor = (L) => BODY_BUILDS[L.body] || CHILD;

// Starting wardrobe combinations used by the developer art previews.
export const sheetLooks = {
  boy: { ...DEFAULT_OUTFIT, bottom: 'shorts_red' },
  girl: { ...DEFAULT_OUTFIT, body: 'girl', hairstyle: 'pigtails', haircolor: 'dark',
    eyes: 'sparkle', top: 'tee_stripe', bottom: 'skirt_pink', accessory: 'bow_pink' },
};
const storyBuild=mkBuild({s:.81, headR:12.4, headY:-56, shoulderY:-42, hipY:-23,
  torsoW:14.6,hipW:16.5,legGap:3.15,legW:4.4,armW:3.9,armLen:17.8,handR:2.2,footW:7,footH:4.1});

const storyTurnBuild = { ...storyBuild, shoulderY: storyBuild.shoulderY - 2.2 };

function storyPose(outfit,dir,anim,frame){
  const L=resolveLook(outfit);
  if(L.skinId==='skin2')L.skin='#ffe1cd';
  L.skinShade=dark(L.skin,.15);L.skinDeep=dark(L.skin,.25);
  L.hairShade=dark(L.hairColor,.32);L.hairLight=light(L.hairColor,.26);
  const frontPose = dir === 0 || [3, 4, 5, 6].includes(anim) || (dir === 1 && anim === 10);
  const R=rigFor(dir,anim,frame,frontPose ? storyBuild : storyTurnBuild);
  R.head.y -= frontPose ? 2.2 : .3;
  if (!TOP_SPEC[L.top]?.hood) R.head.y += 1;
  R.approvedHair=L.hairstyle===(L.body==='boy'?'short':'pigtails');
  return {L,R};
}

export function paintPlayer(ctx, outfit, dir, anim, frame, crop = null) {
  // Activity equipment and animation alter the pose. Every garment follows its equipped slot.
  const {L,R}=storyPose(outfit,dir,anim,frame);
  if (crop) {
    R.crop = crop;
    R.cropCenter = { x: R.side ? 11 : 0, y: R.shoulderY + 11 };
    for (const [i, arm] of R.arms.entries()) {
      arm.hand = { x: R.cropCenter.x + (i ? 1 : -1) * (R.side ? 3 : 6), y: R.cropCenter.y + 3 };
      // In profile the upper arm hangs down before the forearm reaches the grip.
      arm.el = R.side
        ? { x: arm.sh.x + (arm.hand.x - arm.sh.x) * .22, y: arm.hand.y + 1.5 * R.s }
        : elbowFor(arm.sh, arm.hand, R.b.armLen, { x: i ? 1 : -1, y: 1 });
      arm.layer = R.up || (R.side && !i) ? 'back' : 'over';
    }
  }
  paintPlayerRig(ctx,L,R,{noShadow:true,approved:true});
}

/** Paint the child at the west bank and return the rod tip in local coordinates. */
export function paintFishingPlayer(ctx, outfit, stage, progress, clock) {
  const { L, R } = storyPose(outfit, 2, 0, 0);
  if (stage === 'choose' || stage === 'done') {
    paintPlayerRig(ctx, L, R, { noShadow: true, approved: true });
    return null;
  }
  const release = stage === 'releasing' ? Math.sin(Math.PI * progress) : 0;
  const crank = stage === 'reeling' ? Math.sin(progress * TAU * 2) : 0;
  const swing = stage === 'casting' ? Math.sin(Math.PI * progress) : 0;
  const showing = stage === 'observe' || stage === 'identified' || stage === 'releasing';
  const angle = showing ? -.54
    : stage === 'casting' ? -.43 - 1.07 * swing + .27 * progress
    : stage === 'ready' ? -.43 : stage === 'reeling' ? -.23 - .15 * crank : -.16 + .018 * Math.sin(clock * 2.7);
  const [far, near] = R.arms;
  near.hand = { x: (showing ? 14 : 12) + 3.5 * release + 1.5 * crank - 2 * swing,
    y: R.shoulderY + 15 - 6 * swing + 5.5 * release - 2 * crank };
  near.el = { x: near.sh.x + (near.hand.x - near.sh.x) * .32, y: near.hand.y + 3 };
  near.layer = 'over';

  // In profile, the free arm stays behind the torso while the near hand leads the cast.
  far.hand = { x: R.torsoX, y: R.shoulderY + (16 - 2 * swing) * R.s };
  far.el = { x: far.sh.x - 1.5 * R.s, y: R.shoulderY + 11 * R.s };
  far.layer = 'back';
  R.head.x += 1.4 * release;
  R.head.y += 2.4 * release;
  if (showing) {
    paintPlayerRig(ctx, L, R, { noShadow: true, approved: true });
    return null;
  }
  const {x, y} = near.hand;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const tip = { x: x + 40 * dx, y: y + 40 * dy + 2.6 * crank };
  const held = (c) => {
    const shaft = () => {
      c.moveTo(x - dx * 7, y - dy * 7);
      c.lineTo(x, y);
      c.quadraticCurveTo(x + 23 * dx, y + 23 * dy, tip.x, tip.y);
    };
    line(c, shaft, '#71513d', 2.25);
    line(c, shaft, '#c89564', 1.32);
    blob(c, () => ell(c, x - 3.4 * dx, y - 3.4 * dy + 3, 2.3, 2.1), '#789a9b', { shade: .45, lw: .66 });
  };
  paintPlayerRig(ctx, L, R, { noShadow: true, approved: true, held });
  return tip;
}

// The clinic chairs and home sofa face the camera. Keep the hips fixed as the feet idle.
export function paintSeatedPlayer(ctx, outfit, frame) {
  const { L, R } = storyPose(outfit, 0, 10, 0);
  const cushionY = R.hipY + 2;
  for (const [i, leg] of R.legs.entries()) {
    const side = i ? 1 : -1;
    leg.knee = { x: side * 5.6, y: cushionY + 3 };
    leg.foot = { x: side * 5, y: cushionY + 13 + (i === frame ? 1 : 0) };
    const arm = R.arms[i];
    arm.hand = { x: side * 3.8, y: cushionY - 3 };
    arm.el = elbowFor(arm.sh, arm.hand, R.b.armLen, { x: side, y: 1 });
    arm.layer = 'over';
  }
  ctx.save();
  ctx.translate(0, -cushionY);
  paintPlayerRig(ctx, L, R, { noShadow: true, approved: true });
  ctx.restore();
}

// Origin is the point where the pelvis rests on the chute or board.
export function paintRidePose(ctx, outfit, kind, frame) {
  const {L, R} = storyPose(outfit, 2, 10, 0);
  const sliding = kind === 'slide';
  const travel = Math.max(0, Math.min(1, (frame - 3) / 18));
  const slope = sliding ? Math.sin(Math.PI * travel) : 0;
  const rise = sliding ? 0 : Math.sin(frame * Math.PI / 12);
  const seatY = R.hipY + 2;
  for (let i = 0; i < 2; i++) {
    const leg = R.legs[i], arm = R.arms[i];
    leg.knee = { x: 8 + 2*i, y: seatY - 2 + 4*slope };
    leg.foot = sliding
      ? { x: 18 + 2*i, y: seatY + 3 + 10*slope }
      : { x: 10 + 2*i - 2*rise, y: seatY + 11 - 2*rise };
    arm.hand = sliding
      ? { x: -5 - 3*i - 2*slope, y: seatY - 4 + i }
      : { x: 15 - i, y: seatY - 12 + i };
    arm.el = elbowFor(arm.sh, arm.hand, R.b.armLen, { x: -1, y: 1 });
    arm.layer = i ? 'over' : 'back';
  }
  ctx.save();
  if (sliding) ctx.rotate(-.08 - .08*slope);
  ctx.translate(0, -seatY);
  paintPlayerRig(ctx, L, R, { noShadow: true, approved: true });
  ctx.restore();
}

export function paintTechnicalReference(ctx, outfit, dir, anim, frame) {
  const L = resolveLook(outfit);
  paintPlayerRig(ctx, L, rigFor(dir, anim, frame, buildFor(L)));
}

// ---------------------------------------------------------------- NPCs
function earsPaint(ctx, R, sp, phase) {
  const { x: hx, y: hy, r } = R.head, s = R.s, fur = sp.fur, inner = sp.earInner || light(fur, 0.45);
  const showInner = !R.up;
  const earFur = sp.earFur || fur;
  if (sp.ear === 'floppy') {
    if (phase !== 'front') return;
    const list = R.side ? [[-0.3, 0.2]] : [[-1, -0.35], [1, 0.35]];
    for (const [g, rot] of list) {
      const ex = R.side ? hx - 0.3 * r : hx + g * 0.92 * r;
      blob(ctx, () => ell(ctx, ex, hy + (sp.flop ? .72 : .08) * r, 0.3 * r, (sp.flop ? 1.24 : .75) * r, R.side ? 0.25 : -rot), earFur, { shade: 1.2 * s, hl: 0 });
    }
    return;
  }
  if (phase !== 'back') return;
  if (sp.ear === 'round') {
    const er = (sp.earR || 0.34) * r;
    const list = R.side ? [{ x: hx - 0.1 * r, y: hy - 0.85 * r, far: true }, { x: hx - 0.38 * r, y: hy - 0.78 * r }] : [{ x: hx - 0.72 * r, y: hy - 0.7 * r }, { x: hx + 0.72 * r, y: hy - 0.7 * r }];
    for (const e of list) {
      blob(ctx, () => circ(ctx, e.x, e.y, er), e.far ? dark(earFur, 0.08) : earFur, { shade: 1 * s, hl: 0 });
      if (showInner && !e.far) { ctx.beginPath(); circ(ctx, e.x + (R.side ? 0.1 * er : 0), e.y + 0.1 * er, er * 0.55); ctx.fillStyle = inner; ctx.fill(); }
    }
  } else if (sp.ear === 'long') {
    const list = R.side ? [{ x: hx + 0.05 * r, rot: -0.12, far: true }, { x: hx - 0.25 * r, rot: -0.3 }] : [{ x: hx - 0.36 * r, rot: -0.14 }, { x: hx + 0.36 * r, rot: sp.flop ? 0.55 : 0.14 }];
    for (const e of list) {
      ctx.save(); ctx.translate(e.x, hy - 0.75 * r); ctx.rotate(e.rot);
      blob(ctx, () => ell(ctx, 0, -0.6 * r, 0.22 * r, 0.62 * r), e.far ? dark(earFur, 0.08) : earFur, { shade: 1.2 * s, hl: 0 });
      if (showInner && !e.far) { ctx.beginPath(); ell(ctx, 0, -0.55 * r, 0.1 * r, 0.44 * r); ctx.fillStyle = inner; ctx.fill(); }
      ctx.restore();
    }
  } else if (sp.ear === 'pointy' || sp.ear === 'pig') {
    const pig = sp.ear === 'pig', h = pig ? 0.5 : 0.68;
    const list = R.side ? [{ x: hx - 0.05 * r, far: true }, { x: hx - 0.35 * r }] : [{ x: hx - 0.6 * r, g: -1 }, { x: hx + 0.6 * r, g: 1 }];
    for (const e of list) {
      const g = e.g || -0.3, b0 = e.x - 0.28 * r, b1 = e.x + 0.28 * r, by = hy - 0.6 * r, tx = e.x + g * 0.12 * r, ty = hy - (0.6 + h) * r;
      const tri = (k) => () => { ctx.moveTo(e.x + (b0 - e.x) * k, by); ctx.quadraticCurveTo(tx - 0.05 * r * k, ty + 0.1 * r, tx, ty + (1 - k) * h * r * 0.5); ctx.quadraticCurveTo(tx + 0.05 * r * k, ty + 0.1 * r, e.x + (b1 - e.x) * k, by); ctx.closePath(); };
      blob(ctx, tri(1), e.far ? dark(earFur, 0.08) : earFur, { shade: 1 * s, hl: 0 });
      if (showInner && !e.far) { ctx.beginPath(); tri(0.55)(); ctx.fillStyle = inner; ctx.fill(); }
      if (sp.earTip && !e.far) { ctx.save(); ctx.beginPath(); tri(1)(); ctx.clip(); ctx.beginPath(); circ(ctx, tx, ty, 0.22 * r); ctx.fillStyle = sp.earTip; ctx.fill(); ctx.restore(); }
    }
  }
}
function muzzle(ctx, R, sp) {
  const { x: hx, y: hy, r } = R.head, s = R.s, side = R.side;
  const lightC = sp.muzzle || light(sp.fur, 0.5), nose = sp.nose || PAL.eye;
  const k = r / 17;
  let mx = hx, my = hy + 0.5 * r;
  switch (sp.snout) {
    case 'bear': case 'dog': {
      const big = sp.snout === 'dog';
      if (side) blob(ctx, () => ell(ctx, hx + 0.82 * r, hy + 0.3 * r, 0.32 * r, 0.25 * r), lightC, { shade: 0.8 * s, hl: 0, lw: 1.8 });
      else blob(ctx, () => ell(ctx, hx, hy + 0.38 * r, 0.38 * r, 0.27 * r), lightC, { shade: 0.8 * s, hl: 0, lw: 1.8 });
      const nx = side ? hx + 1.06 * r : hx, ny = hy + (side ? 0.2 : 0.27) * r;
      blob(ctx, () => ell(ctx, nx, ny, (big ? 0.15 : 0.12) * r, (big ? 0.11 : 0.085) * r), nose, { shade: 0, hl: 0, lw: 0 });
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); circ(ctx, nx - 0.04 * r, ny - 0.03 * r, 0.035 * r); ctx.fill();
      mx = side ? hx + 0.88 * r : hx; my = hy + 0.44 * r;
      break;
    }
    case 'fox': {
      if (side) {
        blob(ctx, () => { ctx.moveTo(hx + 0.45 * r, hy + 0.02 * r); ctx.quadraticCurveTo(hx + 1.0 * r, hy + 0.05 * r, hx + 1.3 * r, hy + 0.28 * r); ctx.quadraticCurveTo(hx + 1.0 * r, hy + 0.62 * r, hx + 0.45 * r, hy + 0.58 * r); ctx.closePath(); }, lightC, { shade: 0, hl: 0, lw: 1.8 });
        blob(ctx, () => circ(ctx, hx + 1.28 * r, hy + 0.26 * r, 0.09 * r), nose, { shade: 0, hl: 0, lw: 0 });
        mx = hx + 0.95 * r; my = hy + 0.46 * r;
      } else {
        ctx.beginPath(); ell(ctx, hx - 0.3 * r, hy + 0.45 * r, 0.38 * r, 0.3 * r); ell(ctx, hx + 0.3 * r, hy + 0.45 * r, 0.38 * r, 0.3 * r); ctx.fillStyle = lightC; ctx.fill();
        blob(ctx, () => ell(ctx, hx, hy + 0.26 * r, 0.11 * r, 0.08 * r), nose, { shade: 0, hl: 0, lw: 0 });
        my = hy + 0.42 * r;
      }
      break;
    }
    case 'pig': {
      if (side) blob(ctx, () => ell(ctx, hx + 1.0 * r, hy + 0.28 * r, 0.14 * r, 0.22 * r), sp.snoutCol, { shade: 0, hl: 0, lw: 1.8 });
      else {
        blob(ctx, () => ell(ctx, hx, hy + 0.32 * r, 0.3 * r, 0.21 * r), sp.snoutCol, { shade: 0.8 * s, hl: 0, lw: 1.8 });
        ctx.fillStyle = dark(sp.snoutCol, 0.3); ctx.beginPath(); ell(ctx, hx - 0.1 * r, hy + 0.32 * r, 0.045 * r, 0.075 * r); ell(ctx, hx + 0.1 * r, hy + 0.32 * r, 0.045 * r, 0.075 * r); ctx.fill();
      }
      mx = side ? hx + 0.78 * r : hx; my = hy + 0.6 * r;
      break;
    }
    default: { // cat, mouse, rabbit: small nose (+ whiskers)
      const nx = side ? hx + 0.98 * r : hx, ny = hy + 0.26 * r;
      if (sp.snout === 'rabbit' && !side) { ctx.beginPath(); ell(ctx, hx - 0.13 * r, hy + 0.38 * r, 0.16 * r, 0.12 * r); ell(ctx, hx + 0.13 * r, hy + 0.38 * r, 0.16 * r, 0.12 * r); ctx.fillStyle = lightC; ctx.fill(); }
      blob(ctx, () => { if (sp.snout === 'mouse') circ(ctx, nx, ny, 0.09 * r); else { ctx.moveTo(nx - 0.1 * r, ny - 0.05 * r); ctx.lineTo(nx + 0.1 * r, ny - 0.05 * r); ctx.lineTo(nx, ny + 0.07 * r); ctx.closePath(); } }, sp.nose || '#f08aa6', { shade: 0, hl: 0, lw: 1.2 });
      if (sp.snout !== 'rabbit') {
        ctx.save(); ctx.strokeStyle = PAL.outlineSoft; ctx.lineWidth = 0.9 * s; ctx.beginPath();
        const gs = side ? [1] : [-1, 1];
        for (const g of gs) for (const dy of [-0.06, 0.06]) { const bx = side ? hx + 0.85 * r : hx + g * 0.42 * r; ctx.moveTo(bx, hy + 0.36 * r + dy * r); ctx.lineTo(bx + g * 0.4 * r, hy + 0.32 * r + dy * 2 * r); }
        ctx.stroke(); ctx.restore();
      }
      mx = side ? hx + 0.82 * r : hx; my = hy + 0.38 * r;
    }
  }
  return { mx, my, k };
}
function paintAnimalHead(ctx, R, sp) {
  const { x: hx, y: hy, r } = R.head, s = R.s;
  earsPaint(ctx, R, sp, 'back');
  const cheek = sp.snout === 'fox' ? 1.22 : sp.snout === 'mouse' ? .94 : 1.03;
  ctx.save(); ctx.translate(hx,hy); ctx.scale(r,r);
  const face = () => {
    ctx.moveTo(-.96,-.25);
    ctx.bezierCurveTo(-.86,-1.16,.48,-1.31,.84,-.56);
    if (R.side && !R.up) {
      ctx.bezierCurveTo(.94,-.32,.85,-.06,1.10,.10);
      ctx.bezierCurveTo(1.32,.25,1.18,.56,.86,.71);
    } else {
      ctx.bezierCurveTo(1.01,-.27,cheek,.05,cheek,.26);
      ctx.quadraticCurveTo(cheek,.55,.79,.72);
    }
    ctx.bezierCurveTo(.45,1.05,-.40,1.04,-.78,.72);
    ctx.bezierCurveTo(-1.06,.53,-1.11,.08,-.96,-.25); ctx.closePath();
  };
  const fur = ctx.createRadialGradient(-.35,-.5,.12,0,0,1.22);
  fur.addColorStop(0,light(sp.fur,.09)); fur.addColorStop(1,dark(sp.fur,.075));
  ctx.beginPath(); face(); ctx.fillStyle=fur; ctx.fill();
  ctx.lineWidth=.055; ctx.strokeStyle=OUT; ctx.stroke(); ctx.restore();
  if (sp.tabby) {
    const st = dark(sp.fur, 0.22);
    if (R.side) line(ctx, () => { for (const k of [-0.5, -0.25, 0]) { ctx.moveTo(hx + k * r, hy - 0.95 * r); ctx.lineTo(hx + k * r + 0.05 * r, hy - 0.65 * r); } }, st, 1.8 * s);
    else {
      line(ctx, () => { for (const k of [-0.22, 0, 0.22]) { ctx.moveTo(hx + k * r, hy - 0.92 * r); ctx.lineTo(hx + k * 0.8 * r, hy - 0.6 * r); } }, st, 1.8 * s);
      if (!R.up) line(ctx, () => { for (const g of [-1, 1]) for (const dy of [0.05, 0.22]) { ctx.moveTo(hx + g * 1.04 * r, hy + dy * r); ctx.lineTo(hx + g * 0.8 * r, hy + dy * r + 0.03 * r); } }, st, 1.6 * s);
    }
  }
  earsPaint(ctx, R, sp, 'front');
  if (R.up) return;
  const m = muzzle(ctx, R, sp);
  paintCheeks(ctx, R, 0.32);
  paintEyes(ctx, R, sp.eyes || 'round', 0);
  paintMouth(ctx, R, sp.mouth || 'smile', m.mx, m.my);
}
function paintTail(ctx, R, sp) {
  const t = sp.tail; if (!t) return;
  const s = R.s, x = R.torsoX, y = R.hipY, hw = R.hipW / 2, w = R.wag;
  const side = R.side, up = R.up;
  const base = side ? { x: x - hw * 0.85, y: y - 3 * s } : { x: x + (up ? 0 : hw * 0.4), y: y - 2 * s };
  const dirx = side ? -1 : 1;
  const tc = sp.tailCol || sp.fur;
  if (t === 'otter') {
    const sweep = side ? -1 : R.dir === 0 ? -1 : 1;
    const tipX = base.x + (side ? 23 : 12) * sweep * s + w * 2 * s;
    const tipY = -2.5 * s;
    blob(ctx, () => {
      ctx.moveTo(base.x - 3 * s, base.y);
      ctx.bezierCurveTo(base.x + 3 * sweep * s, base.y + 9 * s,
        tipX - 4 * sweep * s, tipY - 3 * s, tipX, tipY);
      ctx.quadraticCurveTo(tipX + 3 * sweep * s, tipY + 3 * s, tipX - 2 * sweep * s, tipY + 3 * s);
      ctx.quadraticCurveTo(base.x, tipY + 6 * s, base.x + 4 * s, base.y - 1 * s);
      ctx.closePath();
    }, tc, { shade: 1.2 * s });
  } else if (t === 'fox') {
    const tip = { x: base.x + dirx * (up ? 6 : 15) * s + w * 1.5 * s, y: base.y - 13 * s };
    const path = () => { ctx.moveTo(base.x, base.y + 2 * s); ctx.quadraticCurveTo(base.x + dirx * 16 * s, base.y + 2 * s, tip.x, tip.y); ctx.quadraticCurveTo(base.x + dirx * 2 * s, base.y - 10 * s, base.x, base.y - 3 * s); ctx.closePath(); };
    blob(ctx, path, tc, { shade: 1.4 * s, pattern: () => { ctx.beginPath(); circ(ctx, tip.x, tip.y, 5 * s); ctx.fillStyle = '#fff7ec'; ctx.fill(); } });
  } else if (t === 'cat' || t === 'mouse') {
    const tip = { x: base.x + dirx * (up ? 5 : 11) * s + w * 2 * s, y: base.y - (t === 'cat' ? 15 : 8) * s };
    limb(ctx, () => { ctx.moveTo(base.x, base.y); ctx.bezierCurveTo(base.x + dirx * 9 * s, base.y + 2 * s, tip.x - dirx * 4 * s, tip.y + 8 * s, tip.x, tip.y); ctx.quadraticCurveTo(tip.x + dirx * 1 * s, tip.y - 3 * s, tip.x - dirx * 2 * s, tip.y - 3 * s); }, (t === 'cat' ? 3.6 : 2) * s, tc);
  } else if (t === 'dog') {
    const tip = { x: base.x + dirx * 4 * s + w * 5 * s, y: base.y - 11 * s };
    limb(ctx, () => { ctx.moveTo(base.x, base.y); ctx.quadraticCurveTo(base.x + dirx * 5 * s, base.y - 3 * s, tip.x, tip.y); }, 4.6 * s, tc);
  } else if (t === 'cotton' || t === 'stub') {
    if (!side && !up) return;
    const p = side ? { x: x - hw - 0.5 * s, y: y - 2 * s } : { x, y: y - 3 * s };
    if (t === 'cotton') union(ctx, [[p.x, p.y, 3.2 * s], [p.x - 1.5 * s, p.y + 1.5 * s, 2.4 * s], [p.x + 1.5 * s, p.y + 1.5 * s, 2.4 * s]], tc);
    else blob(ctx, () => circ(ctx, p.x, p.y, 3 * s), tc, { shade: 0.8 * s, hl: 0 });
  } else if (t === 'pig') {
    if (!side && !up) return;
    const p = side ? { x: x - hw - 0.5 * s, y: y - 3 * s } : { x, y: y - 4 * s };
    limb(ctx, () => { ctx.moveTo(p.x + (side ? 2 * s : 0), p.y); ctx.arc(p.x, p.y - 1.5 * s, 1.8 * s, Math.PI * 0.5, Math.PI * 2.2); }, 1.8 * s, tc, 1.6);
  }
}

// NPC props
function paintProp(ctx, R, stage, D) {
  const P = R.prop; if (!P) return;
  const s = R.s, h1 = R.arms[1].hand, h0 = R.arms[0].hand;
  if (P.kind === 'dough' && stage === 'mid') {
    blob(ctx, () => ell(ctx, P.x, P.y + 1 * s, (11 + P.sq * 2) * s, (6.5 - P.sq * 1.2) * s), '#fff1d6', { shade: 1.4 * s, pattern: () => { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); circ(ctx, P.x - 6 * s, P.y - 1 * s, 0.9 * s); circ(ctx, P.x + 6 * s, P.y - 1.5 * s, 0.7 * s); ctx.fill(); } });
  } else if (P.kind === 'can' && stage === (R.up && P.twoHanded ? 'under' : 'mid')) {
    const offset = P.twoHanded ? rotateOffset(-canHandle[0]*s, -canHandle[1]*s, P.tilt) : { x: s, y: 4.5 * s };
    const center = { x: h1.x + offset.x, y: h1.y + offset.y };
    ctx.save(); ctx.translate(center.x, center.y); ctx.rotate(P.tilt);
    const col = '#9fcbea';
    limb(ctx, () => { ctx.moveTo(4 * s, -1 * s); ctx.lineTo(10 * s, -6 * s); }, 2 * s, col, 1.5);
    blob(ctx, () => ell(ctx, 10.5 * s, -6.5 * s, 1.4 * s, 2 * s, 0.8), dark(col, 0.1), { shade: 0, hl: 0, lw: 1.3 });
    blob(ctx, () => rr(ctx, -5 * s, -3.5 * s, 10 * s, 8 * s, 2.5 * s), col, { shade: 1.2 * s });
    line(ctx, () => { ctx.moveTo(-3.5 * s, -3.5 * s); ctx.quadraticCurveTo(-1 * s, -8 * s, 2.5 * s, -3.5 * s); }, OUT, 1.8 * s);
    if (P.twoHanded) line(ctx, () => {
      ctx.moveTo(-4.5 * s, -1.8 * s);
      ctx.bezierCurveTo(-8.5 * s, -3 * s, -8.5 * s, 4 * s, -4.5 * s, 3.3 * s);
    }, OUT, 1.65 * s);
    ctx.restore();
    if (P.drops) {
      const spout = rotateOffset(10.5*s, -6.5*s, P.tilt);
      const cx = center.x + spout.x, cy = center.y + spout.y;
      ctx.fillStyle = '#7fc4ee';
      for (let i = 0; i < 6; i++) {
        const t = (i / 6 + P.phase * 2) % 1;
        ctx.beginPath();
        ell(ctx, cx + (2 + 9*t)*s, cy + (1 + 24*t*t)*s, .85*s, (1+t)*s);
        ctx.fill();
      }
    }
  } else if (P.kind === 'workshop_block' && stage === 'mid') {
    const x = R.side ? h1.x + 3 * s : (h0.x + h1.x) / 2;
    const y = h1.y - 3 * s;
    const w = R.side ? 10 : 18;
    blob(ctx, () => rr(ctx, x - w * s / 2, y - 5 * s, w * s, 8 * s, 1.4 * s),
      '#d7ac77', { lw: 1.05 * s });
    line(ctx, () => {
      ctx.moveTo(x - (w / 2 - 2) * s, y - 2.8 * s);
      ctx.lineTo(x + (w / 2 - 2) * s, y - 2.8 * s);
    }, '#ebce98', .9 * s);
  } else if (P.kind === 'library_book' && stage === 'mid') {
    const x = R.side ? h1.x + 3 * s : (h0.x + h1.x) / 2;
    const y = h1.y - 3.5 * s;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(R.side ? -.24 : .02);
    const w = R.side ? 8 : 17;
    blob(ctx, () => rr(ctx, -w * s / 2, -6 * s, w * s, 10.5 * s, 1.5 * s), '#8696b1', { lw: 1.05 * s });
    line(ctx, () => { ctx.moveTo((-w / 2 + 1) * s, -4.7 * s); ctx.lineTo((w / 2 - 1.5) * s, -4.7 * s); }, '#f6eccf', 1.1 * s);
    if (!R.side) blob(ctx, () => rr(ctx, -2.7 * s, -2 * s, 5.4 * s, 3 * s, .65 * s), '#efe0b9', { lw: .65 * s });
    ctx.restore();
  } else if (P.kind === 'market_apple' && stage === (P.grip === 0 ? 'under' : 'held')) {
    const { hand } = R.arms[P.grip];
    const x = hand.x + (R.up ? -1.2 : 1.2) * s, y = hand.y - 4 * s;
    blob(ctx, () => {
      ctx.moveTo(x, y - 2.9 * s);
      ctx.bezierCurveTo(x - 5.2 * s, y - 5.5 * s, x - 5.4 * s, y + 1.4 * s, x - 2.7 * s, y + 3 * s);
      ctx.quadraticCurveTo(x - 1.3 * s, y + 3.9 * s, x, y + 3 * s);
      ctx.quadraticCurveTo(x + 1.5 * s, y + 3.9 * s, x + 2.8 * s, y + 2.9 * s);
      ctx.bezierCurveTo(x + 5.4 * s, y + .8 * s, x + 5 * s, y - 5.4 * s, x, y - 2.9 * s);
    }, '#d37d69', { lw: .9 * s, hl: .9 * s });
    line(ctx, () => {
      ctx.moveTo(x, y - 2.8 * s);
      ctx.quadraticCurveTo(x - .3 * s, y - 4.2 * s, x + 1.4 * s, y - 5.6 * s);
    }, '#6e7851', 1.1 * s);
  } else if (P.kind === 'binoc' && stage === (P.followsGrip ? 'held' : 'top')) {
    if (R.up) return;
    const { x: hx, y: hy, r } = R.head, dk = '#7d6a8e';
    if (R.side) {
      const x = P.followsGrip ? h1.x - 4 * s : hx + 0.45 * r;
      const y = P.followsGrip ? h1.y - 6 * s : hy - 0.15 * r;
      blob(ctx, () => rr(ctx, x, y, 9 * s, 6 * s, 2 * s), dk, { shade: 0.8 * s, hl: 0.8 * s });
      blob(ctx, () => ell(ctx, x + 9 * s, y + 3 * s, 1.4 * s, 3 * s), '#bfe6f7', { shade: 0, hl: 0, lw: 1.4 });
    } else {
      const ey = P.followsGrip ? (h0.y + h1.y) * .5 - 3 * s : hy + 0.05 * r;
      blob(ctx, () => rr(ctx, hx - 2 * s, ey - 2 * s, 4 * s, 4 * s, 1 * s), dk, { shade: 0, hl: 0, lw: 1.4 });
      for (const g of [-1, 1]) {
        blob(ctx, () => circ(ctx, hx + g * 0.37 * r, ey, 3.8 * s), dk, { shade: 0.8 * s, hl: 0.8 * s });
        blob(ctx, () => circ(ctx, hx + g * 0.37 * r, ey, 2.3 * s), '#bfe6f7', { shade: 0, hl: 0, lw: 1.2, pattern: () => line(ctx, () => ctx.arc(hx + g * 0.37 * r, ey, 1.3 * s, 3.6, 4.6), '#ffffff', 0.9 * s) });
      }
    }
  } else if (P.kind === 'brush') {
    if (stage === 'mid' && !R.up && !P.profileGrip) {
      const p = h0;
      blob(ctx, () => ell(ctx, p.x - 1 * s, p.y + 0.5 * s, 6 * s, 4 * s, -0.2), '#f3dcb9', { shade: 0.8 * s, hl: 0, lw: 1.8, pattern: () => { for (const [dx, dy, c] of [[-3, -1, PAL.red], [0, -2, PAL.blue], [2.5, 0, PAL.yellow], [-1, 1.8, PAL.green]]) { ctx.beginPath(); circ(ctx, p.x - 1 * s + dx * s, p.y + 0.5 * s + dy * s, 1.1 * s); ctx.fillStyle = c; ctx.fill(); } } });
    }
    if (stage === (P.profileGrip ? 'mid' : 'top')) {
      const p = h1, tx = p.x + (R.up ? 2 : 4) * s, ty = p.y - 8 * s;
      limb(ctx, () => { ctx.moveTo(p.x - 1 * s, p.y + 2.5 * s); ctx.lineTo(tx, ty); }, 1.8 * s, '#c99a72', 1.3);
      blob(ctx, () => ell(ctx, tx + 0.5 * s, ty - 1.5 * s, 1.5 * s, 2.4 * s, 0.4), PAL.pink, { shade: 0, hl: 0, lw: 1.3 });
    }
  } else if (P.kind === 'point') {
    if (stage === 'mid' && !R.up) {
      const p = h0;
      blob(ctx, () => rr(ctx, p.x - 5 * s, p.y - 6 * s, 10 * s, 11 * s, 1.5 * s), '#7fc6b6', { shade: 1 * s, hl: 0, pattern: () => { ctx.fillStyle = '#fffaf0'; ctx.fillRect(p.x - 5 * s, p.y + 3.5 * s, 10 * s, 1.5 * s); } });
      blob(ctx, () => starPath(ctx, p.x, p.y - 1.5 * s, 2.5 * s, 1.1 * s), PAL.yellow, { shade: 0, hl: 0, lw: 1 });
    }
    if (stage === 'top' && !R.resident) {
      const A = R.arms[1], dx = A.hand.x - A.el.x, dy = A.hand.y - A.el.y, d = Math.hypot(dx, dy) || 1;
      limb(ctx, () => { ctx.moveTo(A.hand.x, A.hand.y); ctx.lineTo(A.hand.x + (dx / d) * 4 * s, A.hand.y + (dy / d) * 4 * s); }, 1.8 * s, D.paw, 1.3);
    }
  } else if (P.kind === 'ball') {
    if ((R.up && stage === 'under') || (!R.up && stage === 'top')) {
      const bx = P.x, by = P.y;
      if (by > -6 * s) { ctx.beginPath(); ell(ctx, bx, -0.5 * s, 4 * s, 1.4 * s); ctx.fillStyle = PAL.shadow; ctx.fill(); }
      blob(ctx, () => circ(ctx, bx, by, 4.5 * s), PAL.blue, { shade: 1 * s, pattern: () => { ctx.fillStyle = PAL.yellow; ctx.fillRect(bx - 5 * s, by - 1.3 * s, 10 * s, 2.6 * s); } });
    }
  } else if (P.kind === 'crop' && stage === (R.up ? 'under' : 'mid')) {
    ctx.save();
    ctx.translate(h1.x - 5 * s, h1.y - 7 * s);
    paintProduce(ctx, 'carrot', 12 * s);
    ctx.restore();
  } else if (P.kind === 'rod' && stage === (R.up ? 'under' : 'mid')) {
    const grip = R.arms[P.grip].hand;
    const tip = P.tip ?? rotateOffset(P.reach * s, 0, P.angle);
    const endX = grip.x + tip.x;
    const endY = grip.y + tip.y;
    limb(ctx, () => {
      const handle = P.towardCamera
        ? rotateOffset(-(4.5 - 3.4 * P.cast) * s, 0, Math.atan2(tip.y, tip.x))
        : rotateOffset(-4.5 * s, 0, P.angle);
      ctx.moveTo(grip.x + handle.x, grip.y + handle.y);
      ctx.lineTo(grip.x, grip.y);
      ctx.quadraticCurveTo((grip.x + endX) / 2, P.towardCamera ? (grip.y + endY) / 2 : endY + 3 * s, endX, endY);
    }, 1.8 * s, '#ad8054', 0.8);
    if (P.towardCamera && P.cast > .5) {
      const eye = (0.7 + 1.1 * P.cast) * s;
      blob(ctx, () => ell(ctx, endX, endY, eye, eye * .7, 0), '#f6e2bf', { shade: 0, hl: 0, lw: .65 * s });
    }
    line(ctx, () => {
      ctx.moveTo(endX, endY);
      const drift = P.lineSide * (P.towardCamera ? .18 : R.side ? 1 : .58) * s;
      ctx.quadraticCurveTo(endX + (4 + 8 * P.cast) * drift, endY + 7 * s,
        endX + (6 + 11 * P.cast) * drift, endY + 15 * s);
    }, '#695c55', .65 * s);
  }
}

function binocOnChest(ctx, R) {
  if (R.up || (R.prop && R.prop.kind === 'binoc')) return;
  const s = R.s, x = R.torsoX + (R.side ? R.torsoW * 0.2 : 0), y = R.shoulderY + 8 * s, dk = '#7d6a8e';
  if (!R.side) line(ctx, () => { ctx.moveTo(x - 4.5 * s, R.shoulderY + 0.5 * s); ctx.lineTo(x - 2.5 * s, y); ctx.moveTo(x + 4.5 * s, R.shoulderY + 0.5 * s); ctx.lineTo(x + 2.5 * s, y); }, '#a8845e', 1.2 * s);
  for (const g of R.side ? [0] : [-1, 1]) blob(ctx, () => rr(ctx, x + g * 2.2 * s - 2 * s, y - 2 * s, 4 * s, 5.5 * s, 1.5 * s), dk, { shade: 0.6 * s, hl: 0, lw: 1.5 });
}
function apron(ctx, R) { paintApron(ctx, R, '#ffffff'); }
function paintApron(ctx, R, white) {
  const s = R.s, x = R.torsoX, y = R.shoulderY, tw = R.torsoW;
  if (R.up) {
    line(ctx, () => { ctx.moveTo(x - tw * 0.38, y + 1 * s); ctx.lineTo(x + tw * 0.38, R.waistY); ctx.moveTo(x + tw * 0.38, y + 1 * s); ctx.lineTo(x - tw * 0.38, R.waistY); }, white, 2 * s);
    limb(ctx, () => { ctx.moveTo(x - R.hipW / 2 - 0.5 * s, R.waistY); ctx.lineTo(x + R.hipW / 2 + 0.5 * s, R.waistY); }, 2 * s, white, 1.4);
    for (const g of [-1, 1]) blob(ctx, () => ell(ctx, x + g * 3 * s, R.waistY, 3.2 * s, 2 * s, g * 0.4), white, { shade: 0, hl: 0, lw: 1.5 });
    return;
  }
  const bx = R.side ? x - 1 * s : x, bw = R.side ? tw * 0.55 : tw * 0.68, top = y + 3 * s, bot = R.sit ? R.hipY + 4 * s : R.hipY + 9 * s;
  const path = () => {
    ctx.moveTo(bx - (R.side ? 0 : bw / 2), top); ctx.lineTo(bx + bw / 2 + (R.side ? bw / 2 : 0) - 1 * s, top);
    ctx.lineTo(bx + bw / 2 + (R.side ? bw / 2 + 1 * s : 0), R.waistY); ctx.quadraticCurveTo(bx + bw / 2 + (R.side ? bw / 2 + 4 * s : 3 * s), bot - 2 * s, bx + bw / 2 + (R.side ? bw / 2 : 3 * s), bot);
    ctx.lineTo(bx - (R.side ? 0 : bw / 2 + 3 * s), bot); ctx.quadraticCurveTo(bx - (R.side ? 0 : bw / 2 + 3 * s), R.waistY + 2 * s, bx - (R.side ? 0 : bw / 2), R.waistY); ctx.closePath();
  };
  if (!R.side) line(ctx, () => { ctx.moveTo(x - bw / 2 + 1 * s, top); ctx.lineTo(x - tw / 2 + 4 * s, y - 0.5 * s); ctx.moveTo(x + bw / 2 - 1 * s, top); ctx.lineTo(x + tw / 2 - 4 * s, y - 0.5 * s); }, OUT, 3.6 * s);
  if (!R.side) line(ctx, () => { ctx.moveTo(x - bw / 2 + 1 * s, top); ctx.lineTo(x - tw / 2 + 4 * s, y - 0.5 * s); ctx.moveTo(x + bw / 2 - 1 * s, top); ctx.lineTo(x + tw / 2 - 4 * s, y - 0.5 * s); }, white, 1.6 * s);
  blob(ctx, path, white, { shade: 1.6 * s });
  if (!R.side) {
    blob(ctx, () => rr(ctx, x - 4.5 * s, R.waistY + 1 * s, 9 * s, 6 * s, 2 * s), '#fdeef2', { shade: 0, hl: 0, lw: 1.5 });
    blob(ctx, () => { const hx = x, hy = R.waistY + 3.6 * s, k = 1.6 * s; ctx.moveTo(hx, hy + k); ctx.bezierCurveTo(hx - 2 * k, hy - 0.2 * k, hx - 0.8 * k, hy - 1.6 * k, hx, hy - 0.5 * k); ctx.bezierCurveTo(hx + 0.8 * k, hy - 1.6 * k, hx + 2 * k, hy - 0.2 * k, hx, hy + k); ctx.closePath(); }, PAL.pink, { shade: 0, hl: 0, lw: 1 });
  }
}
function chefHat(ctx, R) {
  const { x: hx, y: hy, r } = R.head, s = R.s, ox = R.side ? -0.05 * r : 0;
  union(ctx, [[hx + ox - 0.42 * r, hy - 1.25 * r, 0.38 * r], [hx + ox, hy - 1.45 * r, 0.5 * r], [hx + ox + 0.42 * r, hy - 1.25 * r, 0.38 * r]], '#ffffff');
  line(ctx, () => { ctx.moveTo(hx + ox - 0.2 * r, hy - 1.1 * r); ctx.quadraticCurveTo(hx + ox - 0.25 * r, hy - 1.35 * r, hx + ox - 0.15 * r, hy - 1.5 * r); ctx.moveTo(hx + ox + 0.22 * r, hy - 1.1 * r); ctx.quadraticCurveTo(hx + ox + 0.26 * r, hy - 1.3 * r, hx + ox + 0.18 * r, hy - 1.45 * r); }, 'rgba(107,87,112,0.3)', 1.1 * s);
  blob(ctx, () => rr(ctx, hx + ox - 0.62 * r, hy - 1.02 * r, 1.24 * r, 0.38 * r, 0.12 * r), '#ffffff', { shade: 1 * s, hl: 0 });
}
function explorerHat(ctx, R) {
  const { x: hx, y: hy, r } = R.head, s = R.s, ox = R.side ? -0.05 * r : 0, k = '#e8d4a2';
  blob(ctx, () => ell(ctx, hx + ox, hy - 0.7 * r, 1.0 * r, R.side ? 0.18 * r : 0.24 * r), dark(k, 0.05), { shade: 1 * s, hl: 0 });
  blob(ctx, () => { ctx.moveTo(hx + ox - 0.62 * r, hy - 0.72 * r); ctx.ellipse(hx + ox, hy - 0.72 * r, 0.62 * r, 0.58 * r, 0, Math.PI, TAU); ctx.closePath(); }, k, {});
  blob(ctx, () => rr(ctx, hx + ox - 0.62 * r, hy - 0.92 * r, 1.24 * r, 0.2 * r, 0.08 * r), '#a8845e', { shade: 0, hl: 0, lw: 1.5 });
}
function beret(ctx, R) {
  const { x: hx, y: hy, r } = R.head, s = R.s, col = '#ac716b', g = R.up ? -1 : 1;
  blob(ctx, () => ell(ctx, hx + g * 0.15 * r, hy - 0.82 * r, 0.88 * r, 0.36 * r, -g * 0.15), col, { shade: 1.4 * s });
  blob(ctx, () => rr(ctx, hx + g * 0.1 * r - 1 * s, hy - 1.24 * r, 2 * s, 3 * s, 1 * s), dark(col, 0.1), { shade: 0, hl: 0, lw: 1.3 });
}
function earFlower(ctx, R) {
  const { x: hx, y: hy, r } = R.head;
  if (R.side && R.dir === 2) return;
  const p = R.side ? { x: hx - 0.2 * r, y: hy - 0.95 * r } : { x: hx + (R.up ? -0.42 : 0.42) * r, y: hy - 0.98 * r };
  flower(ctx, p.x, p.y, 0.14 * r, '#f59ac0');
}
function bandana(ctx, R) {
  const s = R.s, x = R.torsoX, y = R.shoulderY, tw = R.torsoW, red = '#ef6f6c';
  const dots = () => { ctx.fillStyle = '#ffffff'; for (const [dx, dy] of [[-3, 1.5], [3, 1.5], [0, 4.5], [-6, 0], [6, 0]]) { ctx.beginPath(); circ(ctx, x + dx * s, y + dy * s, 0.7 * s); ctx.fill(); } };
  blob(ctx, () => rr(ctx, x - tw / 2 - 0.5 * s, y - 2 * s, tw + 1 * s, 4.5 * s, 2.2 * s), red, { shade: 0.8 * s, hl: 0 });
  if (R.up) { for (const g of [-1, 1]) blob(ctx, () => ell(ctx, x + g * 2.6 * s, y + 2.5 * s, 1.6 * s, 3 * s, g * 0.4), red, { shade: 0, hl: 0, lw: 1.5 }); return; }
  const cx = R.side ? x + tw * 0.25 : x;
  blob(ctx, () => { ctx.moveTo(cx - (R.side ? 3 : 7.5) * s, y); ctx.lineTo(cx + (R.side ? 5 : 7.5) * s, y); ctx.quadraticCurveTo(cx + 2 * s, y + 5 * s, cx + (R.side ? 1 : 0) * s, y + 8 * s); ctx.quadraticCurveTo(cx - 2 * s, y + 5 * s, cx - (R.side ? 3 : 7.5) * s, y); ctx.closePath(); }, red, { shade: 1 * s, hl: 0, pattern: dots });
}
function bowTie(ctx, R) {
  if (R.up) return;
  const s = R.s, x = R.torsoX + (R.side ? R.torsoW * 0.3 : 0), y = R.shoulderY + 1.5 * s, col = '#6fa8e8', k = R.side ? 0.5 : 1;
  for (const g of [-1, 1]) blob(ctx, () => { ctx.moveTo(x, y); ctx.lineTo(x + g * 4 * s * k, y - 2.5 * s); ctx.lineTo(x + g * 4 * s * k, y + 2.5 * s); ctx.closePath(); }, col, { shade: 0, hl: 0, lw: 1.6 });
  blob(ctx, () => circ(ctx, x, y, 1.3 * s), dark(col, 0.1), { shade: 0, hl: 0, lw: 1.3 });
}
function smallPack(ctx, R, phase) {
  const s = R.s, x = R.torsoX, y = R.shoulderY, tw = R.torsoW, col = '#a8c97a', roll = '#e9967a';
  if (phase === 'back') {
    if (R.side) { blob(ctx, () => rr(ctx, x - tw / 2 - 6 * s, y + 2 * s, 8 * s, 13 * s, 3 * s), col, { shade: 1.2 * s }); blob(ctx, () => rr(ctx, x - tw / 2 - 7 * s, y, 10 * s, 4 * s, 2 * s), roll, { shade: 0, hl: 0, lw: 1.6 }); }
    else blob(ctx, () => rr(ctx, x - tw / 2 - 1.5 * s, y - 1 * s, tw + 3 * s, 4 * s, 2 * s), roll, { shade: 0.8 * s, hl: 0, lw: 1.6 });
  } else if (phase === 'straps' && !R.up) paintBackpackItem(ctx, R, 'x', 'straps', col);
  else if (phase === 'top' && R.up) {
    blob(ctx, () => rr(ctx, x - tw * 0.4, y + 3 * s, tw * 0.8, 14 * s, 4 * s), col, { shade: 1.4 * s });
    blob(ctx, () => rr(ctx, x - tw * 0.46, y + 0.5 * s, tw * 0.92, 4.5 * s, 2.2 * s), roll, { shade: 0, hl: 0, lw: 1.6 });
    blob(ctx, () => rr(ctx, x - 4 * s, y + 9 * s, 8 * s, 5 * s, 1.5 * s), dark(col, 0.08), { shade: 0, hl: 0, lw: 1.4 });
  }
}
function splatters(ctx, R, x0, y0) {
  const rnd = seeded(77), cols = [PAL.pink, PAL.blue, PAL.yellow, PAL.green, PAL.purple];
  for (let k = 0; k < 9; k++) {
    ctx.beginPath(); circ(ctx, x0 + (rnd() - 0.5) * 24 * R.s, y0 + rnd() * 20 * R.s, (0.8 + rnd()) * R.s);
    ctx.fillStyle = cols[k % cols.length]; ctx.fill();
  }
}

const EMMA_LOOK = { skin: '#dcaa87', hairstyle: 'emma', hairColor: '#644638', eyes: 'round', expression: 'smile', hat: 'none' };

export const PROTOTYPE_NAMES = { leo: 'Leo', grandpa_henry: 'Grandpa Henry', oscar: 'Oscar the Otter' };

function overalls(ctx, R, shirt, denim) {
  paintTopGarment(ctx, R, { color: shirt });
  const { s, torsoX: x, torsoW: w, shoulderY: y } = R;
  const bibW = w * (R.side ? .55 : .66);
  const bibX = x + (R.side ? w * .17 : 0);
  const bibY = y + (R.up ? 8 : 5) * s;
  const hem = R.hipY + 2 * s;
  blob(ctx, () => rr(ctx, bibX - bibW / 2, bibY, bibW, hem - bibY, 2 * s), denim, { shade: 1.1 * s });
  blob(ctx, () => pelvisPath(ctx, R), denim, { shade: 1.1 * s, hl: 0 });
  for (const side of R.side ? [-1] : [-1, 1]) {
    const button = bibX + side * bibW * .37;
    limb(ctx, () => {
      ctx.moveTo(x + side * w * .31, y);
      ctx.lineTo(button, bibY + 2 * s);
    }, 2.4 * s, denim, 1);
    if (!R.up) blob(ctx, () => circ(ctx, button, bibY + 2 * s, 1.1 * s), '#ead5ac', { shade: 0, lw: .75 });
  }
  if (!R.up) {
    blob(ctx, () => rr(ctx, bibX - bibW * .25, bibY + 4 * s, bibW * .5, 4.4 * s, 1.35 * s),
      dark(denim, .09), { shade: 0, lw: .85 });
  }
}

function otterVest(ctx, R) {
  const blue = '#73808a';
  if (R.prop?.kind === 'rod') {
    paintTopGarment(ctx, R, { color: '#e4d4b4', hem: 1 });
    blob(ctx, () => torsoPath(ctx, R, -.7 * R.s, R.hipY + 2 * R.s), blue, { shade: 1.4 * R.s });
  } else paintTopGarment(ctx, R, { color: blue, hem: 2 });
  const { s, torsoX: x, torsoW: w, shoulderY: y } = R;
  if (R.up) return;
  if (!R.side) line(ctx, () => { ctx.moveTo(x, y + 3 * s); ctx.lineTo(x, R.waistY + 4 * s); }, OUT, .85 * s);
  for (const side of R.side ? [1] : [-1, 1]) {
    const pocketX = x + side * w * .24 - 2.4 * s;
    for (const height of [6, 13]) {
      blob(ctx, () => rr(ctx, pocketX, y + height * s, 4.8 * s, 4.5 * s, .95 * s),
        dark(blue, height === 6 ? .075 : .04), { shade: 0, lw: .85 });
    }
  }
}


// Connect the moving head joint to the shoulders.
function paintResidentNeck(ctx, R, skin) {
  const { x, y, r } = R.head;
  const pivotY = R.shoulderY + 2 * R.s;
  const neckX = R.torsoX + (R.side ? R.torsoW * 0.04 : 0);
  const headBase = y + r * 0.63;
  blob(ctx, () => {
    ctx.moveTo(x - r * 0.25, headBase);
    ctx.quadraticCurveTo(neckX - 3 * R.s, pivotY - 1, neckX - 4.2 * R.s, pivotY);
    ctx.quadraticCurveTo(neckX, pivotY + 2.2 * R.s, neckX + 4.2 * R.s, pivotY);
    ctx.quadraticCurveTo(neckX + 3.6 * R.s, pivotY - 3, x + r * 0.26, headBase);
    ctx.closePath();
  }, skin, { shade: .7, hl: 0 });
  return { neckX, headBase };
}

function sculptedHead(ctx, R, D) {
  const { neckX, headBase } = paintResidentNeck(ctx, R, D.sp.fur);
  ctx.save();
  ctx.translate(neckX, headBase);
  ctx.rotate(R.headTilt || 0);
  ctx.translate(-neckX, -headBase);
  if (D.human) paintTownHumanHead(ctx, R, D.human);
  else paintOtterHead(ctx, R, D.sp);
  if (D.hat) D.hat(ctx, R);
  ctx.restore();
}

function paintTownProfile(ctx, R, look) {
  const { x, y, r } = R.head;
  const { skin, hairColor, beard } = look;
  const open = R.mouth === 'open';
  const jaw = open ? .09 : R.mouth === 'grin' ? .034 : 0;
  const nose = beard ? .13 : 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);

  blob(ctx, () => {
    ctx.moveTo(-.96, -.08);
    ctx.bezierCurveTo(-1.03, -.77, -.58, -1.02, -.02, -1.03);
    ctx.bezierCurveTo(.51, -1.06, .87, -.77, .88, -.44);
    ctx.quadraticCurveTo(.89, -.28, .84, -.17);
    ctx.quadraticCurveTo(.91, -.022, 1.04 + nose, .112);
    ctx.quadraticCurveTo(1.17 + nose, .23, .96, .274);
    ctx.quadraticCurveTo(.90, .30, .925, .36);
    ctx.quadraticCurveTo(.978, .42 + jaw, .893, .47 + jaw);
    ctx.quadraticCurveTo(.948, .60 + jaw, .80, .69 + jaw);
    ctx.quadraticCurveTo(.62, .88 + jaw, .31, .84 + jaw);
    ctx.quadraticCurveTo(-.19, .76 + jaw, -.53, .60);
    ctx.quadraticCurveTo(-.95, .43, -.96, -.08);
    ctx.closePath();
  }, skin, { shade: .09, hl: .065, lw: .058 });

  if (beard) {
    blob(ctx, () => {
      ctx.moveTo(-.28, .14);
      ctx.quadraticCurveTo(-.09, .42, .33, .52);
      ctx.quadraticCurveTo(.51, .55, .58, .40);
      ctx.quadraticCurveTo(.75, .29, .96, .36);
      ctx.quadraticCurveTo(.92, .44, .82, .45);
      ctx.quadraticCurveTo(.98, .61 + jaw, .85, .78 + jaw);
      ctx.quadraticCurveTo(.62, 1.00 + jaw, .27, .82 + jaw);
      ctx.quadraticCurveTo(-.20, .67, -.28, .14);
      ctx.closePath();
    }, beard, { shade: .064, hl: .052, lw: .052 });
    line(ctx, () => {
      ctx.moveTo(.19, .58);
      ctx.quadraticCurveTo(.32, .72, .46, .71);
    }, dark(beard, .19), .035);
  }

  if (!look.hairstyle) {
    const tuft = look.tuft ? R.sway * .035 : 0;
    blob(ctx, () => {
      ctx.moveTo(-.58, .56);
      ctx.bezierCurveTo(-1.12, .50, -1.23, -.56, -.79, -.91);
      ctx.quadraticCurveTo(-.71, -1.10, -.52, -.99);
      ctx.quadraticCurveTo(-.48, -1.26, -.21, -1.20);
      ctx.quadraticCurveTo(-.25 + tuft, -1.38, .02 + tuft, -1.27);
      ctx.quadraticCurveTo(.24, -1.30, .39, -1.106);
      ctx.quadraticCurveTo(.73, -1.17, .817, -.896);
      ctx.quadraticCurveTo(1.0, -.82, .89, -.655);
      ctx.quadraticCurveTo(.75, -.54, .62, -.67);
      ctx.quadraticCurveTo(.53, -.46, .25, -.34);
      ctx.quadraticCurveTo(.19, -.48, .18, -.56);
      ctx.quadraticCurveTo(.02, -.39, -.02, -.16);
      ctx.quadraticCurveTo(-.15, -.02, -.29, -.085);
      ctx.quadraticCurveTo(-.41, -.05, -.39, .13);
      ctx.quadraticCurveTo(-.48, .26, -.58, .56);
      ctx.closePath();
    }, hairColor, { shade: .078, hl: .085, lw: .062 });
    line(ctx, () => {
      ctx.moveTo(-.90, -.21);
      ctx.quadraticCurveTo(-.85, -.65, -.53, -.78);
      ctx.moveTo(-.44, -.57);
      ctx.quadraticCurveTo(-.25, -.88, -.06 + tuft, -.92);
      ctx.moveTo(.16, -.72);
      ctx.quadraticCurveTo(.38, -.94, .57, -.87);
    }, light(hairColor, beard ? .42 : .22), .044);
  }

  blob(ctx, () => ell(ctx, -.31, .145, .185, .224, -.31), skin, { shade: .048, hl: .045, lw: .057 });
  line(ctx, () => {
    ctx.moveTo(-.408, .15);
    ctx.bezierCurveTo(-.45, -.008, -.23, -.023, -.246, .133);
    ctx.quadraticCurveTo(-.334, .109, -.33, .225);
  }, dark(skin, .25), .047);

  const eyeX = beard ? .636 : .654;
  const eyeY = -.095;
  const lash = dark(hairColor, beard ? .6 : .26);
  line(ctx, () => {
    ctx.moveTo(eyeX - .16, eyeY - .19);
    ctx.quadraticCurveTo(eyeX - .015, eyeY - .295, eyeX + .11, eyeY - .208);
  }, beard ? light(hairColor, .19) : lash, .083);
  if (R.eyes === 'blink' || R.eyes === 'happy') {
    line(ctx, () => {
      ctx.moveTo(eyeX - .114, eyeY + .03);
      ctx.quadraticCurveTo(eyeX - .006, eyeY + (R.eyes === 'happy' ? -.115 : .098), eyeX + .088, eyeY + .015);
    }, lash, .060);
  } else {
    blob(ctx, () => ell(ctx, eyeX, eyeY, .145, .174, -.13), '#fff4dd', { shade: 0, hl: 0, lw: .045 });
    blob(ctx, () => ell(ctx, eyeX + .045, eyeY + .012, .095, .139), '#513427', { shade: 0, hl: 0, lw: 0 });
    blob(ctx, () => circ(ctx, eyeX + .028 * LIGHT_X, eyeY - .046, .036), '#fff9eb', { shade: 0, hl: 0, lw: 0 });
  }
  blob(ctx, () => ell(ctx, .40, .302, .171, .098, -.06), beard ? '#c9876e' : '#d98c70', { shade: 0, hl: 0, lw: 0 });
  line(ctx, () => {
    ctx.moveTo(.914, .249);
    ctx.quadraticCurveTo(.953 + nose * .24, .215, .986 + nose * .25, .24);
  }, dark(skin, .27), .035);
  if (open) {
    blob(ctx, () => ell(ctx, beard ? .80 : .824, .482, .115, .096, .13), '#714139',
      { shade: 0, hl: 0, lw: .038 });
  } else {
    line(ctx, () => {
      ctx.moveTo(.683, .407);
      ctx.quadraticCurveTo(.764, .465 + jaw, .900, .417 + jaw);
    }, '#654035', .049);
  }
  ctx.restore();
  if (look.hairstyle) paintHair(ctx, R, look, 'front');
}

function paintTownHumanHead(ctx, R, look) {
  if (R.side) {
    paintTownProfile(ctx, R, look);
    return;
  }
  const { x, y, r } = R.head;
  const { skin, hairColor: hair, beard } = look;
  const jaw = R.mouth === 'open' ? .08 : R.mouth === 'grin' ? .04 : 0;
  const back = R.up;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  for (const sign of [-1, 1]) {
    blob(ctx, () => ell(ctx, sign * .91, .15, .21, .25), skin, { shade: .05, hl: 0, lw: .067 });
    if (!back) line(ctx, () => ctx.arc(sign * .97, .18, .09, -1.8, 1.7), dark(skin, .2), .045);
  }
  blob(ctx, () => {
    ctx.moveTo(-.9, -.22);
    ctx.bezierCurveTo(-1.02, -.93, -.55, -1.04, 0, -1.04);
    ctx.bezierCurveTo(.60, -1.04, .98, -.73, .94, -.28);
    ctx.bezierCurveTo(.99, .21, .94, .50 + jaw, .70, .72 + jaw);
    ctx.bezierCurveTo(.39, 1.01 + jaw, -.32, 1.01 + jaw, -.69, .69);
    ctx.quadraticCurveTo(-1.02, .4, -.9, -.22);
    ctx.closePath();
  }, skin, { shade: .12, hl: .08, lw: .068 });
  if (beard && !back) {
    blob(ctx, () => {
      ctx.moveTo(-.87, .39);
      ctx.quadraticCurveTo(.26, .70, .38, .52);
      ctx.quadraticCurveTo(.66, .45, .86, .46);
      ctx.bezierCurveTo(.91, .90 + jaw, .37, 1.04 + jaw, .04, 1.00 + jaw);
      ctx.quadraticCurveTo(-.76, .95 + jaw, -.87, .39);
      ctx.closePath();
    }, beard, { shade: .045, hl: .03, lw: .058 });
  }
  const loose = look.tuft ? R.sway * .058 : 0;
  blob(ctx, () => {
    ctx.moveTo(-.94, .14);
    ctx.bezierCurveTo(-1.20, -.72, -.68, -1.15, -.32, -1.07);
    ctx.quadraticCurveTo(-.02, -1.32, .17 + loose, look.tuft ? -1.35 : -1.15);
    ctx.quadraticCurveTo(.37 + loose, -1.37, .39, -1.08);
    ctx.bezierCurveTo(.80, -1.12, 1.17, -.74, .99, -.36);
    if (back) {
      ctx.bezierCurveTo(1.00, .27, .81, .73, .25, .76);
      ctx.quadraticCurveTo(-.72, .87, -.94, .14);
    } else {
      ctx.quadraticCurveTo(.84, -.18, .84, .14);
      ctx.quadraticCurveTo(.61, -.30, .57, -.56);
      ctx.quadraticCurveTo(.17, -.29, -.10, -.36);
      ctx.quadraticCurveTo(-.05, -.54, -.16, -.58);
      ctx.quadraticCurveTo(-.65, -.29, -.78, .09);
    }
    ctx.closePath();
  }, hair, { shade: .11, hl: .07, lw: .072 });
  const crown = back ? .24 : -.45;
  line(ctx, () => {
    ctx.moveTo(-.68, crown);
    ctx.quadraticCurveTo(-.53, -.66, -.21 + loose, -.90);
    ctx.moveTo(-.12, crown - .06);
    ctx.quadraticCurveTo(.18 + loose, -.64, .34 + loose, -.90);
  }, light(hair, .20), .049);
  if (!back) {
    blob(ctx, () => ell(ctx, 0, .30, .11, .083), dark(skin, .10), { shade: .025, hl: .025, lw: 0 });
  }
  ctx.restore();
  if (back) return;
  const brow = beard ? dark(hair, .17) : dark(hair, .14);
  for (const eye of eyePositions(R, .08)) line(ctx, () => {
    ctx.moveTo(eye.x - r * .15, eye.y - r * .23);
    ctx.quadraticCurveTo(eye.x, eye.y - r * .35, eye.x + r * .15, eye.y - r * .23);
  }, brow, r * .088);
  paintCheeks(ctx, R, .38);
  paintEyes(ctx, R, look.tuft ? 'sparkle' : 'round', .08);
  paintMouth(ctx, R, 'smile', x, y + (.53 + jaw * .38) * r);
}

function paintTownHat(ctx, R, straw, band) {
  const { x, y, r } = R.head;
  const tilt = R.side ? -.13 : R.up ? .05 : -.035;
  ctx.save();
  ctx.translate(x, y - r * .54);
  ctx.rotate(tilt);
  ctx.scale(r, r);
  blob(ctx, () => ell(ctx, .07, -.07, 1.30, .30), dark(straw, .10), { shade: .11, hl: .07, lw: .065 });
  blob(ctx, () => {
    ctx.moveTo(-.79, -.07);
    ctx.bezierCurveTo(-.74, -.49, -.55, -.83, -.10, -.86);
    ctx.bezierCurveTo(.42, -.91, .75, -.68, .84, -.15);
    ctx.quadraticCurveTo(.18, .12, -.79, -.07);
    ctx.closePath();
  }, straw, { shade: .11, hl: .075, lw: .065 });
  blob(ctx, () => {
    ctx.moveTo(-.77, -.25);
    ctx.quadraticCurveTo(.15, -.04, .81, -.33);
    ctx.lineTo(.84, -.15);
    ctx.quadraticCurveTo(.18, .11, -.79, -.07);
    ctx.closePath();
  }, band, { shade: .035, hl: 0, lw: .045 });
  ctx.restore();
}

function paintOtterHead(ctx, R, sp) {
  const { x, y, r } = R.head;
  const side = R.side;
  const jaw = R.mouth === 'open' ? .075 : 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  for (const u of side ? [-.22] : [-.74, .74]) {
    const earY = -.43 + .056 * R.sway;
    blob(ctx, () => ell(ctx, u, earY, .24, .26), sp.fur, { shade: .055, hl: .04, lw: .07 });
    if (!R.up) blob(ctx, () => ell(ctx, u, earY + .04, .13, .15), '#e4af83', { shade: 0, hl: 0, lw: 0 });
  }
  blob(ctx, () => {
    ctx.moveTo(-.98, -.16);
    ctx.bezierCurveTo(-.99, -1.06, .50, -1.14, .84, -.55);
    if (side) {
      ctx.quadraticCurveTo(.90, -.12, 1.23, .12);
      ctx.quadraticCurveTo(1.42, .40, 1.03, .69 + jaw);
    } else ctx.quadraticCurveTo(1.20, .25, .84, .63 + jaw);
    ctx.bezierCurveTo(.52, 1.02 + jaw, -.28, .98 + jaw, -.73, .71);
    ctx.quadraticCurveTo(-1.10, .54, -.98, -.16);
    ctx.closePath();
  }, sp.fur, { shade: .11, hl: .07, lw: .065 });
  if (!R.up) {
    blob(ctx, () => ell(ctx, side ? .71 : 0, .51 + jaw, side ? .56 : .78, .35, side ? -.14 : 0),
      sp.muzzle, { shade: .04, hl: .04, lw: 0 });
    blob(ctx, () => ell(ctx, side ? 1.17 : 0, .30, side ? .18 : .25, .126),
      '#594238', { shade: 0, hl: .035, lw: .035 });
    for (const sign of side ? [-1] : [-1, 1]) {
      const base = side ? .77 : sign * .30;
      line(ctx, () => {
        ctx.moveTo(base, .51);
        ctx.quadraticCurveTo(base + sign * .21, .50, base + sign * .35, .44 + R.sway * .012);
        ctx.moveTo(base, .59);
        ctx.quadraticCurveTo(base + sign * .17, .60, base + sign * .31, .65);
      }, '#9c6b4f', .038);
    }
  }
  ctx.restore();
  if (R.up) return;
  paintEyes(ctx, R, 'round', .032);
  paintMouth(ctx, R, 'w', x + (side ? .91 * r : 0), y + (.55 + jaw * .45) * r);
}

function childFriend({ scale = 1, skin, hair, hairColor, top, bottom, shoes, dress = false, trim, work, neck = false }) {
  const shirt = { color: top, collar: true, sleeve: { len: .45, cuff: true, cuffColor: trim } };
  return {
    procedural: true, top: -84 * scale, neck,
    gait: { bounce: .8, sway: 1.55, lift: 6.2, arms: .7 },
    build: mkBuild({ s: scale, headR: 13.8, headY: neck ? -61 : -62, shoulderY: -46, hipY: -22,
      torsoW: 19, hipW: 18, legGap: 3.9, legW: 5.9, armW: 4.9, armLen: 19, smoothPose: true,
      wave: { upper: 1.06, forearm: 2.65 }, work }),
    human: { skin, hairstyle: hair, hairColor, eyes: 'round', expression: 'smile', hat: 'none' },
    sp: { fur: skin }, sleeve: topSleeve(shirt),
    footwear: { color: shoes, boot: false },
    trousers: dress ? null : { color: bottom, cuff: trim },
    torso: (ctx, R) => {
      paintTopGarment(ctx, R, shirt);
      if (dress) paintDressBody(ctx, R, { color: bottom, straps: true, len: 6.5, flare: 4, sash: trim });
    },
  };
}

const marketShirt = { color: '#e2a267', collar: true, sleeve: { len: .46, cuff: true, cuffColor: '#f4d2a2' } };

function hazelHead(ctx, R) {
  const { x, y, r } = R.head;
  const { side, up } = R;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  const quills = side
    ? [[.57,-.71],[.29,-1.12],[-.09,-1.07],[-.46,-1.25],[-.64,-.97],[-1.05,-1.04],[-.98,-.67],[-1.31,-.70],[-1.21,-.33],[-1.43,-.19],[-1.26,.09],[-1.36,.35],[-1.08,.49],[-1.09,.78],[-.70,.75],[-.46,.93],[.29,.80]]
    : [[.95,.61],[1.14,.32],[1.27,.06],[1.09,-.17],[1.24,-.47],[.96,-.53],[.98,-.89],[.64,-.82],[.54,-1.15],[.23,-1.03],[0,-1.26],[-.24,-1.04],[-.55,-1.15],[-.65,-.83],[-.97,-.89],[-.97,-.53],[-1.23,-.47],[-1.10,-.17],[-1.27,.06],[-1.12,.34],[-.93,.64],[-.51,.86],[.52,.86]];
  blob(ctx, () => {
    const last = quills.at(-1), first = quills[0];
    ctx.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
    for (let i = 0; i < quills.length; i++) {
      const [px, py] = quills[i], [nx, ny] = quills[(i + 1) % quills.length];
      ctx.quadraticCurveTo(px, py, (px + nx) / 2, (py + ny) / 2);
    }
    ctx.closePath();
  }, '#77564d', { lw: .076, hl: .065, shade: .12 });
  for (const [px, py, dx] of (side ? [[-.97,-.39,.19],[-.7,.11,.18],[-.77,-.68,.19],[-.30,-.79,.15]]
    : [[-.74,-.55,.14],[-.29,-.83,.13],[.17,-.83,.14],[.58,-.56,.15],...(up ? [[-.45,.10,.16],[.15,.24,.15],[.57,.13,.16]] : [])])) {
    line(ctx, () => { ctx.moveTo(px, py); ctx.quadraticCurveTo(px + dx * .2, py + .12, px + dx, py + .22); }, '#9b7362', .055);
  }
  if (!up) {
    const coat = '#dfb68c';
    if (side) {
      blob(ctx, () => {
        ctx.moveTo(-.49,-.56); ctx.bezierCurveTo(.00,-.79,.69,-.67,.86,-.11);
        ctx.quadraticCurveTo(.97,.13,1.22,.28);
        ctx.quadraticCurveTo(1.35,.44,1.02,.57);
        ctx.bezierCurveTo(.78,.91,-.17,1.00,-.52,.59);
        ctx.quadraticCurveTo(-.80,.15,-.49,-.56); ctx.closePath();
      }, coat, { lw: .066, hl: .06, shade: .08 });
    } else {
      blob(ctx, () => {
        ctx.moveTo(-.79,.15); ctx.bezierCurveTo(-.8,-.21,-.58,-.68,0,-.60);
        ctx.bezierCurveTo(.58,-.68,.8,-.21,.79,.15);
        ctx.bezierCurveTo(.96,.56,.58,.99,0,.98);
        ctx.bezierCurveTo(-.58,.99,-.96,.56,-.79,.15); ctx.closePath();
      }, coat, { lw: .066, hl: .06, shade: .08 });
    }
    for (const ex of (side ? [-.49] : [-.69, .69])) {
      blob(ctx, () => ell(ctx, ex, -.45, .20, .22, ex * .35), coat, { lw: .066, hl: .03, shade: .05 });
      blob(ctx, () => ell(ctx, ex, -.45, .10, .12, ex * .35), '#bc8b79', { lw: 0, hl: 0 });
    }
    const nose = side ? 1.11 : 0;
    blob(ctx, () => ell(ctx, nose, .34, .14, .10, .04), '#554048', { lw: .04, hl: .045 });
    for (const ex of (side ? [.47] : [-.38, .38])) {
      blob(ctx, () => ell(ctx, ex, .02, .086, .121), '#4a3541', { lw: 0, hl: .045 });
      line(ctx, () => circ(ctx, ex, .035, .225), '#805e65', .055);
      blob(ctx, () => ell(ctx, ex + (side ? .01 : .09), .35, .11, .07), '#d09280', { lw: 0, hl: 0 });
    }
    if (!side) line(ctx, () => { ctx.moveTo(-.155,.026); ctx.quadraticCurveTo(0,-.04,.155,.026); }, '#805e65', .053);
    if (R.mouth === 'open') blob(ctx, () => ell(ctx, side ? .90 : 0, .57, .17, .11), '#6c454c', { lw: 0, hl: 0 });
    else line(ctx, () => { ctx.moveTo(nose - .19,.53); ctx.quadraticCurveTo(nose - .05,.68,nose + .11,.51); }, '#734d55', .055);
  }
  ctx.restore();
}

function beaverTail(ctx, R) {
  const { s, side, up } = R;
  const rootX = R.torsoX + (side ? -6 : up ? 2 : -5) * s;
  const rootY = R.hipY + 1.5 * s;
  const angle = (up ? .24 : Math.PI - .26) + R.wag * .09;
  ctx.save();
  ctx.translate(rootX, rootY);
  ctx.rotate(angle);
  ctx.scale((side ? 1 : up ? .82 : .58) * s, s);
  const paddle = () => {
    ctx.moveTo(-2, -2);
    ctx.bezierCurveTo(5, -2, 9, -5.3, 16, -5.3);
    ctx.bezierCurveTo(28, -5.3, 28, 5.7, 17, 5.7);
    ctx.bezierCurveTo(9, 5.7, 4, 2.4, -2, 2.4);
    ctx.closePath();
  };
  blob(ctx, paddle, '#876257', { lw: 1.15, hl: .6 });
  ctx.beginPath();
  paddle();
  ctx.clip();
  for (const k of [5, 10, 15, 20, 25]) line(ctx, () => {
    ctx.moveTo(k - 3, -6); ctx.lineTo(k + 3, 6);
    ctx.moveTo(k + 3, -6); ctx.lineTo(k - 3, 6);
  }, '#a57a68', .72);
  ctx.restore();
}

function beaverHead(ctx, R) {
  const { x, y, r } = R.head;
  const { side, up } = R;
  ctx.save(); ctx.translate(x, y); ctx.scale(r, r);
  for (const ex of (side ? [-.56] : [-.67, .67])) {
    blob(ctx, () => circ(ctx, ex, -.67, .30), '#966954', { lw: .07, hl: .055 });
    blob(ctx, () => circ(ctx, ex, -.67, .15), '#b78a72', { lw: 0 });
  }
  blob(ctx, () => {
    ctx.moveTo(-.88,-.39); ctx.bezierCurveTo(-.71,-1.14,.71,-1.15,.91,-.38);
    ctx.bezierCurveTo(1.13,.18,1.00,.67,.69,.81);
    ctx.bezierCurveTo(.29,1.05,-.38,1.01,-.75,.75);
    ctx.bezierCurveTo(-1.06,.55,-1.1,.01,-.88,-.39); ctx.closePath();
  }, '#ae7e60', { lw: .065, hl: .085, shade: .13 });
  if (!up) {
    const nose = side ? .93 : 0;
    blob(ctx, () => ell(ctx, side ? .69 : 0, .44, side ? .51 : .69, .36), '#dfbb91', { lw: .048, hl: .045, shade: .06 });
    blob(ctx, () => ell(ctx, nose, .22, .20, .125), '#614741', { lw: .045, hl: .058 });
    blob(ctx, () => rr(ctx, nose - .12, .51, .24, R.mouth === 'open' ? .28 : .20, .045),
      '#fff0ce', { lw: .037, hl: 0 });
    line(ctx, () => { ctx.moveTo(nose,.53); ctx.lineTo(nose,.69); }, '#a68770', .025);
    for (const ex of (side ? [.52] : [-.41, .41])) {
      blob(ctx, () => ell(ctx, ex, -.06, .087, .123), '#4f3c3a', { lw: 0, hl: .046 });
      blob(ctx, () => ell(ctx, ex + (side ? .01 : .11), .33, .13, .067), '#c69177', { lw: 0 });
    }
    line(ctx, () => {
      ctx.moveTo(nose - .26,.46); ctx.quadraticCurveTo(nose,.63,nose + .22,.44);
    }, '#755349', .047);
  }
  ctx.restore();
}

const NPC_DEFS = {
  workshop_beaver: {
    procedural: true, top: -91, head: beaverHead, back: beaverTail, neck: true,
    gait: { bounce: .68, sway: 1.18, lift: 5.9, arms: .55 },
    build: mkBuild({ headR: 15.6, headY: -70, shoulderY: -52, hipY: -27, torsoW: 24,
      hipW: 21, legGap: 4.5, legW: 6.2, armW: 5.5, armLen: 20, handR: 3.5, smoothPose: true,
      work: 'fit_block', wave: { upper: 1.08, forearm: 2.67 } }),
    sp: { fur: '#ae7e60', paw: '#ba8c6b' },
    sleeve: { color: '#dfb47e', len: .47, cuff: true },
    footwear: { color: '#78584c', boot: true },
    trousers: { color: '#6e857d', cuff: '#9aa892' },
    torso: (ctx, R) => overalls(ctx, R, '#dfb47e', '#6e857d'),
  },
  hazel: {
    procedural: true, top: -86, head: hazelHead, neck: true,
    gait: { bounce: .65, sway: 1.1, lift: 5.7, arms: .59 },
    build: mkBuild({ headR: 15.3, headY: -65, shoulderY: -48, hipY: -24, torsoW: 21,
      hipW: 19, legGap: 4, legW: 6.1, armW: 5.2, armLen: 18, handR: 3.25, smoothPose: true,
      work: 'shelve_book', wave: { upper: 1.06, forearm: 2.67 } }),
    sp: { fur: '#dcb28d', paw: '#d2a982' },
    sleeve: { color: '#a8adc3', len: .44, cuff: true },
    footwear: { color: '#7a6373', boot: false },
    trousers: { color: '#a68b98', cuff: '#c7a9ac' },
    torso: (ctx, R) => paintTopGarment(ctx, R, { color: '#a8adc3', collar: true }),
  },
  clara: {
    procedural: true, neck: true, top: -105,
    gait: { bounce: .67, sway: 1.24, lift: 6.5, arms: .58 },
    build: mkBuild({ headR: 14.7, headY: -77, shoulderY: -61, hipY: -28, torsoW: 24,
      hipW: 21, legGap: 4.7, legW: 6.9, armW: 5.4, armLen: 23, smoothPose: true,
      work: 'arrange_produce', wave: { upper: 1.06, forearm: 2.72 } }),
    human: { skin: '#bc805f', hairstyle: 'bun', hairColor: '#543b37', eyes: 'round', expression: 'smile', hat: 'none' },
    sp: { fur: '#bc805f' }, sleeve: topSleeve(marketShirt),
    footwear: { color: '#77534f', boot: false },
    trousers: { color: '#7f7a8e', cuff: '#b1a4a4' },
    torso: (ctx, R) => {
      paintTopGarment(ctx, R, marketShirt);
      paintDressBody(ctx, R, { color: '#749984', straps: true, len: 6.5, flare: 3.5, sash: '#eee0b8' });
    },
  },
  sophie: childFriend({ scale: 1.02, skin: '#bf865b', hair: 'ponytail', hairColor: '#332b2a',
    top: '#9eba9a', bottom: '#698f96', shoes: '#705b56', trim: '#d7dcc2', work: 'study', neck: true }),
  noah: childFriend({ scale: .88, skin: '#e8ad84', hair: 'curly', hairColor: '#7b4b39',
    top: '#e8ad62', bottom: '#7489a3', shoes: '#b2654d', trim: '#f4d7a6', work: 'hold_ball', neck: true }),
  amelia: childFriend({ scale: .90, skin: '#f4c5a7', hair: 'bob', hairColor: '#573c39',
    top: '#f5e3c9', bottom: '#ac8fbb', shoes: '#896487', trim: '#d4aec3', dress: true, work: 'sketch', neck: true }),
  leo: {
    prototype: true, top: -76,
    gait: { bounce: .78, sway: 1.6, lift: 7.9, arms: .59 },
    build: mkBuild({ headR: 13, headY: -59, shoulderY: -46, hipY: -22, torsoW: 19,
      hipW: 17, legGap: 4.5, armW: 5.4, armLen: 18, smoothPose: true, work: 'check_crop',
      wave: { upper: 1.18, forearm: 2.91 } }),
    human: { skin: '#c88758', hairColor: '#604332', tuft: true }, sp: { fur: '#c88758' },
    sleeve: { color: '#d9ac5e', len: .40, cuff: true },
    footwear: { boot: true, color: '#ab7548' },
    trousers: { color: '#858b66', cuff: '#a4a385' },
    torso: (ctx, R) => overalls(ctx, R, '#d9ac5e', '#858b66'),
  },
  grandpa_henry: {
    prototype: true, top: -104,
    gait: { bounce: .58, sway: 1.15, lift: 5.8, arms: .40 },
    build: mkBuild({ headR: 15, headY: -82, shoulderY: -67, hipY: -32, torsoW: 25,
      hipW: 22, legGap: 5.6, legW: 8, armW: 6.5, armLen: 26, smoothPose: true, work: 'water',
      wave: { upper: 1.04, forearm: 2.80 } }),
    human: { skin: '#bb845b', hairColor: '#ded7ca', beard: '#e5ddd0' }, sp: { fur: '#bb845b' },
    hat: (ctx, R) => paintTownHat(ctx, R, '#d6ae74', '#937057'),
    sleeve: { color: '#718985', len: .68, cuff: true, cuffColor: '#a4a99a' },
    footwear: { boot: true, color: '#a36a4e' },
    trousers: { color: '#91694f', cuff: '#b88e72' },
    torso: (ctx, R) => overalls(ctx, R, '#718985', '#91694f'),
  },
  oscar: {
    prototype: true, top: -90,
    gait: { bounce: .90, sway: 1.8, lift: 6.8, arms: .53 },
    build: mkBuild({ headR: 15, headY: -68, shoulderY: -53, hipY: -25, torsoW: 23,
      hipW: 22, legGap: 4.9, legW: 8, armW: 6.4, armLen: 22, smoothPose: true, work: 'rod',
      wave: { upper: 1.12, forearm: 2.76 } }),
    sp: { fur: '#b27e53', paw: '#b27e53', muzzle: '#f0d9b6', tail: 'otter' },
    hat: (ctx, R) => paintTownHat(ctx, R, '#dbc59d', '#868665'),
    sleeve: { color: '#e4d4b4', len: .53, cuff: true },
    trousers: { color: '#8b8665', cuff: '#afa682' },
    torso: otterVest,
  },
  benny: {
    build: mkBuild({ s: 1.25, headR: 21, headY: -61, shoulderY: -42, hipY: -15, torsoW: 30, hipW: 34, legGap: 7.5, legW: 10.5, armW: 8.5, armLen: 17, handR: 4.8, footW: 13, footH: 7, work: 'knead' }),
    sp: { fur: '#c8946a', muzzle: '#f3dcc0', ear: 'round', earR: 0.32, snout: 'bear', tail: 'stub', belly: true },
    torso: apron, hat: chefHat, top: -104,
  },
  mimi: {
    build: mkBuild({ headR: 11.5, headY: -66, shoulderY: -55, hipY: -25, armLen: 23, work: 'water' }),
    sp: { fur: '#fbf3ea', earInner: '#f9c6d7', ear: 'long', snout: 'rabbit', tail: 'cotton', eyes: 'sparkle', mouth: 'w' },
    sleeve: { color: '#efd19a', len: 0.45 },
    footwear: { boot:true,color:'#d8a753' },
    feet: (ctx, R) => { for (const i of [0, 1]) paintShoe(ctx, R, i, 'boots_yellow', null, '#d8a753'); },
    bottom: (ctx, R) => paintPants(ctx, R, '#95a575', { stop: 3.5, cuff: true }),
    torso: (ctx, R) => {
      const s = R.s, x = R.torsoX, y = R.shoulderY, tw = R.torsoW, g = '#95a575';
      paintTopGarment(ctx, R, { color: '#efd19a' });
      if (R.up) {
        line(ctx, () => { ctx.moveTo(x - tw * 0.32, y); ctx.lineTo(x + tw * 0.2, R.waistY); ctx.moveTo(x + tw * 0.32, y); ctx.lineTo(x - tw * 0.2, R.waistY); }, OUT, 4.6 * s);
        line(ctx, () => { ctx.moveTo(x - tw * 0.32, y); ctx.lineTo(x + tw * 0.2, R.waistY); ctx.moveTo(x + tw * 0.32, y); ctx.lineTo(x - tw * 0.2, R.waistY); }, g, 2.6 * s);
        blob(ctx, () => pelvisPath(ctx, R), g, { shade: 1.2 * s, hl: 0 });
        return;
      }
      const bw = R.side ? tw * 0.5 : tw * 0.62, bx = R.side ? x + tw * 0.5 - bw : x - bw / 2;
      blob(ctx, () => rr(ctx, bx, y + 5 * s, bw, R.hipY - y - 4 * s, 2 * s), g, { shade: 1.2 * s, hl: 0 });
      blob(ctx, () => pelvisPath(ctx, R), g, { shade: 1.2 * s, hl: 0 });
      const ends = R.side ? [[bx + 1.5 * s, x - tw * 0.3]] : [[bx + 1.5 * s, x - tw * 0.35], [bx + bw - 1.5 * s, x + tw * 0.35]];
      for (const [a, b] of ends) limb(ctx, () => { ctx.moveTo(a, y + 6 * s); ctx.lineTo(b, y - 0.3 * s); }, 2.4 * s, g, 1.5);
      ctx.fillStyle = PAL.yellow;
      for (const [a] of ends) { ctx.beginPath(); circ(ctx, a, y + 6.2 * s, 1.1 * s); ctx.fill(); }
      if (!R.side) blob(ctx, () => rr(ctx, x - 3 * s, y + 9 * s, 6 * s, 4 * s, 1 * s), dark(g, 0.08), { shade: 0, hl: 0, lw: 1.3 });
    },
    hat: earFlower, top: -91,
  },
  oliver: {
    build: mkBuild({ headR: 13, headY: -66, shoulderY: -53, hipY: -28, armLen: 23, work: 'binoculars' }),
    sp: { fur: '#cb8658', muzzle: '#fff3e2', ear: 'pointy', earInner: '#fff3e2', earTip: '#8a5a4a', snout: 'fox', tail: 'fox', paw: '#8a5a4a' },
    sleeve: { color: '#c6a281', len: 0.45 },
    feet: (ctx, R) => { for (const i of [0, 1]) paintShoe(ctx, R, i, 'boots_yellow', null, '#b88560'); },
    bottom: (ctx, R) => paintPants(ctx, R, '#866047', { frac: 0.5, cuff: true }),
    back: (ctx, R) => smallPack(ctx, R, 'back'),
    torso: (ctx, R) => {
      const s = R.s;
      paintTopGarment(ctx, R, { color: '#c6a281', collar: false });
      if (!R.up && !R.side) for (const g of [-1, 1]) blob(ctx, () => rr(ctx, R.torsoX + g * 5 * s - 2.5 * s, R.shoulderY + 6 * s, 5 * s, 4 * s, 1 * s), dark('#c6a281', 0.08), { shade: 0, hl: 0, lw: 1.3 });
      smallPack(ctx, R, 'straps');
      binocOnChest(ctx, R);
    },
    footwear: { boot:true,color:'#966e50' },
    hat: explorerHat, front: (ctx, R) => smallPack(ctx, R, 'top'), top: -83,
  },
  luna: {
    build: mkBuild({ headR: 13, headY: -63, shoulderY: -49, hipY: -23, armLen: 22, work: 'paint' }),
    sp: { fur: '#c1a6c4', muzzle: '#f2ecf5', ear: 'pointy', earInner: '#f6c1d4', snout: 'cat', tail: 'cat', eyes: 'round', mouth: 'w' },
    sleeve: { color: '#f6e4cd', len: 0.62, cuff: true, cuffColor: '#f2e6d4' },
    torso: (ctx, R) => {
      const s = R.s;
      paintDressBody(ctx, R, { color: '#f6e4cd', len: 4.5, flare: 3 });
      ctx.save(); ctx.beginPath(); torsoPath(ctx, R, 0.6 * s, R.waistY + 2 * s); skirtPath(ctx, R, 4.5, 3); ctx.clip();
      if (!R.up) splatters(ctx, R, R.torsoX, R.shoulderY + 3 * s);
      ctx.restore();
    },
    hat: beret, top: -81,
  },
  emma: {
    build: mkBuild({ headR: 15, headY: -84, shoulderY: -69, hipY: -38, torsoW: 22, hipW: 24, legGap: 4.5, legW: 7, armW: 5.5, armLen: 27, handR: 3.3, footW: 9, footH: 5.5, work: 'point' }),
    human: EMMA_LOOK, footwear: { color:'#ab735a' },
    sp: { fur: PAL.skin[3] },
    sleeve: { color: '#f4a3a0', len: 0.86, cuff: true },
    feet: (ctx, R) => { for (const i of [0, 1]) paintShoe(ctx, R, i, 'flats', null, '#b06f5a'); },
    bottom: (ctx, R) => blob(ctx, () => skirtPath(ctx, R, 22, 6), '#86bcd8', { shade: 1.6 * R.s }),
    torso: (ctx, R) => {
      const s = R.s, x = R.torsoX, y = R.shoulderY, coral = '#f4a3a0';
      paintTopGarment(ctx, R, { color: coral, hem: 3 });
      if (!R.up) {
        const vx = R.side ? x + R.torsoW * 0.32 : x;
        blob(ctx, () => { ctx.moveTo(vx - (R.side ? 1.5 : 3.5) * s, y); ctx.lineTo(vx + 3.5 * s, y); ctx.lineTo(vx + 1.6 * s, R.hipY + 3 * s); ctx.lineTo(vx - 1.6 * s, R.hipY + 3 * s); ctx.closePath(); }, '#fff6e8', { shade: 0, hl: 0, lw: 1.6 });
        ctx.fillStyle = '#fff6e8';
        if (!R.side) for (let k = 0; k < 3; k++) { blob(ctx, () => circ(ctx, x - 3 * s, y + (8 + k * 7) * s, 0.9 * s), '#f6e4cd', { shade: 0, hl: 0, lw: 1 }); }
      }
    },
    top: -108,
  },
  max: {
    build: mkBuild({ s: 0.92, headR: 12.8, headY: -49, shoulderY: -36, hipY: -16, torsoW: 19, hipW: 21, legGap: 4.6, legW: 7, armW: 5.6, armLen: 17, handR: 3.4, footW: 9.5, footH: 5.5, work: 'ball' }),
    sp: { fur: '#f7e2bf', muzzle: '#f6e4cd', ear: 'floppy', earFur: '#d9a77e', snout: 'dog', tail: 'dog', tailCol: '#e9c194', belly: true },
    front: bandana, top: -64,
  },
  pip: {
    build: mkBuild({ headR: 12, headY: -60, shoulderY: -47, hipY: -24, armLen: 21, sitEat: true }),
    sp: { fur: '#f8c3d2', earInner: '#f39bb5', ear: 'pig', snout: 'pig', snoutCol: '#f4a3bb', nose: '#e07c9a', tail: 'pig', paw: '#f4a9be' },
    sleeve: { color: '#ffffff', len: 0.45 },
    bottom: (ctx, R) => paintPants(ctx, R, '#9fcbea', { frac: 0.5, cuff: true }),
    torso: (ctx, R) => paintTopGarment(ctx, R, { color: '#ffffff' }),
    front: bowTie, top: -77,
  },
  coco: {
    build: mkBuild({ headR: 12, headY: -60, shoulderY: -47, hipY: -24, armLen: 21, sitEat: true }),
    sp: { fur: '#cfc8d4', earInner: '#f6c1d4', ear: 'round', earR: 0.48, snout: 'mouse', nose: '#f08aa6', tail: 'mouse', tailCol: '#f3b6c8', eyes: 'sparkle', mouth: 'w' },
    sleeve: { color: '#b6a0bd', len: 0.32, puff: true },
    torso: (ctx, R) => paintDressBody(ctx, R, { color: '#b6a0bd', collar: true }),
    top: -79,
  },
  kiki: {
    build: mkBuild({ headR: 12, headY: -60, shoulderY: -47, hipY: -24, armLen: 21, sitEat: true }),
    sp: { fur: '#c2b9c4', earInner: '#f6c1d4', ear: 'pointy', snout: 'cat', tail: 'cat', tabby: true, mouth: 'w' },
    sleeve: { color: '#dfae62', len: 0.88, cuff: true },
    torso: (ctx, R) => {
      const s = R.s, x = R.torsoX, y = R.shoulderY;
      if (!R.up) hood(ctx, R, '#dfae62');
      paintDressBody(ctx, R, { color: '#dfae62', len: 5, flare: 3 });
      if (R.up) hood(ctx, R, '#dfae62');
      else if (!R.side) for (let k = 0; k < 3; k++) blob(ctx, () => rr(ctx, x - 2 * s, y + (5 + k * 6) * s, 4 * s, 1.6 * s, 0.8 * s), '#ffffff', { shade: 0, hl: 0, lw: 1.1 });
    },
    top: -79,
  },
  bun: {
    build: mkBuild({ headR: 12, headY: -60, shoulderY: -47, hipY: -24, armLen: 21, sitEat: true }),
    sp: { fur: '#bd8c61', muzzle: '#f3dcc0', earInner: '#f6c1d4', ear: 'floppy', flop: true, snout: 'rabbit', tail: 'cotton', tailCol: '#fff3e2' },
    sleeve: { color: '#96a688', len: 0.86, cuff: true },
    torso: (ctx, R) => paintTopGarment(ctx, R, { color: '#96a688', hem: 1.5 }),
    front: (ctx, R) => paintScarf(ctx, R, '#c58267', '#fff6e8'), top: -91,
  },
};

function paintNpcRig(ctx, D, R, opt = {}) {
  const sp = D.sp, s = R.s, paw = sp.paw || sp.fur;
  inView(ctx, R, () => {
  if (!opt.noShadow) paintShadow(ctx, R);
  paintProp(ctx, R, 'under', D);
  if (!R.up) paintTail(ctx, R, sp);
  if (D.human && !D.prototype) paintHair(ctx, R, D.human, 'back');
  if (D.back) D.back(ctx, R);
  if (R.resident) {
    R.handType = D.human ? 'human' : sp.snout === 'pig' ? 'hoof' : 'paw';
    for (const i of R.legOrder || [0, 1]) {
      const far = R.side && i === 0 && (!D.human || D.prototype);
      const skin = D.human ? D.human.skin : sp.fur;
      const shoe = far && D.prototype && D.footwear
        ? { ...D.footwear, color: dark(D.footwear.color, .12) }
        : D.footwear;
      const legColor = far ? dark(skin, .16) : skin;
      if (D.trousers) {
        const { color, cuff } = D.trousers;
        townLeg(ctx, R, i, legColor, shoe, R.side && i === 0
          ? { color: dark(color, .12), cuff: dark(cuff, .15) }
          : D.trousers);
      } else residentLeg(ctx, R, i, legColor, shoe);
    }
    if (D.trousers) paintPantsWaist(ctx, R, D.trousers.color);
  } else {
    paintLegs(ctx, R, D.human ? D.human.skin : sp.fur);
    if (D.feet) D.feet(ctx, R); else for (const i of [0, 1]) paintShoe(ctx, R, i, 'paw', null, dark(paw, 0.06));
  }
  if (D.bottom) D.bottom(ctx, R);
  armPass(ctx, R, 'back', paw, D.sleeve);
  if (D.neck) paintResidentNeck(ctx, R, D.human?.skin ?? sp.fur);
  blob(ctx, () => torsoPath(ctx, R), sp.fur, { shade: 2 * s });
  if (sp.belly && !R.up) blob(ctx, () => ell(ctx, R.torsoX + (R.side ? R.torsoW * 0.2 : 0), R.hipY - 6 * s, R.torsoW * (R.side ? 0.25 : 0.32), 6.5 * s), sp.muzzle, { shade: 0, hl: 0, lw: 0 });
  if (D.torso) D.torso(ctx, R);
  if (R.up) paintTail(ctx, R, sp);
  paintProp(ctx, R, 'mid', D);
  armPass(ctx, R, 'front', paw, D.sleeve);
  if (D.head) D.head(ctx, R);
  else if (D.prototype) sculptedHead(ctx, R, D);
  else if (D.procedural && R.side) paintTownProfile(ctx, R, D.human);
  else if (D.human && R.side && R.resident) emmaProfile(ctx,R,D.human);
  else if (D.human) {
    layerHead(ctx, R, D.human.skin); layerFace(ctx, R, null, D.human); paintHair(ctx, R, D.human, 'front');
  } else if (R.resident && R.side) animalProfile(ctx,R,sp);
  else paintAnimalHead(ctx, R, sp);
  if (D.hat && !D.prototype) D.hat(ctx, R);
  paintProp(ctx, R, 'held', D);
  armPass(ctx, R, 'over', paw, D.sleeve);
  paintProp(ctx, R, 'top', { paw });
  if (D.front) D.front(ctx, R);
  });
}

export function paintNpc(ctx, id, dir, anim, frame) {
  if (id === 'benny' && dir < 4) {
    paintBenny(ctx, anim === 6 || anim === 9 ? 0 : dir, anim, frame);
    return;
  }
  const def = NPC_DEFS[id], art = NPC[id];
  if (!def || (!art && !def.prototype && !def.procedural)) return;
  if (dir === 4) {
    if (!art) return;
    const reference = bitmap('npc.' + id);
    if (reference) ctx.drawImage(reference, reference.width * .8, 0, reference.width / 5,
      reference.height, -art.ax, -art.ay, art.w, art.h);
    return;
  }
  ctx.save();
  const scale = art ? art.ay / Math.abs(def.top) : 1;
  ctx.scale(scale,scale);
  const walking = anim === 1 || anim === 8;
  const gait = def.gait && walking;
  const pose = rigFor(dir, gait && anim === 1 ? 0 : anim, gait ? 0 : frame, def.build, true);
  if (gait) {
    pose.anim = anim === 8 ? 'carry_walk' : 'walk';
    articulateResidentWalk(pose, frame, def.gait, anim === 8);
  } else if (!def.human && pose.side && pose.anim === 'walk') sideStride(pose, frame, def.sp);
  if (def.prototype && anim === 9) pose.headTilt = (pose.head.y - pose.shoulderY - (def.build.headY - def.build.shoulderY)) * .025;
  if (def.prototype && (anim === 7 || anim === 8)) pose.prop = { kind: 'crop' };
  paintNpcRig(ctx, def, pose, { noShadow: true });
  ctx.restore();
}

/** Noah's story pose, with the umbrella shaft anchored in his left hand. */
export function paintNoahWithUmbrella(ctx, drawUmbrella) {
  const def = NPC_DEFS.noah;
  const R = rigFor(0, 0, 0, def.build, true);
  const { s, head } = R;
  const [right, left] = R.arms;
  left.hand = { x: 18 * s, y: R.shoulderY - 1 * s };
  left.el = { x: 14 * s, y: R.shoulderY + 12 * s };
  left.layer = 'over';
  left.handPose = 'grip';
  left.seamlessSleeve = true;

  // The free hand waves towards Amelia while the umbrella stays steady.
  const mirror = ({ x, y }) => ({ x: -x, y });
  const wave = waveArm(mirror(right.sh), mirror(right.hand), R.b.armLen, 5, R.b.wave);
  Object.assign(right, { hand: mirror(wave.hand), el: mirror(wave.el),
    handPose: wave.handPose, palmTurn: -wave.palmTurn, layer: 'over' });

  drawUmbrella(ctx, left.hand, head.y - head.r - 3 * s);
  paintNpcRig(ctx, def, R, { noShadow: true });
}

/** Pose a side-facing player and return the ball's contact point. */
export function paintBallPartner(ctx, id, outfit, direction, reach) {
  const { L, R } = id === 'player' ? storyPose(outfit, direction, 0, 0)
    : { R: rigFor(direction, 0, 0, NPC_DEFS[id].build, true) };
  const [far, near] = R.arms;
  const { s, shoulderY, torsoX } = R;
  // Keep the far arm close to the body in profile. The near arm leads the pass and catch.
  far.hand = { x: torsoX, y: shoulderY + (17 - 3 * reach) * s };
  far.el = { x: far.sh.x - 2 * s, y: shoulderY + 11 * s };
  far.layer = 'back';
  near.hand = { x: torsoX + (13 + 6 * reach) * s, y: shoulderY + (17 - 10 * reach) * s };
  near.el = elbowFor(near.sh, near.hand, R.b.armLen, { x: -.35, y: 1 });
  near.layer = 'over';
  if (id === 'player') paintPlayerRig(ctx, L, R, { noShadow: true, approved: true });
  else paintNpcRig(ctx, NPC_DEFS[id], R, { noShadow: true });
  return { x: (near.hand.x + 3 * s) * R.fx, y: near.hand.y - 7 };
}

export function headTop(id) {
  if (NPC[id]) return -NPC[id].ay;
  if (id === 'player') return -83;
  return NPC_DEFS[id] ? NPC_DEFS[id].top : -80;
}

// ---------------------------------------------------------------- portraits and icons
export function paintPortrait(ctx, id, size, outfit, anim = 0, frame = 0) {
  if (!NPC_DEFS[id]) {
    ctx.save();ctx.beginPath();ctx.rect(0,0,size,size);ctx.clip();
    const scale=size/36;
    ctx.translate(size/2,73*scale);ctx.scale(scale,scale);
    paintPlayer(ctx,outfit,0,0,0);ctx.restore();return;
  }
  const height = -headTop(id);
  const scale = size / (height * .57);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, size, size);
  ctx.clip();
  ctx.translate(size / 2, height * scale);
  ctx.scale(scale, scale);
  paintNpc(ctx, id, 0, anim, frame);
  ctx.restore();
}

const ICON_VIEW = {
  top: { cx: 0, cy: -28, ext: 44 }, bottom: { cx: 0, cy: -8, ext: 36 }, dress: { cx: 0, cy: -24, ext: 44 },
  shoes: { cx: 0, cy: -4, ext: 28 }, hat: { cx: 0, cy: -69, ext: 56 }, glasses: { cx: 0, cy: -52, ext: 38 },
  backpack: { cx: 0, cy: -25, ext: 34 }, accessory: { cx: 0, cy: -33, ext: 34 },
};
export function paintOutfitIcon(ctx, slot, id, size) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (!id || id === 'none') {
    ctx.setLineDash([size * 0.07, size * 0.06]);
    ctx.lineWidth = Math.max(1.5, size * 0.045); ctx.strokeStyle = PAL.outlineSoft;
    ctx.beginPath(); ctx.arc(size / 2, size / 2, size * 0.34, 0, TAU); ctx.stroke();
    ctx.restore(); return;
  }
  if (slot in PLAYER_OPTIONS) {
    paintPortrait(ctx, 'player', size, { ...DEFAULT_OUTFIT, [slot]: id });
    ctx.restore(); return;
  }
  let v = ICON_VIEW[slot] || ICON_VIEW.top;
  if (slot === 'accessory' && id === 'bow_pink') v = { cx: 10.5, cy: -67.5, ext: 20 };
  if (slot === 'accessory' && id === 'cape_hero') v = { cx: 0, cy: -22, ext: 42 };
  const icDir = slot === 'backpack' || (slot === 'accessory' && id === 'cape_hero') ? 1 : slot === 'shoes' ? 2 : 0;
  const R = rigFor(icDir, 0, 0, CHILD);
  R.icon = true;
  if (slot === 'bottom') for (const Lg of R.legs) Lg.foot = { x: Lg.foot.x * 1.15, y: 12 };
  if (slot === 'shoes') { R.legs[0].foot = { x: -8, y: 1 }; R.legs[1].foot = { x: 4, y: -1 }; }
  if (slot === 'top' || slot === 'dress') {
    for (const [i, g] of [[0, -1], [1, 1]]) {
      const A = R.arms[i];
      A.hand = { x: g * (R.torsoW / 2 + 9), y: R.shoulderY + 14 };
      A.el = elbowFor(A.sh, A.hand, 14, { x: g, y: 0.35 });
    }
  }
  const sc = size / v.ext;
  ctx.translate(size / 2, size / 2); ctx.scale(sc, sc); ctx.translate(-v.cx, -v.cy);
  const L = resolveLook({ ...DEFAULT_OUTFIT, hairstyle: 'short' });
  switch (slot) {
    case 'top': { const sp = TOP_SPEC[id] || TOP_SPEC.tee_sun; if (sp.hood) hood(ctx, R, sp.color); armPass(ctx, R, 'back', L.skin, topSleeve(sp)); paintTopGarment(ctx, R, sp); break; }
    case 'bottom': paintBottomItem(ctx, R, id); break;
    case 'dress': { const sp = DRESS_SPEC[id] || DRESS_SPEC.dress_sun; if (sp.sleeve) armPass(ctx, R, 'back', L.skin, topSleeve(sp)); paintDressBody(ctx, R, sp); break; }
    case 'shoes': for (const i of [0, 1]) paintShoe(ctx, R, i, id, L.skin); break;
    case 'hat': paintHatItem(ctx, R, id, L); break;
    case 'glasses': paintGlassesItem(ctx, R, id); break;
    case 'backpack': paintBackpackItem(ctx, R, id, 'top'); break;
    case 'accessory':
      if (id === 'berry_scarf') paintScarf(ctx, R, '#b86880', '#f5c9b8');
      else if (id === 'garden_bandana') bandana(ctx, R);
      else if (id === 'scarf_teal') paintScarf(ctx, R, '#5ec2b5', '#e4f8f2');
      else if (id === 'bow_pink') paintBow(ctx, R, false);
      else paintCape(ctx, R, 'up');
      break;
    default: break;
  }
  ctx.restore();
}
