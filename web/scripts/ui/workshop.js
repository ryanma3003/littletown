import { h, icon, iconButton, pic, repaint } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture } from '../art/index.js';
import {
  BOARD, PROJECT_LAYOUT, CRAFT_COLOURS, CRAFT_STAMPS,
  paintCraftPiece, paintCraftProject, paintCraftStamp, paintCraftThumbnail,
} from '../art/workshop.js';

const BEAVER = 'workshop_beaver';
const FOLEY_SCOPE = 'activityFoley';
const COLOURS = ['blue', 'red', 'green', 'yellow'];
const PIECE_CHOICES = ['sail', 'roof', 'hull', 'perch', 'block', 'chassis', 'arch', 'cabin', 'wheels', 'picture', 'mast', 'house', 'corner', 'engine', 'frame'];

function workshopState(app) {
  const rows = app.core.cmdLines('workshop list');
  return {
    projects: rows.filter(([type]) => type === 'project').map(([, id, placed, colour, stamp, finished, ...pieces]) =>
      ({ id, placed: +placed, colour: +colour, stamp: +stamp, finished: finished === '1', pieces })),
    launched: rows.some(([type, value]) => type === 'launched' && value === '1'),
  };
}

function speak(app, key) {
  app.audio.stopSpeech();
  app.narrateNpc(BEAVER, key);
}

function action(key, onclick, symbol) {
  return h('button', { class: 'adventure-action', type: 'button', onclick },
    symbol ? icon(symbol) : null, t(key));
}

function panel(app, key, body, cleanup) {
  const title = t(key);
  const view = h('div', { class: 'panel adventure-panel workshop-panel' },
    iconButton('close', 'ui.close', () => close(), 'close-btn'), h('h2', {}, title), body);
  const close = app.overlays.push(view, {
    label: title,
    onClose: () => { app.audio.stopSpeech(); app.soundscape.stopFoley(FOLEY_SCOPE); cleanup?.(); },
  });
  return close;
}

function thumbnail(project, size) {
  return pic(size, (ctx, s) => paintCraftThumbnail(ctx, project.id, project.pieces, project.colour, project.stamp, s));
}

export function craftAlbum(app) {
  const { projects } = workshopState(app);
  const finished = projects.filter(project => project.finished);
  const grid = h('div', { class: 'workshop-grid' }, ...finished.map(project =>
    h('article', { class: 'workshop-card' }, thumbnail(project, 106), h('h3', {}, t(`workshop.project.${project.id}`)))));
  return finished.length ? grid : h('p', {}, t('workshop.album.empty'));
}

export function openWorkshop(app) {
  const { projects, launched } = workshopState(app);
  const body = h('div', { class: 'adventure-body' });
  const close = panel(app, 'workshop.title', body);
  const cards = h('div', { class: 'workshop-grid' }, ...projects.map(project =>
    h('button', { type: 'button', class: 'workshop-card', onclick: () => { close(); openProject(app, project.id); } },
      thumbnail(project, 82), t(`workshop.project.${project.id}`),
      project.finished ? h('small', {}, t('workshop.saved')) : null)));
  body.append(h('div', { class: 'instruction-with-replay' },
    h('p', { class: 'adventure-instruction' }, t('workshop.choose')),
    iconButton('voice', 'puzzle.replay', () => speak(app, 'workshop.choose'), 'adventure-action')), cards);
  speak(app, 'workshop.choose');
  if (projects.find(project => project.id === 'boat')?.finished) {
    body.append(action(launched ? 'workshop.return_launch' : 'workshop.go_launch', () => {
      close();
      app.cmd('goto boat_launch');
    }, 'map'));
  }
  cards.firstElementChild.focus({ preventScroll: true });
}

