// Learning activities. The core generates each question (picture ids + text keys) and checks
// answers; this screen only shows it. Feedback is always kind: a correct answer sparkles, a
// different answer wobbles and says "let's try again", and the right card starts to glow
// after a try or two. There are no scores, timers or failure screens.

import { h, icon, iconButton, pic, confetti } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture } from '../art/index.js';

const PRAISE = 5;
const RETRY = 3;

function parse(lines) {
  const q = { params: [], prompt: [], choices: [] };
  for (const tk of lines) {
    const [k, ...rest] = tk;
    const list = rest[0] === '-' ? [] : rest;
    if (k === 'category') q.category = rest[0];
    else if (k === 'variant') q.variant = rest[0];
    else if (k === 'params') q.params = list;
    else if (k === 'prompt') q.prompt = list;
    else if (k === 'choices') q.choices = list;
    else if (k === 'round') { q.round = +rest[0]; q.total = +rest[1]; }
    else if (k === 'pet') q.pet = rest[0];
  }
  return q;
}

/** Element for one token: a picture, a letter, a word, a sound button or an operator. */
function token(id, size, inChoice, playSound) {
  if (id.startsWith('letter.')) return h('span', { class: 'letter', lang: 'und' }, id.slice(7));
  if (id.startsWith('word.')) return h('span', { class: 'word' }, t(id));
  if (id === 'op.plus') return h('span', { class: 'op', 'aria-label': t('puzzle.plus') }, '+');
  if (id.startsWith('sound.')) {
    const animal = id.slice(6);
    const b = h('button', { class: 'sound', 'aria-label': t('puzzle.play_sound'), onclick: () => playSound(animal) }, icon('sound'));
    return b;
  }
  const c = pic(size, (ctx) => paintPicture(ctx, id, size));
  if (!inChoice) c.setAttribute('aria-hidden', 'true');
  return c;
}

/** Localised spoken/accessible name for a picture id. */
export function label(id) {
  if (id.startsWith('letter.')) return id.slice(7);
  if (id.startsWith('word.') || id.startsWith('num.')) return t(id);
  let m = id.match(/^(balloon|car|flower|swatch)\.(\w+)$/);
  if (m) return t(`pic.${m[1]}`, [`color.${m[2]}`]);
  m = id.match(/^group\.(\w+)\.(\d+)$/);
  if (m) return t('pic.group', [`num.${m[2]}`, `objs.${m[1]}`]);
  m = id.match(/^shape\.(\w+)/);
  if (m) return t(`shape.${m[1]}`);
  m = id.match(/^animal\.(\w+)$/);
  if (m) return t(`word.${m[1]}`);
  m = id.match(/^pet\.(\w+)/);
  if (m) return t(`pet.${m[1]}`);
  return t(`pic.${id}`);
}

