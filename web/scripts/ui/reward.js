// Reward celebration cards. Rewards are queued and shown one at a time whenever no other
// screen is open, so they never interrupt an activity or a conversation.

import { h, icon, pic, confetti } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture, paintIllustration } from '../art/index.js';

export class RewardQueue {
  constructor(app) {
    this.app = app;
    this.queue = [];
  }

  add(kind, id) {
    this.queue.push({ kind, id });
    if (!this.app.overlays.open) this.showNext();
  }

  picture(kind, id) {
    switch (kind) {
      case 'sticker': return `sticker.${id}`;
      case 'clothing': {
        const row = this.app.core.cmdLines('wardrobe list').find((r) => r[1] === id);
        return `outfit.${row ? row[0] : 'top'}.${id}`;
      }
      case 'decoration': return `prop.${id}`;
      case 'recipe': {
        const r = this.app.recipes.find((x) => x.id === id);
        return r ? `dish.${r.container}.${r.ingredients.join('+')}.${r.steps.join('+') || '-'}` : 'sticker.chef_hat';
      }
      default: return null;
    }
  }

  showNext() {
    const app = this.app;
    if (!app.playing || app.overlays.open || !this.queue.length) return;
    const { kind, id } = this.queue.shift();
    const name = { sticker: 'sticker', clothing: 'item', decoration: 'deco', recipe: 'recipe', illustration: 'illus' }[kind];
    const art = kind === 'illustration'
      ? (() => { const c = h('canvas', { width: 400, height: 300 }); paintIllustration(c.getContext('2d'), id, 400, 300); return c; })()
      : pic(240, (c) => paintPicture(c, this.picture(kind, id), 240));
    const title = t(`reward.${kind}`);
    const what = t(`${name}.${id}`);
    let close;
    const panel = h('div', { class: 'panel reward' },
      h('p', { class: 'ribbon' }, title),
      art,
      h('p', {}, what),
      h('button', { class: 'big-btn', onclick: () => close() }, icon('check'), t('ui.yay')),
    );
    confetti(panel);
    close = app.overlays.push(panel, { label: title });
    app.audio.sfx('reward');
    app.narrate(`${title} ${what}`);
  }
}
