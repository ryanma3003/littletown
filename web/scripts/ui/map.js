import { trackArt } from '../art/raster.js';
// Town map: a miniature painting of the whole town with big picture buttons for each place.
// Tapping a place walks the child there (leaving the current building first), so nobody gets lost.

import { h, iconButton, pic } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture } from '../art/index.js';
import { TILE, PROP_ART, paintGround, paintProp } from '../art/environment.js';
import { makeCanvas } from '../engine/sprites.js';

const PLACE_ICON = {
  home: 'prop.house_home', bakery: 'prop.house_bakery', school: 'prop.house_school', clinic: 'prop.house_clinic', market: 'prop.house_market', library: 'prop.house_library', workshop: 'prop.house_workshop', boat_launch: 'prop.boat_launch',
  square: 'prop.fountain', playground: 'prop.slide', garden: 'prop.veg_tomato', farmyard: 'animal.hen', pond: 'prop.duck', nature_trail: 'prop.trail_gate',
};
const SCALE = 0.5;
let townImage = null;


function paintTown(scene) {
  const w = scene.w * TILE, hgt = scene.h * TILE;
  const canvas = makeCanvas(Math.ceil(w * SCALE), Math.ceil(hgt * SCALE));
  const g = canvas.getContext('2d');
  g.scale(SCALE, SCALE);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  paintGround(g, 'town', (x, y) => (x < 0 || y < 0 || x >= scene.w || y >= scene.h ? 13 : scene.ground[y][x]), 0, 0, scene.w, scene.h);
  const props = scene.props.filter((p) => p && p.visible && PROP_ART[p.kind]).sort((a, b) => a.y - b.y);
  for (const p of props) {
    g.save();
    g.translate(p.x, p.y);
    paintProp(g, p.kind, p.variant, 0, 0);
    g.restore();
  }
  return canvas;
}

function parseScene(lines) {
  const s = { w: 0, h: 0, ground: [], props: [], places: [] };
  for (const tk of lines) {
    if (tk[0] === 'scene') { s.w = +tk[2]; s.h = +tk[3]; }
    if (tk[0] === 'row') s.ground.push([...tk[1]].map((c) => c.charCodeAt(0) - 97));
    if (tk[0] === 'prop') s.props.push({ kind: tk[2], x: +tk[3], y: +tk[4], visible: tk[5] === '1', variant: tk[6] === '-' ? '' : tk[6] });
    if (tk[0] === 'place') s.places.push({ name: tk[1], tx: +tk[2], ty: +tk[3] });
  }
  return s;
}

export function openMap(app) {
  const scene = parseScene(app.core.cmdLines('scene info town'));

  const view = h('canvas', { width: Math.ceil(scene.w*TILE*SCALE), height: Math.ceil(scene.h*TILE*SCALE), role: 'img', 'aria-label': t('map.title') });
  function draw() {
    townImage = trackArt(() => paintTown(scene),draw);
    view.getContext('2d').drawImage(townImage,0,0);
  }
  if (townImage) view.getContext('2d').drawImage(townImage,0,0);
  else draw();
  const box = h('div', { class: 'mapbox' }, view);
  const pos = (tx, ty) => ({ left: ((tx + 0.5) / scene.w) * 100 + '%', top: ((ty + 0.5) / scene.h) * 100 + '%' });

  let close;
  for (const p of scene.places) {
    const b = h('button', {
      class: 'place',
      'aria-label': t('map.go', [`place.${p.name}`]),
      onclick: () => {
        app.audio.sfx('whoosh');
        close();
        app.cmd(`goto ${p.name}`);
        app.say(t('map.going', [`place.${p.name}`]));
      },
    }, pic(80, (c) => paintPicture(c, PLACE_ICON[p.name] || 'prop.signpost', 80)), h('span', {}, t(`place.${p.name}`)));
    Object.assign(b.style, pos(p.tx, p.ty - 1.2));
    box.append(b);
  }
  // "You are here"
  const here = h('div', { class: 'here', 'aria-hidden': 'true' });
  if (app.scene === 'town') {
    const hd = app.core.header;
    Object.assign(here.style, pos(hd[6] / TILE - 0.5, hd[7] / TILE - 0.5));
  } else {
    const p = scene.places.find((pl) => pl.name === app.scene);
    if (p) Object.assign(here.style, pos(p.tx, p.ty));
  }
  box.append(here);

  const panel = h('div', { class: 'panel map' }, h('h2', { 'data-i18n': 'map.title' }), box);
  panel.prepend(iconButton('close', 'ui.close', () => close(), 'close-btn'));
  close = app.overlays.push(panel, { label: t('map.title') });
  app.say(t('map.hello'), { key: 'map.hello' });
}
