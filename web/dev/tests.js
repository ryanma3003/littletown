// Browser integration tests: real WASM core, real art/renderer/input/storage modules.
// Results are listed on the page and exposed as window.__testResults for automation.

import { GameCore, DATA, IN } from '../scripts/engine/wasm.js';
import { Renderer } from '../scripts/engine/renderer.js';
import { Input } from '../scripts/engine/input.js';
import { AudioSystem } from '../scripts/audio.js';
import { storage } from '../scripts/storage.js';
import { i18n } from '../scripts/i18n.js';
import { label } from '../scripts/ui/puzzle.js';

const results = [];
const list = document.querySelector('#results');
function report(name, status, detail = '') {
  results.push({ name, status, detail });
  const li = document.createElement('li');
  li.className = status;
  li.textContent = name;
  if (detail) {
    const s = document.createElement('small');
    s.textContent = detail;
    li.append(s);
  }
  list.append(li);
}
async function test(name, fn) {
  try {
    const r = await fn();
    if (r === 'skip') report(name, 'skip');
    else report(name, 'pass', typeof r === 'string' ? r : '');
  } catch (e) {
    report(name, 'fail', String(e && e.stack || e));
  }
}
function assert(c, msg) { if (!c) throw new Error(msg || 'assertion failed'); }

const FILES = [
  [DATA.props, 'props.txt'], [DATA.npcs, 'npcs.txt'], [DATA.recipes, 'recipes.txt'], [DATA.wardrobe, 'wardrobe.txt'], [DATA.rewards, 'rewards.txt'],
  ...['town', 'home', 'bakery', 'school', 'clinic'].map((s) => [DATA.scene, `scenes/${s}.txt`]),
];
async function freshCore() {
  const core = await GameCore.load('game.wasm');
  core.init(42);
  for (const [k, f] of FILES) core.loadData(k, await (await fetch(`assets/data/${f}`)).text());
  core.finish();
  return core;
}
const step = (core, n = 60, dt = 1000 / 60) => { let c = 0; for (let i = 0; i < n; i++) c = core.frame(dt); return c; };
const playerPos = (core) => { const [, x, y] = core.cmd('state').split('\n')[1].split(' '); return { x: +x, y: +y }; };

await test('Approved art aliases share a decoded image and cached UI paints refresh', async () => {
  const { bitmap, trackArt } = await import('../scripts/art/raster.js');
  const loaded = new Promise(resolve => trackArt(() => {
    if (bitmap('ingredient.apple')) resolve();
  }, resolve));
  await Promise.race([loaded, new Promise((_,reject) => setTimeout(() => reject(Error('apple decode timed out')), 5000))]);
  const apple = bitmap('ingredient.apple');
  assert(apple?.naturalWidth > 0 && apple === bitmap('obj.apple'), 'ingredient and puzzle must share the approved apple');
});

let core;
await test('WASM core initialises and loads every data file', async () => {
  core = await freshCore();
  core.input[IN.viewW] = 800;
  core.input[IN.viewH] = 500;
  const n = step(core, 5);
  assert(n > 0, 'render list empty');
  assert(core.cmd('state').startsWith('scene home'), 'should start at home');
  return `${(core.memoryBytes() / 1024).toFixed(0)} KB linear memory, ${n} render entries`;
});

await test('Tap the apple, carry it to the bakery, put it down and retrieve it', async () => {
  const g = await freshCore();
  function tapTable(kind, action) {
    const table = g.cmdLines('scene info').find(t => t[0] === 'prop' && t[2] === kind);
    g.input[IN.tapX] = +table[3];
    g.input[IN.tapY] = +table[4] - 30;
    g.input[IN.tap] = 1;
    step(g, 480);
    const events = g.events() || [];
    assert(events.filter(e => e[0] === 'surface' && e[1] === action).length === 1, action);
  }
  tapTable('dining_table', 'picked');
  assert(g.cmd('state').includes('carrying 1'), 'empty hands');
  g.cmd('teleport bakery 7 9');
  tapTable('cafe_table', 'placed');
  assert(g.cmd('scene info').includes('board apple -'), 'missing apple');
  tapTable('cafe_table', 'picked');
  assert(!g.cmd('scene info').includes('board apple -'), 'duplicated apple');
});

