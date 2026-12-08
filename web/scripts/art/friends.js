import { paintBallPartner } from './characters.js';
import { roundRect } from './palette.js';

export const PLAY_FRAME = { width: 400, height: 176 };
export const SAND_SLOTS = Array.from({ length: 8 }, (_, i) =>
  ({ x: 78 + (i % 4) * 81, y: i < 4 ? 136 : 84 }));
const INK = '#765b55';

function shape(ctx, fill, path, line = INK, width = 1.3) {
  ctx.beginPath();
  path();
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function oval(ctx, x, y, rx, ry, fill, ink = null) {
  shape(ctx, fill, () => ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2), ink);
}

function leaf(ctx, c, variant) {
  shape(ctx, c, () => {
    ctx.moveTo(-11, 11);
    if (variant === 1) {
      ctx.bezierCurveTo(-14, -1, -5, -10, 8, -14);
      ctx.bezierCurveTo(11, -6, 14, 6, -11, 11);
    } else if (variant === 2) {
      ctx.bezierCurveTo(-10, 0, 1, -13, 14, -15);
      ctx.bezierCurveTo(12, -5, 6, 9, -11, 11);
    } else {
      ctx.bezierCurveTo(-14, -8, 0, -16, 13, -12);
      ctx.bezierCurveTo(11, 2, 4, 14, -11, 11);
    }
    ctx.closePath();
  });
  ctx.beginPath();
  ctx.moveTo(-13, 14); ctx.lineTo(7, -7);
  if (variant !== 1) {
    for (const i of [0, 1, 2]) {
      ctx.moveTo(-7 + i * 4, 7 - 4 * i); ctx.lineTo(-8 + 4 * i, 1 - 4 * i);
      ctx.moveTo(-7 + i * 4, 7 - 4 * i); ctx.lineTo(-1 + 4 * i, 8 - 4 * i);
    }
  }
  ctx.strokeStyle = '#687659'; ctx.lineWidth = 1.25; ctx.stroke();
}

function marking(ctx, symbol) {
  if (symbol === 'leaf') leaf(ctx, '#9bb777', 0);
  else if (symbol === 'flag') {
    shape(ctx, '#d68976', () => {
      ctx.moveTo(-7, -13); ctx.quadraticCurveTo(5, -15, 13, -8); ctx.lineTo(-7, -1); ctx.closePath();
    });
    ctx.beginPath(); ctx.moveTo(-8, -14); ctx.lineTo(-8, 13);
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  } else {
    shape(ctx, '#ebc09b', () => {
      ctx.moveTo(-5, 11); ctx.bezierCurveTo(-24, -10, -9, -15, 0, -13);
      ctx.bezierCurveTo(12, -16, 19, -7, 6, 11); ctx.closePath();
    });
    ctx.beginPath();
    for (const x of [-9, -4, 1, 6, 10]) {
      ctx.moveTo(x, -8); ctx.lineTo(x * .35, 8);
    }
    ctx.strokeStyle = '#b98879'; ctx.lineWidth = 1; ctx.stroke();
  }
}

export function paintHideMarker(ctx, symbol) {
  oval(ctx, 0, -1, 18, 4, '#776a5b30');
  shape(ctx, '#b58f65', () => roundRect(ctx, -3, -21, 6, 21, 2));
  shape(ctx, '#fff4d7', () => roundRect(ctx, -20, -39, 40, 30, 9));
  ctx.save(); ctx.translate(0, -24); ctx.scale(.81, .81);
  marking(ctx, symbol); ctx.restore();
}

export function paintClue(ctx, size, symbol) {
  ctx.save(); ctx.translate(size / 2, size * .93); ctx.scale(size / 48, size / 48);
  paintHideMarker(ctx, symbol); ctx.restore();
}

function ball(ctx, x, y, rotation) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rotation);
  oval(ctx, 0, 0, 10, 10, '#f7cf82', INK);
  ctx.beginPath(); ctx.moveTo(-8, -5); ctx.quadraticCurveTo(-1, 3, 8, 5);
  ctx.moveTo(-1, -9); ctx.quadraticCurveTo(-3, 0, -2, 9);
  ctx.strokeStyle = '#cb856b'; ctx.lineWidth = 1.6; ctx.stroke();
  oval(ctx, -3, -4, 3.8, 2.1, '#fff7d49c');
  ctx.restore();
}

