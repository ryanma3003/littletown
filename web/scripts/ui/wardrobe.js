// Wardrobe: a big live preview of the child's character and picture-only choices per
// category. Every tap changes the outfit immediately (in the core, the preview and the world).
// Reward items not earned yet are shown greyed with a gift — a promise, never a paywall.
// The preview and the picker are shared with the first-run character creator (creator.js).

import { h, icon, iconButton, pic } from './dom.js';
import { t } from '../i18n.js';
import { trackArt } from '../art/raster.js';
import { paintPicture } from '../art/index.js';
import { paintPlayer, CHAR_BOUNDS, ANIMS } from '../art/characters.js';

const OPTIONAL = new Set(['dress', 'hat', 'glasses', 'backpack', 'accessory']);
// Turning order: front, right, back, left (painter dirs 0 front, 1 back, 2 right, 3 left).
const TURN = [0, 2, 1, 3];
const WALK = 1;
const HAPPY = 3;

const animFrame = (anim, time) => Math.floor((time / 1000) * ANIMS[anim].fps) % ANIMS[anim].frames;

/**
 * Big animated preview of the player with turn-left / walk / turn-right buttons.
 * `outfit()` returns the look to paint. With `autoTurn` it turns slowly once through all four
 * views, stopping as soon as the child takes over.
 */
export function characterPreview(app, { outfit = () => app.outfit, autoTurn = false } = {}) {
  const W = 240, H = 360;
  const canvas = pic(W, () => {}, '');
  canvas.height = Math.round(H * (canvas.width / W));
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', t('wardrobe.preview'));
  let turn = 0;
  let walking = false;
  let pose = { anim: 0, until: 0 };
  let auto = autoTurn ? { next: performance.now() + 1400, left: TURN.length } : null;

  const walkBtn = iconButton('play', 'wardrobe.walk', () => {
    walking = !walking;
    auto = null;
    app.audio.sfx('tap');
    syncWalk();
  }, 'walk-btn');
  const syncWalk = () => {
    walkBtn.classList.toggle('on', walking);
    walkBtn.setAttribute('aria-pressed', String(walking));
    walkBtn.querySelector('use').setAttribute('href', `assets/sprites/ui.svg#${walking ? 'pause' : 'play'}`);
  };
  syncWalk();
  const turnBy = (step) => {
    turn = (turn + step + TURN.length) % TURN.length;
    auto = null;
    app.audio.sfx('tap');
  };
  const controls = h('div', { class: 'turn-controls' },
    iconButton('arrow-left', 'wardrobe.turnLeft', () => turnBy(-1)),
    walkBtn,
    iconButton('arrow-right', 'wardrobe.turnRight', () => turnBy(1)),
  );

  let lastLook, lastPose;
  const draw = (time) => {
    if (auto && time >= auto.next) {
      turn = (turn + 1) % TURN.length;
      auto.left -= 1;
      auto.next = time + 1300;
      if (auto.left <= 0) auto = null;
    }
    const look = outfit();
    const anim = time < pose.until ? pose.anim : walking ? WALK : 0;
    const frame = animFrame(anim, time);
    const poseKey = [turn, anim, frame].join('/');
    if (lastLook === look && lastPose === poseKey) return;
    lastLook = look;
    lastPose = poseKey;
    const ctx = canvas.getContext('2d');
    const k = canvas.width / W;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const scale = (H * 0.92) / CHAR_BOUNDS.h;
    ctx.setTransform(k * scale, 0, 0, k * scale, (k * W) / 2, k * H * 0.97);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    trackArt(() => paintPlayer(ctx, look, TURN[turn], anim, frame), () => { lastPose = null; });
  };
  let raf = 0;
  const loop = (time) => {
    draw(time);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    el: h('div', { class: 'preview' }, canvas, controls),
    /** A little happy hop after a change. */
    cheer() { pose = { anim: HAPPY, until: performance.now() + 900 }; },
    stop() { cancelAnimationFrame(raf); },
  };
}

/**
 * Category tabs + item grid. `groups` is a list of `{ id, slots }`: each tab shows the items of
 * its slots (one section per slot). Tapping an item wears it at once; `onChange` runs after.
 */
