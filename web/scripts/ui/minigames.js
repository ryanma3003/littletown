import { h, icon, iconButton, pic, repaint } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture } from '../art/index.js';
import { paintNpc, paintPlayer } from '../art/characters.js';
import { paintStoryObject } from '../art/library.js';
import { trailButterfly, trailFlower, trailLeaf } from '../art/trail.js';
import { paintLaundryItem, paintNoteBar, paintSoil } from '../art/minigames.js';

const MOVES = {
  wave: { animation: 6, stillFrame: 6 },
  sit: { animation: 10, stillFrame: 0 },
  cheer: { animation: 3, stillFrame: 6 },
};
const MOVE_DURATION = 490;
const MOVE_FRAMES = 12;
const NOTES = ['low', 'middle', 'high'];
const CLOTHING = /shirt$|sock$|towel$/;
const PRODUCE = ['apple', 'carrot', 'tomato'];
const GARDEN_FOLEY = { soil: 'sand_toy', plant: 'sand_toy', water: 'watercan', harvest: 'produce' };
const GAME_FOLEY = { nature_pairs: 'page', basket_count: 'produce', laundry_sort: 'cloth' };
const FOLEY_SCOPE = 'activityFoley';

function readRound(app) {
  const state = { produce: [], open: [] };
  for (const [type, ...fields] of app.core.cmdLines('minigame state')) {
    if (type === 'produce' || type === 'open') state[type].push(fields);
    else state[type] = fields;
  }
  return state;
}

function paintToken(ctx, id, size) {
  if (CLOTHING.test(id)) paintLaundryItem(ctx, id, size);
  else if (NOTES.includes(id)) paintNoteBar(ctx, id, size);
  else if (id in MOVES) {
    ctx.save(); ctx.translate(size / 2, size * .9); ctx.scale(size / 145, size / 145);
    const { animation, stillFrame } = MOVES[id];
    paintNpc(ctx, 'noah', 0, animation, stillFrame); ctx.restore();
  } else if (id === 'water' || id === 'plant') paintStoryObject(ctx, id === 'water' ? 'can' : 'seed', size);
  else if (id === 'soil' || id === 'sprout') paintSoil(ctx, size, id === 'sprout');
  else if (id === 'butterfly') trailButterfly(ctx, 'orange', size);
  else if (id === 'leaf') trailLeaf(ctx, size);
  else if (id === 'flower') trailFlower(ctx, size);
  else if (id === 'bird' || id === 'frog') paintPicture(ctx, 'animal.' + id, size);
  else paintPicture(ctx, 'ingredient.' + (id === 'harvest' ? 'carrot' : id), size);
}

function token(id, size) {
  return pic(size, (ctx, s) => paintToken(ctx, id, s));
}

function label(id) {
  return t((PRODUCE.includes(id) ? 'ingredient.' : 'mini.item.') + id);
}

