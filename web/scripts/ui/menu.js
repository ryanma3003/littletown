// Main menu: Play, Character, Settings, Language, plus a small parents' corner button.
import { h, icon } from './dom.js';
import { t, i18n } from '../i18n.js';
import { openWardrobe } from './wardrobe.js';
import { openCreator, characterCreated } from './creator.js';
import { openSettings, openLanguage, openParentGate } from './settings.js';

export function openMainMenu(app) {
  app.overlays.closeAll();
  const btn = (ico, key, onclick) => h('button', { 'data-i18n-aria': key, onclick }, icon(ico), h('span', { 'data-i18n': key }));
  const panel = h('div', { class: 'panel menu-panel' },
    h('h1', { class: 'menu-title' }, h('span', { 'data-i18n': 'game.title' }), h('small', { 'data-i18n': 'game.subtitle' })),
    h('button', { class: 'menu-play big-btn', 'data-i18n-aria': 'menu.play', onclick: () => play(app) }, icon('play'), h('span', { 'data-i18n': 'menu.play' })),
    h('div', { class: 'menu-grid' },
      btn('person', 'menu.character', () => { app.unlockAudio(); openWardrobe(app, { inWorld: false }); }),
      btn('settings', 'menu.settings', () => { app.unlockAudio(); openSettings(app); }),
      btn('globe', 'menu.language', () => { app.unlockAudio(); openLanguage(app); }),
    ),
  );
  app.audio.playMusic('menu');
  app.overlays.push(panel, { label: t('game.title') });
  // Small and out of the way: grown-ups only (behind a gate).
  const parent = h('button', { class: 'parent-corner', 'data-i18n-aria': 'menu.parents', onclick: () => openParentGate(app) }, icon('parent'));
  panel.parentElement.append(parent);
  i18n.apply(parent);
}

// The very first Play goes through the character creator; after that, straight into the world.
function play(app) {
  app.unlockAudio();
  if (characterCreated(app)) app.play();
  else openCreator(app, { onDone: () => app.play() });
}
