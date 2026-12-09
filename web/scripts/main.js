// Little Town Adventures — browser entry point.
//
// Boot: storage → language → game core (WASM) + data files → save → main menu.
// Loop: requestAnimationFrame → input block → core.frame(dt) → events → draw. The loop stops
// completely while the page is hidden (no background work) and the save is flushed.

import { GameCore, DATA } from './engine/wasm.js';
import { Renderer } from './engine/renderer.js';
import { Input } from './engine/input.js';
import { AudioSystem, SpeechPriority } from './audio.js';
import { SceneMusic } from './music.js';
import { Soundscape } from './soundscape.js';
import { AnimationAudio } from './animation-audio.js';
import { i18n, t } from './i18n.js';
import { storage, prefs, restoreSave } from './storage.js';
import { Overlays, repaint } from './ui/dom.js';
import { paintPicture } from './art/index.js';
import { paintProp, TILE } from './art/environment.js';
import { openMainMenu } from './ui/menu.js';
import { Hud } from './ui/hud.js';
import { openDialogue } from './ui/dialogue.js';
import { openWardrobe } from './ui/wardrobe.js';
import { openCooking } from './ui/cooking.js';
import { openFarmPlot, FARMER } from './ui/farming.js';
import { openFarmCare } from './ui/farm-care.js';
import { openFishing } from './ui/pond.js';
import { openPuzzle } from './ui/puzzle.js';
import { openBook } from './ui/book.js';
import { openMap } from './ui/map.js';
import { openAdventureDelivery, openAdventureShare, openAdventureSort } from './ui/adventures.js';
import { openTrailMatch, openTrailPreview, openTrailSpot } from './ui/discovery.js';
import { openLibrary, openLibraryShelf } from './ui/library.js';
import { openBoatLaunch, openWorkshop } from './ui/workshop.js';
import { openMiniGame } from './ui/minigames.js';
import { RewardQueue } from './ui/reward.js';

export const VERSION = '1.0.0';
const DATA_FILES = [
  [DATA.props, 'assets/data/props.txt'],
  [DATA.npcs, 'assets/data/npcs.txt'],
  [DATA.recipes, 'assets/data/recipes.txt'],
  [DATA.wardrobe, 'assets/data/wardrobe.txt'],
  [DATA.rewards, 'assets/data/rewards.txt'],
  [DATA.adventures, 'assets/data/adventures.txt'],
  [DATA.scene, 'assets/data/scenes/town.txt'],
  [DATA.scene, 'assets/data/scenes/home.txt'],
  [DATA.scene, 'assets/data/scenes/bakery.txt'],
  [DATA.scene, 'assets/data/scenes/school.txt'],
  [DATA.scene, 'assets/data/scenes/clinic.txt'],
  [DATA.scene, 'assets/data/scenes/market.txt'],
  [DATA.scene, 'assets/data/scenes/library.txt'],
  [DATA.scene, 'assets/data/scenes/workshop.txt'],
];
const MUSIC = { town: 'town', home: 'home', bakery: 'bakery', school: 'school', clinic: 'clinic', market: 'bakery', library: 'home', workshop: 'home' };
const AUTOSAVE_MS = 2000;

const $ = (s) => document.querySelector(s);

