import { roundRect } from './palette.js';
import { paintNoahWithUmbrella, paintNpc } from './characters.js';
import { paintSeedStory } from './friends.js';

const INK = '#66525e';
export const STORY_SIZE = { w: 320, h: 188 };
export const STORY_FIND = {
  lantern: { page: 2, spots: [['umbrella', 242, 61, 70, 65], ['lantern', 183, 79, 34, 48], ['puddle', 32, 146, 82, 28]] },
  seed: { page: 1, spots: [['can', 224, 77, 63, 56], ['leaf', 126, 92, 52, 36], ['flower', 34, 96, 57, 63]] },
};

function box(ctx, x, y, w, h, radius, color, edge) {
  ctx.beginPath(); roundRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = color; ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1.7; ctx.stroke(); }
}

function oval(ctx, x, y, rx, ry, color, edge) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1.7; ctx.stroke(); }
}

function stroke(ctx, color, width, path) {
  ctx.beginPath(); path(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}

export function bookPicture(ctx, size, color) {
  ctx.save(); ctx.scale(size / 64, size / 64);
  box(ctx, 14, 8, 39, 50, 4, '#f7edd0', INK);
  box(ctx, 11, 5, 39, 48, 4, color, INK);
  box(ctx, 18, 14, 24, 20, 3, '#f5e4bd', INK);
  stroke(ctx, '#fff0ce', 1.4, () => { ctx.moveTo(16, 57); ctx.lineTo(47, 57); });
  ctx.restore();
}

export function shelfPicture(ctx, size, color) {
  ctx.save(); ctx.scale(size / 64, size / 64);
  box(ctx, 9, 7, 46, 48, 4, '#ab7b61', INK);
  box(ctx, 14, 13, 36, 32, 2, '#d1aa85');
  box(ctx, 23, 15, 18, 26, 3, color, INK);
  box(ctx, 7, 45, 50, 9, 2, '#e0b896', INK);
  ctx.restore();
}

function umbrellaCanopy(ctx) {
  ctx.beginPath(); ctx.moveTo(-25, 0); ctx.quadraticCurveTo(-19, -22, 0, -23);
  ctx.quadraticCurveTo(20, -22, 25, 0);
  ctx.quadraticCurveTo(16, -5, 8, 1); ctx.quadraticCurveTo(0, -4, -8, 1);
  ctx.quadraticCurveTo(-16, -5, -25, 0); ctx.closePath();
  ctx.fillStyle = '#b181a4'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.7; ctx.stroke();
}

function noahUmbrella(ctx, hand, brimY) {
  const { x, y } = hand;
  stroke(ctx, INK, 1.7, () => {
    ctx.moveTo(x, brimY - 7);
    ctx.lineTo(x, y + 5);
    ctx.quadraticCurveTo(x + 3, y + 11, x + 7, y + 5);
  });
  ctx.save(); ctx.translate(x, brimY); ctx.scale(1.35, 1.08);
  umbrellaCanopy(ctx);
  stroke(ctx, '#996b8e', .85, () => {
    ctx.moveTo(0, -22); ctx.quadraticCurveTo(-7, -17, -8, 0);
    ctx.moveTo(0, -22); ctx.quadraticCurveTo(7, -17, 8, 0);
  });
  ctx.restore();
}

function storyObject(ctx, id) {
  if (id === 'lantern') {
    box(ctx, -10, -11, 20, 20, 3, '#f8cf80', INK);
    box(ctx, -13, -14, 26, 5, 2, '#8f6a64', INK);
    box(ctx, -13, 8, 26, 5, 2, '#8f6a64', INK);
    stroke(ctx, INK, 1.8, () => { ctx.moveTo(-5, -15); ctx.quadraticCurveTo(0, -25, 5, -15); });
    stroke(ctx, '#ffeaba', 2.4, () => { ctx.moveTo(-5, -5); ctx.lineTo(-5, 4); });
  } else if (id === 'umbrella') {
    umbrellaCanopy(ctx);
    stroke(ctx, INK, 1.8, () => {
      ctx.moveTo(0, -5); ctx.lineTo(0, 19); ctx.quadraticCurveTo(3, 27, 9, 21);
    });
  } else if (id === 'puddle') {
    oval(ctx, 0, 3, 38, 9, '#9ec3cd');
    oval(ctx, -8, 2, 16, 3, '#bedce0');
    stroke(ctx, '#e6eff2', 1.4, () => { ctx.moveTo(3, 6); ctx.quadraticCurveTo(11, 8, 23, 5); });
  } else if (id === 'leaf') {
    ctx.beginPath(); ctx.moveTo(-14, 6); ctx.quadraticCurveTo(-18, -12, 17, -13); ctx.quadraticCurveTo(10, 12, -14, 6);
    ctx.fillStyle = '#8aa87f'; ctx.fill(); ctx.strokeStyle = '#5f7f58'; ctx.stroke();
    stroke(ctx, '#5f7f58', 1.55, () => { ctx.moveTo(-19, 11); ctx.quadraticCurveTo(-4, -.5, 12, -9); });
  } else if (id === 'seed') {
    ctx.rotate(-.42);
    oval(ctx, 0, 0, 12, 8, '#ba8c62', '#886544');
    stroke(ctx, '#e5be8d', 1.6, () => { ctx.moveTo(-6, 0); ctx.quadraticCurveTo(0, -5, 6, -3); });
  } else if (id === 'can') {
    stroke(ctx, '#7598a4', 2.7, () => { ctx.moveTo(8, -9); ctx.bezierCurveTo(23, -16, 22, 10, 9, 7); });
    stroke(ctx, '#7598a4', 4.5, () => { ctx.moveTo(-10, 5); ctx.lineTo(-23, -7); });
    box(ctx, -13, -10, 24, 22, 4, '#9dbcc7', '#5f7b8e');
    oval(ctx, -23, -7, 4.8, 3.1, '#b6d0d5', '#5f7b8e');
  } else if (id === 'flower') {
    stroke(ctx, '#668461', 2, () => { ctx.moveTo(0, 18); ctx.quadraticCurveTo(-4, 10, 0, 0); });
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * .4;
      oval(ctx, Math.cos(a) * 8, Math.sin(a) * 8 - 5, 6, 5, '#eccb77', '#ba965e');
    }
    oval(ctx, 0, -5, 4.3, 4.3, '#c18e57');
  }
}