export function openMiniGame(app, id) {
  const title = t(`mini.${id}.title`);
  const instruction = `mini.${id}.instruction`;
  const finish = `mini.${id}.finish`;
  const prompt = h('p', { class: 'adventure-instruction' });
  const feedback = h('p', { class: 'mini-feedback', role: 'status' });
  const content = h('div', { class: 'mini-content' });
  const replay = h('button', {
    class: 'adventure-action', type: 'button', 'aria-label': t('puzzle.replay'), onclick: () => speak(),
  }, icon('voice'));
  const panel = h('div', { class: 'panel adventure-panel mini-panel' },
    iconButton('close', 'ui.close', () => close(), 'close-btn'),
    h('h2', {}, title),
    h('div', { class: 'adventure-body' }, h('div', { class: 'instruction-with-replay' }, prompt, replay), content, feedback));
  const music = id === 'copy_tune';
  const leader = id === 'follow_leader';
  const listening = music || leader;
  const notes = music ? app.audio.openMiniInstrument() : null;
  const leaderStage = leader ? pic(116, () => {}, 'mini-leader-stage') : null;
  let timer;
  let animation;
  let playing = false;
  let cue = '';
  let melody = [];
  let freePlay = false;

  const close = app.overlays.push(panel, {
    label: title,
    onClose: () => {
      stopPlayback();
      app.audio.stopSpeech();
      app.soundscape.stopFoley(FOLEY_SCOPE);
      app.cmd('minigame cancel');
    },
  });

  panel.parentElement.addEventListener('overlaypause', () => {
    if (!playing) return;
    stopPlayback();
    if (leader) showMove('');
    tell('');
    render();
  });

  function speak() {
    if (playing) return;
    const round = readRound(app);
    const key = freePlay ? 'mini.melody_help' : round.game[1] === 'done' ? finish : instruction;
    app.audio.stopSpeech();
    app.narrate(t(key), key);
  }

  function tell(key, params) {
    feedback.textContent = key ? t(key, params) : '';
  }

  function stopPlayback() {
    clearTimeout(timer);
    cancelAnimationFrame(animation);
    notes?.close();
    playing = false;
    cue = '';
  }

  function showMove(move, child = false) {
    if (!leaderStage) return;
    cancelAnimationFrame(animation);
    const start = performance.now();
    const pose = MOVES[move] ?? { animation: 0, stillFrame: 0 };
    const player = child && app.outfit;
    function draw(now) {
      const age = now - start;
      const progress = Math.min(1, age / MOVE_DURATION);
      const phase = Math.min(MOVE_FRAMES - 1, Math.floor(progress * MOVE_FRAMES));
      const frame = app.reduceMotion ? pose.stillFrame : phase;
      repaint(leaderStage, 116, (ctx) => {
        ctx.save(); ctx.translate(58, 104); ctx.scale(.8, .8);
        if (player) {
          const playerFrame = Number(app.reduceMotion || (progress >= .25 && progress < .75));
          paintPlayer(ctx, app.outfit, 0, pose.animation, move ? playerFrame : 0);
        } else paintNpc(ctx, 'noah', 0, pose.animation, frame);
        ctx.restore();
      });
      if (!app.reduceMotion && move && progress < 1) animation = requestAnimationFrame(draw);
    }
    draw(start);
  }

  function action(name, key, onclick, attrs = {}) {
    return h('button', { type: 'button', class: 'adventure-action', 'data-control': name, onclick, ...attrs }, t(key));
  }

  function focus(name) {
    const target = [...content.querySelectorAll('button')].find(button =>
      !button.disabled && (button.dataset.choice === name || button.dataset.control === name));
    (target || content.querySelector('button:not(:disabled)') || panel.querySelector('.close-btn')).focus({ preventScroll: true });
  }

  function playSequence(pattern, control) {
    app.audio.stopSpeech();
    stopPlayback();
    playing = true;
    let step = 0;
    function advance() {
      const focusWasInContent = content.contains(document.activeElement);
      if (step === pattern.length) {
        stopPlayback();
        if (leader) showMove('', true);
        tell(freePlay ? 'mini.playback_done' : 'mini.your_turn');
        render();
        if (focusWasInContent) focus(freePlay ? control : readRound(app).options[0]);
        return;
      }
      cue = pattern[step++];
      tell('mini.cue', [step, pattern.length, label(cue)]);
      if (music) notes.play(NOTES.indexOf(cue));
      if (leader) showMove(cue);
      render();
      if (step === 1 || focusWasInContent) focus(control);
      timer = setTimeout(advance, 850);
    }
    advance();
  }

  function reset() {
    stopPlayback();
    app.cmd('minigame again');
    if (leader) showMove('');
    tell('');
    render();
    focus(listening ? 'preview' : '');
    speak();
  }

  function choose(value) {
    if (playing) return;
    if (music) notes.play(NOTES.indexOf(value));
    if (freePlay) {
      melody = [...melody.slice(-7), value];
      tell('mini.note_added', [label(value)]);
      render();
      focus(value);
      return;
    }
    const result = app.cmd(`minigame choose ${value}`).trim();
    if (result === 'unavailable') return;
    const foley = id === 'garden_jobs' ? GARDEN_FOLEY[value] : GAME_FOLEY[id];
    if (foley && (result !== 'retry' || id === 'nature_pairs')) app.soundscape.foley(foley, { scope: FOLEY_SCOPE });
    if (leader) showMove(value, true);
    const round = readRound(app);
    const revealed = round.open.map(([index]) => label(round.cards[index]));
    if (result === 'done') {
      tell('mini.done');
      speak();
    }
    else if (result === 'retry' && revealed.length) tell('mini.mismatch', revealed);
    else if (result === 'retry') tell(id === 'basket_count' ? 'mini.enough' : 'mini.retry');
    else if (result === 'reveal') tell('mini.turned', revealed);
    else if (round.laundry) tell('mini.laundry_next', [label(round.laundry[0]), ...round.laundry.slice(1)]);
    else tell(id === 'nature_pairs' ? 'mini.pair' : 'mini.correct');
    render();
    focus(result === 'done' ? 'again' : revealed.length === 2 ? 'cover' : value);
  }

  function choice(value, caption, picture, attrs = {}) {
    return h('button', {
      type: 'button', 'data-choice': value, 'aria-label': caption,
      disabled: playing, onclick: () => choose(value), ...attrs,
    }, picture, h('span', {}, caption));
  }

  function slots(pattern, placed) {
    return h('div', { class: 'mini-slots' }, pattern.map((item, index) =>
      h('span', {
        class: 'mini-slot',
        'aria-label': index < placed ? label(item) : t('mini.empty_slot', [index + 1]),
      }, index < placed ? token(item, 38) : h('span', { 'aria-hidden': 'true' }, index + 1))));
  }

  function renderOrder({ options, pattern, placed: [placed] }) {
    const controls = [];
    if (listening) {
      const control = freePlay ? 'playback' : 'preview';
      controls.push(action(control, playing ? 'mini.stop' : freePlay ? 'mini.play_melody' : music ? 'mini.listen' : 'mini.watch',
        () => {
          if (playing) {
            stopPlayback();
            if (leader) showMove('', true);
            tell('');
            render();
            focus(control);
          } else playSequence(freePlay ? melody : pattern, control);
        }, { disabled: freePlay && !melody.length }));
    }
    if (music) {
      controls.push(action('mode', freePlay ? 'mini.copy_mode' : 'mini.free_play', () => {
        stopPlayback();
        freePlay = !freePlay;
        tell('');
        render();
        focus('mode');
        speak();
      }));
      if (freePlay) controls.push(action('clear', 'mini.clear', () => {
        stopPlayback();
        melody = [];
        tell('');
        render();
        focus('mode');
      }, { disabled: !melody.length }));
    }
    if (leaderStage) content.append(leaderStage);
    if (id === 'garden_jobs') {
      const plant = pattern[+placed - 1];
      content.append(h('div', { class: 'mini-feature' }, token(plant === 'water' ? 'sprout' : plant || 'soil', 85)));
    }
    content.append(
      h('div', { class: 'adventure-actions' }, controls),
      freePlay ? slots(melody, melody.length) : slots(pattern, +placed),
      h('div', { class: 'mini-choices', style: `--choices:${options.length}` }, options.map(option =>
        choice(option, label(option), token(option, 58), { class: cue === option ? 'mini-cue' : '' }))),
    );
  }

  function renderCards({ cards, matched: [matched], open }) {
    const revealed = open.map(([index]) => +index);
    content.append(h('div', { class: 'mini-choices mini-cards', style: `--choices:${cards.length === 6 ? 3 : 4}` },
      cards.map((card, index) => {
        const paired = Boolean(+matched & (1 << index));
        const faceUp = paired || revealed.includes(index);
        const name = faceUp ? t(paired ? 'mini.matched_card' : 'mini.visible_card', [index + 1, label(card)]) : t('mini.hidden_card', [index + 1]);
        return h('button', {
          type: 'button', class: faceUp ? paired ? 'mini-matched' : 'mini-face' : 'mini-card-back',
          'data-choice': index, 'aria-label': name,
          disabled: faceUp || revealed.length === 2, onclick: () => choose(index),
        }, faceUp ? token(card, 76) : h('span', { 'aria-hidden': 'true' }, '?'),
        paired ? icon('check') : null);
      })));
    if (revealed.length === 2) {
      content.append(action('cover', 'mini.cover', () => {
        app.cmd('minigame cover');
        app.soundscape.foley('page', { scope: FOLEY_SCOPE });
        tell('');
        render();
        focus(String(revealed[0]));
      }));
    }
  }

  function renderGroceries(produce) {
    content.append(h('div', { class: 'mini-choices' }, produce.map(([item, found, needed]) => {
      const caption = t('mini.add_produce', [label(item), found, needed]);
      return h('article', { class: 'mini-order' },
        h('div', { class: 'mini-basket-fill', 'aria-hidden': 'true' }, Array.from({ length: +needed }, (_, index) =>
          h('span', { class: index < +found ? 'filled' : '' }, token(item, 27)))),
        choice(item, caption, token(item, 56)));
    })));
  }

  function renderLaundry({ laundry: [item, sorted, total], options }) {
    content.append(
      h('div', { class: 'mini-feature' }, token(item, 85), h('strong', {}, label(item))),
      h('p', { class: 'adventure-instruction' }, t('mini.sorted', [sorted, total])),
      h('div', { class: 'mini-choices' }, options.map(option =>
        choice(option, label(option), h('span', { class: 'mini-bin' }, token(option, 54))))),
    );
  }

  function render() {
    const round = readRound(app);
    content.replaceChildren();
    if (!round.game) return;
    const nextPrompt = round.game[1] === 'done' && !freePlay ? '' : t(freePlay ? 'mini.melody_help' : instruction);
    replay.disabled = playing;
    if (prompt.textContent !== nextPrompt) prompt.textContent = nextPrompt;
    if (round.game[1] === 'done' && !freePlay) {
      content.append(h('div', { class: 'mini-finish' }, icon('star'), h('strong', {}, t(finish))),
        action('again', 'mini.again', reset));
      if (music) content.append(action('mode', 'mini.free_play', () => {
        freePlay = true;
        tell('');
        render();
        focus('mode');
        speak();
      }));
    } else if (round.pattern) renderOrder(round);
    else if (round.cards) renderCards(round);
    else if (round.produce.length) renderGroceries(round.produce);
    else if (round.laundry) renderLaundry(round);
  }

  render();
  if (listening) focus('preview');
  if (leader) showMove('');
  speak();
}
