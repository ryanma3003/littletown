// First-run character creator: shown once, before the child first enters the world.
// Step 1: two big picture cards (boy / girl), each showing that body's starting look.
// Step 2: dress up with a live preview that turns through all four views and can walk.
// Every clothing, hair and accessory item is open to both bodies; the body only sets the
// starting look. Confirming marks creation done in the core and saves.

import { h, iconButton, pic } from './dom.js';
import { t } from '../i18n.js';
import { paintPlayer, CHAR_BOUNDS, ANIMS } from '../art/characters.js';
import { characterPreview, outfitPicker } from './wardrobe.js';

const BODIES = ['boy', 'girl'];
const GROUPS = [
  { id: 'skin', slots: ['skin'] },
  { id: 'hairstyle', slots: ['hairstyle'] },
  { id: 'haircolor', slots: ['haircolor'] },
  { id: 'eyes', slots: ['eyes'] },
  { id: 'clothes', slots: ['top', 'bottom', 'dress'] },
  { id: 'shoes', slots: ['shoes'] },
  { id: 'extras', slots: ['hat', 'glasses', 'backpack', 'accessory'] },
];
const CARD_W = 200, CARD_H = 300;

export function characterCreated(app) {
  const line = app.core.cmdLines('character state').find((l) => l[0] === 'created');
  return !!line && line[1] === '1';
}

export function openCreator(app, { onDone }) {
  const panel = h('div', { class: 'panel creator' });
  let stopStep = () => {};
  let close;

  const lookOf = (body) => {
    const o = {};
    for (const [slot, id] of app.core.cmdLines(`wardrobe preview ${body}`)) o[slot] = id;
    return o;
  };

  // ---- step 1: boy or girl
  const pickBody = () => {
    stopStep();
    const looks = Object.fromEntries(BODIES.map((b) => [b, lookOf(b)]));
    const canvases = {};
    const cards = BODIES.map((body) => {
      const c = pic(CARD_W, () => {}, '');
      c.height = Math.round(CARD_H * (c.width / CARD_W));
      canvases[body] = c;
      return h('button', {
        class: `body-card ${body}`,
        'aria-label': t(`item.${body}`),
        onclick: () => {
          if (!app.cmd(`wardrobe preset ${body}`).startsWith('ok')) return;
          app.refreshOutfit();
          app.soundscape.foley('cloth');
          dressUp();
        },
      }, c, h('span', { 'aria-hidden': 'true' }, t(`item.${body}`)));
    });
    let raf = 0;
    const loop = (time) => {
      const frame = Math.floor((time / 1000) * ANIMS[0].fps) % ANIMS[0].frames;
      for (const body of BODIES) {
        const c = canvases[body];
        const ctx = c.getContext('2d');
        const k = c.width / CARD_W;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, c.width, c.height);
        const scale = (CARD_H * 0.92) / CHAR_BOUNDS.h;
        ctx.setTransform(k * scale, 0, 0, k * scale, (k * CARD_W) / 2, k * CARD_H * 0.97);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        paintPlayer(ctx, looks[body], 0, 0, frame);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    stopStep = () => cancelAnimationFrame(raf);
    panel.className = 'panel creator pick';
    panel.replaceChildren(
      h('h2', {}, t('creator.who')),
      h('div', { class: 'body-cards' }, cards),
    );
    cards[0].focus({ preventScroll: true });
    app.say(t('creator.who'), { key: 'creator.who' });
  };

  // ---- step 2: dress up
  const dressUp = () => {
    stopStep();
    const preview = characterPreview(app, { autoTurn: true });
    const picker = outfitPicker(app, { groups: GROUPS, onChange: () => preview.cheer() });
    stopStep = () => preview.stop();
    panel.className = 'panel creator wardrobe';
    panel.replaceChildren(
      iconButton('back', 'creator.back', () => { app.audio.sfx('tap'); pickBody(); }, 'back-btn'),
      iconButton('check', 'creator.done', confirm, 'close-btn confirm-btn'),
      preview.el,
      picker.el,
    );
    app.say(t('creator.dress'), { key: 'creator.dress' });
  };

  const confirm = () => {
    app.cmd('character create');
    app.audio.sfx('cheer');
    app.saveNow();
    close();
    onDone();
  };

  close = app.overlays.push(panel, {
    label: t('creator.title'),
    onClose: () => stopStep(),
  });
  pickBody();
}
