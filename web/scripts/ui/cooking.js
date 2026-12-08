// Cooking at Benny's counter. The order card shows what the visitor would like; the child
// drags (or simply taps) ingredients into the bowl/board/pan/pot, uses the tools, and plates
// the food to carry it to the table. Any combination is accepted and celebrated.

import { h, icon, iconButton, pic, repaint } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture, dishId } from '../art/index.js';
import { bitmap } from '../art/raster.js';
import { paintDish } from '../art/food.js';
import { adventureState } from './adventures.js';

const TOOL_CONTACTS = {
  cut: [['chop', 160], ['chop', 480]],
  mix: [['mix', 55]],
  cook: [['boil', 80]],
  fry: [['fry', 80]],
  pour: [['pour', 0]],
};

function parseState(lines) {
  const s = { order: null, dish: null, shelf: [], hints: false, looksLike: null };
  for (const tk of lines) {
    if (tk[0] === 'order' && tk[1] !== '-') s.order = { id: tk[1], container: tk[2], ingredients: tk[3].split(','), steps: tk[4] === '-' ? [] : tk[4].split(',') };
    if (tk[0] === 'dish') s.dish = { container: tk[1], items: tk[2] === '-' ? [] : tk[2].split(','), steps: tk[3] === '-' ? [] : tk[3].split(',') };
    if (tk[0] === 'shelf') s.shelf = tk[1] ? tk[1].split(',') : [];
    if (tk[0] === 'hints') s.hints = tk[1] === '1';
    if (tk[0] === 'looks_like') s.looksLike = tk[1];
    if (tk[0] === 'harvest') s.harvest = tk[1];
  }
  return s;
}

