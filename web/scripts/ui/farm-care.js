import { h, icon, iconButton, pic } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture } from '../art/index.js';
import { paintCareFeed, paintFarmTool, paintFarmYard } from '../art/environment.js';
import { openPuzzle } from './puzzle.js';

const FEEDS = ['hen_feed', 'duck_feed', 'hay'];
const MOTION_SECONDS = 2.4;
const PREVIEW_WIDTH = 360;
const PREVIEW_HEIGHT = 208;

function read(lines) {
  const [kind, animal, flags, eggs, total] = lines[0] || [];
  return kind === 'care' ? { animal, flags: +flags, eggs: +eggs, total: +total } : null;
}

export function openFarmCare(app) {
  let state = read(app.core.cmdLines('farm_care state'));
  if (!state) return;
  const args = ['word.' + state.animal];
  const name = t(args[0]);
  let prompt;
  const preview = h('canvas', { class: 'care-yard', width: PREVIEW_WIDTH * 2, height: PREVIEW_HEIGHT * 2, 'aria-hidden': 'true' });
  const status = h('p', { class: 'care-status', role: 'status', 'aria-live': 'polite' });
  const eggs = h('p', { class: 'care-eggs' });
  const actions = h('div', { class: 'care-actions' });
  const extras = h('div', { class: 'care-extras' });
  const context = preview.getContext('2d');
  const started = performance.now();
  let selectedFood = false;
  let motion = 0;
  let motionStart = 0;
  let animationFrame;

  const close = app.overlays.push(h('div', { class: 'panel farm-care' },
    iconButton('close', 'ui.close', () => close(), 'close-btn'),
    h('h2', {}, t('carefarm.title', [name])), preview,
    h('div', { class: 'instruction-with-replay' }, status,
      iconButton('voice', 'puzzle.replay', () => speak(), 'adventure-action')), actions, eggs, extras,
  ), {
    label: t('carefarm.title', [name]),
    onClose: () => {
      cancelAnimationFrame(animationFrame);
      app.audio.stopSpeech();
      app.soundscape.stopAnimal();
      app.core.cmd('farm_care close');
    },
  });

  function draw(now) {
    const elapsed = (now - motionStart) / 1000;
    const remaining = motion ? Math.max(0, MOTION_SECONDS - elapsed) : 0;
    const bits = state.flags | (state.animal === 'hen' ? state.eggs << 2 : 0) | (remaining > 0 ? motion << 4 : 0);
    context.clearRect(0, 0, preview.width, preview.height);
    context.save();
    context.translate(preview.width / 2, preview.height * .88);
    context.scale(6.1, 6.1);
    paintFarmYard(context, state.animal, bits, (now - started) / 1000, remaining, app.reduceMotion);
    context.restore();
    if (!app.reduceMotion) animationFrame = requestAnimationFrame(draw);
  }

  function speak() {
    app.soundscape.stopAnimal();
    app.audio.stopSpeech();
    app.narrate(t(prompt, args), prompt, undefined, args);
  }

  function setPrompt(key) {
    prompt = key;
    status.textContent = t(prompt, args);
    speak();
  }

  function apply(command, feedback, action = 0) {
    const lines = app.core.cmdLines(`farm_care ${command}`);
    app.flushEvents();
    const updated = read(lines);
    if (!updated) {
      setPrompt(lines[0]?.[1] === 'food' ? 'carefarm.try_feed' : 'carefarm.unavailable');
      return;
    }
    state = updated;
    selectedFood = false;
    motion = action;
    motionStart = performance.now();
    render(feedback);
    if (app.reduceMotion || !animationFrame) draw(performance.now());
    actions.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }

  function startQuiz() {
    const lines = app.core.cmdLines('farm_care quiz');
    if (lines[0]?.[0] !== 'category') return;
    close();
    openPuzzle(app, 'animals', lines);
  }

  function actionButton(label, drawing, handler, done = false) {
    return h('button', { class: 'care-action', type: 'button', onclick: handler, disabled: done },
      pic(58, drawing), h('span', {}, label));
  }

  function render(message) {
    const fed = Boolean(state.flags & 1), watered = Boolean(state.flags & 2);
    setPrompt(message ?? (selectedFood ? 'carefarm.choose_feed' : 'carefarm.welcome'));
    eggs.hidden = state.animal !== 'hen' || selectedFood;
    eggs.textContent = t('carefarm.collected', [`num.${state.eggs}`, `num.${state.total}`]);
    extras.hidden = selectedFood;
    if (selectedFood) {
      actions.replaceChildren(...FEEDS.map(feed => actionButton(t('carefarm.' + feed),
        (ctx, size) => paintCareFeed(ctx, feed, size), () => apply('feed ' + feed, 'carefarm.fed_prompt', 1))),
      h('button', { onclick: () => { selectedFood = false; render(); actions.querySelector('button')?.focus(); } }, t('carefarm.back')));
      actions.querySelector('button')?.focus();
      return;
    }
    const feed = actionButton(t(fed ? 'carefarm.fed' : 'carefarm.feed'),
      (ctx, size) => paintCareFeed(ctx, state.animal === 'sheep' ? 'hay' : state.animal + '_feed', size),
      () => { selectedFood = true; render(); }, fed);
    const water = actionButton(t(watered ? 'carefarm.watered' : 'carefarm.water'),
      (ctx, size) => paintFarmTool(ctx, 'water', size), () => apply('water', 'carefarm.water_prompt', 2), watered);
    actions.replaceChildren(feed, water);
    if (state.animal === 'hen') actions.append(actionButton(t(state.eggs < state.total ? 'carefarm.egg' : 'carefarm.empty'),
      (ctx, size) => paintPicture(ctx, 'ingredient.egg', size), () => apply('egg', 'carefarm.egg_prompt'), state.eggs >= state.total));
    extras.replaceChildren(
      h('button', { onclick: () => {
        app.audio.stopSpeech();
        app.soundscape.animal(state.animal, { lesson: true });
      } }, icon('sound'), t('carefarm.listen', [name])),
      h('button', { onclick: startQuiz }, t('carefarm.match')),
    );
    if (fed && watered) extras.append(h('button', { onclick: () => apply('again', 'carefarm.welcome') }, t('carefarm.again')));
  }

  render();
  draw(performance.now());
}
