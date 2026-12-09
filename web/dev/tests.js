// Browser integration tests: real WASM core, real art/renderer/input/storage modules.
// Results are listed on the page and exposed as window.__testResults for automation.

import { GameCore, DATA, IN, ENTRY } from '../scripts/engine/wasm.js';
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
  [DATA.adventures, 'adventures.txt'],
  ...['town', 'home', 'bakery', 'school', 'clinic', 'market', 'library', 'workshop'].map((s) => [DATA.scene, `scenes/${s}.txt`]),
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

await test('Market Morning completes with illustrated quantities and sorting in English and Indonesian', async () => {
  const { Overlays } = await import('../scripts/ui/dom.js');
  const { openAdventureDelivery, openAdventureSort } = await import('../scripts/ui/adventures.js');
  const { openDialogue } = await import('../scripts/ui/dialogue.js');
  const dialogueData = await (await fetch('assets/data/dialogue.json')).json();
  const root = document.createElement('div');
  root.hidden = true;
  document.body.append(root);
  const previousLang = i18n.lang;
  try {
    for (const [lang, expected] of [
      ['en', { title: 'Market Morning', accept: 'Take the basket', items: ['apple', 'carrot', 'tomato'], give: 'Give the basket' }],
      ['id', { title: 'Pagi di Pasar', accept: 'Ambil Keranjang', items: ['apel', 'wortel', 'tomat'], give: 'Serahkan Keranjang' }],
    ]) {
      await i18n.load(lang);
      const g = await freshCore();
      const app = {
        core: g, cmd: text => g.cmd(text),
        overlays: new Overlays(root, () => {}),
        audio: { stopSpeech() {} }, narrateNpc() {},
      };
      const tap = (x, y, frames = 480) => {
        g.events();
        g.input[IN.tapX] = x; g.input[IN.tapY] = y; g.input[IN.tap] = 1;
        step(g, frames);
        return g.events() || [];
      };
      const prop = (kind) => g.cmdLines('scene info').find(t => t[0] === 'prop' && t[2] === kind);
      const use = (kind) => {
        const [, , , x, y] = prop(kind);
        return tap(+x, +y - 13);
      };
      const scenes = () => g.cmdLines('state')[0][1];
      g.cmd('teleport market 10 5');
      g.input[IN.viewW] = 900;
      g.input[IN.viewH] = 640;
      const n = step(g, 2);
      const clara = +g.cmdLines('npcs').find(row => row[2] === 'clara')[1];
      let dialogue = [];
      for (let i = 0; i < n; i++) {
        const [kind, id, x, y] = g.entries.subarray(i * ENTRY, i * ENTRY + 4);
        if (kind === 3 && id === clara) {
          dialogue = tap(x, y - 52).find(row => row[0] === 'dialogue') || [];
          break;
        }
      }
      assert(dialogue[1] === 'clara', lang + ': Clara’s dialogue did not open');
      app.scene = scenes();
      app.dialogueData = dialogueData;
      app.npcByName = () => ({ index: clara });
      openDialogue(app, 'clara', dialogue[2], +dialogue[3]);
      root.querySelector('.adventure-offer').click();
      const accept = root.querySelector('.opts button');
      assert(accept.textContent === expected.accept, lang + ': invitation button');
      accept.click();
      assert(g.cmd('adventure active').includes('market_morning active'), lang + ': request not accepted');
      assert(root.querySelector('h2').textContent === expected.title, lang + ': title');
      assert([...root.querySelectorAll('.adventure-item h3')].map(el => el.textContent).join(',') === expected.items.join(','),
        lang + ': produce labels');
      assert([...root.querySelectorAll('.adventure-items')].map(el => el.children.length).join(',') === '2,3,1',
        lang + ': illustrated quantities');
      app.overlays.closeAll();
      g.cmd('adventure guide market_morning');
      step(g, 1500);
      assert(scenes() === 'town', lang + ': guided exit to the farm');
      for (const [key, count] of [['apples', 2], ['carrots', 3], ['tomatoes', 1]]) {
        for (let i = 0; i < count; i++) {
          assert(use(`market_${key}`).some(row => row[1] === 'counted'), lang + ': farm pickup ' + key);
        }
      }
      g.cmd('adventure guide market_morning');
      step(g, 1500);
      assert(scenes() === 'market', lang + ': guided return to market');
      const sort = use('market_sort').find(row => row[1] === 'adventure_sort');
      assert(sort, lang + ': sorting table opens');
      openAdventureSort(app, sort[2], +sort[3]);
      const bins = [...root.querySelectorAll('.market-bins button')];
      assert(bins.map(bin => bin.textContent).join(',') === expected.items.join(','), lang + ': sorting labels');
      bins[1].click();
      assert(root.querySelector('[role="status"]').textContent === i18n.t('adventure.market_morning.sort_again'),
        lang + ': retry feedback');
      for (const i of [0, 1, 2, 0, 1, 1]) bins[i].click();
      assert(root.textContent.includes(i18n.t('adventure.market_morning.packed')), lang + ': packed basket');
      app.overlays.closeAll();
      const delivery = use('market_delivery').find(row => row[1] === 'adventure_deliver');
      assert(delivery, lang + ': delivery counter opens');
      openAdventureDelivery(app, delivery[2], +delivery[3]);
      const give = root.querySelector('.adventure-action');
      assert(give.textContent === expected.give, lang + ': delivery label');
      give.click();
      assert(g.cmd('adventure state market_morning').includes('market_morning done'), lang + ': delivery completes');
      assert(root.textContent.includes(i18n.t('adventure.market_morning.done')), lang + ': completion shown');
      app.overlays.closeAll();
    }
  } finally {
    root.remove();
    await i18n.load(previousLang);
  }
});

