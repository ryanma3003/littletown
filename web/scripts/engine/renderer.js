import { drawImpacts, drawRain } from './rain.js';
import { lightProp, nightLight, nightSky, tintWorld } from './daylight.js';
import { paintFloatingBoat } from '../art/workshop.js';
import { rideSeat, seesawAngle } from '../art/object-motion.js';
import { LAYOUT } from '../art/atlas.js';
import { decodedBytes, releaseSceneArt, trackArt } from '../art/raster.js';
// Canvas 2D renderer for the 2.5D town.
//
// Layers, back to front:
//   1. Backdrop band above the town (parallax, cached once per scene).
//   2. Ground: tiles + flat props, painted into 8×8-tile chunk canvases on first sight and
//      reused every frame (static background caching). Chunks far off-screen are released.
//   3. Depth-sorted sprites from the Rust render list (props, characters, collectibles).
//      Sprites are baked lazily into the SpriteCache.
//   4. Overlay entries (effects, speech bubbles), cloud shadows, scene fade.
//
// The camera transform snaps to whole device pixels so cached sprites never shimmer.

import { TILE, PROP_ART, paintGround, paintProp, paintFarmYard, COLLECT_ART, paintCollectible, paintBackdrop } from '../art/environment.js';
import { CHAR_BOUNDS, NPC_BOUNDS, paintSeatedPlayer, paintRidePose, paintPlayer, paintNpc, carryPoint, headTop } from '../art/characters.js';
import { paintDish } from '../art/food.js';
import { SpriteCache, makeCanvas } from './sprites.js';
import { ENTRY } from './wasm.js';

const DECORATIVE_MOTION = new Set(['fountain', 'trail_orange', 'trail_blue', 'trail_yellow', 'trail_bird']);

