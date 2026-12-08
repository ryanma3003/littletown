import { h, icon, iconButton, pic } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture } from '../art/index.js';
import { trackArt } from '../art/raster.js';
import { paintClue, paintCreation, paintPass, paintPlayToken, paintSeedStory, PLAY_FRAME, SAND_SLOTS } from '../art/friends.js';

const TOYS = ['ball', 'teddy', 'bus'];
const FOLEY_SCOPE = 'activityFoley';

export function friendStatus(app) {
  return app.core.cmdLines('friends status')[0]?.slice(1) || ['-', '-'];
}

export function openFriendsGuide(app) {
  const [friend, clue] = friendStatus(app);
  if (friend === '-' && clue === '-') return;
  const seeking = clue !== '-';
  const title = t(seeking ? 'friends.seek.title' : 'friends.guide');
  const key = `friends.seek.${clue}`;
  const speak = () => app.narrate(t(key), key);
  const close = app.overlays.push(h('div', { class: 'panel help-card friends-guide' },
    h('h2', {}, title),
    seeking ? pic(84, (ctx, size) => paintClue(ctx, size, clue)) : null,
    seeking ? h('p', {}, t('friends.seek.intro'), ' ', t(`friends.seek.${clue}`)) : null,
    friend === '-' ? null : h('p', {}, t('friends.together', [`npc.${friend}`])),
    seeking ? iconButton('voice', 'puzzle.replay', speak, 'adventure-action') : null,
    h('button', { onclick: () => close() }, t('ui.close')),
    seeking ? h('button', { onclick: () => { app.cmd('friends cancel_search'); close(); } }, t('friends.seek.cancel')) : null,
    friend === '-' ? null : h('button', { onclick: () => { app.cmd('friends dismiss'); close(); } }, t('friends.dismiss')),
  ), { label: title, onClose: () => app.audio.stopSpeech() });
  if (seeking) speak();
}

function playState(app) {
  const [kind, npc, activity, turn, ...pieces] = app.core.cmdLines('friends play')[0] || [];
  return kind === 'play' ? { npc, activity, turn, pieces: pieces.map(Number) } : null;
}

