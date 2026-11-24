// Little Town Adventures — browser entry point.
//
// Boot: storage → language → game core (WASM) + data files → save → main menu.
// Loop: requestAnimationFrame → input block → core.frame(dt) → events → draw. The loop stops
// completely while the page is hidden (no background work) and the save is flushed.

import { GameCore, DATA } from './engine/wasm.js';
import { Renderer } from './engine/renderer.js';
import { Input } from './engine/input.js';
import { AudioSystem } from './audio.js';
import { i18n, t } from './i18n.js';
import { storage, prefs } from './storage.js';
import { Overlays, repaint } from './ui/dom.js';
import { paintPicture } from './art/index.js';
import { paintProp } from './art/environment.js';
import { openMainMenu } from './ui/menu.js';
import { Hud } from './ui/hud.js';
import { openDialogue } from './ui/dialogue.js';
import { openWardrobe } from './ui/wardrobe.js';
import { openCooking } from './ui/cooking.js';
import { openPuzzle } from './ui/puzzle.js';
import { openBook } from './ui/book.js';
import { openMap } from './ui/map.js';
import { RewardQueue } from './ui/reward.js';

export const VERSION = '1.0.0';
const DATA_FILES = [
  [DATA.props, 'assets/data/props.txt'],
  [DATA.npcs, 'assets/data/npcs.txt'],
  [DATA.recipes, 'assets/data/recipes.txt'],
  [DATA.wardrobe, 'assets/data/wardrobe.txt'],
  [DATA.rewards, 'assets/data/rewards.txt'],
  [DATA.scene, 'assets/data/scenes/town.txt'],
  [DATA.scene, 'assets/data/scenes/home.txt'],
  [DATA.scene, 'assets/data/scenes/bakery.txt'],
  [DATA.scene, 'assets/data/scenes/school.txt'],
  [DATA.scene, 'assets/data/scenes/clinic.txt'],
];
const MUSIC = { town: 'town', home: 'home', bakery: 'bakery', school: 'school', clinic: 'clinic' };
const AUTOSAVE_MS = 2000;

const $ = (s) => document.querySelector(s);

class App {
  constructor() {
    this.canvas = $('#world');
    this.audio = new AudioSystem();
    this.renderer = new Renderer(this.canvas);
    this.input = new Input(this.canvas, $('#joystick'), this.renderer);
    this.overlays = new Overlays($('#overlays'), (open) => this.onOverlayChange(open));
    this.rewards = new RewardQueue(this);
    this.settings = {};
    this.npcs = [];
    this.recipes = [];
    this.outfit = null;
    this.dialogueData = {};
    this.scene = '';
    this.running = false;
    this.playing = false;
    this.lastTime = 0;
    this.perf = { frames: 0, acc: 0, fps: 0, worst: 0, slow: 0, on: false, sim: 0, draw: 0 };
    this.subtitleTimer = 0;
    this.version = VERSION;
  }

  // --- boot --------------------------------------------------------------------------------