class App {
  constructor() {
    this.canvas = $('#world');
    this.audio = new AudioSystem({ localVoicesOnly: true });
    this.music = new SceneMusic(this.audio);
    this.soundscape = new Soundscape(this.audio);
    this.animationAudio = new AnimationAudio(this.soundscape);
    this.renderer = new Renderer(this.canvas);
    this.renderer.npcSpeech = null;
    this.input = new Input(this.canvas, $('#joystick'), this.renderer);
    this.overlays = new Overlays($('#overlays'), (open) => this.onOverlayChange(open));
    this.rewards = new RewardQueue(this);
    this.settings = {};
    this.motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
    this.motionPreference.addEventListener('change', () => this.applyMotion());
    this.npcs = [];
    this.recipes = [];
    this.dialogueData = {};
    this.npcSpeech = null;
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
      [this.dialogueData, this.soundscape.data] = await Promise.all([
        fetch('assets/data/dialogue.json').then((r) => r.json()),
        fetch('assets/audio/environment.json').then((r) => r.json()).catch(() => null),
      ]);
      progress(0.7);
      this.core = core;
      this.saveStatus = await restoreSave(core);
      progress(0.9);
      this.npcs = core.cmdLines('npcs').map((tk) => ({ index: +tk[1], id: tk[2], species: tk[3], voice: +tk[4], requestIcon: tk[5] }));
      this.renderer.setNpcs(this.npcs);
      this.refreshRecipes();
      this.refreshOutfit();
      await this.applySettings(true);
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
    this.audio.setVolumes({ ...s, muted: s.muted === '1' });
    if (s.narration !== '1') this.audio.stopSpeech();
    this.applyMotion();
    document.documentElement.classList.toggle('large-text', s.large_text === '1');
    $('#joystick').hidden = !(s.movement === 'joystick' && this.playing);
    const q = s.quality === 'auto' ? this.autoQuality() : s.quality;
    if (q !== this.renderer.quality) this.renderer.setQuality(q);
    if (langChanged && s.lang !== i18n.lang) {
      this.audio.stopSpeech();
      await i18n.load(s.lang);
      prefs.set('lang', i18n.lang);
      if (this.hud) {
        this.hud.setScene(this.scene);
        this.hud.refreshRequest();
        this.hud.refreshFarm();
        this.hud.refreshPond();
        this.hud.refreshFriends();
        this.hud.refreshAdventure();
      }
    }
  }

  get reduceMotion() {
    return this.settings.reduce_motion === '1' || this.motionPreference.matches;
  }

