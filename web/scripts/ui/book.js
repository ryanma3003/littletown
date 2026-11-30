import { trackArt } from '../art/raster.js';
// Sticker & picture book: everything collected so far. Empty slots are friendly "?" spaces —
// a collection to look forward to, never a list of failures.

import { h, icon, iconButton, pic } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture, paintIllustration } from '../art/index.js';
import { STICKERS, ILLUSTRATIONS } from '../art/stickers.js';

export function openBook(app) {
  const owned = { sticker: new Set(), illustration: new Set() };
  for (const tk of app.core.cmdLines('progress')) {
    if (tk[0] === 'unlock' && owned[tk[1]]) owned[tk[1]].add(tk[2]);
  }
  let tab = 'stickers';
  const body = h('div', { style: 'min-height:0; overflow:auto' });
  const tabs = h('div', { class: 'row' });

  const renderTabs = () => tabs.replaceChildren(
    h('button', { class: 'pill' + (tab === 'stickers' ? ' on' : ''), onclick: () => { tab = 'stickers'; render(); app.soundscape.foley('page'); } }, icon('star'), ' ', t('book.stickers')),
    h('button', { class: 'pill' + (tab === 'pictures' ? ' on' : ''), onclick: () => { tab = 'pictures'; render(); app.soundscape.foley('page'); } }, icon('book'), ' ', t('book.pictures')),
  );

  const render = () => {
    renderTabs();
    if (tab === 'stickers') {
      body.replaceChildren(h('div', { class: 'grid' }, ...STICKERS.map((id) => {
        const has = owned.sticker.has(id);
        return h('button', {
          class: 'slot',
          'aria-label': has ? t(`sticker.${id}`) : t('book.empty'),
          onclick: () => app.say(has ? t(`sticker.${id}`) : t('book.empty'), has ? { picture: `sticker.${id}` } : {}),
        }, pic(104, (c) => paintPicture(c, has ? `sticker.${id}` : 'sticker-slot', 104)));
      })));
    } else {
      body.replaceChildren(h('div', { class: 'pics' }, ...ILLUSTRATIONS.map((id) => {
        const has = owned.illustration.has(id);
        const c = h('canvas', { width: 480, height: 360, role: 'img', 'aria-label': has ? t(`illus.${id}`) : t('book.empty') });
        const ctx = c.getContext('2d');
        if (has) trackArt(() => paintIllustration(ctx,id,480,360), () => paintIllustration(ctx,id,480,360));
        else {
          ctx.translate(180, 120);
          paintPicture(ctx, 'sticker-slot', 120);
        }
        return h('div', { onclick: () => app.say(has ? t(`illus.${id}`) : t('book.empty')) }, c);
      })));
    }
  };

  const panel = h('div', { class: 'panel book' }, tabs, body);
  let close;
  panel.prepend(iconButton('close', 'ui.close', () => close(), 'close-btn'));
  render();
  close = app.overlays.push(panel, { label: t('book.title') });
  app.soundscape.foley('page');
}