function yard(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, 124);
  sky.addColorStop(0, '#bcdee3'); sky.addColorStop(1, '#e5edd7');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 400, 176);
  shape(ctx, '#afc79b', () => {
    ctx.moveTo(0, 94); ctx.bezierCurveTo(104, 76, 148, 111, 244, 93);
    ctx.quadraticCurveTo(315, 67, 400, 101); ctx.lineTo(400, 176);
    ctx.lineTo(0, 176); ctx.closePath();
  }, null);
  oval(ctx, 200, 152, 221, 46, '#dcd9ac');
  for (const [x, y] of [[21, 99], [44, 110], [358, 110], [382, 103]]) {
    oval(ctx, x, y, 15, 7, '#9eb88b');
    oval(ctx, x + 3, y - 2, 9, 5, '#a9c496');
  }
}

export function paintPass(ctx, app, { npc, turn }, phase, reduced) {
  yard(ctx);
  const flying = turn === 'out' || turn === 'back';
  const progress = flying ? Math.min(1, phase / .67) : 0;
  const lower = progress * progress * (3 - 2 * progress);
  const fromPlayer = turn !== 'back';
  const playerReach = flying && !reduced ? fromPlayer ? 1 - progress : progress : 0;
  const friendReach = flying && !reduced ? fromPlayer ? progress : 1 - progress : 0;
  function actor(id, x, dir, reach) {
    oval(ctx, x, 146, 20, 4.7, '#8d876840');
    ctx.save(); ctx.translate(x, 145); ctx.scale(1.38, 1.38);
    const hand = paintBallPartner(ctx, id, app.outfit, dir, reach);
    ctx.restore();
    return { x: x + hand.x * 1.38, y: 145 + hand.y * 1.38 };
  }
  const a = actor('player', 90, 2, playerReach);
  const b = actor(npc, 310, 3, friendReach);
  const ratio = flying ? (fromPlayer ? lower : 1 - lower) : 0;
  const travelling = flying && !reduced;
  ball(ctx, travelling ? a.x + (b.x - a.x) * ratio : (flying && turn === 'out' ? b.x : a.x),
    travelling ? a.y + (b.y - a.y) * ratio - Math.sin(progress * Math.PI) * 57
      : (flying && turn === 'out' ? b.y : a.y), travelling ? ratio * 4 : .2);
}

function tower(ctx, piece, player) {
  const base = player ? '#e8ba77' : '#dab07e';
  if (piece === 0) {
    shape(ctx, base, () => roundRect(ctx, -14, -24, 28, 24, 4));
    shape(ctx, '#bd8d59', () => roundRect(ctx, -4, -11, 8, 11, 2), null);
  } else if (piece === 1) {
    shape(ctx, base, () => {
      ctx.moveTo(-15, -17); ctx.lineTo(0, -33); ctx.lineTo(15, -17); ctx.lineTo(12, 0);
      ctx.lineTo(-12, 0); ctx.closePath();
    });
    oval(ctx, 0, -13, 4, 5, '#bd8d59');
  } else {
    shape(ctx, base, () => {
      ctx.moveTo(-14, 0); ctx.lineTo(-12, -14); ctx.quadraticCurveTo(0, -41, 12, -14);
      ctx.lineTo(14, 0); ctx.closePath();
    });
    oval(ctx, 0, -15, 4, 4, '#bd8d59');
  }
  ctx.beginPath(); ctx.moveTo(-9, -4); ctx.lineTo(-7, -4); ctx.moveTo(7, -6); ctx.lineTo(9, -6);
  ctx.strokeStyle = '#b58d5a'; ctx.lineWidth = 1; ctx.stroke();
}

function stamp(ctx, piece, partner) {
  if (piece === 0) return leaf(ctx, partner ? '#9fbf8c' : '#7fb495', 0);
  if (piece === 1) {
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      oval(ctx, Math.cos(a) * 7, Math.sin(a) * 7, 5.8, 5.8, partner ? '#eab171' : '#dda6b7', '#986c72');
    }
    oval(ctx, 0, 0, 4.8, 4.8, '#eed68d', INK);
    return;
  }
  shape(ctx, partner ? '#e8c984' : '#eac491', () => {
    for (let i = 0; i < 10; i++) {
      const angle = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 6 : 14;
      ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    ctx.closePath();
  });
}

