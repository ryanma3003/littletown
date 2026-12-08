import { h, icon, iconButton, pic } from './dom.js';
import { canHearAnimal } from '../soundscape.js';
import { t } from '../i18n.js';
import { paintPicture } from '../art/index.js';
import { trailButterfly, trailFlower, trailLeaf } from '../art/trail.js';

const PATTERNS = ['bands', 'spots', 'edges'];
const COLOURS = ['orange', 'blue', 'yellow'];

function trailPanel(app, title, body) {
  const closeButton = iconButton('close', 'ui.close', () => close(), 'close-btn');
  const panel = h('div', { class: 'panel adventure-panel trail-panel' }, closeButton, h('h2', {}, title), body);
  const close = app.overlays.push(panel, {
    label: title,
    onClose: () => {
      app.audio.stopSpeech();
      app.soundscape.stopAnimal();
    },
  });
  return close;
}

function choice(label, painter, handler) {
  return h('button', { type: 'button', onclick: handler }, pic(70, painter), h('span', {}, label));
}

export function trailAlbum(app, compact = false) {
  const album = app.core.cmdLines('trail album');
  const notes = album.filter(([kind]) => kind === 'butterfly');
  const saved = notes.filter(([, , known]) => known === '1').length;
  const hasLeaf = album.some(([kind, value]) => kind === 'leaf' && value === '1');
  return h('section', { class: compact ? 'fish-album trail-album-compact' : 'fish-album', 'aria-label': t('trail.album') },
    h('p', {}, t('trail.count', [String(saved), String(notes.length)])),
    h('div', { class: 'fish-album-grid' }, ...notes.map(([, id, known, pattern, colour]) =>
      known === '1' ? h('article', { class: 'fish-page' },
        pic(105, (ctx, size) => trailButterfly(ctx, id, size)),
        h('h3', {}, t(`trail.butterfly.${id}`)),
        compact ? null : h('p', {}, t(`trail.pattern.${pattern}`), ' · ', t(`trail.colour.${colour}`)))
        : h('article', { class: 'fish-page' },
          pic(105, (ctx, size) => paintPicture(ctx, 'sticker-slot', size)), h('p', {}, t('trail.undiscovered'))))),
    hasLeaf && !compact ? h('article', { class: 'trail-leaf-note' },
      pic(66, (ctx, size) => trailLeaf(ctx, size)), h('p', {}, t('trail.leaf.saved'))) : null);
}

export function openTrailPreview(app, id, known) {
  const key = known ? `trail.fact.${id}` : 'trail.preview';
  const speak = () => app.narrateNpc('sophie', key);
  const body = h('div', { class: 'adventure-body' },
    pic(118, (ctx, size) => trailButterfly(ctx, id, size)),
    h('p', { class: 'adventure-instruction' }, t(key)),
    iconButton('voice', 'puzzle.replay', speak, 'adventure-action'));
  trailPanel(app, t(known ? `trail.butterfly.${id}` : 'trail.observe'), body);
  speak();
}

export function openTrailMatch(app, adventure, prop, id) {
  const entry = app.core.cmdLines('trail album').find(([kind, name]) => kind === 'butterfly' && name === id);
  if (!entry) return;
  const [, , , pattern, colour] = entry;
  const title = t('trail.observe');
  const body = h('div', { class: 'adventure-body' });
  const close = trailPanel(app, title, body);
  const status = h('p', { role: 'status', class: 'adventure-instruction' });
  const specimen = pic(116, (ctx, size) => trailButterfly(ctx, id, size));
  const prompt = h('h3', { class: 'trail-prompt' });
  let key;
  const speak = () => app.narrateNpc('sophie', key);
  const options = h('div', { class: 'trail-options' });
  const setQuestion = (question, answers) => {
    key = question;
    prompt.textContent = t(key);
    options.replaceChildren(...answers);
    options.firstElementChild.focus({ preventScroll: true });
    speak();
  };

  const chooseColour = (answer) => {
    if (answer !== colour) { status.textContent = t('trail.colour.retry'); return; }
    if (app.cmd(`adventure observe ${adventure} ${prop}:${pattern}:${answer}`).trim() !== 'ok') {
      status.textContent = t('trail.unavailable');
      return;
    }
    body.replaceChildren(specimen,
      h('h3', { class: 'trail-prompt' }, t(`trail.butterfly.${id}`)),
      h('p', { class: 'adventure-instruction', role: 'status' }, t('trail.saved')),
      h('p', { class: 'adventure-instruction' }, t(`trail.fact.${id}`)),
      h('button', { type: 'button', class: 'adventure-action', onclick: close }, t('ui.close')));
    body.querySelector('button').focus({ preventScroll: true });
    app.narrateNpc('sophie', 'trail.saved');
  };
  const choosePattern = (answer) => {
    if (answer !== pattern) { status.textContent = t('trail.pattern.retry'); return; }
    status.textContent = '';
    setQuestion('trail.colour.ask', COLOURS.map((name) => choice(t(`trail.colour.${name}`), (ctx, size) => {
      trailButterfly(ctx, name, size, { pattern: 'plain' });
    }, () => chooseColour(name))));
  };
  body.append(specimen, h('div', { class: 'instruction-with-replay' }, prompt,
    iconButton('voice', 'puzzle.replay', speak, 'adventure-action')), options, status);
  setQuestion('trail.pattern.ask', PATTERNS.map(name =>
    choice(t(`trail.pattern.${name}`), (ctx, size) => trailButterfly(ctx, id, size, { pattern: name, neutral: true }),
      () => choosePattern(name))));
}

