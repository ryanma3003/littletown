import { h, icon, iconButton, pic } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture } from '../art/index.js';
import { paintNpc, paintSeatedPlayer } from '../art/characters.js';
import { trailAlbum } from './discovery.js';
import { trackArt } from '../art/raster.js';

export function adventureState(app, id) {
  const lines = app.core.cmdLines(id ? `adventure state ${id}` : 'adventure active');
  const [kind, key, status, owner, reward] = lines[0] || [];
  if (kind !== 'adventure') return null;
  const [, step, scene, place, target, rejoin, stepKind] = lines.find(row => row[0] === 'step') || [];
  const holding = lines.find(row => row[0] === 'hands')?.[1] === '1';
  const items = lines.filter(row => row[0] === 'item')
    .map(([, name, count, need, art]) => ({ name, count: +count, need: +need, art }));
  const [, produce, sorted, total] = lines.find(row => row[0] === 'sorting') || [];
  return { id: key, status, owner, reward, step, stepKind, scene, place, target, holding,
    rejoin: rejoin === '1', items, sort: produce ? { produce, sorted: +sorted, total: +total } : null };

}

function itemArt(app, item) {
  if (item.art === 'ingredient') return `ingredient.${item.name}`;
  const recipe = app.recipes.find(r => r.id === item.name);
  if (!recipe) return 'container.board';
  return `dish.${recipe.container}.${recipe.ingredients.join('+')}.${recipe.steps.join('+') || '-'}`;
}

function basket(app, state) {
  const label = state.id === 'market_morning' ? 'adventure.market_morning.basket' : 'adventure.basket';
  return h('section', { class: 'adventure-basket', 'aria-label': t(label) },
    ...state.items.map(item => {
      const key = itemArt(app, item);
      return h('article', { class: 'adventure-item' },
        h('h3', {}, t(`${item.art}.${item.name}`)),
        h('div', { class: 'adventure-items' }, ...Array.from({ length: Math.min(6, item.need) }, (_, i) =>
          pic(42, (ctx, size) => paintPicture(ctx, key, size), i < item.count ? '' : 'empty-item'))),
        h('p', {}, t('adventure.count', [String(item.count), String(item.need)])));
    }));
}

function voice(app, state, part) {
  app.narrateNpc(state.owner, `adventure.${state.id}.${part}`);
}

function openPanel(app, title, body) {
  const panel = h('div', { class: 'panel adventure-panel' },
    iconButton('close', 'ui.close', () => close(), 'close-btn'),
    h('h2', {}, title), body);
  const close = app.overlays.push(panel, { label: title, onClose: () => app.audio.stopSpeech() });
  return close;
}

function button(key, handler, symbol, params) {
  return h('button', { type: 'button', class: 'adventure-action', onclick: handler }, symbol ? icon(symbol) : null, t(key, params));
}

export function openAdventureGuide(app, id) {
  const state = adventureState(app, id);
  if (!state) return;
  const title = t(`adventure.${state.id}.title`);
  const done = state.status === 'done';
  const part = done ? 'done' : state.step || 'invite';
  const body = h('div', { class: 'adventure-body' });
  const close = openPanel(app, title, body);
  const instruction = `adventure.${state.id}.${part}`;
  const market = state.id === 'market_morning';
  const trail = state.id === 'butterfly_trail';
  const active = state.status === 'active';
  const findingFriend = state.stepKind === 'with';
  const navigate = active && state.place;
  const routeKey = findingFriend ? 'adventure.find_friend'
    : app.scene === state.scene && state.stepKind === 'pack'
      ? (state.holding ? 'adventure.find_basket' : 'adventure.find_counter')
      : app.scene === state.scene && ['collect', 'share', 'sort', 'deliver', 'observe'].includes(state.stepKind)
        ? `adventure.find.${state.target}` : 'map.go';
  const guide = () => { close(); app.cmd(`adventure guide ${state.id}`); };
  body.append(
    pic(76, (ctx, size) => paintPicture(ctx, `npc.${state.owner}`, size), 'adventure-portrait'),
    h('p', { class: 'adventure-instruction' }, t(instruction)),
    trail ? trailAlbum(app, true) : done ? (market ? marketBasketPicture() : sharedMealPicture(app, state)) : basket(app, state),
    h('div', { class: 'adventure-actions' },
      navigate ? button(routeKey, guide, 'map',
        [findingFriend ? `npc.${state.target}` : `place.${state.place}`]) : null,
      done && market ? button('adventure.market_morning.bakery', () => { close(); app.cmd('goto bakery'); }, 'map') : null,
      button('puzzle.replay', () => voice(app, state, part), 'voice'),
      active ? button('adventure.pause', () => { app.cmd(`adventure pause ${state.id}`); close(); }) : null),
  );
  voice(app, state, part);
}

