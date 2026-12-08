// Developer-only harness. Run on a separate local origin so it has its own save.
const get = id => document.getElementById(id);
const frame = get('game');
const START = get('start');
const STOP = get('stop');
const status = get('status');
const report = get('report');
const MIB = 1024 * 1024;
const SECTIONS = [10, 30, 60];
const stations = [
  ['home', 5, 5, 'mini_laundry'],
  ['school', 11, 9, 'mini_music'],
  ['market', 7, 6, 'mini_grocery'],
  ['town', 19, 21, 'mini_garden'],
  ['town', 37, 23, 'mini_nature'],
  ['town', 10, 28, 'mini_leader'],
];
const arrivals = { home: [8, 8], bakery: [8, 7], school: [7, 9], clinic: [8, 8],
  market: [7, 7], library: [7, 7], workshop: [7, 7] };

let app;
let active = false;
let elapsed = 0;
let previous = 0;
let lastSample = 0;
let nextSection = 0;
let run;
let task;
let initialSave;
function wait(ms) {
  const target = elapsed + ms;
  return new Promise(resolve => {
    function check() {
      if (!active || (!document.hidden && app.running && elapsed >= target)) resolve();
      else setTimeout(check, document.hidden ? 150 : Math.max(10, Math.min(100, target - elapsed)));
    }
    check();
  });
}
const round = n => +n.toFixed(2);

function ready() {
  app = frame.contentWindow?.__littleTown;
  if (app?.core && frame.contentDocument.querySelector('.menu-play')) {
    START.disabled = false;
    status.value = 'Ready. Use a fresh origin for this test.';
  } else setTimeout(ready, 150);
}
ready();

function count(action) {
  run.actions[action] = (run.actions[action] || 0) + 1;
}

async function until(predicate, label, timeout = 8000) {
  const boundary = elapsed + timeout;
  while (active && elapsed < boundary) {
    if (!document.hidden && app.running && predicate()) return;
    await wait(50);
  }
  if (active) throw new Error(label);
}

function go(scene, x, y) {
  if (app.overlays.open) app.overlays.closeAll();
  if (!app.cmd(`teleport ${scene} ${x} ${y}`).startsWith('ok')) throw new Error('could not stage ' + scene);
  count('visit ' + scene);
}

function tiles(x, y) {
  app.input.tap = { x: (x + .5) * 48, y: (y + .5) * 48 };
}

function prop(id, offset = 23) {
  const found = app.core.cmdLines('scene info').find(row => row[0] === 'prop' && row[2] === id);
  if (!found) throw new Error('missing prop ' + id);
  app.input.tap = { x: +found[3], y: +found[4] - offset };
}

const element = selector => frame.contentDocument.querySelector(selector);
const click = selector => {
  const button = element(selector);
  if (!button || button.disabled) throw new Error('unavailable ' + selector);
  button.click();
};

async function mini(scene, x, y, id, cycle) {
  go(scene, x, y);
  prop(id);
  await until(() => element('.mini-panel'), id + ' did not open');
  const state = app.core.cmdLines('minigame state');
  if (id === 'mini_music' || id === 'mini_leader') {
    click('[data-control="preview"]');
    await wait(900);
    click('[data-control="preview"]');
  }
  const steps = state.find(([key]) => key === 'pattern')?.slice(1);
  if (steps && (cycle % 2 === 0 || id === 'mini_garden')) {
    for (const step of steps) {
      click(`[data-choice="${step}"]`);
      await wait(160);
    }
    await until(() => element('.mini-finish'), id + ' round did not finish');
  } else {
    click('button[data-choice]:not(:disabled)');
    await wait(350);
  }
  app.overlays.closeTop();
  if (app.cmd('minigame state').trim() !== 'unavailable') throw new Error('minigame state retained');
  count(id);
}

async function fish(cycle) {
  go('town', 33, 12);
  prop('fishing_spot', 21);
  await until(() => element('.pond-panel'), 'fishing did not open');
  click('.pond-actions button');
  await wait(210);
  click('.pond-actions button');
  await wait(850);
  if (cycle % 3 === 0) {
    await until(() => app.core.cmdLines('pond state')[0]?.[1] === 'bite', 'fish never bit', 16000);
    click('.pond-actions button');
    await until(() => app.core.cmdLines('pond state')[0]?.[1] === 'observe', 'fish never reeled in');
    const fish = app.core.cmdLines('pond state')[0][2];
    app.cmd('pond identify ' + fish);
    click('.pond-actions button');
    await until(() => app.core.cmdLines('pond state')[0]?.[1] === 'done', 'fish never released');
    count('release fish');
  }
  app.overlays.closeTop();
  if (app.pondView) throw new Error('pond view retained');
  count('cast and close');
}