export function paintPlayToken(ctx, size, activity, piece) {
  ctx.save();
  ctx.translate(size * .5, activity === 'sand' ? size * .81 : size * .51);
  ctx.scale(size / 44, size / 44);
  if (activity === 'sand') tower(ctx, piece, true);
  if (activity === 'draw') stamp(ctx, piece, false);
  if (activity === 'observe') leaf(ctx, ['#95b884', '#c1ae74', '#a6bb86'][piece], piece);
  if (activity === 'ball') ball(ctx, 0, 0, .2);
  ctx.restore();
}

export function paintSeedStory(ctx, size, page) {
  ctx.save(); ctx.scale(size / 80, size / 80);
  shape(ctx, '#e3f1d9', () => roundRect(ctx, 2, 2, 76, 76, 16), '#c3d6b7');
  oval(ctx, 40, 61, 27, 10, '#c6a17c');
  if (page === 0) {
    ctx.save(); ctx.translate(32, 46); ctx.scale(1.22, 1.22); leaf(ctx, '#89ad83', 0); ctx.restore();
    oval(ctx, 51, 59, 6, 4, '#b48156', INK);
  } else {
    ctx.beginPath(); ctx.moveTo(38, 61); ctx.quadraticCurveTo(35, 37, 43, 27);
    ctx.strokeStyle = '#6a8d5f'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.save(); ctx.translate(34, 49); ctx.scale(.65, .65); leaf(ctx, '#89ad83', 0); ctx.restore();
    if (page === 1) {
      for (const [x, y] of [[22,25],[56,31],[60,17]]) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 8);
        ctx.strokeStyle = '#7da6b8'; ctx.lineWidth = 2; ctx.stroke();
      }
    } else {
      oval(ctx, 61, 16, 7, 7, '#f5cf82', '#d0aa73');
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * .4;
        oval(ctx, 43 + Math.cos(a) * 6, 28 + Math.sin(a) * 6, 5, 5, '#edcd76', '#b68f5b');
      }
      oval(ctx, 43, 28, 4.2, 4.2, '#c98955');
    }
  }
  ctx.restore();
}

export function paintCreation(ctx, activity, pieces) {
  if (activity === 'sand') {
    yard(ctx);
    shape(ctx, '#b79069', () => roundRect(ctx, 27, 53, 346, 108, 24), '#977656');
    shape(ctx, '#edcf9c', () => roundRect(ctx, 34, 50, 332, 102, 22), '#c5a478');
    for (const [x, y] of [[62,70],[124,118],[208,65],[275,111],[331,68],[191,133]]) {
      oval(ctx, x, y, 3, 1.5, '#d4ad79');
    }
    const placed = new Map(pieces.map((value, order) => [Math.floor(value / 3), { value, order }]));
    for (const row of [4, 0]) {
      for (let slot = row; slot < row + 4; slot++) {
        const { x, y } = SAND_SLOTS[slot];
        if (slot < row + 3 && placed.has(slot) && placed.has(slot + 1)) {
          shape(ctx, '#deb27c', () => roundRect(ctx, x + 9, y - 12, 62, 12, 2));
        }
      }
      for (let slot = row; slot < row + 4; slot++) {
        if (!placed.has(slot)) continue;
        const { x, y } = SAND_SLOTS[slot];
        const { value, order } = placed.get(slot);
        oval(ctx, x, y + 1, 18, 3.8, '#ad88594d');
        ctx.save(); ctx.translate(x, y); ctx.scale(1.28, 1.28);
        tower(ctx, value % 3, order % 2 === 0);
        ctx.restore();
      }
    }
    return;
  } else {
    ctx.fillStyle = '#e2dccd'; ctx.fillRect(0, 0, 400, 176);
    shape(ctx, '#fff8df', () => roundRect(ctx, 17, 10, 366, 156, 9), '#c9b89c');
  }
  for (const [i, value] of pieces.entries()) {
    const column = i % 6;
    const row = Math.floor(i / 6);
    ctx.save();
    ctx.translate(50 + column * 60, 49 + row * 76);
    ctx.scale(1.35, 1.35);
    ctx.rotate((i % 3 - 1) * .2);
    stamp(ctx, value, i % 2 !== 0);
    ctx.restore();
  }
}
