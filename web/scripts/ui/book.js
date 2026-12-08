import { trackArt } from '../art/raster.js';
// Sticker & picture book: everything collected so far. Empty slots are friendly "?" spaces —
// a collection to look forward to, never a list of failures.

import { h, icon, iconButton, pic } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture, paintIllustration } from '../art/index.js';
import { STICKERS, ILLUSTRATIONS } from '../art/stickers.js';
import { craftAlbum } from './workshop.js';
import { trailAlbum } from './discovery.js';
import { paintPondFish } from '../art/pond.js';

export function openBook(app, initialTab = 'stickers') {
  const owned = { sticker: new Set(), illustration: new Set() };
  for (const tk of app.core.cmdLines('progress')) {
    if (tk[0] === 'unlock' && owned[tk[1]]) owned[tk[1]].add(tk[2]);
  }
  let tab = initialTab;
  const body = h('div', { style: 'min-height:0; overflow:auto' });
  const tabOptions = [
    ['stickers', 'star', 'book.stickers'], ['pictures', 'book', 'book.pictures'],
    ['fish', 'book', 'pond.album'], ['trail', 'book', 'trail.album'], ['memories', 'heart', 'friends.memories'], ['crafts', 'star', 'workshop.album'],
  ];
  const tabs = h('div', { class: 'book-tabs' }, ...tabOptions.map(([id, symbol, label]) =>
    h('button', { class: 'pill', 'data-page': id, onclick: () => {
      tab = id;
      render();
      app.soundscape.foley('page');
    } }, icon(symbol), t(label))));

  const render = () => {
    for (const button of tabs.children) {
      const active = button.dataset.page === tab;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
    }
    if (tab === 'stickers') {
      body.replaceChildren(h('div', { class: 'grid' }, ...STICKERS.map((id) => {
        const has = owned.sticker.has(id);
        return h('button', {
          class: 'slot',
          'aria-label': has ? t(`sticker.${id}`) : t('book.empty'),
          onclick: () => app.say(has ? t(`sticker.${id}`) : t('book.empty'), has ? { picture: `sticker.${id}` } : {}),
        }, pic(104, (c) => paintPicture(c, has ? `sticker.${id}` : 'sticker-slot', 104)));
      })));
    } else if (tab === 'crafts') {
      body.replaceChildren(craftAlbum(app));
    } else if (tab === 'trail') {
      body.replaceChildren(trailAlbum(app));
    } else if (tab === 'fish') {
      const fish = app.core.cmdLines('pond album').filter(row => row[0] === 'fish');
      const total = fish.filter(([, , known]) => known === '1').length;
      body.replaceChildren(h('section', { class: 'fish-album', 'aria-label': t('pond.album') },
        h('p', {}, t('pond.count', [`num.${total}`])),
        h('div', { class: 'fish-album-grid' }, ...fish.map(([, id, known]) => {
          if (known !== '1') return h('article', { class: 'fish-page' },
            pic(100, (ctx, size) => paintPicture(ctx, 'sticker-slot', size)), h('p', {}, t('pond.undiscovered')));
          const name = t(`fish.${id}.name`);
          return h('article', { class: 'fish-page' },
            pic(120, (ctx, size) => {
              const scale = id === 'goldfish' ? .75 : 1;
              ctx.translate(size * (1 - scale) / 2, size * (1 - scale) / 2);
              paintPondFish(ctx, id, size * scale);
            }), h('h3', {}, name),
            h('p', {}, t(`fish.${id}.colour`)), h('p', {}, t(`fish.${id}.size`)),
            h('p', {}, t(`fish.${id}.fact`)));
        }))));
    } else if (tab === 'memories') {
      const memories = app.core.cmdLines('friends memories');
      body.replaceChildren(h('section', { class: 'friend-memories', 'aria-label': t('friends.memories') },
        ...(memories.length ? memories.map(([, id, activity]) => h('article', { class: 'friend-memory' },
          pic(64, (ctx, size) => paintPicture(ctx, `npc.${id}`, size)),
          h('div', {}, h('h3', {}, t(`npc.${id}`)), h('p', {}, t(`friends.${activity}`)))))
          : [h('p', {}, t('friends.memories.empty'))])));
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