  async boot() {
    const bar = $('.boot-bar div');
    const msg = $('.boot-msg');
    const logo = $('.boot-logo');
    repaint(logo, 200, (c) => { c.translate(100, 190); c.scale(0.68, 0.68); paintProp(c, 'house_home', '', 0, 0); });
    const progress = (p) => { bar.style.width = Math.round(p * 100) + '%'; };
    try {
      if (!window.WebAssembly || !window.fetch || !window.Promise) throw new Error('unsupported');
      await storage.open();
      await i18n.load(prefs.get('lang', navigator.language && navigator.language.startsWith('id') ? 'id' : 'en'));
      msg.textContent = t('boot.loading');
      progress(0.1);
      const core = await GameCore.load('game.wasm');
      core.init((Math.random() * 0xffffffff) >>> 0);
      progress(0.3);
      const texts = await Promise.all(DATA_FILES.map(([, url]) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.text(); })));
      texts.forEach((text, i) => core.loadData(DATA_FILES[i][0], text));
      core.finish();
      this.dialogueData = await (await fetch('assets/data/dialogue.json')).json();
      progress(0.7);
      this.core = core;
      await this.loadSave();
      progress(0.9);
      this.npcs = core.cmdLines('npcs').map((tk) => ({ index: +tk[1], id: tk[2], species: tk[3], voice: +tk[4], requestIcon: tk[5] }));
      this.renderer.setNpcs(this.npcs);
      this.refreshRecipes();
      this.refreshOutfit();
      this.applySettings(true);
      this.hud = new Hud(this);
      this.flushEvents();
      progress(1);
      $('#boot').remove();
      this.start();
      openMainMenu(this);
      this.input.anyGesture = () => this.unlockAudio();
      this.registerServiceWorker();
    } catch (e) {
      console.error(e);
      $('#boot').classList.add('error');
      const offline = !navigator.onLine;
      msg.textContent = i18n.has('boot.error') ? t(offline ? 'boot.offline' : 'boot.error') : 'Something went wrong. Please reload.';
    }
  }

  async loadSave() {
    const core = this.core;
    const primary = await storage.get('save');
    this.saveStatus = 'new';
    if (primary) {
      const err = core.importSave(primary);
      if (!err) {
        this.saveStatus = 'ok';
        await storage.put('save-backup', primary);
        storage.lastWritten = primary;
        return;
      }
      // Keep the damaged copy for inspection, then fall back to the last good one.
      await storage.put(`save-corrupt-${Date.now()}`, primary);
      const backup = await storage.get('save-backup');
      if (backup && !core.importSave(backup)) {
        this.saveStatus = 'recovered';
        return;
      }
      this.saveStatus = 'reset';
    }
  }

  // --- settings ----------------------------------------------------------------------------

  readSettings() {
    const s = {};
    for (const [k, v] of this.core.cmdLines('settings get')) s[k] = v;
    this.settings = s;
    return s;
  }

  async setSetting(key, value) {
    const r = this.cmd(`settings set ${key} ${value}`);
    if (!r.startsWith('ok')) return false;
    await this.applySettings(key === 'lang');
    return true;
  }

  async applySettings(langChanged) {
    const s = this.readSettings();
    this.audio.setVolumes({ master: +s.master, music: +s.music, sfx: +s.sfx, voice: +s.voice, muted: s.muted === '1' });
    document.documentElement.classList.toggle('reduce-motion', s.reduce_motion === '1');
    document.documentElement.classList.toggle('large-text', s.large_text === '1');
    $('#joystick').hidden = !(s.movement === 'joystick' && this.playing);
    const q = s.quality === 'auto' ? this.autoQuality() : s.quality;
    if (q !== this.renderer.quality) this.renderer.setQuality(q);
    if (langChanged && s.lang !== i18n.lang) {
      await i18n.load(s.lang);
      prefs.set('lang', i18n.lang);
      if (this.hud) { this.hud.setScene(this.scene); this.hud.refreshRequest(); }
    }
  }

  autoQuality() {
    if (this.perf.forcedLow) return 'low';
    const mem = navigator.deviceMemory || 4;
    const cores = navigator.hardwareConcurrency || 4;
    return mem <= 2 || cores <= 2 ? 'low' : 'high';
  }

  // --- core helpers ------------------------------------------------------------------------

  cmd(text) {
    const r = this.core.cmd(text);
    this.flushEvents();
    return r;
  }

  refreshOutfit() {
    const o = {};
    for (const [slot, id] of this.core.cmdLines('wardrobe get')) o[slot] = id;
    this.outfit = o;
    this.renderer.setOutfit(o);
  }

  refreshRecipes() {
    this.recipes = this.core.cmdLines('recipes').map((tk) => ({
      id: tk[1], container: tk[2], ingredients: tk[3].split(','), steps: tk[4] === '-' ? [] : tk[4].split(','), unlocked: tk[5] === '1',
    }));
    this.renderer.recipes = this.recipes;
  }

  npcByName(id) {
    return this.npcs.find((n) => n.id === id);
  }

  // --- loop --------------------------------------------------------------------------------

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(250, now - this.lastTime);
      this.lastTime = now;
      this.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    if (!this.saveTimer) this.saveTimer = setInterval(() => this.autosave(), AUTOSAVE_MS);
  }

  stop() {
    this.running = false;
  }

  frame(dt) {
    const t0 = performance.now();
    this.input.blocked = this.overlays.open || !this.playing;
    this.input.apply(this.core);
    const n = this.core.frame(dt);
    const t1 = performance.now();
    this.flushEvents();
    this.renderer.draw(this.core, n, dt);
    if (this.hud) this.hud.update(this.core.header);
    const t2 = performance.now();
    this.trackPerf(dt, t1 - t0, t2 - t1, n);
  }

  trackPerf(dt, sim, draw, n) {
    const p = this.perf;
    p.frames++;
    p.acc += dt;
    p.worst = Math.max(p.worst, dt);
    p.sim += sim;
    p.draw += draw;
    if (p.acc >= 1000) {
      p.fps = (p.frames * 1000) / p.acc;
      // Automatic low-end fallback: four slow seconds in a row on "auto" quality.
      if (this.settings.quality === 'auto' && this.renderer.quality === 'high' && this.playing) {
        p.slow = p.fps < 40 ? p.slow + 1 : 0;
        if (p.slow >= 4) {
          p.forcedLow = true;
          this.renderer.setQuality('low');
        }
      }
      if (p.on) {
        const r = this.renderer.stats();
        const heap = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) + ' MB' : 'n/a';
        $('#perf').textContent =
          `fps ${p.fps.toFixed(0)}  worst ${p.worst.toFixed(0)} ms\n` +
          `sim ${(p.sim / p.frames).toFixed(2)} ms  draw ${(p.draw / p.frames).toFixed(2)} ms\n` +
          `entries ${n}  quality ${this.renderer.quality}\n` +
          `wasm ${(this.core.memoryBytes() / 1048576).toFixed(1)} MB  js heap ${heap}\n` +
          `decoded art ${(r.decodedBytes / 1048576).toFixed(1)} MB · sprites ${r.sprites} (${(r.spriteBytes / 1048576).toFixed(1)} MB)  ground ${r.chunks} (${(r.groundBytes / 1048576).toFixed(1)} MB)`;
      }
      this.perfSample = { fps: p.fps, worst: p.worst, sim: p.sim / p.frames, draw: p.draw / p.frames, entries: n };
      p.frames = 0; p.acc = 0; p.worst = 0; p.sim = 0; p.draw = 0;
    }
  }

  setPerfOverlay(on) {
    this.perf.on = on;
    $('#perf').hidden = !on;
  }

  // --- events ------------------------------------------------------------------------------

  flushEvents() {
    const evs = this.core.events();
    if (!evs) return;
    for (const e of evs) this.onEvent(e);
  }

  onEvent(e) {
    const [kind, a, b, c, d] = e;
    switch (kind) {
      case 'scene': this.onScene(a); break;
      case 'sfx': this.audio.sfx(a); break;
      case 'animal': this.audio.animal(a); break;
      case 'notice': {
        const npc = this.npcByName(a);
        if (npc) this.audio.babble(npc.voice, 3);
        break;
      }
      case 'request':
        if (a === 'changed') this.hud?.refreshRequest();
        if (a === 'done') this.say(t('help.thanks', [`npc.${b}`]), { picture: `npc.${b}` });
        break;
      case 'dialogue': openDialogue(this, a, b, +c); break;
      case 'open':
        if (a === 'wardrobe') openWardrobe(this, { inWorld: true });
        else if (a === 'cook') openCooking(this);
        else if (a === 'book') openBook(this);
        else if (a === 'map') openMap(this);
        break;
      case 'activity': openPuzzle(this, a); break;
      case 'reward': this.rewards.add(a, b); if (a === 'recipe') this.refreshRecipes(); if (a === 'decoration') this.reloadScene(); break;
      case 'collect': this.say(t('collect.found', [`sticker.${a}`]), { picture: `sticker.${a}` }); break;
      case 'served': this.onServed(a, b, c, d); break;
      case 'customer': {
        const npc = this.npcByName(a);
        if (npc) this.audio.babble(npc.voice, 5);
        break;
      }
      case 'surface': {
        const prop = this.renderer.scene?.props[+b];
        if (prop) prop.dish = a === 'placed' ? e.slice(3).join(' ') : null;
        break;
      }
      case 'carry':
        if (a === 'empty') {
          this.renderer.setCarry(null);
          this.hud.setCarry(null);
          break;
        }
        this.renderer.setCarry(`${a} ${b} ${c}`);
        this.hud.setCarry(`${a} ${b} ${c}`);
        break;
      case 'tidy':
        this.reloadScene();
        this.say(t('tidy.' + a, [b]), { picture: a === 'carry' ? 'prop.toybox' : 'obj.teddy' });
        break;
      case 'routine': this.onRoutine(a, b); break;
      case 'play':
        this.audio.sfx(a === 'swing' ? 'swing' : a === 'slide' ? 'slide' : 'bounce');
        this.say(t(`play.${a}`));
        break;
      case 'outfit': this.refreshOutfit(); break;
    }
  }

  onScene(name) {
    this.scene = name;
    this.reloadScene();
    if (this.playing) {
      this.audio.playMusic(MUSIC[name] || 'town');
      this.audio.setAmbience(name === 'town' ? 'town' : 'indoor');
    }
    if (this.hud) this.hud.setScene(name);
    this.canvas.setAttribute('aria-label', t(`place.${name}.desc`));
  }

  reloadScene() {
    this.renderer.setScene(this.core.cmdLines('scene info'));
  }

  onServed(npcId, verdict, recipe, other) {
    const npc = this.npcByName(npcId);
    if (npc) this.audio.babble(npc.voice, 6);
    this.renderer.setCarry(null);
    this.hud.setCarry(null);
    this.audio.sfx('cheer');
    const params = [`npc.${npcId}`, `recipe.${recipe}`, other !== '-' ? `recipe.${other}` : ''];
    this.say(t(`served.${verdict}`, params), { picture: `npc.${npcId}` });
  }

  onRoutine(name, arg) {
    if (name === 'sleep') {
      this.audio.sfx('sleep');
      this.say(t('routine.sleep'));
    } else if (name === 'morning') {
      this.say(t('routine.morning'));
    } else if (name === 'deco') {
      this.say(t('routine.deco', [`deco.${arg}`]));
    } else {
      this.say(t(`routine.${name}`));
    }
  }

  // --- narration & subtitles ----------------------------------------------------------------

  /** Show a subtitle and (if narration is on) read it aloud. */
  say(text, { picture, key } = {}) {
    const box = $('#subtitle');
    box.querySelector('p').textContent = text;
    const c = box.querySelector('canvas');
    c.hidden = !picture;
    if (picture) repaint(c, 64, (ctx) => paintPicture(ctx, picture, 64, this.outfit));
    box.hidden = false;
    box.style.animation = 'none';
    void box.offsetWidth;
    box.style.animation = '';
    clearTimeout(this.subtitleTimer);
    this.subtitleTimer = setTimeout(() => { box.hidden = true; }, 2200 + text.length * 60);
    this.narrate(text, key);
  }

  narrate(text, key) {
    if (this.settings.narration !== '1') return;
    const clip = key && i18n.clip(key);
    if (clip) {
      this.audio.playClip(clip).then((ok) => { if (!ok) this.audio.speak(text, i18n.meta.speech || i18n.lang); });
    } else {
      this.audio.speak(text, i18n.meta.speech || i18n.lang);
    }
  }

  // --- flow --------------------------------------------------------------------------------

  unlockAudio() {
    this.audio.unlock();
  }

  play() {
    this.unlockAudio();
    this.playing = true;
    this.overlays.closeAll();
    $('#hud').hidden = false;
    this.applySettings(false);
    this.audio.playMusic(MUSIC[this.scene] || 'home');
    this.audio.setAmbience(this.scene === 'town' ? 'town' : 'indoor');
  }

  pauseToMenu() {
    this.playing = false;
    $('#hud').hidden = true;
    $('#joystick').hidden = true;
    this.audio.playMusic('menu');
    this.audio.setAmbience(null);
    this.saveNow();
    openMainMenu(this);
  }

  onOverlayChange(open) {
    if (!open) this.rewards.showNext();
  }

  // --- saving ------------------------------------------------------------------------------

  async autosave() {
    if (this.core && this.core.dirty()) await this.saveNow();
  }

  async saveNow() {
    if (!this.core) return;
    const text = this.core.exportSave();
    const ok = await storage.writeSave(text);
    if (!ok) this.saveStatus = 'failed';
  }

  async resetProgress() {
    await storage.del('save');
    await storage.del('save-backup');
    location.reload();
  }

  // --- offline / updates -------------------------------------------------------------------

  registerServiceWorker() {
    this.offline = { supported: 'serviceWorker' in navigator, ready: false, update: null };
    if (!this.offline.supported || location.protocol === 'file:') return;
    navigator.serviceWorker.register('service-worker.js').then((reg) => {
      const watch = (w) => {
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) this.offline.update = reg;
          if (w.state === 'activated') this.offline.ready = true;
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) this.offline.update = reg;
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      if (reg.active) this.offline.ready = true;
    }).catch((e) => { this.offline.error = String(e); });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (this.updating) location.reload();
    });
  }

  async applyUpdate() {
    const reg = this.offline && this.offline.update;
    if (!reg || !reg.waiting) return;
    await this.saveNow();
    this.updating = true;
    reg.waiting.postMessage('skip-waiting');
  }
}

const app = new App();
window.addEventListener('resize', () => app.renderer.resize());
document.addEventListener('visibilitychange', () => {
  if (!app.core) return;
  if (document.hidden) {
    app.stop();
    app.audio.suspend();
    app.saveNow();
  } else {
    app.audio.resume();
    app.start();
  }
});
window.addEventListener('pagehide', () => app.saveNow());
window.addEventListener('keydown', (e) => {
  // Escape closes the top screen (but never the main menu itself).
  if (e.key === 'Escape' && app.overlays.open && app.playing) app.overlays.closeTop();
});
app.boot();
// Exposed for the browser test page and performance measurements only.
window.__littleTown = app;
export { app };
