import { h, icon, iconButton, pic } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture } from '../art/index.js';
import { POND_FRAME, paintFishingScene, paintPondFish, paintRodCard } from '../art/pond.js';
import { trackArt } from '../art/raster.js';
import { openBook } from './book.js';

export const POND_MENTOR = 'oscar';
const SPOKEN = {
  choose: 'pond.prompt.choose', ready: 'pond.prompt.ready', waiting: 'pond.prompt.waiting',
  bite: 'pond.prompt.bite', observe: 'pond.prompt.observe', identified: 'pond.prompt.identified', done: 'pond.prompt.done',
};
const FISH = ['goldfish', 'bluegill'];
const FOLEY_SCOPE = 'toolFoley';

function read(app) {
  const [kind, stage, fish, duration, adventure] = app.core.cmdLines('pond state')[0] || [];
  return kind === 'pond' ? { stage, fish: fish === '-' ? null : fish, duration: +duration, adventure } : null;
}

export function openFishing(app) {
  let state = read(app);
  if (!state) return;
  let phaseStart = performance.now();
  let animationFrame;
  const preview = h('canvas', { class: 'pond-view', width: POND_FRAME.width * 2, height: POND_FRAME.height * 2, 'aria-hidden': 'true' });
  const ctx = preview.getContext('2d');
  const status = h('p', { class: 'pond-status', role: 'status', tabindex: '-1' });
  const actions = h('div', { class: 'pond-actions' });
  const replay = iconButton('voice', 'puzzle.replay', () => speak(), 'pond-replay');
  const panel = h('div', { class: 'panel pond-panel' },
    iconButton('close', 'ui.close', () => close(), 'close-btn'),
    h('h2', {}, t('place.pond')), preview, h('div', { class: 'pond-instruction' }, status, replay), actions);
  const close = app.overlays.push(panel, {
    label: t('place.pond'),
    onClose: () => {
      cancelAnimationFrame(animationFrame);
      app.pondView = null;
      app.audio.stopSpeech();
      app.soundscape.stopFoley(FOLEY_SCOPE);
      app.core.cmd('pond close');
    },
  });

  function speak() {
    const key = state.stage === 'done' && state.adventure === 'complete' ? 'pond.complete' : SPOKEN[state.stage];
    if (key) app.narrateNpc(POND_MENTOR, key);
  }

  function paint(progress, clock, still) {
    ctx.save(); ctx.scale(2, 2);
    paintFishingScene(ctx, app.renderer.outfit, state.stage, state.fish, progress, clock, still);
    ctx.restore();
  }

  function draw(now) {
    animationFrame = null;
    if (app.reduceMotion) {
      const restFrame = () => paint(1, 0, true);
      trackArt(restFrame, () => { if (preview.isConnected) restFrame(); });
      return;
    }
    const progress = state.duration ? Math.max(0, Math.min(1, (now - phaseStart) / 1000 / state.duration)) : 0;
    paint(progress, now / 1000, false);
    animationFrame = requestAnimationFrame(draw);
  }

  function apply(command) {
    const response = app.cmd(`pond ${command}`);
    if (response.startsWith('err fish')) {
      status.textContent = t('pond.try_again');
      app.audio.sfx('tryagain');
    }
  }

  function action(label, handler, art = null) {
    return h('button', { class: 'pond-action', type: 'button', onclick: handler }, art, label);
  }

  function render() {
    const {stage, fish, adventure} = state;
    status.textContent = t(stage === 'done' && adventure === 'complete' ? 'pond.complete' : `pond.prompt.${stage}`);
    replay.hidden = !SPOKEN[stage];
    actions.replaceChildren();
    if (stage === 'choose') actions.append(action(t('pond.rod'), () => apply('rod'), pic(48, paintRodCard)));
    else if (stage === 'ready') actions.append(action(t('pond.cast'), () => apply('cast'), icon('hand')));
    else if (stage === 'bite') actions.append(action(t('pond.reel'), () => apply('reel'), icon('hand')));
    else if (stage === 'observe') {
      for (const fishId of FISH) actions.append(action(t(`fish.${fishId}.name`), () => apply('identify ' + fishId),
        pic(54, (c, size) => paintPondFish(c, fishId, size))));
    } else if (stage === 'identified') {
      actions.append(h('p', { class: 'pond-fact' }, t(`fish.${fish}.fact`)), action(t('pond.release'), () => apply('release'), icon('hand')));
    } else if (stage === 'done') {
      actions.append(action(t('pond.again'), () => apply('again')),
        action(t('pond.album'), () => { close(); openBook(app, 'fish'); }, icon('book')));
    }
    (actions.querySelector('button') ?? status).focus({ preventScroll: true });
  }

  app.pondView = () => {
    const next = read(app);
    if (!next || next.stage === state.stage) return;
    state = next;
    phaseStart = performance.now();
    app.audio.stopSpeech();
    if (state.stage === 'casting') app.audio.sfx('whoosh');
    if (['bite', 'releasing'].includes(state.stage)) app.soundscape.foley('pond_ripple', { scope: FOLEY_SCOPE });
    if (state.stage === 'bite') app.audio.sfx('notice');
    if (state.stage === 'identified') app.audio.sfx('correct');
    render();
    speak();
    if (!animationFrame) draw(performance.now());
  };
  render();
  speak();
  draw(performance.now());
}

export function openPondGuide(app) {
  const [, state, count] = app.core.cmdLines('pond album').find(row => row[0] === 'adventure') || [];
  if (!state || state === 'optional') return;
  const complete = state === 'complete';
  const speak = () => app.narrateNpc(POND_MENTOR, complete ? 'pond.complete' : 'pond.guide');
  const close = app.overlays.push(h('div', { class: 'panel help-card' },
    h('h2', {}, t('pond.adventure')),
    pic(92, (ctx, size) => paintPicture(ctx, `npc.${POND_MENTOR}`, size)),
    h('p', {}, t(complete ? 'pond.complete' : 'pond.guide')),
    h('p', {}, t('pond.count', [`num.${count}`])),
    h('button', { onclick: speak }, t('puzzle.replay')),
    complete ? null : h('button', { onclick: () => { app.cmd('pond adventure pause'); close(); } }, t('help.pause')),
    h('button', { onclick: () => close() }, t('ui.close')),
  ), { label: t('pond.adventure'), onClose: () => app.audio.stopSpeech() });
  speak();
}