await test('Butterfly Nature Trail saves all three discoveries in English and Indonesian', async () => {
  const { Overlays } = await import('../scripts/ui/dom.js');
  const { openDialogue } = await import('../scripts/ui/dialogue.js');
  const { openTrailMatch, openTrailSpot, trailAlbum } = await import('../scripts/ui/discovery.js');
  const dialogueData = await (await fetch('assets/data/dialogue.json')).json();
  const root = document.body.appendChild(document.createElement('div'));
  root.hidden = true;
  const previous = i18n.lang;
  try {
    for (const lang of ['en', 'id']) {
      await i18n.load(lang);
      const core = await freshCore();
      const sophie = +core.cmdLines('npcs').find(row => row[2] === 'sophie')[1];
      let call;
      const spoken = [];
      const app = {
        core, dialogueData, scene: 'town', cmd: (text) => core.cmd(text),
        npcByName: () => ({ index: sophie }),
        audio: { stopSpeech() {} }, narrateNpc: (_, key) => spoken.push(key),
        settings: {},
        soundscape: { data: { animals: { bird: ['bird'] } }, stopAnimal() {}, animal(id) { call = id; } },
        overlays: new Overlays(root, () => {}),
      };
      const tap = (x, y, frames) => {
        core.events();
        core.views();
        core.input[IN.tapX] = x; core.input[IN.tapY] = y; core.input[IN.tap] = 1;
        step(core, frames);
        return core.events() || [];
      };
      const use = (id) => {
        const [, , , x, y] = core.cmdLines('scene info').find(row => row[0] === 'prop' && row[2] === `trail_${id}`);
        return tap(+x, +y - (id === 'leaf' ? 8 : 28), 960);
      };
      core.cmd('teleport town 29 12');
      core.input[IN.viewW] = 900;
      core.input[IN.viewH] = 640;
      const n = step(core, 2);
      let event;
      for (let i = 0; i < n; i++) {
        const [kind, id, x, y] = core.entries.subarray(i * ENTRY, i * ENTRY + 4);
        if (kind === 3 && id === sophie) {
          event = tap(x, y - 28, 420).find(row => row[0] === 'dialogue');
          break;
        }
      }
      assert(event?.[1] === 'sophie', lang + ': Sophie opens the invitation');
      openDialogue(app, 'sophie', event[2], +event[3]);
      root.querySelector('.adventure-offer').click();
      const accept = root.querySelector('.opts button');
      assert(accept.textContent === (lang === 'en' ? 'Let’s look for butterflies' : 'Ayo amati kupu-kupu'),
        lang + ': localized invitation');
      accept.click();
      assert(root.querySelector('.trail-album-compact .fish-page'), lang + ': guide includes the album');
      app.overlays.closeAll();

      core.cmd('adventure guide butterfly_trail');
      step(core, 1550);
      const choices = () => [...root.querySelectorAll('.trail-options button')];
      const message = () => root.querySelector('[role="status"]').textContent;
      for (const [answer, name] of ['orange', 'blue', 'yellow'].entries()) {
        const events = use(name);
        const match = events.find(row => row[1] === 'trail_match');
        assert(match?.[4] === name, lang + ': reaches ' + name + ' / ' + core.cmd('adventure active') + ' / ' +
          core.cmd('state').split('\n').slice(0, 2).join(' ') + ' / ' + JSON.stringify(events.filter(row => row[0] === 'open')));
        openTrailMatch(app, match[2], +match[3], match[4]);
        choices()[(answer + 1) % 3].click();
        assert(message() === i18n.t('trail.pattern.retry'), lang + ': wrong pattern feedback');
        choices()[answer].click();
        choices()[(answer + 1) % 3].click();
        assert(message() === i18n.t('trail.colour.retry'), lang + ': wrong colour feedback');
        choices()[answer].click();
        assert(message() === i18n.t('trail.saved'), lang + ': observation saved');
        app.overlays.closeAll();
      }
      assert(core.cmd('adventure state butterfly_trail').includes('butterfly_trail done'), lang + ': adventure complete');
      const bird = use('bird').find(row => row[1] === 'trail');
      assert(bird?.[2] === 'bird', lang + ': bird lookout');
      openTrailSpot(app, bird[2], +bird[3]);
      [...root.querySelectorAll('button')].find(button => button.textContent === i18n.t('trail.bird.listen')).click();
      assert(call === 'bird', lang + ': real bird recording requested');
      choices()[0].click();
      assert(message() === i18n.t('trail.bird.fact'), lang + ': bird match');
      app.overlays.closeAll();
      app.settings.muted = '1';
      openTrailSpot(app, bird[2], +bird[3]);
      assert(spoken.at(-1) === 'trail.bird.picture', lang + ': picture clue is available when muted');
      assert(![...root.querySelectorAll('button')].some(button => button.textContent === i18n.t('trail.bird.listen')), lang + ': unavailable audio control is hidden');
      choices()[0].click();
      assert(message() === i18n.t('trail.bird.fact'), lang + ': muted bird match');
      app.overlays.closeAll();
      const flower = use('flower').find(row => row[1] === 'trail');
      assert(flower?.[2] === 'flower', lang + ': flower patch');
      openTrailSpot(app, flower[2], +flower[3]);
      choices()[2].click();
      assert(message() === i18n.t('trail.flower.fact'), lang + ': flower match');
      app.overlays.closeAll();
      const leaf = use('leaf').find(row => row[1] === 'trail');
      assert(leaf?.[2] === 'leaf', lang + ': fallen leaf');
      openTrailSpot(app, leaf[2], +leaf[3]);
      choices()[1].click();
      choices()[0].click();
      assert(message() === i18n.t('trail.leaf.saved'), lang + ': leaf saved');
      app.overlays.closeAll();
      const album = trailAlbum(app);
      assert(album.querySelectorAll('.fish-page h3').length === 3 && album.querySelector('.trail-leaf-note'),
        lang + ': complete Discovery Album');
    }
  } finally {
    root.remove();
    await i18n.load(previous);
  }
});

