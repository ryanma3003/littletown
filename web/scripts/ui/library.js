import { h, icon, iconButton, pic, repaint } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture } from '../art/index.js';
import { bookPicture, paintStoryObject, paintStoryScene, shelfPicture, STORY_FIND, STORY_SIZE } from '../art/library.js';

const HAZEL = 'hazel';
const FIRST_WORD = 3;
const FIRST_ORDER = 4;
const FIND = 7;
const DONE = 8;
const BOOK_COLOURS = { lantern: '#9e87ad', seed: '#8da78b' };
const SHELF_COLOURS = { red: '#bf8581', green: '#8ba390', blue: '#8da4bf' };
const WORD_CHOICES = { lantern: ['umbrella', 'lantern', 'puddle'], seed: ['leaf', 'flower', 'seed'] };

function libraryPanel(app, title, body, onClose) {
  const closeButton = iconButton('close', 'ui.close', () => close(), 'close-btn');
  const panel = h('div', { class: 'panel adventure-panel library-panel' }, closeButton, h('h2', {}, title), body);
  const close = app.overlays.push(panel, {
    label: title,
    onClose: () => { app.audio.stopSpeech(); onClose?.(); },
  });
  return close;
}

function libraryState(app) {
  const lines = app.core.cmdLines('library list');
  const books = lines.filter(([kind]) => kind === 'book').map(([, id, stage, ...pages]) => ({ id, stage: +stage, pages }));
  return { books, shelf: +(lines.find(([kind]) => kind === 'shelf')?.[1] || 0) };
}

function action(key, handler, symbol, params) {
  return h('button', { type: 'button', class: 'adventure-action', onclick: handler },
    symbol ? icon(symbol) : null, t(key, params));
}

function pictureChoice(label, paint, handler) {
  return h('button', { type: 'button', onclick: handler }, pic(72, paint), h('span', {}, label));
}

function speak(app, key) {
  app.audio.stopSpeech();
  app.narrateNpc(HAZEL, key);
}

function storyPicture(book, page) {
  const width = STORY_SIZE.w * Math.min(2, window.devicePixelRatio || 1);
  const height = STORY_SIZE.h * width / STORY_SIZE.w;
  const canvas = h('canvas', { width, height, 'aria-hidden': 'true' });
  repaint(canvas, STORY_SIZE.w, ctx => paintStoryScene(ctx, book, page, STORY_SIZE.w, STORY_SIZE.h));
  return canvas;
}

function storyPage(book, current, previous) {
  const page = h('div', { class: 'library-illustration' }, storyPicture(book, current));
  if (previous !== null && previous !== current) {
    const direction = current > previous ? 'forward' : 'backward';
    const sheet = h('div', { class: `library-page-turn ${direction}`, 'aria-hidden': 'true' },
      h('div', { class: 'library-page-front' }, storyPicture(book, previous)),
      h('div', { class: 'library-page-back' }));
    sheet.addEventListener('animationend', () => sheet.remove(), { once: true });
    page.append(sheet);
  }
  return page;
}

export function openLibrary(app) {
  const body = h('div', { class: 'adventure-body' });
  const title = t('library.title');
  const close = libraryPanel(app, title, body);
  const [, friend] = app.core.cmdLines('friends status')[0] || [];
  const companion = friend && friend !== '-' ? friend : null;
  const heading = h('p', { class: 'adventure-instruction' },
    companion ? t('library.together', [`npc.${companion}`]) : t('library.choose'));
  const books = h('div', { class: 'library-books' });
  body.append(heading, books);
  for (const book of libraryState(app).books) {
    const key = `library.book.${book.id}`;
    const button = pictureChoice(t(key), (ctx, size) => bookPicture(ctx, size, BOOK_COLOURS[book.id]), () => {
      close();
      openStory(app, book.id);
    });
    if (book.stage > 0 && book.stage < DONE) button.append(h('small', {}, t('library.continue')));
    books.append(button);
  }
  if (!companion) {
    body.append(action('library.invite', () => {
      close();
      inviteReader(app);
    }, 'heart'));
  }
  books.firstElementChild?.focus({ preventScroll: true });
}

function inviteReader(app) {
  const body = h('div', { class: 'adventure-body' });
  const close = libraryPanel(app, t('library.invite'), body);
  const friends = [['amelia', 'playground'], ['noah', 'playground'], ['sophie', 'pond']];
  const choices = h('div', { class: 'trail-options' }, ...friends.map(([id, place]) =>
    pictureChoice(t(`npc.${id}`), (ctx, size) => paintPicture(ctx, `npc.${id}`, size), () => {
      close();
      app.cmd(`goto ${place}`);
      app.say(t('library.invite_next', [`npc.${id}`]), { picture: `npc.${id}` });
    })));
  body.append(h('p', { class: 'adventure-instruction' }, t('library.invite_tip')), choices);
  choices.firstElementChild.focus({ preventScroll: true });
}

