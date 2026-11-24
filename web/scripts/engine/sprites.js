import { trackArt } from '../art/raster.js';
// Sprite cache: procedural painters are baked once into small canvases ("sprites") the first
// time they are needed, at the current render resolution. Entries not drawn recently are
// evicted when the byte budget is exceeded, which is how scene assets are released after the
// player leaves a building. One cache key per (thing, pose, frame); never per outfit combination
// except the single current player outfit.

export function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export class SpriteCache {
  constructor(budgetBytes) {
    this.map = new Map();
    this.bytes = 0;
    this.budget = budgetBytes;
    this.res = 1;
    this.tick = 0;
    this.bakes = 0;
  }

  setResolution(res) {
    if (Math.abs(res - this.res) > 0.01) {
      this.res = res;
      this.clear();
    }
  }

  /** Get (baking if needed) a sprite of w×h world units whose anchor is (ax, ay). */
  get(key, w, h, ax, ay, paint) {
    let e = this.map.get(key);
    if (!e) {
      const res = this.res;
      const cw = Math.max(1, Math.ceil(w * res));
      const ch = Math.max(1, Math.ceil(h * res));
      const canvas = makeCanvas(cw, ch);
      const c = canvas.getContext('2d');
      c.scale(cw / w, ch / h);
      c.translate(ax, ay);
      c.lineJoin = 'round';
      c.lineCap = 'round';
      try {
        trackArt(() => paint(c), () => {
          if (this.map.get(key) === e) { this.map.delete(key); this.bytes -= e.bytes; }
        });
      } catch (err) {
        console.error('paint failed', key, err);
      }
      e = { canvas, w, h, ax, ay, bytes: cw * ch * 4, used: 0 };
      this.map.set(key, e);
      this.bytes += e.bytes;
      this.bakes++;
    }
    e.used = this.tick;
    return e;
  }

  /** Remove every key starting with `prefix` (e.g. the player after an outfit change). */
  drop(prefix) {
    for (const [k, e] of this.map) {
      if (k.startsWith(prefix)) {
        this.bytes -= e.bytes;
        this.map.delete(k);
      }
    }
  }

  /** Called once per frame after drawing. Evicts least recently used sprites over budget. */
  endFrame() {
    this.tick++;
    if (this.bytes <= this.budget) return;
    const old = [...this.map.entries()].filter(([, e]) => e.used < this.tick - 1).sort((a, b) => a[1].used - b[1].used);
    for (const [k, e] of old) {
      if (this.bytes <= this.budget * 0.75) break;
      this.map.delete(k);
      this.bytes -= e.bytes;
    }
  }

  clear() {
    this.map.clear();
    this.bytes = 0;
  }
}