await test('Hazel’s library plays both books and picture puzzles in English and Indonesian', async () => {
  const { Overlays } = await import('../scripts/ui/dom.js');
  const { openDialogue } = await import('../scripts/ui/dialogue.js');
  const { openLibraryShelf } = await import('../scripts/ui/library.js');
  const dialogueData = await (await fetch('assets/data/dialogue.json')).json();
  const root = document.body.appendChild(document.createElement('div'));
  root.hidden = true;
  const previous = i18n.lang;
  try {
    for (const lang of ['en', 'id']) {
      await i18n.load(lang);
      const core = await freshCore();
      const npcs = Object.fromEntries(core.cmdLines('npcs').map(([, idx, id]) => [id, { index: +idx }]));
      let spoken;
      const app = {
        core, dialogueData, scene: 'library', cmd: (text) => core.cmd(text),
        npcByName: id => npcs[id],
        audio: { stopSpeech() {}, sfx() {} },
        narrateNpc(id, key) { spoken = { id, key }; },
        overlays: new Overlays(root, () => {}),
      };
      const tap = (x, y, frames) => {
        core.events(); core.views();
        core.input[IN.tapX] = x; core.input[IN.tapY] = y; core.input[IN.tap] = 1;
        step(core, frames);
        return core.events() || [];
      };
      core.cmd('teleport library 11 5');
      core.views();
      core.input[IN.viewW] = 850;
      core.input[IN.viewH] = 610;
      const n = step(core, 2);
      const hazel = npcs.hazel.index;
      let event;
      for (let i = 0; i < n; i++) {
        const [kind, id, x, y] = core.entries.subarray(i * ENTRY, i * ENTRY + 4);
        if (kind === 3 && id === hazel) {
          event = tap(x, y - 26, 180).find(row => row[0] === 'dialogue');
          break;
        }
      }
      assert(event?.[1] === 'hazel', lang + ': Hazel opens dialogue');
      openDialogue(app, 'hazel', event[2], +event[3]);
      root.querySelector('.opts button').click();
      assert(root.querySelector('h2').textContent === (lang === 'en' ? 'Storytime with Friends' : 'Baca Cerita Bersama Teman'),
        lang + ': localized reading menu');
      const buttons = () => [...root.querySelectorAll('.trail-options button')];
      const clickAction = key => [...root.querySelectorAll('.adventure-action')]
        .find(el => el.textContent === i18n.t(key)).click();
      for (const [index, name, first, word, object] of [
        [0, 'lantern', 'rain', 1, 'umbrella'], [1, 'seed', 'plant', 2, 'can'],
      ]) {
        root.querySelectorAll('.library-books button')[index].click();
        assert(spoken.id === 'hazel' && spoken.key === `library.page.${name}.${first}`, lang + ': Hazel reads page one');
        clickAction('library.next');
        clickAction('library.previous');
        assert(spoken.key === `library.page.${name}.${first}`, lang + ': previous page works');
        clickAction('library.next');
        clickAction('library.next');
        clickAction('library.play');
        buttons()[0].click();
        assert(root.querySelector('[role="status"]').textContent === i18n.t('library.retry'), lang + ': word retry');
        buttons()[word].click();
        buttons()[0].click();
        assert(root.querySelector('[role="status"]').textContent === i18n.t('library.retry'), lang + ': sequence retry');
        for (const card of [1, 1, 0]) buttons()[card].click();
        assert(root.querySelector('.library-hidden-picture'), lang + ': hidden picture after sequence');
        root.querySelector(`[aria-label="${i18n.t(`library.object.${object}`)}"]`).click();
        assert(core.cmd('library list').includes(`book ${name} 8 `), lang + ': finished ' + name);
        clickAction('library.back');
      }
      app.overlays.closeAll();
      const [, , , x, y] = core.cmdLines('scene info').find(row => row[2] === 'library_cart');
      const cart = tap(+x, +y - 18, 540).find(row => row[0] === 'open' && row[1] === 'library_shelf');
      assert(cart, lang + ': shelving cart opens');
      openLibraryShelf(app);
      for (const button of [2, 0, 1]) buttons()[button].click();
      assert(core.cmd('library list').includes('shelf 3'), lang + ': all books shelved');
      app.overlays.closeAll();
    }
  } finally {
    root.remove();
    await i18n.load(previous);
  }
});

await test('Workshop builds, decorates, saves, and launches a boat in English and Indonesian', async () => {
  const { Overlays } = await import('../scripts/ui/dom.js');
  const { craftAlbum, openWorkshop, openBoatLaunch } = await import('../scripts/ui/workshop.js');
  const root = document.body.appendChild(document.createElement('div'));
  root.hidden = true;
  const previous = i18n.lang;
  try {
    for (const lang of ['en', 'id']) {
      await i18n.load(lang);
      const core = await freshCore();
      const app = { core, cmd: text => core.cmd(text), overlays: new Overlays(root, () => {}),
        narrateNpc() {}, say() {}, audio: { stopSpeech() {} }, soundscape: { stopFoley() {}, foley() {} } };
      const tap = (kind, frames) => {
        const [, , , x, y] = core.cmdLines('scene info').find(row => row[0] === 'prop' && row[2] === kind);
        core.events(); core.views();
        core.input[IN.tapX] = +x;
        core.input[IN.tapY] = +y - 12;
        core.input[IN.tap] = 1;
        step(core, frames);
        return core.events() || [];
      };

      core.cmd('teleport workshop 7 7');
      assert(tap('workshop_bench', 360).some(row => row[0] === 'open' && row[1] === 'workshop'), lang + ': workbench');
      openWorkshop(app);
      assert(root.querySelectorAll('.workshop-card').length === 6, lang + ': project catalogue');
      root.querySelector('.workshop-card').click();
      function snap(part) {
        root.querySelector(`button[data-part="${part}"]`).click();
        root.querySelector('.workshop-slot').click();
      }
      root.querySelector('.workshop-slot').click();
      assert(root.querySelector('[role="status"]').textContent === i18n.t('workshop.pick_first'), lang + ': placement hint');
      const wrong = root.querySelector('button[data-part]:not([data-part="hull"])').dataset.part;
      snap(wrong);
      assert(root.querySelector('[role="status"]').textContent === i18n.t('workshop.retry'), lang + ': shape retry');
      for (const piece of ['hull', 'mast', 'sail']) snap(piece);
      const labelled = label => root.querySelector(`[aria-label="${i18n.t(label)}"]`);
      labelled('workshop.colour.green').click();
      labelled('workshop.stamp.star').click();
      const action = key => [...root.querySelectorAll('.adventure-action')].find(button => button.textContent === i18n.t(key));
      action('workshop.save').click();
      assert(craftAlbum(app).querySelector('h3').textContent === (lang === 'en' ? 'Toy Boat' : 'Perahu Mainan'),
        lang + ': saved decorated boat appears in Creations');
      action('workshop.go_launch').click();
      step(core, 1800);
      assert(core.cmd('state').startsWith('scene town'), lang + ': guide returns to town');
      assert(tap('boat_launch', 300).some(row => row[0] === 'open' && row[1] === 'boat_launch'), lang + ': bank marker opens');
      openBoatLaunch(app);
      action('workshop.float').click();
      assert(core.cmd('workshop list').includes('launched 1'), lang + ': launch saved');
      assert(!root.querySelector('.overlay'), lang + ': launch view clears for animation');
    }
  } finally {
    root.remove();
    await i18n.load(previous);
  }
});