  applyMotion() {
    document.documentElement.classList.toggle('reduce-motion', this.reduceMotion);
    this.renderer.reduceMotion = this.reduceMotion;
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

  get outfit() { return this.renderer.outfit; }

  refreshOutfit() {
    this.renderer.setOutfit(Object.freeze(Object.fromEntries(this.core.cmdLines('wardrobe get'))));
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
    if (this.running || document.hidden) return;
    this.running = true;
    this.lastTime = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(250, now - this.lastTime);
      this.lastTime = now;
      this.frame(dt);
      if (this.running) this.frameRequest = requestAnimationFrame(loop);
    };
    this.frameRequest = requestAnimationFrame(loop);
    if (!this.saveTimer) this.saveTimer = setInterval(() => this.autosave(), AUTOSAVE_MS);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frameRequest);
  }

  frame(dt) {
    const t0 = performance.now();
    this.input.blocked = this.overlays.open || !this.playing;
    this.input.apply(this.core);
    const n = this.core.frame(dt);
    const t1 = performance.now();
    this.flushEvents();
    this.updateNpcSpeech(t1);
    if (this.playing) {
      const h = this.core.header;
      const raining = h[12] === 1;
      this.soundscape.update(h[6], h[7], TILE, h[11], raining);
      this.updateRainSuggestion(raining, h[3]);
      this.animationAudio.update(this.core, this.renderer.scene, n);
    }
    this.renderer.draw(this.core, n, dt);
    if (this.hud) this.hud.update(this.core.header);
    const t2 = performance.now();
    this.trackPerf(dt, t1 - t0, t2 - t1, n);
  }

  updateRainSuggestion(raining, fading) {
    if (!raining) this.rainSuggested = false;
    if (!raining || this.scene !== 'town') {
      if (this.subtitleKey === 'weather.suggest') {
        clearTimeout(this.subtitleTimer);
        $('#subtitle').hidden = true;
        this.subtitleKey = null;
      }
      return;
    }
    if (this.rainSuggested || this.overlays.open || fading || !this.outfit || !$('#subtitle').hidden) return;
    this.rainSuggested = true;
    if (!['raincoat_coral', 'lemon_raincoat'].includes(this.outfit.top)
        && this.outfit.shoes !== 'rain_boots') {
      this.say(t('weather.suggest'), { key: 'weather.suggest' });
    }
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
        const sound = this.audioStats();
        $('#perf').textContent =
          `fps ${p.fps.toFixed(0)}  worst ${p.worst.toFixed(0)} ms\n` +
          `sim ${(p.sim / p.frames).toFixed(2)} ms  draw ${(p.draw / p.frames).toFixed(2)} ms\n` +
          `entries ${n}  quality ${this.renderer.quality}\n` +
          `wasm ${(this.core.memoryBytes() / 1048576).toFixed(1)} MB  js heap ${heap}\n` +
          `decoded art ${(r.decodedBytes / 1048576).toFixed(1)} MB · sprites ${r.sprites} (${(r.spriteBytes / 1048576).toFixed(1)} MB)  ground ${r.chunks} (${(r.groundBytes / 1048576).toFixed(1)} MB)\n` +
          `decoded audio ${(sound.decodedBytes / 1048576).toFixed(1)} MiB · ${sound.effects.length} effects · ${sound.music.length} music streams`;
      }
      this.perfSample = { fps: p.fps, worst: p.worst, sim: p.sim / p.frames, draw: p.draw / p.frames, entries: n };
      p.frames = 0; p.acc = 0; p.worst = 0; p.sim = 0; p.draw = 0;
    }
  }

  audioStats() {
    const { audio, soundscape, music } = this;
    const effects = Object.values(soundscape).filter((value) => value?.source?.buffer);
    const buffers = new Set([
      ...audio._clips.values(), ...soundscape.cache.values(),
      ...effects.map((track) => track.source.buffer),
      audio._noise, audio._clip?.source.buffer,
    ]);
    let decodedBytes = 0;
    for (const buffer of buffers) {
      if (buffer) decodedBytes += buffer.length * buffer.numberOfChannels * Float32Array.BYTES_PER_ELEMENT;
    }
    return {
      decodedBytes,
      speechCacheBytes: audio._clipBytes,
      effectsCacheBytes: soundscape.cacheBytes,
      speech: audio._clip?.url ?? (audio._utter ? 'device narration' : null),
      effects: [...new Set(effects)].map((track) => track.id),
      music: music.decks.filter((deck) => deck.track && !deck.media.paused).map((deck) => deck.track),
      levels: { ...audio._vol },
    };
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
      case 'foley': this.soundscape.foley(a); break;
      case 'footstep':
        if (!this.playing || this.overlays.open) break;
        if (a === 'player') {
          this.soundscape.footstep(c, b);
        } else {
          const h = this.core.header;
          const x = +d, y = +e[5];
          const view = this.renderer.viewWorld();
          if (x >= h[1] && x <= h[1] + view.w && y >= h[2] && y <= h[2] + view.h) {
            this.soundscape.footstep(c, b, { x, y }, { x: h[6], y: h[7] });
          }
        }
        break;
      case 'animal':
        this.soundscape.animal(a, {
          position: { x: +b, y: +c },
          listener: { x: this.core.header[6], y: this.core.header[7] },
        });
        break;
      case 'notice': this.audio.sfx('notice'); break;
      case 'farm': {
        if (a === 'changed') this.hud?.refreshFarm();
        else {
          const key = 'farm.' + a;
          this.say(t(key), { key, speaker: FARMER, picture: a === 'delivered' ? `npc.${FARMER}` : 'ingredient.carrot' });
        }
        break;
      }
      case 'pond':
        if (a === 'adventure') this.hud?.refreshPond();
        else this.pondView?.();
        break;
      case 'friends':
        if (a === 'changed') this.hud?.refreshFriends();
        if (a === 'turn') this.friendView?.();
        if (a === 'missed') this.say(t('friends.seek.missed'), { key: 'friends.seek.missed', picture: 'npc.noah' });
        if (a === 'found') this.say(t('friends.seek.found'), { key: 'friends.seek.found', speaker: 'noah', picture: 'npc.noah' });
        if (a === 'reunited') this.say(t('friends.reunited', [`npc.${b}`]), { picture: `npc.${b}` });
        break;
      case 'adventure':
        if (a === 'changed' || a === 'complete') this.hud?.refreshAdventure();
        else if (a === 'counted') this.say(t('adventure.counted', [d, e[5]]), { picture: `prop.${e[6]}` });
        else if (a === 'hint') {
          const key = d === 'market_morning' && ['invitation', 'complete'].includes(b)
            ? `adventure.${d}.${b}` : `adventure.hint.${b}`;
          this.say(t(key), { key, picture: `prop.${c}` });
        }
        break;
      case 'trail':
        if (a === 'leaf') this.reloadScene();
        break;
      case 'request':
        if (a === 'changed') this.hud?.refreshRequest();
        if (a === 'done') this.say(t('help.thanks', [`npc.${b}`]), { speaker: b, key: 'help.thanks', picture: `npc.${b}` });
        break;
      case 'dialogue': openDialogue(this, a, b, +c); break;
      case 'open':
        if (a === 'wardrobe') openWardrobe(this, { inWorld: true });
        else if (a === 'cook') openCooking(this);
        else if (a === 'farm') openFarmPlot(this);
        else if (a === 'farm_care') openFarmCare(this);
        else if (a === 'pond') openFishing(this);
        else if (a === 'adventure_share') openAdventureShare(this, b, +c);
        else if (a === 'adventure_sort') openAdventureSort(this, b, +c);
        else if (a === 'adventure_deliver') openAdventureDelivery(this, b, +c);
        else if (a === 'trail_match') openTrailMatch(this, b, +c, d);
        else if (a === 'trail_preview') openTrailPreview(this, b, c === '1');
        else if (a === 'trail') openTrailSpot(this, b, +c);
        else if (a === 'workshop') openWorkshop(this);
        else if (a === 'minigame') openMiniGame(this, b);
        else if (a === 'boat_launch') openBoatLaunch(this);
        else if (a === 'library') openLibrary(this);
        else if (a === 'library_shelf') openLibraryShelf(this);
        else if (a === 'book') openBook(this);
        else if (a === 'map') openMap(this);
        break;
      case 'activity': openPuzzle(this, a); break;
      case 'reward': this.rewards.add(a, b); if (a === 'recipe') this.refreshRecipes(); if (a === 'decoration') this.reloadScene(); break;
      case 'collect': this.say(t('collect.found', [`sticker.${a}`]), { picture: `sticker.${a}` }); break;
      case 'served': this.onServed(a, b, c, d); break;
      case 'surface': {
        const prop = this.renderer.scene?.props[+b];
        if (prop) {
          const dish = a === 'placed' ? e.slice(3).join(' ') : prop.dish;
          this.soundscape.foley(dish?.startsWith('produce ') ? 'produce' : 'plate');
          prop.dish = a === 'placed' ? dish : null;
        }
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
        if (a === 'stored' || a === 'complete') this.soundscape.foley('toybox');
        this.say(t('tidy.' + a, [b]), { picture: a === 'carry' ? 'prop.toybox' : 'obj.teddy' });
        break;
      case 'routine': this.onRoutine(a, b); break;
      case 'play':
        this.say(t(`play.${a}`));
        break;
      case 'outfit': this.refreshOutfit(); break;
    }
  }

  onScene(name) {
    this.audio.stopSpeech();
    this.animationAudio.reset();
    this.scene = name;
    this.reloadScene();
    if (this.playing) {
      this.music.play(MUSIC[name] || 'town');
    }
    if (this.hud) this.hud.setScene(name);
    this.canvas.setAttribute('aria-label', t(`place.${name}.desc`));
  }

  reloadScene() {
    this.renderer.setScene(this.core.cmdLines('scene info'));
    if (this.playing) this.soundscape.setScene(this.renderer.scene);
  }

  onServed(npcId, verdict, recipe, other) {
    this.renderer.setCarry(null);
    this.hud.setCarry(null);
    this.audio.sfx('cheer');
    this.soundscape.foley('plate');
    const params = [`npc.${npcId}`, `recipe.${recipe}`, other !== '-' ? `recipe.${other}` : ''];
    const dish = verdict === 'perfect' ? recipe : other;
    const key = `served.${verdict}`;
    const caption = dish === 'pancakes' ? `${key}.plural` : key;
    const clip = verdict === 'new' ? key : `${key}.${dish}`;
    this.say(t(caption, params), { speaker: npcId, key: clip, picture: `npc.${npcId}` });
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
  say(text, { picture, key, speaker, params, above = false } = {}) {
    this.subtitleKey = key;
    const box = $('#subtitle');
    box.classList.toggle('subtitle-above', above);
    box.querySelector('p').textContent = text;
    const c = box.querySelector('canvas');
    c.hidden = !picture;
    if (picture) repaint(c, 64, (ctx) => paintPicture(ctx, picture, 64, this.outfit));
    box.hidden = false;
    box.style.animation = 'none';
    void box.offsetWidth;
    box.style.animation = '';
    clearTimeout(this.subtitleTimer);
    this.subtitleTimer = setTimeout(() => { box.hidden = true; this.subtitleKey = null; }, 2200 + text.length * 60);
    if (speaker) this.narrateNpc(speaker, key);
    else this.narrate(text, key, undefined, params);
  }

  narrate(text, key, onEnd, params) {
    if (this.settings.narration !== '1') {
      onEnd?.();
      return;
    }
    let priority = SpeechPriority.normal;
    const feedback = /^(praise|tryagain)\./.test(key || '');
    if (key?.startsWith('puzzle.') || key === 'cook.order') priority = SpeechPriority.lesson;
    else if (feedback) priority = SpeechPriority.feedback;
    if (!this.audio.canSpeak(priority)) return;
    const clip = key && i18n.clip(key, params);
    const fallback = () => {
      // Voice-backed instructions retain their visible text if audio is unavailable.
      if (priority === SpeechPriority.lesson || feedback || key?.startsWith('cook.')
        || !this.audio.speak(text, i18n.meta.speech || i18n.lang, { onend: onEnd, priority })) onEnd?.();
    };
    if (clip) {
      this.audio.playClip(clip, { onEnd: (completed) => { if (completed) onEnd?.(); }, priority })
        .then((ok) => { if (!ok && this.audio.canSpeak(priority)) fallback(); });
    } else {
      fallback();
    }
  }

  narrateNpc(id, key, showMouth) {
    if (this.settings.narration !== '1') return;
    const clip = i18n.npcClip(id, key);
    if (!clip) return;
    const speech = { id, showMouth, open: false, updateAt: 0 };
    this.audio.playClip(clip, {
      channel: 'npc_voice',
      onStart: () => { this.npcSpeech = speech; },
      onEnd: () => {
        if (this.npcSpeech !== speech) return;
        this.npcSpeech = null;
        this.renderer.npcSpeech = null;
        showMouth?.(false);
      },
    });
  }

  updateNpcSpeech(now) {
    const speech = this.npcSpeech;
    if (!speech || now < speech.updateAt) return;
    speech.updateAt = now + 75;
    speech.open = !this.reduceMotion && this.audio.mouthOpen();
    this.renderer.npcSpeech = speech;
    speech.showMouth?.(speech.open);
  }

  // --- flow --------------------------------------------------------------------------------

  unlockAudio() {
    this.audio.unlock();
    this.music.unlock(true);
  }

  play() {
    this.unlockAudio();
    this.playing = true;
    this.overlays.closeAll();
    $('#hud').hidden = false;
    this.applySettings(false);
    this.music.play(MUSIC[this.scene] || 'home');
    this.soundscape.setScene(this.renderer.scene);
  }

  pauseToMenu() {
    this.playing = false;
    $('#hud').hidden = true;
    $('#joystick').hidden = true;
    this.music.play('menu');
    this.soundscape.setScene(null);
    this.animationAudio.reset();
    this.saveNow();
    openMainMenu(this);
  }

  onOverlayChange(open) {
    $('#hud').inert = open;
    this.input.blocked = open || !this.playing;
    if (!open) this.rewards.showNext();
  }

  // --- saving ------------------------------------------------------------------------------

  async autosave() {
    if (this.core && (this.core.dirty() || this.saveStatus === 'failed')) await this.saveNow();
  }

  async saveNow() {
    if (!this.core || this.saveStatus === 'unreadable' || this.resetting) return false;
    const ok = await storage.writeSave(this.core.exportSave());
    if (!ok) this.saveStatus = 'failed';
    else if (this.saveStatus === 'failed') this.saveStatus = 'ok';
    return ok;
  }

  async resetProgress() {
    this.resetting = true;
    if (await storage.clearSave()) location.reload();
    else {
      this.resetting = false;
      return false;
    }
    return true;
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
    if (!reg?.waiting || !(await this.saveNow())) return false;
    const worker = reg.waiting;
    if (!worker) return false;
    this.updating = true;
    worker.postMessage('skip-waiting');
    return true;
  }
}

const app = new App();
window.addEventListener('resize', () => app.renderer.resize());
document.addEventListener('visibilitychange', () => {
  if (!app.core) return;
  if (document.hidden) {
    app.overlays.pauseTop();
    app.stop();
    app.soundscape.suspend();
    app.animationAudio.reset();
    app.music.suspend();
    app.audio.suspend();
    app.saveNow();
  } else {
    app.audio.resume();
    app.music.resume();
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