await test('Changing shirts changes the player artwork in all four directions', async () => {
  const { paintPlayer, DEFAULT_OUTFIT } = await import('../scripts/art/characters.js');
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 120;
  const ctx = canvas.getContext('2d');
  ctx.translate(48, 96);
  function frame(body, dir, top) {
    ctx.clearRect(-48, -96, 96, 120);
    paintPlayer(ctx, { ...DEFAULT_OUTFIT, body, top }, dir, 1, 0);
    return canvas.toDataURL();
  }
  for (const body of ['boy', 'girl']) {
    for (let dir = 0; dir < 4; dir++) {
      assert(frame(body, dir, 'tee_stripe') !== frame(body, dir, 'hoodie_mint'), body + ' direction ' + dir);
    }
  }
});

await test('Canvas renderer draws the scene', async () => {
  const canvas = document.querySelector('#world');
  const r = new Renderer(canvas);
  r.setScene(core.cmdLines('scene info'));
  r.setNpcs(core.cmdLines('npcs').map((t) => ({ index: +t[1], id: t[2] })));
  const o = {};
  for (const [s, id] of core.cmdLines('wardrobe get')) o[s] = id;
  r.setOutfit(o);
  const v = r.viewWorld();
  core.input[IN.viewW] = v.w;
  core.input[IN.viewH] = v.h;
  const n = step(core, 2);
  r.draw(core, n, 16);
  const ctx = canvas.getContext('2d');
  const px = ctx.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data;
  assert(px[3] === 255 && px[0] + px[1] + px[2] > 100, 'centre pixel looks empty');
  const s = r.stats();
  assert(s.sprites > 0 && s.chunks > 0, 'no sprites/ground baked');
  window.__renderer = r;
  return `${s.sprites} sprites, ${s.chunks} ground chunks`;
});

await test('Keyboard input moves the child (same input block as touch)', async () => {
  const input = new Input(document.querySelector('#world'), document.querySelector('#joystick'), window.__renderer);
  const before = playerPos(core);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
  for (let i = 0; i < 30; i++) { input.apply(core); core.frame(1000 / 60); }
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
  input.apply(core);
  const after = playerPos(core);
  assert(after.x > before.x + 20, `player did not move right (${before.x} → ${after.x})`);
});

await test('Tap-to-move walks to the tapped point', async () => {
  const goal = { x: 3.5 * 48, y: 8.5 * 48 };
  core.input[IN.tap] = 1;
  core.input[IN.tapX] = goal.x;
  core.input[IN.tapY] = goal.y;
  step(core, 300);
  const p = playerPos(core);
  assert(Math.hypot(p.x - goal.x, p.y - goal.y) < 30, `ended at ${p.x},${p.y}`);
});

await test('Touch/pointer tap on the canvas is converted to a world tap', async () => {
  const canvas = document.querySelector('#world');
  const input = new Input(canvas, document.querySelector('#joystick'), window.__renderer);
  const r = canvas.getBoundingClientRect();
  const opts = { clientX: r.left + 40, clientY: r.top + 40, pointerId: 7, pointerType: 'touch', bubbles: true };
  canvas.dispatchEvent(new PointerEvent('pointerdown', opts));
  canvas.dispatchEvent(new PointerEvent('pointerup', opts));
  input.apply(core);
  assert(core.input[IN.tap] === 1, 'tap flag not set');
  core.frame(16);
});

