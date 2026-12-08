const OUTLINE = '#69565b';
const WOOD = '#d3ae7f';
export const CRAFT_COLOURS = ['#8eafd1', '#d48f87', '#8cac91', '#e8bd72'];
export const CRAFT_STAMPS = ['plain', 'star', 'heart'];
export const BOARD = { w: 244, h: 148 };
export const PROJECT_LAYOUT = {
  boat: [[125, 117], [118, 82], [119, 57]],
  car: [[122, 105], [123, 78], [122, 118]],
  train: [[122, 103], [125, 67], [122, 117]],
  birdhouse: [[122, 92], [122, 55], [122, 96]],
  tower: [[123, 116], [123, 86], [123, 55]],
  frame: [[122, 80], [122, 80], [158, 47]],
};

function shape(ctx, colour, trace, width = 2) {
  ctx.beginPath();
  trace();
  ctx.closePath();
  ctx.fillStyle = colour; ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = width; ctx.stroke();
}

function rect(ctx, x, y, w, h, r, colour, width) {
  shape(ctx, colour, () => ctx.roundRect(x, y, w, h, r), width);
}

function circle(ctx, x, y, r, colour, width) {
  shape(ctx, colour, () => ctx.arc(x, y, r, 0, Math.PI * 2), width);
}

function poly(ctx, pts, colour) {
  shape(ctx, colour, () => pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

function piece(ctx, id, colour) {
  switch (id) {
    case 'hull':
      shape(ctx, colour, () => {
        ctx.moveTo(-55, -11); ctx.lineTo(55, -11);
        ctx.quadraticCurveTo(42, 13, 21, 14); ctx.lineTo(-35, 14);
        ctx.quadraticCurveTo(-49, 10, -55, -11);
      });
      break;
    case 'mast': rect(ctx, -4, -30, 8, 58, 3, WOOD); break;
    case 'sail': poly(ctx, [[3, -30], [3, 19], [44, 19]], colour); break;
    case 'chassis': rect(ctx, -51, -13, 102, 25, 7, colour); break;
    case 'cabin':
      poly(ctx, [[-35, 15], [-22, -15], [17, -15], [34, 15]], colour);
      rect(ctx, -16, -8, 32, 15, 3, '#f7e6c5', 1.15);
      break;
    case 'engine':
      rect(ctx, -34, -9, 69, 32, 6, colour);
      rect(ctx, -26, -28, 14, 19, 3, WOOD);
      rect(ctx, 8, -5, 17, 14, 3, '#f6e5bd', 1.15);
      break;
    case 'wheels':
      for (const x of [-32, 32]) {
        circle(ctx, x, 0, 14, '#7b6a71');
        circle(ctx, x, 0, 5, WOOD, 1.15);
      }
      break;
    case 'house':
      rect(ctx, -32, -25, 64, 60, 4, colour);
      circle(ctx, 0, -6, 10, '#816453');
      break;
    case 'roof': poly(ctx, [[-40, 15], [0, -18], [40, 15]], colour); break;
    case 'perch': rect(ctx, -12, 8, 24, 7, 3, '#ad835e'); break;
    case 'block': rect(ctx, -41, -14, 82, 28, 5, colour); break;
    case 'arch':
      shape(ctx, colour, () => {
        ctx.moveTo(-29, 16); ctx.lineTo(-29, -17); ctx.lineTo(29, -17); ctx.lineTo(29, 16);
        ctx.lineTo(9, 16); ctx.lineTo(9, 5); ctx.arc(0, 5, 9, 0, Math.PI, true);
        ctx.lineTo(-9, 16);
      });
      break;
    case 'frame':
      rect(ctx, -50, -39, 100, 78, 6, colour);
      rect(ctx, -36, -26, 72, 52, 2, '#9d795f', 1.15);
      break;
    case 'picture':
      rect(ctx, -35, -25, 70, 50, 2, '#b8cdd9', 1.1);
      circle(ctx, 18, -12, 7, '#efd085', .9);
      poly(ctx, [[-34, 23], [-13, -4], [5, 16], [16, 6], [34, 23]], '#9db499');
      break;
    case 'corner': circle(ctx, 0, 0, 7, colour); break;
  }
}

function emblem(ctx, stamp, size) {
  if (stamp === 'star') {
    const points = Array.from({ length: 10 }, (_, i) => {
      const a = i * Math.PI / 5 - Math.PI / 2;
      const r = i % 2 ? size * .44 : size;
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    poly(ctx, points, '#fae6a2');
  } else if (stamp === 'heart') {
    shape(ctx, '#f1b5ac', () => {
      ctx.moveTo(0, size * .76);
      ctx.bezierCurveTo(-2 * size, -size * .55, -size * .67, -size * 1.42, 0, -size * .43);
      ctx.bezierCurveTo(size * .68, -size * 1.42, 2 * size, -size * .55, 0, size * .76);
    });
  }
}

export function paintCraftPiece(ctx, id, size) {
  ctx.save();
  ctx.translate(size / 2 - (id === 'sail' ? size * .18 : 0), size / 2);
  ctx.scale(size / 120, size / 120);
  piece(ctx, id, WOOD);
  ctx.restore();
}

export function paintCraftStamp(ctx, index, size) {
  ctx.save(); ctx.translate(size / 2, size / 2);
  if (index) emblem(ctx, CRAFT_STAMPS[index], size * .34);
  else circle(ctx, 0, 0, size * .28, '#ebdbbf');
  ctx.restore();
}

export function paintCraftProject(ctx, project, pieces, placed, colour, stamp, hint = false) {
  const positions = PROJECT_LAYOUT[project];
  ctx.save();
  for (let i = 0; i < pieces.length; i++) {
    if (i >= placed && !(hint && i === placed)) continue;
    ctx.save(); ctx.translate(...positions[i]);
    if (i >= placed) { ctx.globalAlpha *= .28; ctx.setLineDash([4, 3]); }
    const decorated = placed === pieces.length;
    piece(ctx, pieces[i], decorated && i !== 1 ? CRAFT_COLOURS[colour] : WOOD);
    ctx.restore();
  }
  if (placed === pieces.length && stamp) {
    const marks = { boat: [149, 66], car: [123, 106], train: [119, 103],
      birdhouse: [148, 102], tower: [123, 115], frame: [158, 47] };
    ctx.translate(...marks[project]);
    emblem(ctx, CRAFT_STAMPS[stamp], 6);
  }
  ctx.restore();
}

export function paintCraftThumbnail(ctx, project, pieces, colour, stamp, size) {
  ctx.save(); ctx.translate(0, size * .16);
  ctx.scale(size / BOARD.w, size / BOARD.w);
  paintCraftProject(ctx, project, pieces, pieces.length, colour, stamp);
  ctx.restore();
}

export function paintFloatingBoat(ctx, state, frame, still) {
  if (!state) return;
  const colour = (state - 4) % 4;
  const stamp = Math.floor((state - 4) / 4);
  const drift = still ? .84 : Math.sin(frame * Math.PI);
  const x = -26 - drift * 39;
  const y = -22 - drift * 20;
  ctx.save();
  ctx.strokeStyle = '#eaf5f4b0';
  ctx.lineWidth = 1.15;
  for (const [dx, dy, width] of [[-3, 3, 15], [6, 7, 19]]) {
    ctx.beginPath(); ctx.ellipse(x + dx, y + dy, width, 2.3, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.translate(x, y - (still ? 0 : Math.sin(frame * Math.PI * 8) * 1.8));
  if (!still) ctx.rotate(Math.sin(frame * Math.PI * 5) * .07);
  ctx.scale(.29, .29);
  ctx.translate(-125, -124);
  paintCraftProject(ctx, 'boat', ['hull', 'mast', 'sail'], 3, colour, stamp);
  ctx.restore();
}