export function paintStoryObject(ctx, id, size) {
  ctx.save();
  ctx.translate(size / 2, size / 2);
  const scale = size / (id === 'puddle' ? 88 : 59);
  ctx.scale(scale, scale);
  storyObject(ctx, id);
  ctx.restore();
}

function objectAt(ctx, id, x, y, scale = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  storyObject(ctx, id); ctx.restore();
}

function lanternScene(ctx, page) {
  box(ctx, 0, 0, 320, 188, 0, page === 2 ? '#aeb8d1' : '#a7b5cc');
  for (const [x, y, rx] of [[40,35,52],[121,27,54],[280,31,64]]) {
    oval(ctx, x, y, rx, 12, '#c7d0dc');
    oval(ctx, x, y - 6, rx * .63, 15, '#c7d0dc');
  }
  box(ctx, 0, 122, 320, 66, 0, '#a6b89c');
  box(ctx, 0, 147, 320, 41, 0, '#cbb79e');
  for (let i = 0; i < 24; i++) {
    const x = (i * 71 + 7) % 322, y = (i * 37 + 9) % 115;
    stroke(ctx, '#e2e8ed', 1.35, () => { ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 9); });
  }
  objectAt(ctx, 'puddle', 74, 157, .94);
  for (const x of [134, 210]) {
    box(ctx, x - 4, 72, 8, 70, 2, '#a97f65', INK);
    oval(ctx, x, 72, 6, 4, '#c89d78', INK);
  }
  if (page !== 2) {
    for (const y of [107, 126]) box(ctx, 138, y, 68, 6, 2, '#bf9776', INK);
  }
  if (page > 0) {
    const light = ctx.createRadialGradient(198, 105, 2, 198, 105, 46);
    light.addColorStop(0, '#ffe49db0'); light.addColorStop(1, '#ffe49d00');
    ctx.fillStyle = light; ctx.fillRect(152, 59, 92, 92);
    stroke(ctx, INK, 2, () => { ctx.moveTo(210, 82); ctx.lineTo(196, 82); ctx.lineTo(196, 89); });
    objectAt(ctx, 'lantern', 196, 104);
  } else {
    objectAt(ctx, 'lantern', 128, 125, .84);
  }
  ctx.save(); ctx.translate(page === 2 ? 153 : 105, 151); ctx.scale(.86, .86);
  paintNpc(ctx, 'amelia', page === 0 ? 2 : 0, 0, 0); ctx.restore();
  if (page === 2) {
    ctx.save(); ctx.translate(260, 153); ctx.scale(.88, .88);
    paintNoahWithUmbrella(ctx, noahUmbrella);
    ctx.restore();
  }
}

function seedScene(ctx, page) {
  box(ctx, 0, 0, 320, 188, 0, '#ecedda');
  ctx.save(); ctx.translate(78, 5); paintSeedStory(ctx, 172, page); ctx.restore();
  if (page === 1) {
    objectAt(ctx, 'flower', 61, 123, 1);
    objectAt(ctx, 'can', 254, 108, 1.05);
  }
}

export function paintStoryScene(ctx, book, page, w, h) {
  ctx.save();
  ctx.scale(w / STORY_SIZE.w, h / STORY_SIZE.h);
  if (book === 'seed') seedScene(ctx, page);
  else lanternScene(ctx, page);
  ctx.restore();
}