for (const lang of ['en', 'id']) {
  await test(`Localisation coverage (${lang}): every activity, dialogue and label`, async () => {
    await i18n.load(lang);
    const missing = new Set();
    const need = (k) => { if (!i18n.has(k)) missing.add(k); };
    const ctx = await freshCore();
    for (const level of [1, 2, 3]) {
      ctx.cmd(`settings set difficulty ${level}`);
      for (const cat of ['colors', 'shapes', 'numbers', 'animals', 'letters', 'life', 'care']) {
        for (let rep = 0; rep < 25; rep++) {
          let st = ctx.cmdLines(`puzzle start ${cat}`);
          for (let guard = 0; guard < 8; guard++) {
            const get = (k) => (st.find((l) => l[0] === k) || []).slice(1).filter((x) => x !== '-');
            const variant = get('variant')[0];
            const key = `puzzle.${cat}.${variant}`;
            const params = get('params');
            need(key);
            for (const p of params) need(p);
            assert(i18n.clip(key, params), `Missing lesson clip: ${lang}/${key} (${params.join(', ')})`);
            for (const c of get('choices')) {
              const warn = console.warn;
              console.warn = (m, k) => missing.add(k);
              label(c);
              console.warn = warn;
            }
            const choices = get('choices');
            let r = 'retry';
            for (let i = 0; i < choices.length && r.startsWith('retry'); i++) r = ctx.cmd(`puzzle answer ${i}`);
            if (r.startsWith('done')) break;
            st = ctx.cmdLines('puzzle state');
          }
        }
      }
    }
    assert(i18n.clip('puzzle.animals.match_picture'), `Missing quiet quiz instruction: ${lang}`);
    const recipes = (await (await fetch('assets/data/recipes.txt')).text()).matchAll(/^recipe\s+(\S+)/gm);
    for (const [,id] of recipes) {
      assert(i18n.clip('cook.order', [`recipe.${id}`]), `Missing cafe order: ${lang}/${id}`);
    }
    const dlg = await (await fetch('assets/data/dialogue.json')).json();
    for (const [topic, variants] of Object.entries(dlg)) {
      const id = topic.split('.')[0];
      const cast = id === 'visitor' ? ['pip', 'coco', 'kiki', 'bun'] : [id];
      const needVoice = (key) => {
        need(key);
        for (const speaker of cast) assert(i18n.npcClip(speaker, key), `Missing voice: ${lang}/${speaker}/${key}`);
      };
      for (const nodes of variants) for (const n of nodes) {
        needVoice(n.t);
        for (const c of n.c || []) {
          need(c.t);
          if ((c.a || '').startsWith('say:')) needVoice(c.a.slice(4));
        }
      }
    }
    const en = await (await fetch('assets/localisation/en.json')).json();
    const cur = await (await fetch(`assets/localisation/${lang}.json`)).json();
    for (const k of Object.keys(en)) if (!(k in cur)) missing.add(k);
    assert(missing.size === 0, 'missing: ' + [...missing].join(', '));
  });
}

await test('Audio system is silent and safe before a user gesture', async () => {
  const a = new AudioSystem();
  a.sfx('pop'); a.animal('cow'); a.playMusic('town'); a.babble(1, 3);
  assert(a.ready === false, 'audio must not start before interaction');
  document.querySelector('#audio-btn').onclick = async () => {
    a.unlock();
    if (a.ctx?.state === 'suspended') await a.ctx.resume();
    a.sfx('reward');
    report('Audio unlock after click', a.ready ? 'pass' : 'fail');
    await test('Cancelling a pending NPC recording clears speech and replay starts the selected clip', async () => {
      const clip = i18n.npcClip('emma', 'dlg.emma.greet.2');
      let started = 0;
      let ended = 0;
      const hooks = { onStart: () => started++, onEnd: () => ended++ };
      const pending = a.playClip(clip, hooks);
      a.stopSpeech();
      await pending;
      assert(started === 0 && ended === 0, 'cancelled clip must remain silent');
      assert(await a.playClip(clip, hooks), 'replayed clip should finish');
      assert(started === 1 && ended === 1 && !a.mouthOpen(), 'playback hooks should run once and clear the talk pose');
    });
  };
});

await test('Character creation: the girl/boy choice and look persist through the IndexedDB save', async () => {
  if (!(await storage.open())) return 'skip';
  const c = await freshCore();
  assert(c.cmd('character state') === 'created 0\n', 'new game starts uncreated');
  assert(c.cmd('wardrobe preset girl').startsWith('ok'), 'preset');
  assert(c.cmd('wardrobe set hat cap_red').startsWith('ok'), 'no item is locked by body');
  assert(c.cmd('character create').startsWith('ok'), 'create');
  await storage.put('test-character', c.exportSave());
  const back = await storage.get('test-character');
  await storage.del('test-character');
  const d = await freshCore();
  assert(d.importSave(back) === null, 'save did not import');
  assert(d.cmd('character state') === 'created 1\n', 'creation not remembered');
  const look = d.cmd('wardrobe get');
  assert(look.includes('body girl') && look.includes('hat cap_red'), look);
});