async function grow() {
  go('town', 17, 22);
  prop('farm_plot', 12);
  await until(() => element('.farm-panel'), 'farm plot did not open');
  for (const [before, action] of [['soil', 'prepare'], ['prepared', 'carrot'], ['seed', 'water'],
    ['sprout', 'tend'], ['growing', 'check'], ['ripe', 'harvest']]) {
    if (app.core.cmdLines('farm plot state')[0]?.[1] === before) {
      const response = app.cmd('farm plot ' + action);
      if (action === 'harvest' && response.startsWith('err hands_full')) break;
      if (!response.startsWith('plot')) throw new Error('farm ' + action + ' failed');
      await wait(150);
    }
  }
  app.overlays.closeTop();
  const world = app.core.cmdLines('scene info');
  const basket = world.find(row => row[0] === 'prop' && row[2] === 'harvest_basket');
  if (!basket) throw new Error('harvest basket missing');
  app.input.tap = { x: +basket[3], y: +basket[4] - 10 };
  await until(() => app.core.cmdLines('state').some(([key, value]) => key === 'carrying' && value === '0'),
    'harvest not stored', 15000);
  count('grow and basket carrot');
}

async function talk(scene, x, y, name, interaction) {
  go(scene, x, y);
  const id = app.npcByName(name).index;
  await until(() => {
    for (let i = 0; i < app.core.entries.length; i += 8) {
      if (app.core.entries[i] !== 3 || app.core.entries[i + 1] !== id) continue;
      app.input.tap = { x: app.core.entries[i + 2], y: app.core.entries[i + 3] - 28 };
      return true;
    }
    return false;
  }, 'missing visible ' + name);
  await until(() => element('.dialogue'), 'dialogue did not open for ' + name, 14000);
  await wait(1100);
  if (interaction === 'join') {
    if (app.cmd('friends invite').trim() !== 'ok') throw new Error('companion not invited');
    app.overlays.closeTop();
    if (!app.cmd('friends status').startsWith('friends ' + name)) throw new Error('companion did not join');
    tiles(x + 2, y);
    await wait(1100);
    app.cmd('friends dismiss');
    if (!app.cmd('friends status').startsWith('friends - ')) throw new Error('companion not dismissed');
    count('invite and dismiss');
  } else {
    if (interaction === 'market' && app.cmd('adventure start market_morning').trim() !== 'ok') {
      throw new Error('Market Morning invitation was rejected');
    }
    app.overlays.closeTop();
  }
  count('talk to ' + name);
}

async function market() {
  if (app.core.importSave(initialSave) !== null) throw new Error('endurance fixture reset failed');
  await talk('market', 10, 6, 'clara', 'market');
  app.cmd('adventure guide market_morning');
  const state = () => app.core.cmdLines('adventure state market_morning');
  await until(() => state().find(([key]) => key === 'step')?.[1] === 'apples', 'market guide did not reach the farm', 32000);
  for (const [name, kind, amount, y] of [['apple', 'apples', 2, 22],
    ['carrot', 'carrots', 3, 24], ['tomato', 'tomatoes', 1, 26]]) {
    go('town', 21, y);
    for (let i = 1; i <= amount; i++) {
      prop('market_' + kind, 12);
      await until(() => state().find(row => row[0] === 'item' && row[1] === name)?.[2] === String(i),
        'market did not count ' + name);
    }
  }
  go('market', 3, 6);
  prop('market_sort', 13);
  await until(() => element('.market-bins'), 'market sort did not open');
  for (const position of [1, 2, 3, 1, 2, 2]) {
    click(`.market-bins button:nth-child(${position})`);
    await wait(150);
  }
  app.overlays.closeTop();
  go('market', 10, 6);
  prop('market_delivery', 13);
  await until(() => element('.adventure-panel .adventure-action'), 'market delivery did not open');
  click('.adventure-panel .adventure-action');
  if (state()[0][2] !== 'done') throw new Error('market delivery did not finish');
  app.overlays.closeTop();
  count('complete Market Morning');
}

async function travel(scene) {
  go(scene, ...arrivals[scene]);
  if (app.cmd('goto ' + scene).trim() !== 'ok') throw new Error('map exit rejected for ' + scene);
  await until(() => app.scene === 'town' && app.core.header[3] === 0, scene + ' exit did not settle');
  prop('house_' + scene, 32);
  await until(() => app.scene === scene && app.core.header[3] === 0, scene + ' entry did not settle', 10000);
  count('door round trip ' + scene);
}