export function openTrailSpot(app, id, prop) {
  const body = h('div', { class: 'adventure-body' });
  const close = trailPanel(app, t(`trail.${id}.title`), body);
  const status = h('p', { role: 'status', class: 'adventure-instruction' });
  const options = h('div', { class: 'trail-options' });
  const paint = id === 'leaf' ? trailLeaf : trailFlower;
  const specimen = id === 'bird'
    ? pic(91, (ctx, size) => paintPicture(ctx, 'prop.trail_bird', size))
    : pic(91, (ctx, size) => paint(ctx, size));
  let key = `trail.${id}.ask`;
  const sound = id === 'bird' && canHearAnimal(app.settings, app.soundscape, 'bird');
  if (id === 'bird' && !sound) key = 'trail.bird.picture';
  const speak = () => {
    app.soundscape.stopAnimal();
    app.narrateNpc('sophie', key);
  };
  const prompt = h('p', { class: 'adventure-instruction' }, t(key));
  const preview = id === 'bird' ? h('div', {
    role: 'img', 'aria-label': t('trail.bird.description'),
  }, specimen) : specimen;
  body.append(preview, h('div', { class: 'instruction-with-replay' }, prompt,
    iconButton('voice', 'puzzle.replay', speak, 'adventure-action')));
  if (id === 'bird') {
    const listen = h('button', { type: 'button', class: 'adventure-action',
      onclick: () => {
        app.audio.stopSpeech();
        app.soundscape.animal('bird', { lesson: true });
      } }, icon('voice'), t('trail.bird.listen'));
    if (sound) body.append(listen);
    options.replaceChildren(...['bird', 'duck', 'frog'].map(animal =>
      choice(t(`trail.animal.${animal}`), (ctx, size) => paintPicture(ctx, `animal.${animal}`, size),
        () => {
          if (animal === 'bird') {
            key = 'trail.bird.fact';
            status.textContent = t(key);
            speak();
          } else {
            status.textContent = t(sound ? 'trail.bird.retry' : 'trail.picture.retry');
          }
        })));
    if (sound) listen.focus({ preventScroll: true });
  } else {
    const names = id === 'leaf' ? ['round', 'lobed', 'pointed'] : ['daisy', 'bluebell', 'poppy'];
    options.replaceChildren(...names.map(name =>
      choice(t(`trail.${id}.${name}`), (ctx, size) => paint(ctx, size, name), () => {
        if (name !== (id === 'leaf' ? 'lobed' : 'poppy')) { status.textContent = t('trail.picture.retry'); return; }
        key = `trail.${id}.fact`;
        status.textContent = t(key);
        speak();
        if (id === 'leaf') {
          const collect = h('button', { type: 'button', class: 'adventure-action', onclick: () => {
            if (app.cmd(`trail leaf ${prop}`).trim() === 'ok') {
              options.replaceChildren(h('button', { type: 'button', class: 'adventure-action', onclick: close }, t('ui.close')));
              options.firstElementChild.focus({ preventScroll: true });
              status.textContent = t('trail.leaf.saved');
            }
          } }, t('trail.leaf.collect'));
          options.replaceChildren(collect);
          collect.focus({ preventScroll: true });
        }
      })));
  }
  body.append(options, status);
  speak();
}