export function openFriendPlay(app) {
  let state = playState(app);
  if (!state) return;
  const { npc, activity } = state;
  const isBoard = ['ball', 'sand', 'draw'].includes(activity);
  const creative = ['sand', 'draw'].includes(activity);
  let selectedShape = null;
  let animationFrame;
  let phaseStart = performance.now();
  let spokenPrompt;
  const args = [`npc.${npc}`];
  const title = t(`friends.${activity}`);
  const canvas = h('canvas', { width: PLAY_FRAME.width * 2, height: PLAY_FRAME.height * 2, 'aria-hidden': 'true' });
  const placement = h('div', { class: 'sand-placement' });
  const board = h('div', { class: 'friends-board' }, canvas, placement);
  const portrait = pic(70, (ctx, size) => paintPicture(ctx, `npc.${npc}`, size), 'friends-portrait');
  const status = h('p', { class: 'friends-status', role: 'status', tabindex: '-1' });
  const content = h('div', { class: 'friends-content' });
  const actions = h('div', { class: 'friends-actions' });
  const replay = iconButton('voice', 'puzzle.replay', () => app.narrateNpc(npc, `dlg.${npc}.done`), 'friends-replay');
  const panel = h('div', { class: 'panel friends-panel' },
    iconButton('close', 'ui.close', () => close(), 'close-btn'),
    h('h2', {}, title), isBoard ? board : portrait, status, content, actions);
  const close = app.overlays.push(panel, {
    label: title,
    onClose: () => {
      cancelAnimationFrame(animationFrame);
      app.friendView = null;
      app.audio.stopSpeech();
      app.soundscape.stopFoley(FOLEY_SCOPE);
      app.core.cmd('friends close');
    },
  });

  function apply(command) {
    const response = app.cmd(`friends ${command}`);
    if (!response.startsWith('ok')) return;
    if (command.startsWith('turn')) {
      const cue = { ball: 'ball', sand: 'sand_toy', draw: 'brush', read: 'page', share: 'toy' }[activity];
      if (cue) app.soundscape.foley(cue, { scope: FOLEY_SCOPE });
    }
    if (command === 'again') app.audio.stopSpeech();
  }

  function button(label, handler, art, className = 'friend-action') {
    return h('button', { type: 'button', class: className, onclick: handler }, art, t(label));
  }

  function token(value) {
    return pic(42, (ctx, size) => {
      if (activity === 'share') paintPicture(ctx, `prop.floor_toy.${TOYS[value]}`, size);
      else paintPlayToken(ctx, size, activity, value);
    });
  }

  function drawBoard(now) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    if (activity === 'ball') paintPass(ctx, app, state, (now - phaseStart) / 1000, app.reduceMotion);
    else paintCreation(ctx, activity, state.pieces);
  }

  function animate(now) {
    if (!app.reduceMotion && (state.turn === 'out' || state.turn === 'back')) {
      drawBoard(now);
      animationFrame = requestAnimationFrame(animate);
    } else if (activity === 'ball') {
      trackArt(() => drawBoard(now), () => {
        if (canvas.isConnected) drawBoard(performance.now());
      });
    } else drawBoard(now);
  }

  function render(focus = true) {
    const { turn, pieces } = state;
    const done = turn === 'done';
    let ready = `friends.${activity}.ready`;
    if (activity === 'ball') ready = 'friends.ball.yours';
    if (activity === 'sand' && selectedShape !== null) ready = 'friends.sand.place';
    const prompt = done ? 'friends.done' : turn === 'ready' ? ready
      : turn === 'reading' ? ready : turn === 'partner' ? 'friends.partner' : `friends.ball.${turn}`;
    status.textContent = done ? t(`dlg.${npc}.done`) : t(prompt, args);
    content.replaceChildren();
    actions.replaceChildren();
    placement.replaceChildren();

    if (activity === 'ball') {
      content.append(h('p', {}, t('friends.ball.count', [`num.${pieces.length}`])));
      if (turn === 'ready') actions.append(button('friends.ball', () => apply('turn'), token(0)));
    }
    if (activity === 'read') {
      const page = Math.min(2, turn === 'reading' ? pieces.length - 1 : pieces.length);
      const pageKey = `friends.read.${page}`;
      const speak = () => app.narrateNpc(npc, pageKey);
      content.append(h('div', { class: 'friends-story' },
        pic(80, (ctx, size) => paintSeedStory(ctx, size, page)), h('p', {}, t(pageKey))));
      if (turn === 'ready') actions.append(button('friends.read.next',
        () => { apply(`turn ${page}`); speak(); }, icon('book')));
      if (turn === 'reading') {
        actions.append(iconButton('voice', 'puzzle.replay', speak, 'friends-replay'),
          button(page === 2 ? 'friends.read.finish' : 'friends.read.forward',
            () => { app.audio.stopSpeech(); apply('page'); }, icon('arrow-right')));
      }
    }
    if (['share', 'observe'].includes(activity) && pieces.length > 0) {
      const offered = activity === 'share' && turn !== 'partner';
      const piece = offered ? (pieces.at(-1) + 1) % 3 : pieces.at(-1);
      const label = `friends.${activity}.${piece}`;
      content.append(h('p', { class: 'friends-picked' }, token(piece), offered ? t('friends.share.offer', [label]) : t(label)));
    }
    if (turn === 'ready' && activity === 'sand' && selectedShape !== null) {
      const occupied = new Set(pieces.map(piece => Math.floor(piece / 3)));
      for (const [i, slot] of SAND_SLOTS.entries()) {
        if (occupied.has(i)) continue;
        placement.append(h('button', {
          class: 'sand-slot', type: 'button',
          style: `left:${slot.x / 4}%;top:${(slot.y - 13) / 1.76}%`,
          'aria-label': t('friends.sand.slot', [`num.${i + 1}`]),
          onclick: () => {
            const piece = i * 3 + selectedShape;
            selectedShape = null;
            apply(`turn ${piece}`);
          },
        }, '+'));
      }
      actions.append(button('friends.sand.change', () => { selectedShape = null; render(); }));
    } else if (turn === 'ready' && ['sand', 'draw', 'observe', 'share'].includes(activity)) {
      const limit = activity === 'sand' ? SAND_SLOTS.length : 12;
      if (pieces.length < limit) {
        for (const piece of [0, 1, 2]) {
          if (!creative && pieces.includes(piece)) continue;
          actions.append(button(`friends.${activity}.${piece}`, () => {
            if (activity === 'sand') {
              selectedShape = piece;
              render();
            } else apply(`turn ${piece}`);
          }, token(piece)));
        }
      }
      if (creative && pieces.length > 0) {
        actions.append(button('friends.undo', () => apply('undo')), button('friends.finish', () => apply('finish')));
      }
    }
    if (turn === 'ready' && activity !== 'read') {
      const speak = () => app.narrate(t(ready, args), ready, undefined, args);
      actions.append(iconButton('voice', 'puzzle.replay', speak, 'friends-replay'));
      if (spokenPrompt !== ready) speak();
    }
    spokenPrompt = prompt;
    if (done) content.append(h('p', {}, t('friends.done', args)));
    if (done) actions.append(button('friends.again', () => apply('again')), replay, button('ui.close', () => close()));
    if (isBoard) {
      cancelAnimationFrame(animationFrame);
      animate(performance.now());
    }
    if (focus) (placement.querySelector('button') ?? actions.querySelector('button') ?? status).focus({ preventScroll: true });
  }

  app.friendView = () => {
    const next = playState(app);
    if (!next) return;
    const previousTurn = state.turn;
    state = next;
    phaseStart = performance.now();
    if (state.turn === 'back') app.soundscape.foley('ball', { scope: FOLEY_SCOPE });
    if (state.turn === 'done' && previousTurn !== 'done') {
      app.audio.sfx('correct');
      app.narrateNpc(npc, `dlg.${npc}.done`);
    }
    render();
  };
  render();
}
