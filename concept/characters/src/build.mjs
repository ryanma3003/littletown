import { writeFileSync, mkdirSync } from 'node:fs';
import { render } from './render.mjs';
import { resetIds } from './lib.mjs';
import * as boy from './boy.mjs';
import * as girl from './girl.mjs';
const OUT = new URL('../out/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const VIEWS = ['front', 'tq', 'left', 'right', 'back'];
const chars = { boy, girl };
const only = process.argv[2];
const svg = (inner, vb = '-170 -640 340 660') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${inner}</svg>`;
for (const [n, c] of Object.entries(chars)) {
  if (only && only !== n) continue;
  let cells = '';
  for (const v of VIEWS) {
    resetIds(n + v);
    const s = svg(c.draw(v));
    writeFileSync(`${OUT}${n}_${v}.svg`, s);
    cells += `<div class=c>${s}<b>${v}</b></div>`;
  }
  const html = `<!doctype html><html><body style="margin:0;background:#eeeae4;font:600 22px system-ui;color:#776"><style>.r{display:flex;gap:0;padding:20px}.c{width:340px;text-align:center}.c svg{width:340px;height:660px}</style><div class=r>${cells}</div></body></html>`;
  writeFileSync(`${OUT}${n}_preview.html`, html);
  render(`${OUT}${n}_preview.html`, `${OUT}${n}_preview.png`, 1740, 740);
}
