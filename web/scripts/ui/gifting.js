// A pending offer lives only in the current conversation. Rust commits it once.
import { h, icon, iconButton, pic } from './dom.js';
import { t } from '../i18n.js';
import { paintBallPartner } from '../art/characters.js';
import { paintProduce } from '../art/food.js';
import { trackArt } from '../art/raster.js';

function handoff(ctx, look, npc, crop, progress) {
  ctx.clearRect(0, 0, 210, 134);
  // The hands meet halfway, then the recipient draws the produce back.
  const reach = Math.sin(progress * Math.PI);
  function hand(id, x, dir) {
    ctx.save();
    ctx.translate(x, 123);
    const point = paintBallPartner(ctx, id, look, dir, reach);
    ctx.restore();
    return { x: x + point.x, y: 123 + point.y };
  }
  const giver = hand('player', 76, 2);
  const receiver = hand(npc, 133, 3);
  const blend = Math.max(0, Math.min(1, (progress - .35) / .3));
  ctx.save();
  ctx.translate(giver.x + (receiver.x - giver.x) * blend - 8,
    giver.y + (receiver.y - giver.y) * blend - 8);
  paintProduce(ctx, crop, 16);
  ctx.restore();
}

export function openGifting(app, npc) {
  const name = 'npc.' + npc;
  const title = t('gift.title', [name]);
  const message = h('p', { class: 'gift-message', role: 'status' });
  const actions = h('div', { class: 'gift-actions' });
  const canvas = h('canvas', { width: 420, height: 268, class: 'gift-handoff', hidden: true, 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  let offer = null, animation = 0, closed = false;
  const panel = h('div', { class: 'panel gift-panel' },
    iconButton('close', 'ui.close', () => close(), 'close-btn'), h('h2', {}, title), canvas, message, actions);
  const close = app.overlays.push(panel, { label: title, onClose: () => {
    closed = true;
    cancelAnimationFrame(animation);
    if (offer !== null) app.cmd('gift cancel ' + offer);
    app.audio.stopSpeech();
  } });

  function tell(key, params) {
    message.textContent = t(key, params);
    app.narrate(message.textContent, key, undefined, params);
  }
  function choose() {
    const stock = app.core.cmdLines('gift list ' + npc).filter(row => row[0] === 'produce');
    tell(stock.length ? 'gift.choose' : 'gift.empty');
    actions.replaceChildren(...stock.map(([, crop, count]) => {
      const label = t('gift.stock', ['ingredient.' + crop, count]);
      return h('button', { type: 'button', 'data-produce': crop, onclick: () => confirm(crop) },
        pic(56, (c, size) => paintProduce(c, crop, size)), label);
    }));
    actions.firstElementChild?.focus();
  }
  function confirm(crop) {
    tell('gift.confirm', ['ingredient.' + crop, name]);
    actions.replaceChildren(h('button', { type: 'button', class: 'gift-confirm', onclick: () => give(crop) },
      icon('gift'), t('gift.give')), h('button', { type: 'button', onclick: choose }, t('gift.back')));
    actions.firstElementChild.focus();
  }
  function give(crop) {
    if (offer !== null) return;
    const [result, token] = app.cmd('gift offer ' + npc + ' ' + crop).trim().split(' ');
    if (result !== 'offer') { choose(); return; }
    offer = token;
    actions.replaceChildren();
    message.textContent = '';
    canvas.hidden = false;
    const start = performance.now();
    let thanked = false;
    function draw(now) {
      if (closed) return;
      const elapsed = now - start;
      const pose = app.reduceMotion ? Number(elapsed >= 420) : Math.min(1, elapsed / 850);
      const paint = () => handoff(ctx, app.outfit, npc, crop, pose);
      trackArt(paint, () => { if (!closed && pose === 1) paint(); });
      if (!thanked && pose === 1) {
        thanked = true;
        tell('gift.thanks.' + npc, ['ingredient.' + crop]);
      }
      if (elapsed < 1250) { animation = requestAnimationFrame(draw); return; }
      const committed = app.cmd('gift finish ' + offer).startsWith('ok');
      offer = null;
      if (committed) {
        app.saveNow();
        actions.replaceChildren(h('button', { type: 'button', onclick: close }, t('ui.done')));
        actions.firstElementChild.focus();
      } else {
        canvas.hidden = true;
        choose();
      }
    }
    draw(start);
  }
  choose();
}
