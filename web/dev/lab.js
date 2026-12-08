// Collision & scale lab: the real core + renderer in a small test yard, with debug overlays
// (visual bounds, collision shapes, interaction zones, depth-sort lines) and automated checks
// for navigation, depth sorting, four-direction sprites and clothing alignment.

import { GameCore, DATA, IN } from '../scripts/engine/wasm.js';
import { Renderer } from '../scripts/engine/renderer.js';
import { Input } from '../scripts/engine/input.js';
import { prepareArt } from '../scripts/art/raster.js';
import { PROP_ART } from '../scripts/art/environment.js';
import { CHAR_BOUNDS, ANIMS, DEFAULT_OUTFIT, CLOTHING, PLAYER_OPTIONS, DIRS, paintPlayer } from '../scripts/art/characters.js';

const $ = (s) => document.querySelector(s);
const RADIUS = 10;
const FILES = [
  [DATA.props, 'assets/data/props.txt'], [DATA.npcs, 'assets/data/npcs.txt'], [DATA.recipes, 'assets/data/recipes.txt'],
  [DATA.adventures, 'assets/data/adventures.txt'],
  [DATA.wardrobe, 'assets/data/wardrobe.txt'], [DATA.rewards, 'assets/data/rewards.txt'],
  ...['town', 'home', 'bakery', 'school', 'clinic', 'market', 'library', 'workshop'].map((s) => [DATA.scene, `assets/data/scenes/${s}.txt`]),
  [DATA.scene, 'dev/scenes/lab.txt'],
];

const core = await GameCore.load('game.wasm');
core.init(7);
for (const [k, f] of FILES) core.loadData(k, await (await fetch(f)).text());
core.finish();
core.cmd(new URLSearchParams(location.search).get('body') === 'girl' ? 'wardrobe preset girl' : 'wardrobe preset boy');
const bakeryPreview = new URLSearchParams(location.search).has('bakery');
const playgroundPreview = new URLSearchParams(location.search).has('playground');
core.cmd(playgroundPreview ? 'teleport town 9 21' : bakeryPreview ? 'teleport bakery 6 6' : 'teleport lab 8 11');

const renderer = new Renderer($('#world'));
const input = new Input($('#world'), $('#joystick'), renderer);
renderer.setNpcs(core.cmdLines('npcs').map(row => ({ index: +row[1], id: row[2] })));
if (bakeryPreview || playgroundPreview) {
  document.querySelectorAll('.legend input').forEach(input => { input.checked = false; });
}
const outfit = () => { const o = {}; for (const [s, id] of core.cmdLines('wardrobe get')) o[s] = id; return o; };
const syncScene = () => { renderer.setScene(core.cmdLines('scene info')); renderer.setOutfit(outfit()); };
syncScene();

// ---- geometry from the core (world units) --------------------------------------------
function readShapes() {
  const g = { solid: [], visual: {}, sort: {}, use: [] };
  for (const t of core.cmdLines('debug shapes')) {
    const [kind, prop, type, ...rest] = t;
    if (kind === 'solid' || kind === 'use') g[kind].push({ prop: +prop, type, nums: rest.map((v) => v.includes(',') ? v.split(',').map(Number) : +v) });
    else if (kind === 'visual') g.visual[prop] = [type, ...rest].map(Number);
    else if (kind === 'sort') g.sort[prop] = [type, ...rest].map(Number);
  }
  return g;
}
let shapes = readShapes();
const [navSize, ...navRows] = core.cmd('debug navigation').trim().split('\n');
const navCell = Number(navSize.split(' ')[1]);
const props = () => renderer.scene.props.map((p, i) => ({ i, kind: p.kind, x: p.x, y: p.y }));