function sharedMealPicture(app, state) {
  const canvas = h('canvas', { class: 'adventure-memory', width: 360, height: 196, 'aria-hidden': 'true' });
  const draw = () => paintSharedMeal(canvas.getContext('2d'), app, state);
  trackArt(draw, draw);
  return canvas;
}

function paintSharedMeal(ctx, app, state) {
  ctx.fillStyle = '#dcead1';
  ctx.fillRect(0, 0, 360, 196);
  ctx.fillStyle = '#9ccbd0';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(360, 0);
  ctx.lineTo(360, 49);
  ctx.bezierCurveTo(238, 23, 172, 96, 0, 62);
  ctx.fill();
  for (const [x, y, r] of [[28, 29, 14], [186, 24, 23], [288, 40, 18]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, r, 2.5, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#eef5e6';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.fillStyle = '#f5e4e0';
  ctx.fillRect(46, 111, 268, 66);
  ctx.fillStyle = '#d8887c57';
  for (let x = 50; x < 314; x += 24) ctx.fillRect(x, 111, 11, 66);
  for (let y = 111; y < 177; y += 22) ctx.fillRect(46, y, 268, 11);

  ctx.save(); ctx.translate(83, 154); ctx.scale(1.27, 1.27);
  paintSeatedPlayer(ctx, app.outfit, 0); ctx.restore();
  ctx.save(); ctx.translate(274, 154); ctx.scale(1.28, 1.28);
  paintNpc(ctx, state.owner, 0, 10, 0); ctx.restore();
  ctx.save(); ctx.translate(160, 100);
  paintPicture(ctx, 'prop.picnic_pack', 40); ctx.restore();
  for (const [i, item] of state.items.entries()) {
    const size = item.art === 'ingredient' ? 14 : 30;
    for (const x of [125, 235]) {
      ctx.save(); ctx.translate(x - size / 2 + (i === 0 ? -13 : 5), 152 - size / 2);
      paintPicture(ctx, itemArt(app, item), size); ctx.restore();
    }
  }
}

export function openAdventureShare(app, id, prop) {
  const state = adventureState(app, id);
  if (!state || state.status !== 'active') return;
  if (state.rejoin) { openAdventureGuide(app, id); return; }
  const title = t(`adventure.${id}.title`);
  const body = h('div', { class: 'adventure-body' });
  const error = h('p', { role: 'status', class: 'adventure-instruction' });
  const close = openPanel(app, title, body);
  const share = button('adventure.share', () => {
    const result = app.cmd(`adventure share ${id} ${prop}`).trim();
    if (result.startsWith('err ')) {
      error.textContent = t(`adventure.hint.${result.split(' ')[1]}`);
      return;
    }
    body.replaceChildren(
      h('p', { role: 'status', class: 'adventure-instruction' }, t(`adventure.${id}.done`)),
      sharedMealPicture(app, state),
      button('ui.close', close),
    );
    body.querySelector('button').focus({ preventScroll: true });
    voice(app, state, 'done');
  }, 'heart');
  body.append(
    pic(86, (ctx, size) => paintPicture(ctx, `prop.${state.target}`, size)),
    h('p', { class: 'adventure-instruction' }, t('adventure.share_ready')),
    basket(app, state), error, share,
  );
  share.focus({ preventScroll: true });
}

function marketBasketPicture() {
  return pic(96, (ctx, size) => paintPicture(ctx, 'prop.market_delivery', size));
}

export function openAdventureSort(app, id, prop) {
  let state = adventureState(app, id);
  if (!state?.sort || state.status !== 'active') return;
  const body = h('div', { class: 'adventure-body' });
  const close = openPanel(app, t(`adventure.${id}.sort_title`), body);
  const prompt = h('p', { class: 'adventure-instruction' }, t(`adventure.${id}.sort_match`));
  const card = h('div', { class: 'market-produce' });
  const bins = h('div', { class: 'market-bins' });
  const count = h('p', { class: 'market-count' });
  const status = h('p', { role: 'status', class: 'adventure-instruction' });
  const drawProduce = () => {
    const { produce, sorted, total } = state.sort;
    card.replaceChildren(
      pic(82, (ctx, size) => paintPicture(ctx, `ingredient.${produce}`, size)),
      h('strong', {}, t(`ingredient.${produce}`)),
    );
    count.textContent = t('adventure.count', [String(sorted), String(total)]);
  };
  const pick = (choice) => {
    const result = app.cmd(`adventure sort ${id} ${prop}:${choice}`).trim();
    if (result !== 'ok') {
      const reason = result.split(' ')[1];
      status.textContent = t(reason === 'sort_again' ? `adventure.${id}.sort_again` : `adventure.${id}.unavailable`);
      return;
    }
    state = adventureState(app, id);
    if (state?.sort) {
      drawProduce();
      status.textContent = t(`adventure.${id}.sort_progress`, [
        `ingredient.${state.sort.produce}`, String(state.sort.sorted), String(state.sort.total),
      ]);
      return;
    }
    body.replaceChildren(
      marketBasketPicture(),
      h('p', { role: 'status', class: 'adventure-instruction' }, t(`adventure.${id}.packed`)),
      button(`adventure.find.market_delivery`, () => { close(); app.cmd(`adventure guide ${id}`); }, 'map'),
    );
    body.querySelector('button').focus({ preventScroll: true });
    if (state) voice(app, state, 'packed');
  };
  drawProduce();
  for (const { name } of state.items) {
    bins.append(h('button', { type: 'button', onclick: () => pick(name) },
      pic(72, (ctx, size) => paintPicture(ctx, `ingredient.${name}`, size)),
      t(`ingredient.${name}`),
    ));
  }
  body.append(prompt, card, bins, count, status);
  bins.firstElementChild.focus({ preventScroll: true });
  voice(app, state, 'sort_match');
}

export function openAdventureDelivery(app, id, prop) {
  const state = adventureState(app, id);
  if (state?.stepKind !== 'deliver' || state.status !== 'active') return;
  const body = h('div', { class: 'adventure-body' });
  const close = openPanel(app, t(`adventure.${id}.title`), body);
  const status = h('p', { role: 'status', class: 'adventure-instruction' });
  const deliver = button(`adventure.${id}.give`, () => {
    const result = app.cmd(`adventure deliver ${id} ${prop}`).trim();
    if (result !== 'ok') {
      status.textContent = t(result === 'err supplies' ? 'adventure.hint.supplies' : `adventure.${id}.unavailable`);
      return;
    }
    body.replaceChildren(
      marketBasketPicture(),
      h('p', { role: 'status', class: 'adventure-instruction' }, t(`adventure.${id}.done`)),
      button('ui.close', close),
    );
    body.querySelector('button').focus({ preventScroll: true });
    voice(app, state, 'done');
  }, 'heart');
  body.append(
    marketBasketPicture(),
    h('p', { class: 'adventure-instruction' }, t(`adventure.${id}.deliver`)),
    basket(app, state), status, deliver,
  );
  deliver.focus({ preventScroll: true });
  voice(app, state, 'deliver');
}
