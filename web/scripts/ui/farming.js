import { h, icon, iconButton, pic, repaint } from './dom.js';
import { paintPicture } from '../art/index.js';
import { paintFarmTool, paintProp } from '../art/environment.js';
import { t } from '../i18n.js';

export const FARMER = 'grandpa_henry';
const PLOT = {
  soil: ['prepare', 'hand'],
  prepared: ['carrot', 'sparkle'],
  seed: ['water', 'hand'],
  sprout: ['tend', 'hand'],
  growing: ['check', 'sparkle'],
  ripe: ['harvest', 'hand'],
};
const DRAW = Object.keys(PLOT);
const GUIDES = {
  grow: 'prop.farm_plot',
  basket: 'prop.harvest_basket',
  take: 'prop.harvest_basket',
  deliver: 'npc.grandpa_henry',
};

export function openFarmPlot(app) {
  let stage = app.core.cmdLines('farm plot state')[0]?.[1];
  if (!PLOT[stage]) return;
  const preview = pic(136, () => {}, 'farm-preview');
  const label = h('p', { role: 'status' });
  const action = h('button', { class: 'farm-action' });
  const tool = iconButton('voice', 'puzzle.replay', speak, 'farm-replay');
  let voiceKey;
  const close = app.overlays.push(h('div', { class: 'panel farm-panel' },
    iconButton('close', 'ui.close', () => close(), 'close-btn'),
    h('h2', {}, t('farm.plot')),
    preview, label, action, tool,
  ), {
    label: t('farm.plot'),
    onClose: () => { app.audio.stopSpeech(); app.cmd('farm plot close'); },
  });

  function speak() { app.narrateNpc(FARMER, voiceKey); }
  function render() {
    const [key, symbol] = PLOT[stage];
    voiceKey = 'farm.plot.' + stage;
    label.textContent = t(voiceKey);
    repaint(preview, 136, (c) => {
      c.translate(68, 101);
      c.scale(2.7, 2.7);
      paintProp(c, 'farm_plot', '', DRAW.indexOf(stage), 0);
    });
    const illustration = ['prepare', 'carrot', 'water', 'tend'].includes(key)
      ? pic(46, (c, size) => paintFarmTool(c, key, size))
      : stage === 'ripe'
      ? pic(46, (c, size) => paintPicture(c, 'ingredient.carrot', size))
      : icon(symbol);
    action.replaceChildren(illustration, t('farm.action.' + key));
    speak();
  }
  action.onclick = () => {
    const [op] = PLOT[stage];
    const response = app.cmd('farm plot ' + op).trim().split(' ');
    if (response[0] === 'err') {
      voiceKey = 'farm.hands_full';
      label.textContent = t(voiceKey);
      speak();
      return;
    }
    stage = response[1];
    if (op === 'harvest') {
      close();
      app.say(t('farm.picked'), { key: 'farm.picked', speaker: FARMER, picture: 'ingredient.carrot' });
      return;
    }
    render();
  };
  render();
}

export function openHarvestGuide(app) {
  const [, status, next] = app.core.cmdLines('farm adventure status')[0] || [];
  if (status !== 'active') return;
  const key = 'farm.guide.' + next;
  const voice = () => app.narrateNpc(FARMER, key);
  const close = app.overlays.push(h('div', { class: 'panel help-card' },
    h('h2', {}, t('farm.adventure')),
    pic(88, (c, size) => paintPicture(c, GUIDES[next], size)),
    h('p', {}, t(key)),
    h('button', { onclick: voice }, t('puzzle.replay')),
    h('button', { onclick: () => { app.cmd('farm adventure pause'); close(); } }, t('help.pause')),
    h('button', { onclick: () => close() }, t('ui.close')),
  ), { label: t('farm.adventure'), onClose: () => app.audio.stopSpeech() });
  voice();
}