function openStory(app, id) {
  const body = h('div', { class: 'adventure-body' });
  const close = libraryPanel(app, t(`library.book.${id}`), body);
  let page = null;
  let visiblePage = null;
  let justFinished = false;
  const backToBooks = () => { close(); openLibrary(app); };

  function advance(command) {
    const result = app.cmd(command).trim();
    if (result !== 'ok') {
      body.querySelector('[role="status"]').textContent = t(result === 'err retry' ? 'library.retry' : 'library.unavailable');
      speak(app, 'library.retry');
      return;
    }
    page = null;
    justFinished = command.startsWith('library find ');
    render();
  }

  function render() {
    const state = libraryState(app).books.find(book => book.id === id);
    if (!state) return;
    const { stage, pages } = state;
    const status = h('p', { role: 'status', class: 'adventure-instruction' });
    let key;
    const content = h('div', { class: 'adventure-body library-activity' });
    const tools = h('div', { class: 'adventure-actions' });
    const previousPage = visiblePage;
    visiblePage = null;
    if (stage < FIRST_WORD || page !== null) {
      const current = page ?? stage;
      key = `library.page.${id}.${pages[current]}`;
      visiblePage = current;
      content.append(storyPage(id, current, previousPage),
        h('p', { class: 'adventure-instruction' }, t(key)));
      if (current > 0) tools.append(action('library.previous', () => { page = current - 1; render(); }));
      tools.append(action(current === pages.length - 1 ? 'library.play' : 'library.next', () => {
        if (current < stage && current < pages.length - 1) { page = current + 1; render(); }
        else if (stage >= FIRST_WORD) { page = null; render(); }
        else advance(`library page ${id} ${current}`);
      }, 'arrow-right'));
    } else if (stage === FIRST_WORD) {
      key = `library.word.${id}`;
      content.append(h('p', { class: 'adventure-instruction' }, t(key)),
        h('div', { class: 'trail-options' }, ...WORD_CHOICES[id].map(name =>
          pictureChoice(t(`library.object.${name}`), (ctx, size) => paintStoryObject(ctx, name, size),
            () => advance(`library word ${id} ${name}`)))));
      tools.append(action('library.review', () => { page = 0; render(); }, 'book'));
    } else if (stage < FIND) {
      const index = stage - FIRST_ORDER;
      key = ['library.order.first', 'library.order.next', 'library.order.last'][index];
      const completed = pages.slice(0, index);
      const ordered = h('ol', { class: 'library-ordered', 'aria-label': t('library.order.title') },
        ...pages.map((name, n) => h('li', {},
          n < index ? pic(42, (ctx, size) => paintStoryScene(ctx, id, n, size, size * .64))
            : h('span', { 'aria-hidden': 'true' }, String(n + 1)))));
      const cards = [2, 0, 1].filter(n => !completed.includes(pages[n])).map(n =>
        pictureChoice(t(`library.event.${pages[n]}`), (ctx, size) => paintStoryScene(ctx, id, n, size, size * .86),
          () => advance(`library order ${id} ${pages[n]}`)));
      content.append(h('p', { class: 'adventure-instruction' }, t(key)), ordered, h('div', { class: 'trail-options' }, ...cards));
      tools.append(action('library.review', () => { page = 0; render(); }, 'book'));
    } else if (stage === FIND) {
      key = `library.find.${id}`;
      const { page: picturePage, spots } = STORY_FIND[id];
      const { w, h: height } = STORY_SIZE;
      content.append(h('p', { class: 'adventure-instruction', tabindex: '-1' }, t(key)),
        h('div', { class: 'library-illustration library-hidden-picture' }, storyPicture(id, picturePage),
          ...spots.map(([name, x, y, width, spotHeight]) => h('button', {
            type: 'button',
            'aria-label': t(`library.object.${name}`),
            style: `left:${x / w * 100}%;top:${y / height * 100}%;width:${width / w * 100}%;height:${spotHeight / height * 100}%`,
            onclick: () => advance(`library find ${id} ${name}`),
          }))));
    } else {
      key = justFinished ? 'library.done' : 'library.completed';
      content.append(pic(93, (ctx, size) => bookPicture(ctx, size, BOOK_COLOURS[id])),
        h('p', { class: 'adventure-instruction' }, t(key)));
      tools.append(action('library.reread', () => advance(`library reread ${id}`), 'book'),
        action('library.back', backToBooks));
    }
    tools.append(action('puzzle.replay', () => speak(app, key), 'voice'));
    body.replaceChildren(content, status, tools);
    body.querySelector(stage === FIND && page === null ? '[tabindex="-1"]' : 'button')?.focus({ preventScroll: true });
    speak(app, key);
  }
  render();
}

export function openLibraryShelf(app) {
  const body = h('div', { class: 'adventure-body' });
  const close = libraryPanel(app, t('library.shelf.title'), body);
  const colors = ['red', 'green', 'blue'];
  function render() {
    const { shelf } = libraryState(app);
    const status = h('p', { role: 'status', class: 'adventure-instruction' });
    const done = shelf === colors.length;
    body.replaceChildren(h('p', { class: 'adventure-instruction' }, t(done ? 'library.shelf.done' : 'library.shelf.ask')));
    if (!done) {
      const name = colors[shelf];
      body.append(pic(78, (ctx, size) => bookPicture(ctx, size, SHELF_COLOURS[name])),
        h('p', { class: 'adventure-instruction' }, t(`library.colour.${name}`)),
        h('div', { class: 'trail-options' }, ...['green', 'blue', 'red'].map(choice =>
          pictureChoice(t(`library.colour.${choice}`), (ctx, size) => shelfPicture(ctx, size, SHELF_COLOURS[choice]), () => {
            if (app.cmd(`library shelve ${choice}`).trim() === 'ok') render();
            else status.textContent = t('library.shelf.retry');
          }))), status);
    } else {
      body.append(action('ui.close', close));
    }
    body.querySelector('button')?.focus({ preventScroll: true });
    speak(app, done ? 'library.shelf.done' : 'library.shelf.ask');
  }
  render();
}