export function openPuzzle(app, category, startLines) {
  let q = parse(startLines || app.core.cmdLines('puzzle state'));
  if (!q.choices.length) return;
  let busy = false;
  let speechRevision = 0;
  let nextRound;
  const ask = h('p', {});
  const replay = iconButton('replay', 'puzzle.replay', () => speak());
  const prompt = h('div', { class: 'prompt' });
  const choices = h('div', { class: 'choices', role: 'group' });
  const dots = h('div', { class: 'dots', 'aria-hidden': 'true' });

  const soundPrompt = () => q.prompt.find((p) => p.startsWith('sound.'));
  const soundEnabled = () => app.settings.muted !== '1' && +app.settings.master > 0 && +app.settings.sfx > 0 && +app.settings.animals > 0
    && app.soundscape.data?.animals[soundPrompt()?.slice(6)]?.length;
  const instructionKey = () => soundPrompt() && !soundEnabled()
    ? 'puzzle.animals.match_picture' : `puzzle.${q.category}.${q.variant}`;
  const instruction = () => t(instructionKey(), q.params);
  const playSound = (animal) => {
    speechRevision++;
    app.audio.stopSpeech();
    app.soundscape.animal(animal, { lesson: true });
  };
  const speak = () => {
    const revision = ++speechRevision;
    app.soundscape.stopAnimal();
    const sound = soundPrompt();
    app.narrate(instruction(), instructionKey(), () => {
      if (sound && soundEnabled() && speechRevision === revision) app.soundscape.animal(sound.slice(6), { lesson: true });
    }, q.params);
  };

  const render = () => {
    ask.textContent = instruction();
    choices.setAttribute('aria-label', instruction());
    prompt.replaceChildren(...q.prompt.map((p) => {
      if (p.startsWith('sound.') && !soundEnabled()) {
        const animal = 'animal.' + p.slice(6);
        const clue = token(animal, 180, true, playSound);
        clue.setAttribute('role', 'img');
        clue.setAttribute('aria-label', label(animal));
        clue.removeAttribute('aria-hidden');
        return clue;
      }
      return token(p, 180, false, playSound);
    }));
    choices.replaceChildren(...q.choices.map((c, i) => {
      const b = h('button', { class: 'choice', 'aria-label': label(c), onclick: () => answer(i, b) }, token(c, 200, true, playSound));
      return b;
    }));
    dots.replaceChildren(...Array.from({ length: q.total }, (_, i) => h('span', { class: i < q.round - 1 ? 'done' : '' })));
    speak();
  };

  const answer = (i, btn) => {
    if (busy) return;
    speechRevision++;
    app.audio.stopSpeech();
    app.soundscape.stopAnimal();
    const r = app.core.cmdLines(`puzzle answer ${i}`)[0] || ['err'];
    app.flushEvents();
    if (r[0] === 'correct' || r[0] === 'done') {
      busy = true;
      btn.classList.add('right');
      const feedback = `praise.${1 + Math.floor(Math.random() * PRAISE)}`;
      app.say(t(feedback), { key: feedback });
      nextRound = setTimeout(() => {
        busy = false;
        if (r[0] === 'done') finish();
        else {
          q = parse(app.core.cmdLines('puzzle state'));
          render();
        }
      }, 1100);
    } else if (r[0] === 'retry') {
      btn.classList.remove('wrong');
      void btn.offsetWidth;
      btn.classList.add('wrong');
      const feedback = `tryagain.${1 + Math.floor(Math.random() * RETRY)}`;
      app.say(t(feedback), { key: feedback });
      if (r[1] !== '-') choices.children[+r[1]].classList.add('hint');
    }
  };

  let close;
  const finish = () => {
    const key = q.category === 'care' ? 'puzzle.care_done' : 'puzzle.done';
    const done = h('div', { class: 'panel reward' },
      pic(220, (ctx) => paintPicture(ctx, q.category === 'care' && q.pet ? `pet.${q.pet}.happy` : 'sticker.rainbow', 220)),
      h('p', { class: 'ribbon' }, t(key)),
      h('button', { class: 'big-btn', onclick: () => closeDone() }, icon('check'), t('ui.yay')));
    confetti(done);
    // Push the celebration first so queued rewards wait until it is dismissed.
    const closeDone = app.overlays.push(done, { label: t('puzzle.done') });
    close();
    app.say(t(key), { key });
  };

  const panel = h('div', { class: 'panel puzzle' },
    h('div', { class: 'ask' }, replay, ask),
    prompt,
    choices,
    dots,
    h('small', { class: 'voice-credit', 'data-i18n': 'audio.narration_credit' }),
  );
  panel.prepend(iconButton('close', 'ui.close', () => close(), 'close-btn'));
  close = app.overlays.push(panel, {
    label: t(`activity.${category}`),
    onClose: () => {
      clearTimeout(nextRound);
      speechRevision++;
      app.soundscape.stopAnimal();
      app.audio.stopSpeech();
      if (app.core) app.core.cmd('puzzle quit');
    },
  });
  render();
}
