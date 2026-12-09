import { timeOfDay } from '../engine/daylight.js';
// In-game HUD: menu (top-left), place name, map + sticker book (top-right), the big
// "hand" button (bottom-right) that glows when something can be used, and the dish being carried.

import { t } from '../i18n.js';
import { h, pic, repaint } from './dom.js';
import { paintPicture, dishId } from '../art/index.js';
import { openMap } from './map.js';
import { openBook } from './book.js';
import { openHarvestGuide } from './farming.js';
import { openPondGuide } from './pond.js';
import { friendStatus, openFriendsGuide } from './friends.js';
import { adventureState, openAdventureGuide } from './adventures.js';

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
    this.request = document.querySelector('#request-reminder');
    this.request.onclick = () => this.showRequest();
    this.farm = document.querySelector('#farm-reminder');
    this.farm.onclick = () => openHarvestGuide(app);
    this.pond = document.querySelector('#pond-reminder');
    this.pond.onclick = () => openPondGuide(app);
    this.friends = document.querySelector('#friends-reminder');
    this.friends.onclick = () => openFriendsGuide(app);
    this.adventure = document.querySelector('#adventure-reminder');
    this.adventure.onclick = () => openAdventureGuide(app);
    this.refreshFarm();
    this.refreshPond();
    this.refreshRequest();
    this.refreshFriends();
    this.refreshAdventure();
    this.hint = -1;
    document.querySelector('#btn-menu').onclick = () => app.pauseToMenu();
    document.querySelector('#btn-map').onclick = () => openMap(app);
    document.querySelector('#btn-book').onclick = () => openBook(app);
    this.act.addEventListener('click', () => app.input.pressInteract());
  }

  refreshFarm() {
    const status = this.app.core.cmdLines('farm adventure status')[0]?.[1];
    this.farm.hidden = status !== 'active';
    this.farm.textContent = '🥕';
    this.farm.setAttribute('aria-label', t('farm.adventure'));
  }

  refreshPond() {
    const row = this.app.core.cmdLines('pond album').find((line) => line[0] === 'adventure');
    this.pond.hidden = row?.[1] !== 'active';
    this.pond.textContent = '🐟';
    this.pond.setAttribute('aria-label', t('pond.adventure'));
  }

  refreshRequest() {
    const id = this.app.core.cmdLines('request state')[0]?.[1];
    this.owner = this.app.npcByName(id);
    this.request.hidden = !this.owner;
    if (this.owner) {
      this.request.textContent = this.owner.requestIcon;
      this.request.setAttribute('aria-label', t(`help.${id}`));
    }
  }

  refreshFriends() {
    const [friend, clue] = friendStatus(this.app);
    this.friends.hidden = friend === '-' && clue === '-';
    this.friends.textContent = clue === '-' ? '♥' : '🔎';
    this.friends.setAttribute('aria-label', t(clue === '-' ? 'friends.guide' : 'friends.seek.title'));
  }

  refreshAdventure() {
    const state = adventureState(this.app);
    this.adventure.hidden = !state;
    if (state) this.adventure.setAttribute('aria-label', t(`adventure.${state.id}.title`));
  }

  showRequest() {
    if (!this.owner) return;
    const id = this.owner.id;
    const prompt = t(`help.${id}`);
    const speaker = () => this.app.narrateNpc(id, `help.${id}`);
    let close;
    const panel = h('div', { class: 'panel help-card' },
      pic(88, (c) => paintPicture(c, `npc.${id}`, 88)),
      h('p', {}, this.owner.requestIcon, ' ', prompt),
      h('small', { class: 'voice-credit', 'data-i18n': 'npc.voice_credit' }),
      h('button', { onclick: speaker }, t('puzzle.replay')),
      h('button', { onclick: () => { this.app.cmd('request pause'); close(); } }, t('help.pause')),
      h('button', { onclick: () => close() }, t('ui.close')));
    close = this.app.overlays.push(panel, { label: prompt, onClose: () => this.app.audio.stopSpeech() });
    speaker();
  }

  setScene(name) {
    this.place = name;
    this.phase = null;
    this.updateLocation(this.app.core.header[11]);
  }

  updateLocation(value) {
    const phase = timeOfDay(value);
    if (!this.place || phase === this.phase) return;
    this.phase = phase;
    this.loc.textContent = t(`place.${this.place}`) + ' · ' + t(`day.${phase}`);
  }

  setCarry(desc) {
    this.carry.hidden = !desc;
    if (desc) repaint(this.carry.querySelector('canvas'), 96, (c) => paintPicture(c, dishId(desc), 96));
    this.carry.setAttribute('aria-label', desc ? t('hud.carrying') : '');
  }

  /** Called every frame with the render header; touches the DOM only when the hint changes. */
  update(header) {
    this.updateLocation(header[11]);
    const hint = header[5] | 0;
    if (hint === this.hint) return;
    this.hint = hint;
    this.act.className = hint ? 'ready ' + HINT_CLASS[hint] : '';
    this.useEl.setAttribute('href', `assets/sprites/ui.svg#${HINT_ICON[hint]}`);
    this.act.setAttribute('aria-label', t(HINT_LABEL[hint]));
  }
}
