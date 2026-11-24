// Renders each view alone on a transparent canvas (1 unit = 1 px) and reports its bounding box,
// so height, ground anchor and head ratio can be checked numerically across views and characters.
import { writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { render } from './render.mjs';
import { headY } from './body.mjs';
const OUT = new URL('../out/', import.meta.url).pathname;
const rows = [];
for (const n of ['boy', 'girl']) for (const v of ['front', 'tq', 'left', 'right', 'back']) {
  const svg = readFileSync(`${OUT}${n}_${v}.svg`, 'utf8').replace('<svg ', '<svg width="400" height="700" ').replace('viewBox="-170 -640 340 660"', 'viewBox="-200 -680 400 700"');
  writeFileSync(`${OUT}m.html`, `<!doctype html><body style="margin:0">${svg}</body>`);
  render(`${OUT}m.html`, `${OUT}m_${n}_${v}.png`, 400, 700, { transparent: true });
  const [w, h, x, y] = execFileSync('magick', [`${OUT}m_${n}_${v}.png`, '-alpha', 'extract', '-threshold', '10%', '-format', '%@', 'info:']).toString().match(/\d+/g).map(Number);
  const top = y - 680, bottom = y + h - 680, left = x - 200, right = x + w - 200;
  rows.push({ n, v, top, bottom, width: w, left, right, headPct: +((headY(-362) - top) / (bottom - top) * 100).toFixed(1) });
}
console.table(rows);
writeFileSync(`${OUT}measure.json`, JSON.stringify(rows, null, 1));
