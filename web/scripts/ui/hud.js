// In-game HUD: menu (top-left), place name, map + sticker book (top-right), the big
// "hand" button (bottom-right) that glows when something can be used, and the dish being carried.

import { t } from '../i18n.js';
import { repaint } from './dom.js';
import { paintPicture, dishId } from '../art/index.js';
import { openMap } from './map.js';
import { openBook } from './book.js';

const HINT_CLASS = ['', 'talk', 'use', 'door', 'use', 'serve'];
const HINT_ICON = ['hand', 'voice', 'hand', 'door', 'sparkle', 'plate'];
const HINT_LABEL = ['hud.interact', 'hud.talk', 'hud.use', 'hud.door', 'hud.collect', 'hud.serve'];

export class Hud {
  constructor(app) {
    this.app = app;
    this.act = document.querySelector('#btn-act');
    this.useEl = this.act.querySelector('use');
    this.loc = document.querySelector('#location span');
    this.carry = document.querySelector('#carry');
    this.hint = -1;
    document.querySelector('#btn-menu').onclick = () => app.pauseToMenu();
    document.querySelector('#btn-map').onclick = () => openMap(app);
    document.querySelector('#btn-book').onclick = () => openBook(app);
    this.act.addEventListener('click', () => app.input.pressInteract());
  }

  setScene(name) {
    this.loc.textContent = t(`place.${name}`);
  }

  setCarry(desc) {
    this.carry.hidden = !desc;
    if (desc) repaint(this.carry.querySelector('canvas'), 96, (c) => paintPicture(c, dishId(desc), 96));
    this.carry.setAttribute('aria-label', desc ? t('hud.carrying') : '');
  }

  /** Called every frame with the render header; touches the DOM only when the hint changes. */
  update(header) {
    const hint = header[5] | 0;
    if (hint === this.hint) return;
    this.hint = hint;
    this.act.className = hint ? 'ready ' + HINT_CLASS[hint] : '';
    this.useEl.setAttribute('href', `assets/sprites/ui.svg#${HINT_ICON[hint]}`);
    this.act.setAttribute('aria-label', t(HINT_LABEL[hint]));
  }
}