const segDist = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
function inside(s, x, y) {
  const n = s.nums;
  if (s.type === 'circle') return Math.hypot(x - n[0], y - n[1]) <= n[2];
  if (s.type === 'rect') return x >= n[0] && x <= n[2] && y >= n[1] && y <= n[3];
  if (s.type === 'capsule') return segDist(x, y, n[0], n[1], n[2], n[3]) <= n[4];
  let sign = 0; // convex poly
  for (let i = 0; i < n.length; i++) {
    const [ax, ay] = n[i], [bx, by] = n[(i + 1) % n.length];
    const c = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (Math.abs(c) < 1e-6) continue;
    if (!sign) sign = Math.sign(c); else if (Math.sign(c) !== sign) return false;
  }
  return true;
}
function distTo(s, x, y) {
  const n = s.nums;
  if (inside(s, x, y)) return 0;
  if (s.type === 'circle') return Math.hypot(x - n[0], y - n[1]) - n[2];
  if (s.type === 'rect') return Math.hypot(Math.max(n[0] - x, 0, x - n[2]), Math.max(n[1] - y, 0, y - n[3]));
  if (s.type === 'capsule') return segDist(x, y, n[0], n[1], n[2], n[3]) - n[4];
  let d = Infinity;
  for (let i = 0; i < n.length; i++) d = Math.min(d, segDist(x, y, ...n[i], ...n[(i + 1) % n.length]));
  return d;
}
// `debug shapes` prints one decimal, so allow a quarter unit of rounding.
const overlapsSolid = (x, y) => shapes.solid.some((s) => distTo(s, x, y) < RADIUS - 0.25);
function bodyOf(prop) {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const s of shapes.solid.filter((q) => q.prop === prop)) {
    const n = s.nums;
    const pts = s.type === 'circle' ? [[n[0] - n[2], n[1] - n[2]], [n[0] + n[2], n[1] + n[2]]]
      : s.type === 'rect' ? [[n[0], n[1]], [n[2], n[3]]]
        : s.type === 'capsule' ? [[Math.min(n[0], n[2]) - n[4], Math.min(n[1], n[3]) - n[4]], [Math.max(n[0], n[2]) + n[4], Math.max(n[1], n[3]) + n[4]]]
          : n;
    for (const [x, y] of pts) { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); }
  }
  return b;
}
function areaOf(s) {
  const n = s.nums;
  if (s.type === 'circle') return Math.PI * n[2] * n[2];
  if (s.type === 'rect') return (n[2] - n[0]) * (n[3] - n[1]);
  if (s.type === 'capsule') return Math.PI * n[4] * n[4] + Math.hypot(n[2] - n[0], n[3] - n[1]) * 2 * n[4];
  let a = 0; for (let i = 0; i < n.length; i++) { const [ax, ay] = n[i], [bx, by] = n[(i + 1) % n.length]; a += ax * by - bx * ay; }
  return Math.abs(a) / 2;
}