function sample() {
  const perf = app.perfSample;
  if (!perf) return;
  const art = app.renderer.stats();
  const audio = app.audioStats();
  const canvases = [...frame.contentDocument.querySelectorAll('#overlays canvas')];
  run.samples.push({ seconds: Math.round(elapsed / 1000), fps: round(perf.fps), worstMs: round(perf.worst),
    simMs: round(perf.sim), drawMs: round(perf.draw), wasm: round(app.core.memoryBytes() / MIB),
    art: round((art.decodedBytes + art.spriteBytes + art.groundBytes + art.backdropBytes) / MIB),
    overlay: round(canvases.reduce((n, c) => n + c.width * c.height * 4, 0) / MIB),
    pcm: round(audio.decodedBytes / MIB), speech: round(audio.speechCacheBytes / MIB),
    effects: round(audio.effectsCacheBytes / MIB), heap: performance.memory ? round(performance.memory.usedJSHeapSize / MIB) : null,
    quality: app.renderer.quality, scene: app.scene });
}

function summarize(samples) {
  const quantile = (key, p) => {
    const values = samples.map(row => row[key]).filter(value => value !== null).sort((a,b) => a-b);
    return values.length ? values[Math.floor((values.length - 1) * p)] : null;
  };
  return { samples: samples.length, fpsMedian: quantile('fps', .5), fpsP05: quantile('fps', .05),
    worstMs: quantile('worstMs', 1), simMsP95: quantile('simMs', .95), drawMsP95: quantile('drawMs', .95),
    wasmMax: quantile('wasm', 1), artP95: quantile('art', .95), artMax: quantile('art', 1),
    overlayMax: quantile('overlay', 1), pcmMax: quantile('pcm', 1), speechMax: quantile('speech', 1),
    effectsMax: quantile('effects', 1), heapP95: quantile('heap', .95), qualities: [...new Set(samples.map(s => s.quality))] };
}

function display() {
  report.textContent = JSON.stringify({ ...run, samples: undefined, elapsed: Math.round(elapsed / 1000),
    task, current: summarize(run.samples.slice(-150)) }, null, 2);
}

function tick(now) {
  if (!active) return;
  if (!document.hidden && app.running && previous) elapsed += Math.min(now - previous, 250);
  previous = now;
  if (elapsed >= lastSample + 2000) {
    lastSample = elapsed;
    sample();
    status.value = `${Math.floor(elapsed / 60000)}m ${Math.floor(elapsed / 1000) % 60}s · ${task || 'starting'}`;
    if (nextSection < SECTIONS.length && elapsed >= SECTIONS[nextSection] * 60000) {
      const minute = SECTIONS[nextSection++];
      run.checkpoints[minute] = { ...summarize(run.samples), recent: summarize(run.samples.slice(-150)),
        actions: { ...run.actions }, errors: run.errors.length };
      if (nextSection === SECTIONS.length) return finish();
    }
    display();
  }
  requestAnimationFrame(tick);
}

function finish() {
  active = false;
  app.overlays.closeAll();
  app.audio.stopSpeech();
  status.value = nextSection === SECTIONS.length ? 'Completed all checkpoints' : 'Stopped';
  STOP.disabled = true;
  display();
}

async function itinerary() {
  let cycle = 0;
  const route = Object.keys(arrivals);
  while (active) {
    const steps = [
      ['door travel', () => travel(route[cycle % route.length])],
      ['mini-game', () => mini(...stations[cycle % stations.length], cycle)],
      ['fishing', () => fish(cycle)],
      ['farming', grow],
      ['Noah', () => talk('town', 6, 23, 'noah', 'join')],
      [cycle % 2 ? 'Hazel' : 'Toby', () => cycle % 2
        ? talk('library', 11, 5, 'hazel') : talk('workshop', 7, 7, 'workshop_beaver')],
    ];
    if (cycle % route.length === 0) steps.push(['Market Morning', market]);
    for (const [name, action] of steps) {
      if (!active) return;
      task = name;
      try { await action(); }
      catch (error) {
        if (active) run.errors.push({ second: Math.round(elapsed / 1000), task, message: error.message });
      }
      await wait(550);
    }
    cycle++;
  }
}

START.onclick = () => {
  app.play();
  initialSave = app.core.exportSave();
  active = true;
  START.disabled = true;
  STOP.disabled = false;
  run = { version: app.version, browser: navigator.userAgent, viewport: [frame.clientWidth, frame.clientHeight],
    dpr: frame.contentWindow.devicePixelRatio, actions: {}, checkpoints: {}, errors: [], samples: [] };
  frame.contentWindow.addEventListener('error', event => run.errors.push({ second: Math.round(elapsed / 1000), message: event.message }));
  requestAnimationFrame(tick);
  itinerary();
};
STOP.onclick = finish;
document.addEventListener('visibilitychange', () => { previous = 0; });
