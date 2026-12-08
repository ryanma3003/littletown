const PALETTES = {
  orange: ['#e59a58', '#7f584d', '#fff0cd'],
  blue: ['#8dbee1', '#4b668b', '#fff5d5'],
  yellow: ['#eed47c', '#795144', '#fff0bf'],
};
const PATTERNS = { orange: 'bands', blue: 'spots', yellow: 'edges' };

export function trailButterfly(ctx, id, size, { frame = 3, pattern = PATTERNS[id], neutral = false } = {}) {
  const [wing, rim, mark] = neutral ? ['#ddceb6', '#625a64', '#fff3dc'] : PALETTES[id];
  const flutter = .54 + .46 * Math.abs(Math.sin(frame * Math.PI / 6));
  const fillWing = () => {
    ctx.fillStyle = wing; ctx.fill(); ctx.strokeStyle = rim; ctx.lineWidth = 1.2; ctx.stroke();
  };
  ctx.save();
  ctx.translate(size / 2, size * .51);
  ctx.scale(size / 52, size / 52);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.scale(sign * flutter, 1);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(6, -14, 21, -24, 23, -14);
    ctx.bezierCurveTo(25, -6, 18, 2, 8, 4);
    ctx.bezierCurveTo(22, 5, 19, 18, 12, 18);
    ctx.quadraticCurveTo(6, 18, 0, 6);
    ctx.closePath();
    fillWing();
    if (pattern === 'bands') {
      ctx.strokeStyle = rim; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(8, -11); ctx.quadraticCurveTo(11, -8, 17, -4);
      ctx.moveTo(6, 6); ctx.quadraticCurveTo(9, 9, 14, 11); ctx.stroke();
    } else if (pattern === 'spots') {
      for (const [x, y, r] of [[15, -11, 3.7], [10, -4, 2.4], [12, 11, 3]]) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = mark; ctx.fill(); ctx.strokeStyle = rim; ctx.lineWidth = 1; ctx.stroke();
      }
    } else if (pattern === 'edges') {
      ctx.strokeStyle = rim; ctx.lineWidth = 2.9;
      ctx.beginPath(); ctx.moveTo(15, -15); ctx.quadraticCurveTo(24, -15, 19, -7);
      ctx.moveTo(16, 9); ctx.quadraticCurveTo(17, 14, 12, 15); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.strokeStyle = '#503e48'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(0, 8); ctx.stroke();
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(-.5, -5); ctx.quadraticCurveTo(-1.6, -12, -5.3, -14);
  ctx.moveTo(.5, -5); ctx.quadraticCurveTo(1.6, -12, 5.3, -14); ctx.stroke();
  ctx.restore();
}

export function trailLeaf(ctx, size, shape = 'lobed') {
  ctx.save();
  ctx.translate(size * .49, size * .51);
  ctx.scale(size / 45, size / 45);
  ctx.rotate(-.25);
  ctx.beginPath();
  ctx.moveTo(0, 14);
  if (shape === 'lobed') {
    ctx.bezierCurveTo(-8, 15, -17, 4, -9, 4);
    ctx.bezierCurveTo(-17, -4, -11, -11, -5, -6);
    ctx.bezierCurveTo(-9, -13, -2, -20, 0, -17);
    ctx.bezierCurveTo(4, -18, 9, -12, 5, -6);
    ctx.bezierCurveTo(11, -11, 17, -4, 9, 4);
    ctx.bezierCurveTo(17, 4, 8, 15, 0, 14);
  } else if (shape === 'round') {
    ctx.bezierCurveTo(-20, 12, -18, -14, 0, -16);
    ctx.bezierCurveTo(18, -14, 20, 12, 0, 14);
  } else {
    ctx.bezierCurveTo(-10, 5, -6, -8, 0, -18);
    ctx.bezierCurveTo(6, -8, 10, 5, 0, 14);
  }
  ctx.closePath();
  ctx.fillStyle = '#c99b59'; ctx.fill();
  ctx.strokeStyle = '#785740'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 18); ctx.quadraticCurveTo(1, 3, 0, -13);
  ctx.moveTo(1, 6); ctx.lineTo(-6, 1); ctx.moveTo(0, 0); ctx.lineTo(5, -5);
  ctx.stroke();
  ctx.restore();
}

export function trailFlower(ctx, size, id = 'poppy') {
  const palette = { poppy: ['#d68473', '#704852', 4], daisy: ['#fff1d0', '#c99553', 8], bluebell: ['#8e94c8', '#6a6284', 5] };
  const [petal, centre, petals] = palette[id];
  ctx.save();
  ctx.translate(size / 2, size * .39);
  ctx.scale(size / 44, size / 44);
  ctx.strokeStyle = '#5e7858'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 20); ctx.quadraticCurveTo(-3, 11, 0, 4);
  ctx.moveTo(-1, 15); ctx.quadraticCurveTo(3, 10, 9, 11); ctx.stroke();
  ctx.strokeStyle = centre; ctx.lineWidth = .9;
  for (let i = 0; i < petals; i++) {
    const angle = i * Math.PI * 2 / petals;
    ctx.beginPath(); ctx.ellipse(Math.cos(angle) * 6, Math.sin(angle) * 6, 6, 4.4, angle, 0, Math.PI * 2);
    ctx.fillStyle = petal; ctx.fill(); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = centre; ctx.fill();
  ctx.restore();
}