// ---- live view ---------------------------------------------------------------------------
let running = true;
let last = performance.now();
const player = () => { const t = core.cmd('state').split('\n')[1].split(' '); return { x: +t[1], y: +t[2], dir: +t[3] }; };
function overlay() {
  const ctx = renderer.ctx, s = renderer.scale;
  ctx.setTransform(s, 0, 0, s, -renderer.cam.x * s, -renderer.cam.y * s);
  ctx.lineWidth = 1.5 / renderer.zoom;
  const path = (sh) => {
    const n = sh.nums; ctx.beginPath();
    if (sh.type === 'circle') ctx.arc(n[0], n[1], n[2], 0, Math.PI * 2);
    else if (sh.type === 'rect') ctx.rect(n[0], n[1], n[2] - n[0], n[3] - n[1]);
    else if (sh.type === 'capsule') { ctx.lineWidth = n[4] * 2; ctx.moveTo(n[0], n[1]); ctx.lineTo(n[2], n[3]); }
    else { ctx.moveTo(...n[0]); for (const p of n.slice(1)) ctx.lineTo(...p); ctx.closePath(); }
  };
  if ($('#show-nav').checked) {
    ctx.fillStyle='rgba(78,173,126,.20)';
    navRows.forEach((row,y) => {
      for (let x=0;x<row.length;x++) if (row[x]==='1') ctx.fillRect(x*navCell,y*navCell,navCell,navCell);
    });
    ctx.fillStyle='#734593';
    for (const p of props()) { ctx.beginPath(); ctx.arc(p.x,p.y,3,0,Math.PI*2); ctx.fill(); }
  }
  if ($('#show-visual').checked) {
    ctx.setLineDash([5, 4]); ctx.strokeStyle = '#c0306a';
    for (const v of Object.values(shapes.visual)) ctx.strokeRect(v[0], v[1], v[2] - v[0], v[3] - v[1]);
    ctx.setLineDash([]);
  }
  if ($('#show-use').checked) { ctx.strokeStyle = '#2a9d5f'; for (const u of shapes.use) { path(u); ctx.stroke(); ctx.lineWidth = 1.5 / renderer.zoom; } }
  if ($('#show-solid').checked) {
    for (const so of shapes.solid) {
      path(so);
      if (so.type === 'capsule') { ctx.strokeStyle = 'rgba(230,40,60,.45)'; ctx.stroke(); ctx.lineWidth = 1.5 / renderer.zoom; } else { ctx.fillStyle = 'rgba(230,40,60,.45)'; ctx.fill(); }
    }
  }
  if ($('#show-sort').checked) {
    ctx.strokeStyle = '#3a7bd5';
    for (const [k, v] of Object.entries(shapes.visual)) { const sy = shapes.sort[k][1]; ctx.beginPath(); ctx.moveTo(v[0], sy); ctx.lineTo(v[2], sy); ctx.stroke(); }
    const p = player();
    ctx.beginPath(); ctx.arc(p.x, p.y, RADIUS, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x - 14, p.y); ctx.lineTo(p.x + 14, p.y); ctx.stroke();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
let demoTime = new URLSearchParams(location.search).has('walk') ? 0 : null;
function loop(now) {
  if (running) {
    const dt = Math.min(100, now - last);
    input.apply(core);
    if (demoTime !== null) {
      const direction = [2, 3, 1, 0][Math.floor(demoTime / 600) % 4];
      core.input[IN.moveX] = VEC[direction][0];
      core.input[IN.moveY] = VEC[direction][1];
      demoTime += dt;
    }
    const n = core.frame(dt);
    renderer.draw(core, n, dt);
    overlay();
    const p = player();
    $('#state').textContent = `feet ${p.x.toFixed(1)}, ${p.y.toFixed(1)} · facing ${DIRS[p.dir]}${overlapsSolid(p.x, p.y) ? ' · INSIDE A SOLID' : ''}`;
  }
  last = now;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
window.addEventListener('resize', () => renderer.resize());

// ---- controls ------------------------------------------------------------------------------
const OUTFITS = [
  {},
  { top: 'hoodie_mint', bottom: 'skirt_tutu', shoes: 'boots_yellow', accessory: 'cape_hero', backpack: 'bag_star' },
  { dress: 'dress_dots', hat: 'hat_sun', glasses: 'glasses_round', accessory: 'bow_pink', hairstyle: 'ponytail' },
  { top: 'tee_stripe', bottom: 'jeans_blue', hat: 'cap_red', accessory: 'scarf_teal', backpack: 'bag_bear', hairstyle: 'curly' },
];
let outfitIndex = 0;
for (const b of document.querySelectorAll('[data-body]')) b.onclick = () => { core.cmd(`wardrobe preset ${b.dataset.body}`); renderer.setOutfit(outfit()); };
$('#outfit').onclick = () => {
  outfitIndex = (outfitIndex + 1) % OUTFITS.length;
  for (const [slot, id] of Object.entries(OUTFITS[outfitIndex])) core.cmd(`wardrobe set ${slot} ${id}`);
  renderer.setOutfit(outfit());
};
const VEC = [[0, 1], [0, -1], [1, 0], [-1, 0]];
function face(dir) {
  const p = player();
  core.input[IN.moveX] = VEC[dir][0]; core.input[IN.moveY] = VEC[dir][1];
  core.frame(1000 / 60);
  core.input[IN.moveX] = 0; core.input[IN.moveY] = 0;
  core.cmd(`place ${p.x} ${p.y}`);
}
for (const b of document.querySelectorAll('[data-dir]')) b.onclick = () => face(+b.dataset.dir);

// ---- checks ---------------------------------------------------------------------------------
const results = [];
function report(name, ok, detail = '') {
  results.push({ name, ok, detail });
  const li = document.createElement('li');
  li.className = ok ? 'pass' : 'fail';
  li.textContent = name;
  if (detail) { const s = document.createElement('small'); s.textContent = detail; li.append(s); }
  $('#results').append(li);
}
async function check(name, fn) {
  try { const d = await fn(); report(name, true, d || ''); } catch (e) { report(name, false, String(e && e.message || e)); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
/** Simulate `secs` at 60 Hz; fail if the child ever overlaps a physical shape. */
function sim(secs, stopWhen) {
  for (let i = 0; i < secs * 60; i++) {
    core.frame(1000 / 60);
    const p = player();
    assert(!overlapsSolid(p.x, p.y), `inside a solid at ${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    if (stopWhen && stopWhen(p)) return i / 60;
  }
  return secs;
}
const stick = (x, y) => { core.input[IN.moveX] = x; core.input[IN.moveY] = y; };
const tap = (x, y) => { core.input[IN.tap] = 1; core.input[IN.tapX] = x; core.input[IN.tapY] = y; };
const named = (kind) => props().find((p) => p.kind === kind);
const SOLID_KINDS = ['tree_round', 'bench', 'lamp', 'signpost', 'dining_table', 'easel'];
function drawOrder(propIndex) {
  core.frame(16.7);
  let pi = -1, ti = -1;
  for (let i = 0; i < core.entries.length / 8; i++) {
    const k = core.entries[i * 8], id = core.entries[i * 8 + 1];
    if (k === 2) pi = i;
    if (k === 1 && id === propIndex) ti = i;
  }
  return pi < ti ? 'behind' : 'front';
}

async function runAll() {
  running = false;
  $('#results').replaceChildren();
  results.length = 0;
  shapes = readShapes();
  core.input[IN.viewW] = 900; core.input[IN.viewH] = 700;

  await check('Visual bounds in props.txt match the sprite boxes (PROP_ART)', async () => {
    const text = await (await fetch('assets/data/props.txt')).text();
    let kind = null; const bad = [];
    for (const l of text.split('\n')) {
      const t = l.replace(/#.*/, '').trim().split(/\s+/);
      if (t[0] === 'kind') kind = t[1];
      if (t[0] === 'visual') {
        const a = PROP_ART[kind], want = [-a.ax, -a.ay, a.w - a.ax, a.h - a.ay];
        if (t.slice(1).some((v, i) => Math.abs(+v - want[i]) > 0.5)) bad.push(`${kind}: ${t.slice(1).join(' ')} vs ${want.join(' ')}`);
      }
    }
    assert(!bad.length, bad.join('\n'));
    return `${Object.keys(PROP_ART).length} kinds`;
  });

  await check('Collision areas are a small part of each sprite (no invisible walls)', () => {
    const rows = [];
    for (const p of props()) {
      const v = shapes.visual[p.i], solids = shapes.solid.filter((s) => s.prop === p.i);
      if (!v || !solids.length) continue;
      const ratio = solids.reduce((a, s) => a + areaOf(s), 0) / ((v[2] - v[0]) * (v[3] - v[1]));
      rows.push(`${p.kind} ${(ratio * 100).toFixed(0)}%`);
      assert(ratio < 0.45, `${p.kind}: collision is ${(ratio * 100).toFixed(0)}% of its sprite`);
    }
    return rows.join(', ');
  });

  await check('Walks all the way round every object (never inside a solid)', () => {
    for (const kind of SOLID_KINDS) {
      const p = named(kind), b = bodyOf(p.i), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, m = RADIUS + 14;
      const ring = [[cx, b.y0 - m], [b.x1 + m, cy], [cx, b.y1 + m], [b.x0 - m, cy]];
      assert(core.cmd(`place ${ring[0][0]} ${ring[0][1]}`).startsWith('ok'), `${kind}: north side free`);
      for (let k = 1; k <= 4; k++) {
        const [x, y] = ring[k % 4];
        assert(core.cmd(`walk ${x} ${y}`).startsWith('ok 1'), `${kind}: side ${k} reachable`);
        sim(5, (q) => Math.hypot(q.x - x, q.y - y) < 1.5);
        const q = player();
        assert(Math.hypot(q.x - x, q.y - y) < 2, `${kind}: did not reach side ${k} (${x},${y}), at ${q.x},${q.y}`);
      }
    }
  });

  await check('Approaches every object from four directions up to its physical body', () => {
    const out = [];
    for (const kind of SOLID_KINDS) {
      const p = named(kind), b = bodyOf(p.i), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      for (const [dx, dy, x, y] of [[0, 1, cx, b.y0 - 40], [0, -1, cx, b.y1 + 40], [1, 0, b.x0 - 40, cy], [-1, 0, b.x1 + 40, cy]]) {
        assert(core.cmd(`place ${x} ${y}`).startsWith('ok'), `${kind}: start free`);
        stick(dx, dy); sim(1.2); stick(0, 0);
        const q = player();
        const gap = Math.min(...shapes.solid.filter((s) => s.prop === p.i).map((s) => distTo(s, q.x, q.y))) - RADIUS;
        assert(gap < 4 || Math.hypot(q.x - x, q.y - y) > 60, `${kind} from ${dx},${dy}: stopped ${gap.toFixed(1)} away from the body`);
        out.push(gap.toFixed(1));
      }
    }
    return `gaps to the physical shapes: ${out.join(' ')}`;
  });

  await check('Walks behind and in front of the tree and the bench (depth by ground line)', () => {
    for (const kind of ['tree_round', 'bench']) {
      const p = named(kind), b = bodyOf(p.i), cx = (b.x0 + b.x1) / 2;
      assert(core.cmd(`place ${cx} ${b.y0 - RADIUS - 2}`).startsWith('ok'), 'behind free');
      assert(drawOrder(p.i) === 'behind', `${kind}: child north of it must be drawn behind`);
      assert(core.cmd(`place ${cx} ${b.y1 + RADIUS + 2}`).startsWith('ok'), 'front free');
      assert(drawOrder(p.i) === 'front', `${kind}: child south of it must be drawn in front`);
    }
    // Along the whole bench behind it, then in front of it, in a straight line.
    const p = named('bench'), b = bodyOf(p.i);
    for (const y of [b.y0 - RADIUS - 2, b.y1 + RADIUS + 2]) {
      core.cmd(`place ${b.x0 - 40} ${y}`);
      stick(1, 0); sim(1.4); stick(0, 0);
      const q = player();
      assert(q.x > b.x1 + 20 && Math.abs(q.y - y) < 1, `bench pass at y=${y}: ended ${q.x},${q.y}`);
    }
  });

  await check('Never gets stuck: 80 random taps in the yard all finish', () => {
    let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 80; i++) {
      const x = 48 + rnd() * 14 * 48, y = 48 + rnd() * 11 * 48;
      let prev = null, still = 0;
      tap(x, y);
      const t = sim(12, (q) => { still = prev && Math.hypot(q.x - prev.x, q.y - prev.y) < 0.01 ? still + 1 : 0; prev = q; return still > 30; });
      assert(t < 12, `tap ${i} (${x.toFixed(0)},${y.toFixed(0)}) kept walking`);
      core.cmd('puzzle quit');
    }
  });

  await check('Player sheets and wardrobe heads decode in every view', async () => {
    await prepareArt(() => {
      for (const body of PLAYER_OPTIONS.body) for (let dir = 0; dir < 4; dir++) {
        for (const variant of [{}, { bottom: 'shorts_red' }, { accessory: 'bow_pink', hairstyle: 'ponytail' }]) {
          render({ ...DEFAULT_OUTFIT, body, ...variant }, dir, 0, 0);
        }
      }
    });
  });

  await check('Four distinct directional views with idle and walk animations', () => {
    const notes = [];
    for (const body of PLAYER_OPTIONS.body) {
      const o = { ...DEFAULT_OUTFIT, body, accessory: 'bow_pink', hairstyle: 'ponytail' };
      const imgs = [0, 1, 2, 3].map((d) => render(o, d, 1, 1));
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) assert(diff(imgs[a], imgs[b]) > 0.02, `${body}: ${DIRS[a]} and ${DIRS[b]} look the same`);
      const mirrored = diff(imgs[3], render(o, 2, 1, 1, true));
      assert(mirrored > 0.01, `${body}: left view is just the right view flipped`);
      notes.push(`${body}: left vs flipped right differs on ${(mirrored * 100).toFixed(1)}% of pixels`);
      for (let d = 0; d < 4; d++) {
        const frames = [0, 1, 2, 3].map((f) => render(o, d, 1, f));
        assert(diff(frames[0], frames[1]) > 0.005 && diff(frames[1], frames[2]) > 0.005, `${body} ${DIRS[d]}: walk frames do not animate`);
        assert(diff(render(o, d, 0, 0), render(o, d, 0, 1)) > 0.001, `${body} ${DIRS[d]}: idle does not breathe`);
      }
    }
    return notes.join('\n');
  });

  await check('Clothing stays aligned: same ground contact and height in every view, nothing clipped', () => {
    const rows = [];
    for (const body of PLAYER_OPTIONS.body) {
      const ground = [0, 1, 2, 3].map((d) => box(render({ ...DEFAULT_OUTFIT, body, shoes: 'sneakers_white' }, d, 0, 0)).y1);
      for (const [slot, list] of Object.entries(CLOTHING)) for (const id of list) for (let d = 0; d < 4; d++) {
        const o = { ...DEFAULT_OUTFIT, body, [slot]: id };
        const bx = box(render(o, d, 0, 0));
        assert(bx.x0 > 0 && bx.y0 > 0 && bx.x1 < CW - 1 && bx.y1 < CH - 1, `${body} ${id} ${DIRS[d]} touches the frame edge (clipped)`);
        assert(Math.abs(bx.y1 - ground[d]) <= 2 * S, `${body} ${id} ${DIRS[d]}: feet moved (${bx.y1} vs ${ground[d]})`);
      }
      const tops = [0, 1, 2, 3].map((d) => box(render({ ...DEFAULT_OUTFIT, body }, d, 0, 0)).y0);
      assert(Math.max(...tops) - Math.min(...tops) <= 6 * S, `${body}: height differs between views ${tops}`);
      rows.push(`${body}: ground row ${ground.join('/')} height rows ${tops.join('/')}`);
    }
    return rows.join('\n');
  });

  const pass = results.filter((r) => r.ok).length;
  $('#summary').textContent = `${pass} passed, ${results.length - pass} failed`;
  window.__labResults = results;
  core.cmd('teleport lab 8 11');
  running = true;
}

// Sprite rendering helpers for the art checks (scale S, transparent background).
const S = 2, CW = CHAR_BOUNDS.w * S, CH = CHAR_BOUNDS.h * S;
function render(o, dir, anim, frame, mirror = false) {
  const c = new OffscreenCanvas(CW, CH), x = c.getContext('2d', { willReadFrequently: true });
  x.setTransform(mirror ? -S : S, 0, 0, S, mirror ? CW - CHAR_BOUNDS.ax * S : CHAR_BOUNDS.ax * S, CHAR_BOUNDS.ay * S);
  paintPlayer(x, o, dir, anim, frame % ANIMS[anim].frames);
  return x.getImageData(0, 0, CW, CH).data;
}
function diff(a, b) {
  let n = 0;
  for (let i = 3; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 40 || Math.abs(a[i - 1] - b[i - 1]) + Math.abs(a[i - 2] - b[i - 2]) + Math.abs(a[i - 3] - b[i - 3]) > 90) n++;
  return n / (a.length / 4);
}
function box(d) {
  const b = { x0: CW, y0: CH, x1: -1, y1: -1 };
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (d[(y * CW + x) * 4 + 3] > 8) {
    b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
  }
  return b;
}

$('#run').onclick = runAll;
if (new URLSearchParams(location.search).has('run')) runAll();
window.__lab = { core, renderer, runAll };