function openProject(app, id) {
  const body = h('div', { class: 'adventure-body' });
  const close = panel(app, `workshop.project.${id}`, body, clearDrag);
  let selected = null;
  let drag = null;
  let lastPrompt;
  const options = h('div', { class: 'trail-options workshop-pieces' });
  const status = h('p', { class: 'adventure-instruction', role: 'status' });

  function clearDrag() {
    drag?.ghost?.remove();
    drag = null;
  }

  function apply(op, arg = '') {
    const result = app.cmd(`workshop ${op} ${id} ${arg}`.trim()).trim();
    if (result !== 'ok') {
      status.textContent = t(result === 'err retry' ? 'workshop.retry' : 'workshop.unavailable');
      return;
    }
    if (op === 'place' || op === 'stamp') app.soundscape.foley('toy', { scope: FOLEY_SCOPE });
    if (op === 'colour') app.soundscape.foley('brush', { scope: FOLEY_SCOPE });
    selected = null;
    status.textContent = op === 'finish' ? t('workshop.added') : '';
    render(['colour', 'stamp'].includes(op) ? document.activeElement?.getAttribute('aria-label') : null);
  }

  function selection(part) {
    selected = part;
    for (const button of options.children) {
      button.setAttribute('aria-pressed', String(part === button.dataset.part));
    }
  }

  function bindDrag(button, part) {
    button.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      drag = { x: event.clientX, y: event.clientY, pointer: event.pointerId, ghost: null };
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointermove', (event) => {
      if (drag?.pointer !== event.pointerId) return;
      if (!drag.ghost && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8) {
        selection(part);
        drag.ghost = pic(65, (ctx, size) => paintCraftPiece(ctx, part, size), 'workshop-drag');
        document.body.append(drag.ghost);
      }
      if (drag.ghost) {
        drag.ghost.style.left = `${event.clientX}px`;
        drag.ghost.style.top = `${event.clientY}px`;
      }
    });
    button.addEventListener('pointerup', (event) => {
      if (drag?.pointer !== event.pointerId) return;
      const snap = drag.ghost && document.elementFromPoint(event.clientX, event.clientY)?.closest('.workshop-board');
      clearDrag();
      if (snap) apply('place', part);
    });
    button.addEventListener('lostpointercapture', clearDrag);
    button.addEventListener('pointercancel', clearDrag);
  }

  function render(restoreFocus = null) {
    const { projects, launched } = workshopState(app);
    const project = projects.find(item => item.id === id);
    const { pieces, placed, colour, stamp, finished } = project;
    const needsPart = placed < pieces.length;
    const promptKey = needsPart ? (id === 'boat' ? `workshop.boat.step${placed}` : 'workshop.fit')
      : finished ? 'workshop.finished' : 'workshop.decorate';
    const canvas = h('canvas', { width: BOARD.w * 2, height: BOARD.h * 2, 'aria-hidden': 'true' });
    repaint(canvas, BOARD.w, (ctx) => paintCraftProject(ctx, id, pieces, placed, colour, stamp, true));
    const board = h('div', { class: 'workshop-board' }, canvas);
    if (needsPart) {
      const [x, y] = PROJECT_LAYOUT[id][placed];
      const target = h('button', {
        type: 'button', class: 'workshop-slot', 'aria-label': t('workshop.slot'),
        style: `--slot-x:${x / BOARD.w * 100}%;--slot-y:${y / BOARD.h * 100}%`,
        onclick: () => {
          if (selected) apply('place', selected);
          else status.textContent = t('workshop.pick_first');
        },
      }, icon('plus'));
      board.append(target);
      const part = pieces[placed];
      const alternatives = PIECE_CHOICES.filter(candidate => !pieces.includes(candidate));
      const candidates = [part, ...alternatives.slice(placed, placed + 2)];
      const offset = (placed + 1) % candidates.length;
      options.replaceChildren(...[...candidates.slice(offset), ...candidates.slice(0, offset)].map(piece => {
        const button = h('button', {
          type: 'button', 'data-part': piece, 'aria-pressed': 'false', onclick: (event) => {
            selection(piece);
            if (event.detail === 0) target.focus({ preventScroll: true });
          },
        }, pic(68, (ctx, size) => paintCraftPiece(ctx, piece, size)), t(`workshop.piece.${piece}`));
        bindDrag(button, piece);
        return button;
      }));
    } else {
      options.replaceChildren();
    }
    const decorate = needsPart ? null : h('div', { class: 'workshop-decorate' },
      h('div', { class: 'workshop-swatches', role: 'group', 'aria-label': t('workshop.colours') }, ...COLOURS.map((name, i) =>
        h('button', { type: 'button', 'aria-label': t(`workshop.colour.${name}`), 'aria-pressed': String(i === colour),
          style: `--paint:${CRAFT_COLOURS[i]}`, onclick: () => apply('colour', name) }))),
      h('div', { class: 'workshop-swatches', role: 'group', 'aria-label': t('workshop.stamps') }, ...CRAFT_STAMPS.map((name, i) =>
        h('button', { type: 'button', 'aria-label': t(`workshop.stamp.${name}`), 'aria-pressed': String(i === stamp),
          onclick: () => apply('stamp', name) }, pic(34, (ctx, size) => paintCraftStamp(ctx, i, size), null)))));
    const back = () => { close(); openWorkshop(app); };
    const actions = h('div', { class: 'adventure-actions' },
      !needsPart && !finished ? action('workshop.save', () => apply('finish'), 'heart') : null,
      id === 'boat' && finished ? action(launched ? 'workshop.return_launch' : 'workshop.go_launch', () => {
        close(); app.cmd('goto boat_launch');
      }, 'map') : null,
      action('workshop.back', back),
      action('puzzle.replay', () => speak(app, promptKey), 'voice'));
    body.replaceChildren(h('p', { class: 'adventure-instruction' }, t(promptKey)), board, options, ...(decorate ? [decorate] : []), status, actions);
    const retained = restoreFocus && [...(decorate?.querySelectorAll('button') || [])]
      .find(button => button.getAttribute('aria-label') === restoreFocus);
    (retained || options.firstElementChild || decorate?.querySelector('button') || actions.firstElementChild)?.focus({ preventScroll: true });
    if (lastPrompt !== promptKey) speak(app, promptKey);
    lastPrompt = promptKey;
  }
  render();
}

export function openBoatLaunch(app) {
  const boat = workshopState(app).projects.find(project => project.id === 'boat');
  const body = h('div', { class: 'adventure-body' });
  const close = panel(app, 'workshop.launch', body);
  const status = h('p', { class: 'adventure-instruction', role: 'status' });
  const button = boat?.finished ? action('workshop.float', () => {
    if (app.cmd('workshop launch').trim() === 'ok') {
      close();
      app.say(t('workshop.floating'), { key: 'workshop.floating', speaker: BEAVER, above: true });
    } else status.textContent = t('workshop.wait');
  }, 'arrow-right') : action('workshop.go_bench', () => { close(); app.cmd('goto workshop'); }, 'map');
  const key = boat?.finished ? 'workshop.ready' : 'workshop.need_boat';
  body.append(boat?.finished ? thumbnail(boat, 128) : pic(80, (ctx, size) => paintPicture(ctx, 'prop.boat_launch', size)),
    h('div', { class: 'instruction-with-replay' }, h('p', { class: 'adventure-instruction' }, t(key)),
      iconButton('voice', 'puzzle.replay', () => speak(app, key), 'adventure-action')), status, button);
  speak(app, key);
  button.focus({ preventScroll: true });
}