const CHUNK = 8; // tiles per chunk side
const SEAM = 1; // world units of overlap between ground chunks
const CHUNK_W = CHUNK * TILE;
const GROUND_CODES = 'abcdefghijklmn';
const LEO_BOUNDS = { w: 78, h: 112, ax: 39, ay: 94 };
const HENRY_BOUNDS = { w: 98, h: 136, ax: 49, ay: 118 };
const OSCAR_BOUNDS = { w: 154, h: 133, ax: 69, ay: 112 };
const RESIDENT_BOUNDS = { leo: LEO_BOUNDS, grandpa_henry: HENRY_BOUNDS, oscar: OSCAR_BOUNDS };
// Entry flags from the core. Characters have no mirror flag: every direction (0 front, 1 back,
// 2 right, 3 left) is its own baked sprite.
const FLAG_OCCLUDING = 2, FLAG_HIGHLIGHT = 4, FLAG_CARRY = 8;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.quality = 'high';
    this.sprites = new SpriteCache(40 * 1024 * 1024);
    this.chunks = new Map();
    this.scene = null;
    this.outfit = null;
    this.outfitKey = '';
    this.npcs = [];
    this.recipes = [];
    this.carry = null;
    this.cam = { x: 0, y: 0 };
    this.zoom = 1;
    this.dpr = 1;
    this.scale = 1;
    this.cssW = 1;
    this.cssH = 1;
    this.time = 0;
    this.resize();
  }

  setQuality(q) {
    this.quality = q;
    this.resize();
  }

  get low() {
    return this.quality === 'low';
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(1, r.width);
    this.cssH = Math.max(1, r.height);
    this.dpr = this.low ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
    // About nine tiles across the shorter screen side: big friendly characters on phones.
    this.zoom = Math.min(2.6, Math.max(0.6, Math.min(this.cssW, this.cssH) / (9 * TILE)));
    this.scale = this.zoom * this.dpr;
    const res = Math.min(this.scale, this.low ? 1.25 : 2);
    this.sprites.budget = (this.low ? 20 : 40) * 1024 * 1024;
    this.sprites.setResolution(Math.round(res * 4) / 4);
    this.groundRes = Math.min(this.scale, this.low ? 1 : 2);
    // All ground canvases have the same dimensions until the next resize.
    const side = Math.ceil((CHUNK_W + 2 * SEAM) * this.groundRes);
    this.chunkLimit = Math.floor((this.low ? 8 : 18) * 1024 * 1024 / (side * side * 4));
    this.chunks.clear();
    this.backdrop = null;
  }

  /** World units visible on screen (written into the input block for the Rust camera). */
  viewWorld() {
    return { w: this.cssW / this.zoom, h: this.cssH / this.zoom };
  }

  screenToWorld(px, py) {
    const r = this.canvas.getBoundingClientRect();
    return { x: this.cam.x + (px - r.left) / this.zoom, y: this.cam.y + (py - r.top) / this.zoom };
  }

  /** Parse `scene info` lines from the core. */
  setScene(lines) {
    const s = { name: '', w: 0, h: 0, backdrop: 0, ground: [], props: [], items: [], places: [] };
    for (const t of lines) {
      switch (t[0]) {
        case 'scene': s.name = t[1]; s.w = +t[2]; s.h = +t[3]; s.backdrop = +t[4]; break;
        case 'row': s.ground.push([...t[1]].map((c) => GROUND_CODES.indexOf(c))); break;
        case 'prop': s.props[+t[1]] = { kind: t[2], x: +t[3], y: +t[4], visible: t[5] === '1', variant: t[6] === '-' ? '' : t[6] }; break;
        case 'surface': s.props[+t[1]].dish = t.slice(2).join(' '); break;
        case 'item': s.items[+t[1]] = { kind: t[2], present: t[3] === '1' }; break;
        case 'place': s.places.push({ name: t[1], tx: +t[2], ty: +t[3] }); break;
      }
    }
    const changedScene = !this.scene || this.scene.name !== s.name;
    this.scene = s;
    this.chunks.clear();
    if (changedScene) {
      this.backdrop = null;
      // Release the previous scene's props; characters stay cached.
      this.sprites.drop('p|');
      releaseSceneArt();
    }
  }

  getTile(tx, ty) {
    const s = this.scene;
    if (!s || tx < 0 || ty < 0 || tx >= s.w || ty >= s.h) return 13;
    return s.ground[ty][tx];
  }

  setOutfit(outfit) {
    this.outfit = outfit;
    this.sprites.drop('pl|');
    this.outfitKey = Object.values(outfit).join(',');
  }

  setNpcs(list) { this.npcs = list; }

  /** Dish the child is carrying: `container ingredients steps` (or null). */
  setCarry(desc) {
    this.carry = desc;
    this.sprites.drop('dish|');
  }

  // ---------------------------------------------------------------------------------------

  chunk(cx, cy) {
    const key = cx + ',' + cy;
    let c = this.chunks.get(key);
    if (c) {
      c.used = this.frameNo;
      return c;
    }
    // Each chunk paints one extra world unit on every side and is drawn overlapping its
    // neighbours, so anti-aliased clip edges never show as seams at fractional zoom.
    const res = this.groundRes;
    const span = CHUNK_W + 2 * SEAM;
    const px = Math.ceil(span * res);
    const canvas = makeCanvas(px, px);
    const g = canvas.getContext('2d');
    g.scale(px / span, px / span);
    g.translate(-cx * CHUNK_W + SEAM, -cy * CHUNK_W + SEAM);
    g.beginPath();
    g.rect(cx * CHUNK_W - SEAM, cy * CHUNK_W - SEAM, span, span);
    g.clip();
    const tx0 = cx * CHUNK, ty0 = cy * CHUNK;
    try {
      trackArt(() => {
        paintGround(g, this.scene.name, (x, y) => this.getTile(x, y), tx0 - 1, ty0 - 1, tx0 + CHUNK + 1, ty0 + CHUNK + 1);
        // Flat props (rugs of flowers, lily pads, picnic blanket) belong to the ground layer.
        for (const p of this.scene.props) {
          const art = p && PROP_ART[p.kind];
          if (!art || !art.flat || !p.visible) continue;
          if (p.x + art.w < cx * CHUNK_W || p.x - art.w > (cx + 1) * CHUNK_W || p.y + art.h < cy * CHUNK_W || p.y - art.h > (cy + 1) * CHUNK_W) continue;
          g.save();
          g.translate(p.x, p.y);
          paintProp(g, p.kind, p.variant, 0, 0);
          g.restore();
        }
      }, () => { if (this.chunks.get(key) === c) this.chunks.delete(key); });
    } catch (err) {
      console.error('ground paint failed', err);
    }
    c = { canvas, used: this.frameNo };
    this.chunks.set(key, c);
    return c;
  }

  drawGround(ctx, x0, y0, x1, y1) {
    const s = this.scene;
    const cx0 = Math.max(0, Math.floor(x0 / CHUNK_W)), cy0 = Math.max(0, Math.floor(y0 / CHUNK_W));
    const cx1 = Math.min(Math.ceil(s.w / CHUNK) - 1, Math.floor(x1 / CHUNK_W));
    const cy1 = Math.min(Math.ceil(s.h / CHUNK) - 1, Math.floor(y1 / CHUNK_W));
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        ctx.drawImage(this.chunk(cx, cy).canvas, cx * CHUNK_W - SEAM, cy * CHUNK_W - SEAM, CHUNK_W + 2 * SEAM, CHUNK_W + 2 * SEAM);
      }
    }
    // Keep the visible set even on ultrawide screens. Evict only on cache overflow.
    const limit = Math.max(this.chunkLimit, (cx1 - cx0 + 1) * (cy1 - cy0 + 1));
    if (this.chunks.size > limit) {
      const oldest = [...this.chunks].sort((a, b) => a[1].used - b[1].used);
      for (const [key, chunk] of oldest) {
        if (this.chunks.size <= limit || chunk.used === this.frameNo) break;
        this.chunks.delete(key);
      }
    }
  }

  drawBackdrop(ctx, viewW, night, raining) {
    const s = this.scene;
    if (!s.backdrop) return;
    const h = s.backdrop * TILE;
    const w = s.w * TILE + 400;
    if (!this.backdrop) {
      const res = Math.min(this.groundRes, 1.5);
      const canvas = makeCanvas(Math.ceil(w * res), Math.ceil(h * res));
      const g = canvas.getContext('2d');
      g.scale(res, res);
      trackArt(() => paintBackdrop(g,w,h), () => { if (this.backdrop === canvas) this.backdrop=null; });
      this.backdrop = canvas;
    }
    // Distant hills drift more slowly than the town: a gentle parallax.
    const px = -200 + this.cam.x * (this.low ? 0 : 0.15);
    const py = -h + Math.min(0, this.cam.y) * (this.low ? 0 : -0.1);
    ctx.drawImage(this.backdrop, px, py, w, h);
    if (viewW > w) ctx.drawImage(this.backdrop, px + w, py, w, h);
    nightSky(ctx, this.cam, viewW, py, h, night, raining);
  }

  // --- sprites -------------------------------------------------------------------------------

  propSprite(p, state, frame) {
    const art = PROP_ART[p.kind];
    if (!art) return null;
    const f = art.frames > 1 ? frame % art.frames : 0;
    return this.sprites.get(`p|${p.kind}|${p.variant}|${state}|${f}`, art.w, art.h, art.ax, art.ay, (c) => paintProp(c, p.kind, p.variant, state, f));
  }

  charSprite(key, b, paint) {
    return this.sprites.get(key, b.w, b.h, b.ax, b.ay, paint);
  }

  blit(ctx, e, x, y) {
    ctx.drawImage(e.canvas, x - e.ax, y - e.ay, e.w, e.h);
  }

  dishSprite(desc, size) {
    const [container, ings, steps] = desc.split(' ');
    const list = ings === '-' ? [] : ings.split(',');
    const st = steps === '-' ? [] : steps.split(',');
    return this.sprites.get(`dish|${desc}|${size}`, size, size, size / 2, size / 2, (c) => {
      c.translate(-size / 2, -size / 2);
      paintDish(c, container, list, st, size, { plate: true });
    });
  }

  recipeDesc(i) {
    const r = this.recipes[i];
    return r ? `${r.container} ${r.ingredients.join(',')} ${r.steps.length ? r.steps.join(',') : '-'}` : null;
  }

  // --- frame ---------------------------------------------------------------------------------

  draw(core, n, dt) {
    const ctx = this.ctx;
    const h = core.header;
    const e = core.entries;
    this.time += dt / 1000;
    this.frameNo = (this.frameNo || 0) + 1;
    const s = this.scene;
    // Snap the camera to device pixels.
    this.cam.x = Math.round(h[1] * this.scale) / this.scale;
    this.cam.y = Math.round(h[2] * this.scale) / this.scale;
    const view = this.viewWorld();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = s && s.name === 'town' ? '#a8d48f' : '#5b4a5e';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!s) return;
    ctx.setTransform(this.scale, 0, 0, this.scale, -this.cam.x * this.scale, -this.cam.y * this.scale);
    ctx.imageSmoothingEnabled = true;

    const night = s.name === 'town' ? nightLight(h[11]) : 0;
    const raining = s.name === 'town' && h[12] === 1;
    if (this.cam.y < 0) this.drawBackdrop(ctx, view.w, night, raining);
    this.drawGround(ctx, this.cam.x, this.cam.y, this.cam.x + view.w, this.cam.y + view.h);

    if (raining) drawImpacts(ctx, this, view);

    let highlight = null;
    for (let i = 0; i < n; i++) {
      const o = i * ENTRY;
      const kind = e[o], id = e[o + 1], x = e[o + 2], y = e[o + 3];
      const dir = e[o + 4], anim = e[o + 5], frame = e[o + 6], flags = e[o + 7];
      switch (kind) {
        case 1: { // prop
          const p = s.props[id];
          if (!p || !p.visible) break;
          const art = PROP_ART[p.kind];
          if (!art || art.flat) break;

          if (flags & FLAG_OCCLUDING) ctx.globalAlpha = 0.45;
          if (anim && p.kind.startsWith('house_')) {
            ctx.save();ctx.translate(x,y);paintProp(ctx,p.kind,p.variant,anim,frame);ctx.restore();
          } else if (p.kind === 'farm_yard') {
            ctx.save(); ctx.translate(x, y);
            paintFarmYard(ctx, p.variant, anim, frame, dir, this.reduceMotion);
            ctx.restore();
          } else {
            const fixed = p.kind === 'boat_launch' || (this.reduceMotion && DECORATIVE_MOTION.has(p.kind));
            this.blit(ctx, this.propSprite(p, p.kind === 'boat_launch' ? 0 : anim, fixed ? 0 : frame), x, y);
          }
          if (p.kind === 'boat_launch' && anim) {
            ctx.save(); ctx.translate(x, y);
            paintFloatingBoat(ctx, anim, frame, this.reduceMotion);
            ctx.restore();
          }
          if (night) lightProp(ctx, p.kind, x, y, night);
          if (p.dish) this.blit(ctx, this.dishSprite(p.dish, 35), x, y - art.ay * 0.65);
          ctx.globalAlpha = 1;
          if (flags & FLAG_HIGHLIGHT) {
            // Above the prop, but never over the child's face when they stand right behind it.
            let top = y - art.ay + 6;
            if (Math.abs(h[6] - x) < art.w / 2 + 12 && h[7] < y && h[7] - 78 < top) top = h[7] - 78;
            highlight = { x, y: top };
          }
          break;
        }
        case 2: { // player
          if (!this.outfit) break;
          if (flags & 16) {
            const prop=s.props[id], box=LAYOUT['prop.'+prop.kind];
            const [sx,sy]=rideSeat(prop.kind,frame);
            const seatX=prop.x+box[0]+sx*box[2]/128, seatY=prop.y+box[1]+sy*box[3]/128;
            if (prop.kind === 'slide' || prop.kind === 'seesaw') {
              const phase = prop.kind === 'slide' ? Math.min(frame, 21) : frame % 24;
              const rider = this.charSprite(`pl|${this.outfitKey}|${prop.kind}|${phase}`,
                { w: 90, h: 100, ax: 40, ay: 70 },
                c => paintRidePose(c, this.outfit, prop.kind, phase));
              ctx.save();
              ctx.translate(seatX, seatY);
              if (prop.kind === 'seesaw') ctx.rotate(seesawAngle(phase));
              this.blit(ctx, rider, 0, 0);
              ctx.restore();
            } else {
              const pose = frame % 2;
              const sprite = this.charSprite(`pl|${this.outfitKey}|cushion|${pose}`,
                { w: 64, h: 94, ax: 32, ay: 72 }, c => paintSeatedPlayer(c, this.outfit, pose));
              this.blit(ctx, sprite, seatX, seatY);
            }
            if ((flags & FLAG_CARRY) && this.carry) this.blit(ctx,this.dishSprite(this.carry,35),seatX,seatY-10);
            break;
          }
          const carrying = (flags & FLAG_CARRY) && this.carry;
          const crop = carrying && (this.carry.startsWith('produce ') || this.carry.startsWith('toy ')) && (anim === 7 || anim === 8)
            ? (this.carry.startsWith('toy ') ? 'obj.' : '') + this.carry.split(' ')[1] : null;
          const sp = this.charSprite(`pl|${this.outfitKey}|${dir}|${anim}|${frame}|${crop || ''}`, CHAR_BOUNDS,
            c => paintPlayer(c, this.outfit, dir, anim, frame, crop));
          const drawDish = () => {
            const cp = carryPoint(dir, frame);
            this.blit(ctx, this.dishSprite(this.carry, 44), x + cp.x, y + cp.y);
          };
          // Walking away from the camera, the dish is held in front of the child (hidden side).
          if (carrying && !crop && dir === 1) drawDish();
          this.blit(ctx, sp, x, y);
          if (carrying && !crop && dir !== 1) drawDish();
          break;
        }
        case 3: { // npc
          const npc = this.npcs[id];
          if (!npc) break;
          const interacting = anim === 2 && this.npcSpeech !== undefined;
          const speaking = this.npcSpeech?.id === npc.id;
          const pose = interacting && !speaking ? 0 : anim;
          const poseFrame = interacting ? (speaking ? Number(this.npcSpeech.open) : frame) : frame;
          const bounds = RESIDENT_BOUNDS[npc.id] ?? NPC_BOUNDS;
          const sp = this.charSprite(`n|${npc.id}|${dir}|${pose}|${poseFrame}`, bounds,
            (c) => paintNpc(c, npc.id, dir, pose, poseFrame));
          this.blit(ctx, sp, x, y);
          if (flags & FLAG_HIGHLIGHT) highlight = { x, y: y + headTop(npc.id) - 4 };
          break;
        }
        case 4: { // collectible
          const it = s.items[id];
          if (!it) break;
          const a = COLLECT_ART;
          const f = this.reduceMotion ? 0 : frame % a.frames;
          const sp = this.sprites.get(`c|${it.kind}|${f}`, a.w, a.h, a.ax, a.ay, (c) => paintCollectible(c, it.kind, f));
          this.blit(ctx, sp, x, y);
          break;
        }
        case 5: if (!this.reduceMotion) this.drawEffect(ctx, id, x, y, frame); break;
        case 6: this.drawBubble(ctx, id, x, y, anim, frame); break;
      }
    }
    if (s.name === 'town') {
      if (!raining && !this.low && !this.reduceMotion) this.drawCloudShadows(ctx, view);
      tintWorld(ctx, this.cam, view, h[11], night);
      if (raining) drawRain(ctx, this, view);
    }
    if (highlight) this.drawPointer(ctx, highlight.x, highlight.y);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (h[3] > 0) {
      ctx.fillStyle = `rgba(74, 56, 84, ${h[3]})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    this.sprites.endFrame();
  }

  drawPointer(ctx, x, y) {
    const bob = this.reduceMotion ? 0 : Math.sin(this.time * 5) * 5;
    ctx.save();
    ctx.translate(x, y - 18 + bob);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#6b5770';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-11, -14);
    ctx.lineTo(11, -14);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawCloudShadows(ctx, view) {
    ctx.save();
    ctx.fillStyle = 'rgba(70, 60, 110, 0.06)';
    const W = this.scene.w * TILE;
    for (let i = 0; i < 3; i++) {
      const x = ((this.time * (8 + i * 3) + i * 700) % (W + 600)) - 300;
      const y = 300 + i * 420;
      if (x + 260 < this.cam.x || x - 260 > this.cam.x + view.w) continue;
      ctx.beginPath();
      ctx.ellipse(x, y, 200, 70, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 120, y + 20, 140, 60, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawEffect(ctx, kind, x, y, t) {
    const a = 1 - t;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a * 1.4));
    ctx.translate(x, y);
    const s = 1 + t * 0.4;
    ctx.scale(s, s);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#6b5770';
    switch (kind) {
      case 0: heart(ctx, '#f59ac0'); break;
      case 1: sparkle(ctx, '#fff3a8'); break;
      case 2: note(ctx); break;
      case 3: star(ctx, '#f7d859'); break;
      case 4: ctx.fillStyle = '#e9b48c'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill(); break;
      case 5: ctx.fillStyle = 'rgba(220,243,251,0.8)'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.fill(); ctx.stroke(); break;
    }
    ctx.restore();
  }

  drawBubble(ctx, npcIndex, x, y, type, payload) {
    const npc = this.npcs[npcIndex];
    if (!npc) return;
    const bob = this.reduceMotion ? 0 : Math.sin(this.time * 3 + npcIndex) * 2;
    const top = y + headTop(npc.id) - 10 + bob;
    const w = type === 0 ? 64 : 40, hh = type === 0 ? 58 : 38;
    ctx.save();
    ctx.translate(x, top);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#6b5770';
    ctx.lineWidth = 2.5;
    roundRect(ctx, -w / 2, -hh - 10, w, hh, 18);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6, -11); ctx.lineTo(0, 0); ctx.lineTo(7, -11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillRect(-5, -13, 11, 4);
    const cy = -10 - hh / 2;
    if (type === 0) {
      const desc = this.recipeDesc(payload);
      if (desc) this.blit(ctx, this.dishSprite(desc, 50), 0, cy);
    } else {
      ctx.translate(0, cy);
      if (type === 1) { ctx.fillStyle = '#ef6f6c'; ctx.font = 'bold 28px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, 1); }
      else if (type === 5) {
        ctx.font = '24px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(npc.requestIcon || '', 0, 1);
      }
      else if (type === 2) { ctx.scale(1.3, 1.3); heart(ctx, '#f59ac0'); }
      else if (type === 3) { ctx.fillStyle = '#9fcbea'; ctx.font = 'bold 18px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('z z', 0, 1); }
      else { ctx.fillStyle = '#6b5770'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(i * 9, 0, 3.5, 0, 7); ctx.fill(); } }
    }
    ctx.restore();
  }

  stats() {
    let groundBytes = 0;
    for (const c of this.chunks.values()) groundBytes += c.canvas.width * c.canvas.height * 4;
    return { decodedBytes: decodedBytes(), backdropBytes: this.backdrop ? this.backdrop.width*this.backdrop.height*4 : 0, sprites: this.sprites.map.size, spriteBytes: this.sprites.bytes, chunks: this.chunks.size, groundBytes, bakes: this.sprites.bakes };
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function heart(ctx, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-12, -2, -8, -12, 0, -6);
  ctx.bezierCurveTo(8, -12, 12, -2, 0, 6);
  ctx.fill();
  ctx.stroke();
}

function star(ctx, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 4 : 9;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function sparkle(ctx, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.quadraticCurveTo(1.5, -1.5, 9, 0); ctx.quadraticCurveTo(1.5, 1.5, 0, 9);
  ctx.quadraticCurveTo(-1.5, 1.5, -9, 0); ctx.quadraticCurveTo(-1.5, -1.5, 0, -9);
  ctx.fill();
}

function note(ctx) {
  ctx.fillStyle = '#b48be0';
  ctx.beginPath();
  ctx.ellipse(-3, 5, 5, 4, -0.4, 0, 7);
  ctx.fill();
  ctx.fillRect(1, -10, 2.5, 15);
  ctx.fillRect(1, -10, 8, 3);
}