export function openCooking(app) {
  let state = parseState(app.core.cmdLines('cook state'));
  const adventure = adventureState(app);
  const recipeNeed = adventure?.stepKind === 'pack' && adventure.scene === app.scene
    ? adventure.items.find(item => item.art === 'recipe' && item.count < item.need) : null;
  const picnicRecipe = recipeNeed ? app.recipes.find(recipe => recipe.id === recipeNeed.name) : null;
  const WS = 340;
  const work = pic(WS, () => {});
  const workspace = h('div', { class: 'workspace', role: 'img' }, work);
  const shelf = h('div', { class: 'shelf' });
  const tools = h('div', { class: 'tools' });
  const containers = h('div', { class: 'containers', role: 'group', 'aria-label': t('cook.containers') });
  const top = h('div', { class: 'cook-top' });

  const run = (c) => {
    const lines = app.core.cmdLines(c);
    app.flushEvents();
    if (lines.length && lines[0][0] !== 'err') state = parseState(lines);
    return lines;
  };

  const render = () => {
    const d = state.dish;
    repaint(work, WS, (c) => paintDish(c, d.container, d.items, d.steps, WS, { plate: false }));
    workspace.setAttribute('aria-label', t('cook.workspace', [state.looksLike ? `recipe.${state.looksLike}` : 'cook.something']));
    // Order card (what the visitor would like) with ingredient hints for younger children.
    top.replaceChildren();
    const goal = picnicRecipe || state.order;
    if (goal) {
      const o = goal;
      top.append(h('div', { class: 'order-card' },
        pic(110, (c) => paintPicture(c, `dish.${o.container}.${o.ingredients.join('+')}.${o.steps.join('+') || '-'}`, 110)),
        h('div', {},
          picnicRecipe ? h('small', {}, t('adventure.cook_picnic')) : null,
          h('div', {}, t(`recipe.${o.id}`)),
          picnicRecipe || state.hints ? h('div', { class: 'needs' }, ...o.ingredients.map((i) => pic(50, (c) => paintPicture(c, `ingredient.${i}`, 50)))) : null)));
    }
    top.append(containers);
    if (state.harvest) {
      top.append(h('button', {
        class: 'farm-harvest-ingredient',
        disabled: state.harvest === 'added',
        onclick: () => {
          if (run('cook harvest')[0]?.[0] === 'err') return;
          app.soundscape.foley('produce');
          render();
        },
      }, pic(48, (c, size) => paintPicture(c, 'ingredient.carrot', size)),
      t(state.harvest === 'added' ? 'farm.cook.added' : 'farm.cook.add')));
    }
    containers.replaceChildren(...['board', 'bowl', 'pan', 'pot'].map((c) => h('button', {
      class: d.container === c ? 'on' : '',
      'aria-label': t(`container.${c}`),
      'aria-pressed': String(d.container === c),
      onclick: () => {
        if (run(`cook container ${c}`)[0]?.[0] === 'err') return;
        clearUtensil();
        render();
        app.soundscape.foley(c === 'bowl' || c === 'pot' ? 'bowl' : 'produce');
      },
    }, pic(64, (ctx) => paintPicture(ctx, `container.${c}`, 64)))));

    const need = picnicRecipe || (state.hints ? state.order : null);
    shelf.replaceChildren(...state.shelf.map((ing) => {
      const b = h('button', {
        class: need && need.ingredients.includes(ing) && !d.items.includes(ing) ? 'hint' : '',
        'aria-label': t(`ingredient.${ing}`),
      }, pic(92, (c) => paintPicture(c, `ingredient.${ing}`, 92)));
      dragSource(b, ing);
      return b;
    }));

    tools.replaceChildren(
      ...['cut', 'mix', 'cook'].map((tool) => h('button', {
        class: need && need.steps.includes(tool) && !d.steps.includes(tool) && d.items.length ? 'hint' : '',
        'aria-label': t(`tool.${tool}`),
        disabled: d.items.length === 0,
        onclick: () => useTool(tool),
      }, pic(88, (c) => paintPicture(c, `cooktool.${tool}`, 88)))),
    );
  };

  let activeUtensil;
  let activeMotion;
  let contactFrame;
  function clearUtensil() {
    cancelAnimationFrame(contactFrame);
    if (activeMotion) {
      activeMotion.onfinish = null;
      activeMotion.cancel();
    }
    activeUtensil?.remove();
    activeUtensil = activeMotion = null;
    app.soundscape.stopFoley('toolFoley');
  }

  function animateUtensil(action) {
    clearUtensil();
    const overlay = pic(WS, (c) => {
      if (action === 'cook') {
        c.strokeStyle='#cda887';c.lineWidth=4;
        for (const x of [148,170,192]) {
          c.beginPath();c.moveTo(x,155);c.bezierCurveTo(x+10,146,x-9,140,x,127);c.stroke();
        }
      } else {
        const im=bitmap(action==='pour'?'ingredient.milk':'cooktool.'+action);
        if (!im) return;
        c.save();c.translate(168,158);c.rotate(action==='pour' ? -.9 : .48);
        if(action==='mix'){
          c.rotate(Math.PI);c.drawImage(im,0,0,im.width/2,im.height,-11,-51,22,81);
        } else c.drawImage(im,-10,-65,70,70);
        c.restore();
        if(action==='pour'){
          c.strokeStyle='#fff7df';c.lineWidth=4;c.beginPath();
          c.moveTo(153,133);c.quadraticCurveTo(146,153,147,174);c.stroke();
        }
      }
    });
    activeUtensil=overlay;workspace.append(overlay);
    const motion=action==='mix' ? ['translate(-2%,0)','translate(2%,-1%)','translate(2%,1%)','translate(-2%,0)']
      : action==='cut' ? ['translateY(-3%)','translateY(2%)','translateY(-3%)']
      : action==='cook' ? ['translateY(2%)','translateY(-4%)'] : ['rotate(-3deg)','rotate(3deg)'];
    const animation = overlay.animate(motion.map(transform => ({ transform })),
      { duration: action === 'pour' ? 460 : 320, iterations: action === 'pour' ? 1 : 2 });
    activeMotion = animation;
    const contacts = TOOL_CONTACTS[action === 'cook' && state.dish.container === 'pan' ? 'fry' : action];
    let index = 0;
    const update = () => {
      if (activeMotion !== animation) return;
      if (animation.currentTime >= contacts[index][1]) {
        app.soundscape.foley(contacts[index++][0], { scope: 'toolFoley' });
      }
      if (index < contacts.length) contactFrame = requestAnimationFrame(update);
    };
    contactFrame = requestAnimationFrame(update);
    animation.onfinish = clearUtensil;
  }

  const add = (ing) => {
    const r = run(`cook add ${ing}`);
    if (r.length && r[0][0] === 'err') {
      app.say(t('cook.full'), { key: 'cook.full' });
      return;
    }
    if (ing === 'milk') animateUtensil('pour');
    else {
      clearUtensil();
      app.soundscape.foley('produce');
    }
    render();
    if (state.looksLike && state.order && state.looksLike === state.order.id && state.dish.items.length) app.audio.sfx('sparkle');
  };

  const useTool = (tool) => {
    if (run(`cook step ${tool}`)[0]?.[0] === 'err') return;
    animateUtensil(tool);
    render();
  };

  // Drag-and-drop with mouse or touch; a simple tap adds the ingredient too.
  function dragSource(btn, ing) {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const start = { x: e.clientX, y: e.clientY };
      let ghost = null;
      btn.setPointerCapture(e.pointerId);
      const over = (ev) => {
        const r = workspace.getBoundingClientRect();
        return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      };
      const move = (ev) => {
        if (!ghost && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 12) {
          ghost = pic(110, (c) => paintPicture(c, `ingredient.${ing}`, 110), 'drag-ghost');
          document.body.append(ghost);
        }
        if (ghost) {
          ghost.style.left = ev.clientX + 'px';
          ghost.style.top = ev.clientY + 'px';
          workspace.classList.toggle('drop', over(ev));
        }
      };
      const up = (ev) => {
        btn.removeEventListener('pointermove', move);
        btn.removeEventListener('pointerup', up);
        btn.removeEventListener('pointercancel', up);
        workspace.classList.remove('drop');
        if (ghost) {
          ghost.remove();
          if (ev.type === 'pointerup' && over(ev)) add(ing);
        } else if (ev.type === 'pointerup') {
          add(ing);
        }
      };
      btn.addEventListener('pointermove', move);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
    });
    btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); add(ing); } });
  }

  let close;
  const plate = () => {
    if (!state.dish.items.length) {
      app.say(t('cook.empty'), { key: 'cook.empty' });
      return;
    }
    const r = app.core.cmdLines('cook plate');
    if (r[0]?.[0] === 'err') {
      app.say(t('cook.hands_full'), { key: 'cook.hands_full' });
      return;
    }
    app.flushEvents();
    close();
    const looks = r[0] && r[0][1];
    if (looks && looks === picnicRecipe?.id) {
      app.say(t('adventure.hint.pack_meal'), { picture: 'prop.picnic_pack' });
      return;
    }
    const known = looks && looks !== '-';
    const key = known ? 'cook.done' : 'cook.done_new';
    const params = known ? [`recipe.${looks}`] : [];
    app.say(t(key, params), { key, params });
  };

  const panel = h('div', { class: 'panel cook' },
    top,
    h('div', { class: 'cook-mid' },
      workspace,
      h('div', { class: 'cook-side' }, tools,
        iconButton('undo', 'cook.undo', () => { clearUtensil(); run('cook undo'); app.audio.sfx('tap'); render(); }),
        iconButton('trash', 'cook.clear', () => { clearUtensil(); run('cook clear'); app.audio.sfx('whoosh'); render(); }),
        h('button', { class: 'plate-btn', 'aria-label': t('cook.plate'), onclick: plate }, icon('plate')))),
    shelf,
    h('small', { class: 'voice-credit', 'data-i18n': 'audio.narration_credit' }),
  );
  panel.prepend(iconButton('close', 'ui.close', () => close(), 'close-btn'));
  render();
  close = app.overlays.push(panel, {
    label: t('cook.title'),
    onClose: () => { clearUtensil(); app.cmd('cook cancel'); },
  });
  if (picnicRecipe) {
    app.say(t('adventure.cook_recipe', [`recipe.${picnicRecipe.id}`]), { picture: 'prop.picnic_pack' });
  } else if (state.order) {
    const key = 'cook.order';
    const params = [`recipe.${state.order.id}`];
    const picture = dishId(`${state.order.container} ${state.order.ingredients.join(',')} ${state.order.steps.join(',') || '-'}`);
    app.say(t(key, params), { key, params, picture });
  } else app.say(t('cook.free'), { key: 'cook.free' });
}