export function outfitPicker(app, { groups, onChange }) {
  const items = app.core.cmdLines('wardrobe list').map(([slot, id, unlocked]) => ({ slot, id, unlocked: unlocked === '1' }));
  const goals = new Map(app.core.cmdLines('wardrobe goals').map(([id, counter, count, need, earned, quest]) => {
    const named = quest !== '-';
    const title = named ? t('wardrobe.quest.' + quest) : t('item.' + id);
    const instruction = t('wardrobe.goal.' + (named ? quest : counter), [need]);
    return [id, { named, title, instruction, count, need, earned: earned === '1' }];
  }));
  const adventures = { id: 'quests' };
  let group = groups[0];
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const grid = h('div', { class: 'grid' });
  const hint = h('p', { class: 'wardrobe-goal-hint', role: 'status', hidden: true });
  const firstOf = (s) => (items.find((i) => i.slot === s) || {}).id;
  // The tab picture is what is worn in the group now (or its first item when nothing is).
  const tabPicture = (g) => {
    const s = g.slots.find((x) => app.outfit[x] && app.outfit[x] !== 'none') || g.slots[0];
    const id = app.outfit[s] && app.outfit[s] !== 'none' ? app.outfit[s] : firstOf(s);
    return `outfit.${s}.${id}`;
  };

  const renderTabs = () => {
    tabs.replaceChildren(...[adventures, ...groups].map((g) => h('button', {
      class: g === group ? 'on' : '',
      role: 'tab',
      'aria-selected': String(g === group),
      'aria-label': g === adventures ? t('wardrobe.quests') : t(`slot.${g.id}`),
      onclick: () => { group = g; app.audio.sfx('tap'); render(); grid.scrollTop = 0; },
    }, g === adventures ? icon('gift') : pic(76, (c) => paintPicture(c, tabPicture(g), 76)))));
  };

  const itemButton = (it) => {
    const on = app.outfit[it.slot] === it.id;
    const name = t(it.id === 'none' ? 'wardrobe.none' : 'item.' + it.id);
    const goal = goals.get(it.id);
    const description = goal && !it.unlocked ? [name, goal.named && goal.title, goal.instruction].filter(Boolean).join('. ') : name;
    return h('button', {
      class: (on ? 'on' : '') + (it.unlocked ? '' : ' locked'),
      'aria-pressed': String(on),
      'aria-label': description,
      onclick: () => choose(it),
    }, pic(100, (c) => paintPicture(c, `outfit.${it.slot}.${it.id}`, 100)), it.unlocked ? null : h('span', { class: 'lock' }, icon('gift')));
  };

  const renderGrid = () => {
    if (group === adventures) {
      grid.replaceChildren(...items.filter(it => goals.get(it.id)?.named).map(it => {
        const goal = goals.get(it.id);
        const name = t('item.' + it.id);
        const status = goal.earned ? t('wardrobe.earned') : goal.need > 1
          ? t('wardrobe.count', [goal.count, goal.need]) : '';
        return h('button', { type: 'button', class: 'clothing-goal',
          onclick: () => app.narrate([goal.title, goal.instruction, name, status].filter(Boolean).join('. ')) },
          pic(76, c => paintPicture(c, `outfit.${it.slot}.${it.id}`, 76)),
          h('span', {}, h('strong', {}, goal.title), h('span', {}, goal.instruction),
            h('small', {}, [name, status].filter(Boolean).join(' · '))));
      }));
      return;
    }
    const multi = group.slots.length > 1;
    grid.replaceChildren(...group.slots.flatMap((slot) => {
      const list = items.filter((i) => i.slot === slot);
      if (OPTIONAL.has(slot)) list.unshift({ slot, id: 'none', unlocked: true });
      const buttons = list.map(itemButton);
      return multi ? [h('h3', { class: 'grid-head' }, t(`slot.${slot}`)), ...buttons] : buttons;
    }));
  };

  const render = () => { hint.hidden = true; renderTabs(); renderGrid(); };

  const choose = (it) => {
    if (!it.unlocked) {
      app.audio.sfx('tryagain');
      const goal = goals.get(it.id);
      const message = goal ? [goal.title, goal.instruction].join('. ') : t('wardrobe.locked');
      hint.textContent = message;
      hint.hidden = false;
      app.narrate(message);
      return;
    }
    const r = app.cmd(`wardrobe set ${it.slot} ${it.id}`);
    if (!r.startsWith('ok')) return;
    render();
    app.soundscape.foley('cloth');
    if (onChange) onChange(it);
  };

  render();
  return { el: h('div', { class: 'side' }, tabs, grid, hint), render };
}

const WARDROBE_GROUPS = ['top', 'bottom', 'dress', 'shoes', 'hat', 'glasses', 'backpack', 'accessory', 'hairstyle', 'haircolor', 'body', 'skin', 'eyes', 'expression']
  .map((s) => ({ id: s, slots: [s] }));

export function openWardrobe(app, { inWorld }) {
  const preview = characterPreview(app);
  const picker = outfitPicker(app, { groups: WARDROBE_GROUPS, onChange: () => preview.cheer() });
  const panel = h('div', { class: 'panel wardrobe' }, preview.el, picker.el);
  let close;
  panel.prepend(iconButton('check', 'ui.done', () => close(), 'close-btn'));
  close = app.overlays.push(panel, {
    label: t('menu.character'),
    onClose: () => {
      preview.stop();
      if (inWorld) app.cmd('wardrobe close');
      app.saveNow();
    },
  });
  app.say(t('wardrobe.hello'), { key: 'wardrobe.hello' });
}