await test('IndexedDB stores and reads back a save', async () => {
  if (!(await storage.open())) return 'skip';
  const text = core.exportSave();
  await storage.put('test-save', text);
  const back = await storage.get('test-save');
  await storage.del('test-save');
  assert(back === text, 'round trip changed the save');
  const other = await freshCore();
  assert(other.importSave(back) === null, 'save did not import');
});

await test('Corrupted saves are rejected (caller then restores the backup)', async () => {
  const good = core.exportSave();
  const bad = good.replace(/counter (\w+) (\d+)/, 'counter $1 999');
  const c = await freshCore();
  const err = c.importSave(bad === good ? good.slice(0, good.length - 3) : bad);
  assert(err === 'checksum', `expected checksum error, got ${err}`);
  assert(c.importSave('garbage') === 'bad_magic');
  assert(c.importSave(good) === null, 'backup should load');
});

await test('Stage 9B walks hold stance and move the lower body in all four views', async () => {
  const { articulateResidentWalk, RESIDENT_STRIDE } = await import('../scripts/art/resident-gait.js');
  const { paintNpc, PROTOTYPE_NAMES } = await import('../scripts/art/characters.js');
  const sampleDistance = RESIDENT_STRIDE.speed / RESIDENT_STRIDE.fps;
  for (let frame = 0; frame < RESIDENT_STRIDE.frames; frame++) {
    const pose = {
      b: { armLen: 20, footH: 6, hipY: -24, legW: 7 }, side: true, up: false, torsoX: 0, shoulderY: -48, hipY: -24,
      waistY: -29, head: { x: 0, y: -59 },
      legs: [-1, 1].map(x => ({ hip: { x, y: -24 }, foot: { x, y: 0 } })),
      arms: [-1, 1].map(x => ({ sh: { x, y: -48 }, el: { x, y: -39 }, hand: { x, y: -29 } })),
    };
    articulateResidentWalk(pose, frame, { bounce: 1, sway: 1, lift: 7, arms: .5 }, false);
    const half = RESIDENT_STRIDE.frames / 2;
    const phase = frame % half;
    const stance = pose.legs[frame < half ? 0 : 1].foot;
    const baseX = frame < half ? -1 : 1;
    assert(Math.abs(stance.x - baseX + phase * sampleDistance - half * sampleDistance / 2) < .001,
      `stance foot slides at sample ${frame}`);
    assert(stance.y === 0, `stance foot lifts at sample ${frame}`);
    assert(Math.abs(pose.headTilt) < .025 && Math.abs(pose.head.y + 59) < .35,
      `head jolts at sample ${frame}`);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 148;
  const ctx = canvas.getContext('2d');
  for (const id of Object.keys(PROTOTYPE_NAMES)) {
    for (let dir = 0; dir < 4; dir++) {
      const steps = new Set();
      for (let frame = 0; frame < RESIDENT_STRIDE.frames; frame++) {
        ctx.clearRect(0, 0, 96, 148);
        ctx.save();
        ctx.translate(48, 125);
        paintNpc(ctx, id, dir, 1, frame);
        ctx.restore();
        const lower = ctx.getImageData(19, 104, 58, 36).data;
        const alpha = lower.filter((_, i) => i % 4 === 3);
        assert(alpha.some(value => value > 100), `${id} feet render`);
        steps.add(alpha.join(','));
      }
      assert(steps.size >= 12, `${id} direction ${dir} repeats lower-body artwork`);
    }
  }
});

await test('Offline: service worker controls the page and has the game cached', async () => {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return 'skip';
  const keys = (await caches.keys()).filter((k) => k.startsWith('lt-'));
  if (keys.includes('lt-dev')) return 'skip'; // unbuilt web/ folder: nothing is precached by design
  assert(keys.length === 1, 'expected one versioned cache');
  const cache = await caches.open(keys[0]);
  for (const f of ['index.html', 'game.wasm', 'assets/data/scenes/town.txt', 'assets/localisation/id.json']) {
    assert(await cache.match(f), `${f} not cached`);
  }
  return keys[0];
});

const pass = results.filter((r) => r.status === 'pass').length;
const fail = results.filter((r) => r.status === 'fail').length;
document.querySelector('#summary').textContent = `${pass} passed, ${fail} failed, ${results.length - pass - fail} skipped`;
window.__testResults = results;
