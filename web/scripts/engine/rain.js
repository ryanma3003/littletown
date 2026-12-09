import { TILE } from '../art/environment.js';

// Reuse the same bounded set of drops at every camera position and zoom.
const drops = Array.from({ length: 192 }, (_, i) => ({
  x: (i * 0.754877666) % 1,
  y: (i * 0.569840296) % 1,
  speed: 310 + (i * 57 % 137),
  length: 10 + (i * 13 % 9),
}));
const wrap = (value, size) => value - Math.floor(value / size) * size;

// Draw impacts on the ground before buildings, people and pond props.
export function drawImpacts(ctx, renderer, view) {
  const { cam, low, reduceMotion, time } = renderer;
  const count = low || reduceMotion ? 26 : 62;
  ctx.save();
  ctx.lineWidth = 1.35;
  ctx.strokeStyle = '#e1f9ff';
  for (let i = 0; i < count; i++) {
    const drop = drops[i];
    const cycle = (reduceMotion ? 0 : time * 1.45) + drop.y;
    const phase = cycle % 1;
    const seed = Math.floor(cycle);
    const x = cam.x + wrap((drop.x + seed * 0.381) * view.w - cam.x, view.w);
    const y = cam.y + wrap((drop.y + seed * 0.729) * view.h - cam.y, view.h);
    const tile = renderer.getTile(Math.floor(x / TILE), Math.floor(y / TILE));
    if (tile === 13) continue;
    const water = tile === 4;
    if (!water && phase > 0.4) continue;
    const age = water ? phase : phase / 0.4;
    const radius = 1 + age * (water ? 15 : 5);
    ctx.globalAlpha = (1 - age) * 0.8;
    ctx.beginPath();
    if (water) {
      ctx.ellipse(x, y, radius, radius * 0.42, 0, 0, Math.PI * 2);
    } else {
      ctx.moveTo(x - radius, y - 3);
      ctx.lineTo(x, y);
      ctx.lineTo(x + radius, y - 3);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawRain(ctx, renderer, view) {
  const { cam, low, reduceMotion, time } = renderer;
  ctx.save();
  ctx.translate(cam.x, cam.y);
  ctx.fillStyle = 'rgba(52, 83, 122, 0.16)';
  ctx.fillRect(0, 0, view.w, view.h);
  const count = Math.min(low || reduceMotion ? 72 : drops.length, Math.ceil(view.w * view.h / 2400));
  ctx.strokeStyle = 'rgba(222, 247, 255, 0.58)';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const d = drops[i];
    const distance = reduceMotion ? 0 : time * d.speed;
    const x = wrap(d.x * view.w - distance * 0.22 - cam.x, view.w);
    const y = wrap(d.y * view.h + distance - cam.y, view.h + 20) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - d.length * 0.22, y + d.length);
  }
  ctx.stroke();
  ctx.restore();
}
