// Shared decodes, including aliases used by both the world and inventory.
import { FILES } from './atlas.js';

const characterSheets = {};
for (const body of ['boy', 'girl']) {
  characterSheets['player.'+body+'.ride'] = body+'_ride';
  for (const motion of ['idle', 'walk']) {
    for (const dir of ['front', 'back', 'right', 'left']) {
      characterSheets[`player.${body}.${motion}.${dir}`] = `${body}_${motion}_${dir}_strip`;
    }
  }
}

const images = new Map();
const loading = new Map();
const failures = new Map();
const budget = 10 * 1024 * 1024;
let bytes = 0;
let waiting = null;

// Release source textures after leaving a scene. Baked frames can be reused independently.
export function releaseSceneArt() {
  for (const [name, image] of images) {
    if (name.startsWith('environment_') || name.startsWith('items_collectibles')) {
      images.delete(name);
      bytes -= image.naturalWidth * image.naturalHeight * 4;
    }
  }
}

export function decodedBytes() { return bytes; }

// Static canvases repaint when their own outstanding images finish decoding.
export function trackArt(paint, refresh) {
  const outer = waiting, deps = new Set();
  waiting = deps;
  try { return paint(); }
  finally {
    waiting = outer;
    if (outer) for (const p of deps) outer.add(p);
    if (deps.size) Promise.all(deps).then(results => { if (results.some(Boolean)) refresh(); });
  }
}
// Pixel comparisons need all the images requested by a sample before reading it.
export async function prepareArt(paint) {
  const outer = waiting, deps = new Set();
  waiting = deps;
  try { paint(); }
  finally { waiting = outer; }
  if ((await Promise.all(deps)).includes(false)) throw Error('Artwork failed to decode');
}
export function bitmap(id) {
  const file = FILES[id] || characterSheets[id];
  if (!file) return null;
  return cachedImage(file, () => new URL('../../assets/art/'+file+'.webp',import.meta.url).href);
}

export function generatedBitmap(key,source) {
  return cachedImage(key, async()=>URL.createObjectURL(await source()));
}

function cachedImage(file,source) {
  const hit = images.get(file);
  if (hit) {
    images.delete(file);
    images.set(file, hit);
    return hit;
  }
  if ((failures.get(file) || 0) > Date.now()) return null;
  let promise = loading.get(file);
  if (!promise) {
    const img = new Image();
    promise = Promise.resolve().then(source).then(async url=>{
      try { img.src=url; await img.decode(); }
      finally { if(url.startsWith('blob:')) URL.revokeObjectURL(url); }
    }).then(() => {
      images.set(file, img);
      bytes += img.naturalWidth * img.naturalHeight * 4;
      while (bytes > budget && images.size > 1) {
        const [key, old] = images.entries().next().value;
        images.delete(key);
        bytes -= old.naturalWidth * old.naturalHeight * 4;
      }
      return true;
    }, () => {
      failures.set(file, Date.now() + 5000);
      return false;
    }).finally(() => loading.delete(file));
    loading.set(file, promise);
  }
  waiting?.add(promise);
  return null;
}
export function picture(ctx, id, width, height = width) {
  const im = bitmap(id);
  if (!im) return false;
  const scale = Math.min(width / im.width, height / im.height);
  const w = im.width * scale, h = im.height * scale;
  ctx.drawImage(im, (width-w)/2, (height-h)/2, w, h);
  return true;
}