await test('Stage 9J stations open, teach, replay and exit in English and Indonesian', async () => {
  const { Overlays } = await import('../scripts/ui/dom.js');
  const { openMiniGame } = await import('../scripts/ui/minigames.js');
  const { PROP_ART } = await import('../scripts/art/environment.js');
  const stations = [
    ['town', 'mini_garden', 'garden_jobs', 19, 21],
    ['town', 'mini_nature', 'nature_pairs', 37, 23],
    ['town', 'mini_leader', 'follow_leader', 10, 28],
    ['school', 'mini_music', 'copy_tune', 11, 9],
    ['market', 'mini_grocery', 'basket_count', 7, 6],
    ['home', 'mini_laundry', 'laundry_sort', 5, 5],
  ];
  const root = document.body.appendChild(document.createElement('div'));
  root.style.cssText = 'position:fixed;left:-150vw;top:0;';
  const previous = i18n.lang;
  try {
    for (const lang of ['en', 'id']) {
      await i18n.load(lang);
      const core = await freshCore();
      const played = [];
      let silenced = 0;
      let speech;
      const app = {
        core, cmd: text => core.cmd(text), reduceMotion: true,
        soundscape: { stopFoley() {}, foley() {} },
        overlays: new Overlays(root, open => {
          core.views();
          core.input[IN.ui] = Number(open);
        }),
        narrate: (_, key) => { speech = i18n.clip(key); },
        audio: { stopSpeech() {}, openMiniInstrument: () => ({
          play: note => played.push(note), close: () => silenced++,
        }) },
      };
      const rows = name => core.cmdLines('minigame state').filter(row => row[0] === name);
      const click = (attr, name) => {
        const item = root.querySelector(`button[data-${attr}="${name}"]`);
        assert(item && !item.disabled, lang + ': enabled ' + name);
        item.click();
      };
      const choose = name => click('choice', name);
      const action = name => click('control', name);
      const status = () => root.querySelector('[role="status"]').textContent;
      for (const [scene, prop, game, tx, ty] of stations) {
        assert(PROP_ART[prop], 'station art: ' + prop);
        core.cmd(`teleport ${scene} ${tx} ${ty}`);
        const [, , , x, y] = core.cmdLines('scene info').find(row => row[0] === 'prop' && row[2] === prop);
        core.events();
        core.views();
        core.input[IN.tapX] = +x;
        core.input[IN.tapY] = +y - 25;
        core.input[IN.tap] = 1;
        step(core, 150);
        const opened = core.events().find(row => row[0] === 'open' && row[1] === 'minigame');
        assert(opened?.[2] === game, lang + ': tapped ' + prop);
        const position = playerPos(core);
        openMiniGame(app, game);
        assert(root.querySelector('[role="dialog"]').getAttribute('aria-label') === i18n.t(`mini.${game}.title`), game + ' localized title');
        assert(speech === i18n.clip(`mini.${game}.instruction`) && speech, game + ' has an opening recording');
        speech = null;
        root.querySelector('.instruction-with-replay button').click();
        assert(speech === i18n.clip(`mini.${game}.instruction`) && speech, game + ' can replay narration');
        if (rows('pattern').length) {
          const [, ...pattern] = rows('pattern')[0];
          const [, ...options] = rows('options')[0];
          if (game === 'follow_leader' || game === 'copy_tune') {
            action('preview');
            assert(root.querySelector('.mini-cue')?.dataset.choice === pattern[0], game + ' highlights the current cue');
            assert(root.querySelector('button[data-choice]').disabled, game + ' locks answers during playback');
            action('preview');
            assert(!root.querySelector('button[data-choice]').disabled, game + ' can stop playback');
            action('preview');
            app.overlays.pauseTop();
            assert(!root.querySelector('button[data-choice]').disabled, game + ' stops playback when the page is hidden');
          }
          if (game === 'follow_leader') {
            const stage = root.querySelector('.mini-leader-stage');
            const idle = stage.toDataURL();
            choose('wave');
            assert(stage.toDataURL() !== idle, 'reduced-motion wave has a visible raised pose');
            app.overlays.closeTop();
            core.views();
            core.input[IN.tapX] = +x;
            core.input[IN.tapY] = +y - 25;
            core.input[IN.tap] = 1;
            step(core, 150);
            assert(core.events().some(row => row[0] === 'open' && row[2] === game), 'leader station reopens');
            openMiniGame(app, game);
            pattern.splice(0, pattern.length, ...rows('pattern')[0].slice(1));
          }
          if (game === 'copy_tune') {
            action('mode');
            choose('high');
            choose('low');
            const count = played.length;
            action('playback');
            assert(played.length === count + 1 && played.at(-1) === 2, 'original tune starts with its first note');
            action('mode');
            assert(rows('placed')[0][1] === '0', 'free play does not change the exercise');
          }
          choose(options.find(option => option !== pattern[0]));
          assert(status() === i18n.t('mini.retry'), game + ' gives a retry');
          for (const item of pattern) choose(item);
        } else if (rows('cards').length) {
          const [, ...cards] = rows('cards')[0];
          assert(root.querySelectorAll('.mini-card-back').length === cards.length, 'cards start face down');
          choose('0');
          choose(cards.findIndex(card => card !== cards[0]));
          assert(root.querySelectorAll('.mini-face').length === 2, 'mismatch stays on screen for inspection');
          action('cover');
          for (const item of new Set(cards)) {
            choose(cards.indexOf(item));
            choose(cards.lastIndexOf(item));
          }
        } else if (rows('produce').length) {
          for (const [, item, , need] of rows('produce')) {
            for (let n = 0; n < +need; n++) choose(item);
            if (rows('game')[0][2] !== 'done') {
              choose(item);
              assert(status() === i18n.t('mini.enough'), game + ' maintains exact quantities');
            }
          }
        } else {
          const [, item] = rows('laundry')[0];
          const options = rows('options')[0].slice(1);
          choose(options.find(option => !item.endsWith(option)));
          assert(status() === i18n.t('mini.retry'), game + ' gives a retry');
          while (rows('game')[0][2] === 'active') choose(rows('laundry')[0][1].split('_')[1]);
        }

        assert(root.querySelector('.mini-finish'), game + ' completion feedback');
        assert(speech === i18n.clip(`mini.${game}.finish`) && speech, game + ' speaks the same completion text');
        assert(core.cmd('progress').includes(`counter mini-${game} 1\n`), game + ' records one completion');
        action('again');
        assert(rows('game')[0][2] === 'active', game + ' replay starts a new round');
        if (game === 'copy_tune') action('preview');
        const notesOnClose = played.length;
        root.querySelector('.close-btn').click();
        assert(!app.overlays.open && core.cmd('minigame state').trim() === 'unavailable', game + ' closes and releases state');
        assert(JSON.stringify(playerPos(core)) === JSON.stringify(position), game + ' returns the player to the station');
        if (game === 'copy_tune') {
          assert(silenced > 0, 'audio output was released');
          await new Promise(resolve => setTimeout(resolve, 940));
          assert(notesOnClose === played.length, 'no scheduled notes play after exiting');
        }
      }
    }
  } finally {
    root.remove();
    await i18n.load(previous);
  }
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

await test('A hat change preserves the starter garments through movement and activities', async () => {
  const { ANIMS, paintPlayer, paintFishingPlayer, paintRidePose, paintSeatedPlayer, paintBallPartner } =
    await import('../scripts/art/characters.js');
  const { prepareArt } = await import('../scripts/art/raster.js');
  const game = await freshCore();
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 320;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const baseline = 204;
  ctx.setTransform(2, 0, 0, 2, 96, baseline);
  function garments(look, paint, seated) {
    ctx.clearRect(-48, -102, 96, 160);
    paint(look);
    // Sample the lower torso, legs and shoes, below either hat. Seated poses anchor at the hips.
    const pixels = ctx.getImageData(0, baseline - (seated ? 8 : 54), 192, 82).data;
    assert(pixels.some((value, i) => i % 4 === 3 && value > 0), 'empty garment sample');
    return pixels;
  }
  for (const body of ['boy', 'girl']) {
    game.cmd('wardrobe preset ' + body);
    const starter = Object.fromEntries(game.cmdLines('wardrobe get'));
    game.cmd('wardrobe set hat cap_red');
    const capped = Object.fromEntries(game.cmdLines('wardrobe get'));
    const poses = [];
    for (let dir = 0; dir < 4; dir++) {
      ANIMS.forEach(({ frames }, anim) => {
        for (let f = 0; f < frames; f++) poses.push([dir + '/' + anim + '/' + f,
          look => paintPlayer(ctx, look, dir, anim, f, anim === 8 ? 'carrot' : null)]);
      });
    }
    poses.push(['cast', look => paintFishingPlayer(ctx, look, 'casting', .5, 0)],
      ['ball', look => paintBallPartner(ctx, 'player', look, 2, .5)],
      ['seat', look => paintSeatedPlayer(ctx, look, 1), true],
      ['slide', look => paintRidePose(ctx, look, 'slide', 10), true],
      ['seesaw', look => paintRidePose(ctx, look, 'seesaw', 6), true]);
    await prepareArt(() => { for (const [, paint] of poses) { paint(starter); paint(capped); } });
    for (const [name, paint, seated] of poses) {
      const before = garments(starter, paint, seated);
      const after = garments(capped, paint, seated);
      assert(before.every((value, i) => value === after[i]), body + ' changed garments in ' + name);
    }
  }
});

await test('Wardrobe additions equip, animate and survive save import on both children', async () => {
  const { paintPlayer, paintOutfitIcon } = await import('../scripts/art/characters.js');
  const { prepareArt } = await import('../scripts/art/raster.js');
  const items = {
    top: ['tee_daisy', 'garden_smock', 'pond_vest', 'bakery_apron', 'raincoat_coral', 'pyjama_top'],
    bottom: ['field_trousers', 'pyjama_bottom'],
    shoes: ['rain_boots', 'slippers'], hat: ['chef_hat'], accessory: ['garden_bandana'],
  };
  const game = await freshCore();
  const restored = await freshCore();
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 196;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  function pixels(paint) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    paint();
    ctx.restore();
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  }
  function player(look, dir, frame) {
    return pixels(() => {
      ctx.setTransform(2, 0, 0, 2, 64, 184);
      paintPlayer(ctx, look, dir, 1, frame);
    });
  }
  for (const body of ['boy', 'girl']) {
    for (const [slot, ids] of Object.entries(items)) for (const id of ids) {
      game.cmd('wardrobe preset ' + body);
      const starter = Object.fromEntries(game.cmdLines('wardrobe get'));
      assert(game.cmd('wardrobe set ' + slot + ' ' + id).trim() === 'ok', body + ' cannot equip ' + id);
      const look = Object.fromEntries(game.cmdLines('wardrobe get'));
      restored.importSave(game.exportSave());
      assert(restored.cmd('wardrobe get') === game.cmd('wardrobe get'), id + ' lost on reload');
      const icon = pixels(() => paintOutfitIcon(ctx, slot, id, 96));
      assert(icon.some((v, i) => i % 4 === 3 && v > 0), id + ' has an empty wardrobe icon');
      for (let dir = 0; dir < 4; dir++) {
        await prepareArt(() => player(look, dir, 0));
        const garmentFrames = new Set();
        for (let frame = 0; frame < 4; frame++) {
          const before = player(starter, dir, frame);
          const after = player(look, dir, frame);
          const changed = [];
          for (let i = 0; i < after.length; i += 4) {
            if (after[i] !== before[i] || after[i + 1] !== before[i + 1] ||
                after[i + 2] !== before[i + 2] || after[i + 3] !== before[i + 3]) changed.push(i);
          }
          assert(changed.length > 0, body + '/' + id + ' invisible in direction ' + dir);
          garmentFrames.add(changed.join(','));
        }
        assert(garmentFrames.size > 1, body + '/' + id + ' static in direction ' + dir);
      }
    }
  }
});

await test('Rain-grown carrots can be gifted once and both outfits survive a nighttime reload', async () => {
  for (const body of ['boy', 'girl']) {
    const g = await freshCore();
    const tap = (x, y) => {
      g.input[IN.tapX] = x;
      g.input[IN.tapY] = y;
      g.input[IN.tap] = 1;
      step(g, 180);
    };
    g.input[IN.viewW] = 900;
    g.input[IN.viewH] = 640;
    g.cmd('wardrobe preset ' + body);
    g.cmd('wardrobe set top garden_smock');
    g.cmd('wardrobe set shoes rain_boots');
    const outfit = g.cmd('wardrobe get');
    g.cmd('settings set day_minutes 1');
    g.cmd('settings set weather rain');
    step(g, 180, 250);
    g.cmd('teleport town 17 22');
    const bed = g.cmdLines('scene info').find(row => row[2] === 'farm_plot');
    assert(g.input.byteLength > 0, 'scene change detached the input buffer');
    g.events();
    tap(+bed[3], +bed[4] - 12);
    const opened = g.events() || [];
    assert(opened.some(row => row[0] === 'open' && row[1] === 'farm'), JSON.stringify([bed, opened, g.cmd('state')]));
    for (const action of ['prepare', 'carrot', 'check', 'harvest']) {
      const result = g.cmd('farm plot ' + action);
      assert(result.startsWith('plot '), body + ' farm ' + action + ' ' + result);
    }
    g.cmd('farm plot close');
    g.cmd('teleport market 10 5');
    const clara = +g.cmdLines('npcs').find(row => row[2] === 'clara')[1];
    const n = step(g, 2);
    for (let i = 0; i < n; i++) {
      const [kind, id, x, y] = g.entries.subarray(i * ENTRY, i * ENTRY + 4);
      if (kind === 3 && id === clara) { tap(x, y - 52); break; }
    }
    const offer = () => g.cmdLines('gift offer clara carrot')[0][1];
    const cancelled = offer();
    assert(g.cmd('gift cancel ' + cancelled).startsWith('ok'), body + ' cancel');
    const token = offer();
    assert(g.cmd('gift finish ' + token).startsWith('ok'), body + ' handoff');
    assert(g.cmd('gift finish ' + token).startsWith('err'), body + ' duplicate handoff');
    const restored = await freshCore();
    assert(!restored.importSave(g.exportSave()), body + ' save');
    step(restored, 1);
    assert(restored.header[11] >= 0.72 && restored.header[12] === 1, body + ' weather or time lost');
    assert(restored.cmd('wardrobe get') === outfit, body + ' changed outfit');
    const progress = restored.cmd('progress');
    assert(progress.includes('counter produce_given 1\n') && progress.includes('unlock clothing berry_scarf'),
      body + ' missing gift credit');
    assert(restored.cmd('state').includes('carrying 0'), body + ' duplicate carrot');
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

await test('Stage 9K release audio is bilingual, attributed, and mapped to its transcripts', async () => {
  const data = await (await fetch('dev/audio/metadata/production-manifest.json')).json();
  const environment = await (await fetch('assets/audio/environment.json')).json();
  const releases = data.voices.filter(clip => clip.stage === '9K');
  const before = i18n.lang;
  try {
    const translations = [];
    for (const lang of ['en', 'id']) {
      await i18n.load(lang);
      const current = releases.filter(clip => clip.language === lang);
      assert(current.length >= 60, lang + ': Phase 9 activity recordings');
      const ids = new Set();
      for (const clip of current) {
        const [key, ...args] = clip.key.split('|');
        const path = clip.character === 'narrator' ? i18n.clip(key, args) : i18n.npcClip(clip.character, key);
        assert(path === 'assets/audio/' + clip.path, clip.id + ': localisation points to the recorded clip');
        assert(clip.text === i18n.t(key, args) && clip.encodedSeconds > 0, clip.id + ': matching subtitle and positive duration');
        assert(!ids.has(clip.key), clip.id + ': duplicate script');
        ids.add(clip.key);
      }
      translations.push([...ids].sort().join('\n'));
    }
    assert(translations[0] === translations[1], 'English and Indonesian narrate the same scripts');
    for (const kind of ['hen', 'duck', 'sheep', 'bird', 'frog']) {
      for (const id of environment.animals[kind]) {
        const entry = environment.assets[id];
        assert(id.startsWith('animals.' + kind + '.') && entry.source && entry.license, kind + ': species-specific recording and credits');
      }
    }
    for (const location of ['market', 'library', 'workshop', 'farmyard', 'pond', 'nature_trail']) {
      assert(environment.assets[environment.beds[location]].loop, location + ': recorded ambience loop');
    }
    return `${releases.length} matching recordings`;
  } finally {
    await i18n.load(before);
  }
});

await test('Activity dialogs contain keyboard focus and restore it after closing', async () => {
  const { Overlays, h } = await import('../scripts/ui/dom.js');
  const root = h('div', { style: 'position:fixed;left:-150vw;top:0;' });
  document.body.append(root);
  const opener = h('button', {}, 'Open');
  const first = h('button', {}, 'First');
  const last = h('button', {}, 'Last');
  root.append(opener);
  opener.focus();
  try {
    const overlays = new Overlays(root, () => {});
    const close = overlays.push(h('div', {}, first, last), { label: 'Activity' });
    assert(document.activeElement === first, 'first button receives focus');
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    assert(document.activeElement === last, 'Shift+Tab wraps around first button');
    last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    assert(document.activeElement === first, 'Tab wraps around last button');
    const closeChild = overlays.push(h('div', {}, h('button', {}, 'Nested')), { label: 'Nested activity' });
    assert(root.querySelector('[aria-label="Activity"]').inert, 'underlying modal is inert');
    closeChild();
    assert(document.activeElement === first, 'nested dialog restores first focus');
    close();
    assert(document.activeElement === opener, 'closing restores the original focus');
  } finally {
    root.remove();
  }
});

await test('Audio system is silent and safe before a user gesture', async () => {
  const a = new AudioSystem();
  a.sfx('pop'); a.animal('cow'); a.playMusic('town'); a.babble(1, 3);
  assert(a.ready === false, 'audio must not start before interaction');
  document.querySelector('#audio-btn').onclick = async () => {
    a.unlock();
    if (a.ctx?.state === 'suspended') await a.ctx.resume();
    a.sfx('reward');
    report('Audio unlock after click', a.ready ? 'pass' : 'fail');
    async function startVoice(url, onEnd) {
      let timer;
      const start = new Promise(resolve => {
        a.playClip(url, { onStart: () => resolve(true), onEnd }).then(() => resolve(false));
      });
      const timeout = new Promise(resolve => { timer = setTimeout(() => resolve(false), 3000); });
      const playing = await Promise.race([start, timeout]);
      clearTimeout(timer);
      return playing;
    }
    await test('Stage 9K voice clips play through the mixer in both languages', async () => {
      for (const lang of ['en', 'id']) {
        const locale = await (await fetch(`assets/localisation/${lang}.json`)).json();
        const key = 'mini.laundry_sort.finish';
        const playing = await startVoice(locale._voice[key]);
        assert(playing && a.speechActive, lang + ': clip decoded and started');
        assert(a._clipBytes <= 4 * 1024 * 1024, 'speech cache stayed within budget');
        a.stopSpeech();
        assert(!a.speechActive, lang + ': playback stopped');
      }
    });
    await test('Cancelling a pending NPC recording clears speech and replay starts the selected clip', async () => {
      const clip = i18n.npcClip('emma', 'dlg.emma.greet.2');
      let started = 0;
      let ended = 0;
      const hooks = { onStart: () => started++, onEnd: () => ended++ };
      const pending = a.playClip(clip, hooks);
      a.stopSpeech();
      await pending;
      assert(started === 0 && ended === 0, 'cancelled clip must remain silent');
      assert(await startVoice(clip, () => ended++), 'replayed clip should start');
      a.stopSpeech();
      assert(ended === 1 && !a.speechActive && !a.mouthOpen(), 'stopping replay should clear the talk pose once');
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

await test('Expansion residents have visible directional walks, gestures, and work poses', async () => {
  const { paintNpc } = await import('../scripts/art/characters.js');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 164;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const residents = ['leo', 'grandpa_henry', 'oscar', 'sophie', 'noah', 'amelia', 'clara', 'hazel', 'workshop_beaver'];
  function capture(id, direction, animation, frame) {
    ctx.clearRect(0, 0, 164, 164);
    ctx.save();
    ctx.translate(82, 144);
    paintNpc(ctx, id, direction, animation, frame);
    ctx.restore();
    const pixels = ctx.getImageData(0, 0, 164, 164).data;
    let hash = 2166136261;
    let covered = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      covered += pixels[i + 3] > 127;
      for (let c = 0; c < 4; c++) hash = Math.imul(hash ^ pixels[i+c], 16777619);
    }
    assert(covered > 120, `${id} direction ${direction} animation ${animation} is visible`);
    return hash;
  }
  for (const id of residents) {
    const views = new Set();
    for (let direction = 0; direction < 4; direction++) {
      const idle = capture(id, direction, 0, 0);
      views.add(idle);
      const walk = new Set([0, 1, 2, 3].map(frame => capture(id, direction, 1, frame)));
      assert(walk.size > 1, id + ' changes during the walk');
      assert([0, 1, 6].some(frame => capture(id, direction, 6, frame) !== idle), id + ' has a waving pose');
      assert([0, 1, 6].some(frame => capture(id, direction, 9, frame) !== idle), id + ' has a work pose');
    }
    assert(views.size === 4, id + ' has four distinct facing views');
  }
});

await test('All town landmarks and indoor doors are reachable through the map and world input', async () => {
  const core = await freshCore();
  const places = core.cmdLines('scene info town').filter(row => row[0] === 'place');
  const interiors = new Set(['home', 'bakery', 'school', 'clinic', 'market', 'library', 'workshop']);
  assert(places.length === 14, 'all authored map locations are present');
  for (const [, name, tx, ty] of places) {
    assert(core.cmd(`goto ${name}`).trim() === 'ok', 'map route to ' + name);
    for (let i = 0; i < 40; i++) {
      step(core, 60);
      core.events();
      const position = playerPos(core);
      if (Math.hypot(position.x - (+tx + .5) * 48, position.y - (+ty + .5) * 48) < 25) break;
    }
    const { x, y } = playerPos(core);
    assert(Math.hypot(x - (+tx + .5) * 48, y - (+ty + .5) * 48) < 30, `missed ${name} at ${x}, ${y}`);
    if (!interiors.has(name)) continue;
    const [, , , doorX, doorY] = core.cmdLines('scene info').find(row => row[2] === 'house_' + name);
    core.views();
    core.input[IN.tapX] = +doorX;
    core.input[IN.tapY] = +doorY - 32;
    core.input[IN.tap] = 1;
    step(core, 300);
    assert(core.cmdLines('state')[0][1] === name, 'front door opens ' + name);
  }
  return places.map(row => row[1]).join(', ');
});

await test('The historical Phase 8 save migrates, restores a backup, and protects unreadable entries', async () => {
  const { restoreSave, Storage } = await import('../scripts/storage.js');
  const response = await fetch('dev/fixtures/phase-8-save.txt');
  assert(response.ok, 'historical save fixture exists');
  const legacy = await response.text();
  assert(legacy.startsWith('LTSAVE 1\n'), 'fixture comes from the v1 build');
  const local = new Storage();
  // The same persistence methods run against a private in-memory backend.
  local.put = async (key, value) => { local.memory.set(key, value); return true; };
  const live = await freshCore();
  await local.put('save', legacy);
  assert(await restoreSave(live, local) === 'ok', 'valid primary was imported');
  assert(live.cmd('wardrobe get').includes('hat cap_red'), 'outfit survived');
  assert(live.cmd('character state').trim() === 'created 1', 'character creation survived');
  assert(live.cmd('request state').trim() === 'request mimi', 'active request survived');
  assert(live.cmd('progress').includes('unlock sticker bunny'), 'unlocked sticker survived');
  assert(live.cmd('settings get').includes('lang id\n') && live.cmd('settings get').includes('reduce_motion 1\n'), 'saved settings survived');
  const first = live.exportSave();
  assert(first.startsWith('LTSAVE 2\n') && first.includes('farm_basket 0\n'), 'new farm starts empty in current save format');
  assert(await local.writeSave(first), 'version 2 is written');
  assert(await local.get('save-backup') === legacy, 'legacy backup remains after migration');

  await local.put('save', 'corrupted version 2');
  const restored = await freshCore();
  assert(await restoreSave(restored, local) === 'recovered', 'valid backup used');
  assert(restored.cmd('request state').trim() === 'request mimi', 'backup progress usable');
  assert([...local.memory.keys()].some(key => key.startsWith('save-corrupt-')), 'corrupted bytes kept alongside restored save');
  await local.put('save', 'unreadable primary');
  await local.put('save-backup', 'unreadable backup');
  assert(await restoreSave(await freshCore(), local) === 'unreadable', 'no valid save was found');
  assert(await local.get('save') === 'unreadable primary' && await local.get('save-backup') === 'unreadable backup',
    'unreadable data must survive the recovery attempt');
});

await test('Overlapping saves preserve the most recent change when returning to an earlier setting', async () => {
  const { Storage } = await import('../scripts/storage.js');
  const local = new Storage();
  local.lastWritten = 'original settings';
  local.memory.set('save', local.lastWritten);
  let unblock;
  const waiting = new Promise(resolve => { unblock = resolve; });
  local.put = async (key, value) => {
    if (value === 'changed settings') await waiting;
    local.memory.set(key, value);
    return true;
  };
  const changed = local.writeSave('changed settings');
  const reverted = local.writeSave('original settings');
  unblock();
  assert((await Promise.all([changed, reverted])).every(Boolean), 'both save requests settled');
  assert(await local.get('save') === 'original settings', 'latest value wins');
});

await test('Offline: service worker controls the page and has the game cached', async () => {
  if (!('serviceWorker' in navigator)) return 'skip';
  if (new URLSearchParams(location.search).has('release')) {
    await navigator.serviceWorker.register('service-worker.js');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('release worker did not claim the page')), 12000);
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          clearTimeout(timer);
          resolve();
        }, { once: true });
      });
    }
  }
  if (!navigator.serviceWorker.controller) return 'skip';
  const keys = (await caches.keys()).filter((k) => k.startsWith('lt-'));
  if (keys.includes('lt-dev')) return 'skip'; // unbuilt web/ folder: nothing is precached by design
  assert(keys.length === 1, 'expected one versioned cache');
  const cache = await caches.open(keys[0]);
  for (const f of ['index.html', 'game.wasm', 'assets/data/scenes/town.txt', 'assets/localisation/id.json']) {
    assert(await cache.match(f), `${f} not cached`);
  }
  const catalog = await (await cache.match('assets/audio/environment.json')).json();
  for (const lang of ['en', 'id']) {
    const locale = await (await cache.match(`assets/localisation/${lang}.json`)).json();
    for (const path of new Set(Object.values(locale._voice))) {
      assert(await cache.match(path), `${path} not available offline`);
    }
  }
  for (const entry of Object.values(catalog.assets)) {
    assert(await cache.match(entry.file), `${entry.file} not available offline`);
  }
  return keys[0];
});

const pass = results.filter((r) => r.status === 'pass').length;
const fail = results.filter((r) => r.status === 'fail').length;
document.querySelector('#summary').textContent = `${pass} passed, ${fail} failed, ${results.length - pass - fail} skipped`;
window.__testResults = results;
