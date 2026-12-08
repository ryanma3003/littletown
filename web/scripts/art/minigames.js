const INK = '#654f52';
const NOTES = { low: '#83b8ce', middle: '#f1bf70', high: '#df91a1' };
const CLOTHES = {
  striped_shirt: ['shirt', '#90bdc1'],
  yellow_shirt: ['shirt', '#f0c778'],
  blue_sock: ['sock', '#8eacd4'],
  red_sock: ['sock', '#dd8a83'],
  orange_sock: ['sock', '#e9aa76'],
  green_towel: ['towel', '#a4c283'],
  pink_towel: ['towel', '#dba7bd'],
  shirt: ['shirt', '#eee1ce'],
  sock: ['sock', '#eee1ce'],
  towel: ['towel', '#eee1ce'],
};

function shape(ctx, fill, draw, outline = INK) {
  ctx.beginPath();
  draw();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.stroke();
}

function line(ctx, color, draw) {
  ctx.beginPath();
  draw();
  ctx.strokeStyle = color;
  ctx.stroke();
}

export function paintNoteBar(ctx, id, size) {
  const width = { low: 39, middle: 33, high: 26 }[id];
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 49, size / 49);
  ctx.lineWidth = 1.6;
  shape(ctx, NOTES[id], () => ctx.roundRect(-width / 2, -9, width, 18, 4));
  line(ctx, '#fff4dc', () => { ctx.moveTo(-width / 2 + 5, -5); ctx.lineTo(width / 2 - 5, -5); });
  for (const x of [-width / 2 + 6, width / 2 - 6]) {
    shape(ctx, '#f4dfbd', () => ctx.arc(x, 1, 1.4, 0, Math.PI * 2));
  }
  ctx.restore();
}

export function paintLaundryItem(ctx, id, size) {
  const [type, color] = CLOTHES[id];
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 51, size / 51);
  ctx.lineWidth = 1.7;
  if (type === 'shirt') {
    shape(ctx, color, () => {
      ctx.moveTo(-7, -17); ctx.quadraticCurveTo(0, -7, 7, -17);
      ctx.lineTo(14, -14); ctx.lineTo(22, -6); ctx.lineTo(15, 2);
      ctx.lineTo(11, -1); ctx.lineTo(11, 16); ctx.quadraticCurveTo(0, 18, -11, 16);
      ctx.lineTo(-11, -1); ctx.lineTo(-15, 2); ctx.lineTo(-22, -6);
      ctx.lineTo(-14, -14); ctx.closePath();
    });
    if (id === 'striped_shirt') {
      for (const y of [1, 6, 11]) {
        line(ctx, '#edf0db', () => { ctx.moveTo(-9, y); ctx.lineTo(9, y); });
      }
    }
  } else if (type === 'sock') {
    shape(ctx, color, () => {
      ctx.moveTo(-8, -16); ctx.quadraticCurveTo(0, -19, 8, -16);
      ctx.lineTo(8, 2); ctx.quadraticCurveTo(8, 8, 3, 12);
      ctx.lineTo(-10, 18); ctx.quadraticCurveTo(-20, 20, -20, 11);
      ctx.quadraticCurveTo(-20, 7, -14, 5); ctx.lineTo(-8, 1); ctx.closePath();
    });
    line(ctx, '#f6e9db', () => { ctx.moveTo(-7, -10); ctx.quadraticCurveTo(0, -12, 7, -10); });
    line(ctx, INK, () => { ctx.moveTo(-15, 7); ctx.quadraticCurveTo(-9, 9, -10, 17); });
  } else {
    ctx.rotate(-.12);
    shape(ctx, color, () => ctx.roundRect(-16, -19, 32, 38, 4));
    for (const y of [-13, 12, 15]) {
      line(ctx, '#f6e9db', () => { ctx.moveTo(-13, y); ctx.lineTo(13, y); });
    }
  }
  ctx.restore();
}

export function paintSoil(ctx, size, sprout = false) {
  ctx.save();
  ctx.translate(size / 2, size / 2 + 3);
  ctx.scale(size / 48, size / 48);
  ctx.lineWidth = 1.5;
  shape(ctx, '#b38964', () => {
    ctx.moveTo(-19, 9); ctx.quadraticCurveTo(-15, 2, -9, 0); ctx.quadraticCurveTo(5, -5, 14, 1);
    ctx.lineTo(19, 9); ctx.quadraticCurveTo(0, 14, -19, 9); ctx.closePath();
  });
  line(ctx, '#ead0a4', () => { ctx.moveTo(-12, 6); ctx.quadraticCurveTo(0, 1, 11, 5); });
  if (sprout) {
    line(ctx, '#58784d', () => { ctx.moveTo(1, 4); ctx.quadraticCurveTo(4, -3, 0, -12); });
    shape(ctx, '#93b177', () => {
      ctx.moveTo(1, -9); ctx.quadraticCurveTo(-10, -7, -13, -17);
      ctx.quadraticCurveTo(-3, -19, 1, -9);
    }, '#58784d');
    shape(ctx, '#92be77', () => {
      ctx.moveTo(2, -6); ctx.quadraticCurveTo(5, -17, 14, -15);
      ctx.quadraticCurveTo(12, -5, 2, -6);
    }, '#58784d');
  }
  ctx.restore();
}
