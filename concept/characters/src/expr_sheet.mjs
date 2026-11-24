// Expression review sheet: front-view heads at identical scale, same head/nose geometry in every row.
import { writeFileSync } from 'node:fs';
import { render } from './render.mjs';
import { resetIds } from './lib.mjs';
import { EXPRESSIONS } from './body.mjs';
import * as boy from './boy.mjs';
import * as girl from './girl.mjs';
const SHEETS = new URL('../sheets/', import.meta.url).pathname;
let n = 0, rows = '';
for (const [c, mod, nm, col] of [['boy', boy, 'Theo', '#5f8dcd'], ['girl', girl, 'Mia', '#e07f98']]) {
  let cells = '';
  for (const e of EXPRESSIONS) {
    resetIds(`e${n++}`);
    cells += `<div class=c><svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -615 300 290" width="190" height="184">${mod.draw('front', { expr: e })}</svg><b>${e[0].toUpperCase() + e.slice(1)}</b></div>`;
  }
  rows += `<div class=t><span style="background:${col}">${nm}</span></div><div class=r>${cells}</div>`;
}
const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#f1eee9;font-family:"Avenir Next",system-ui;color:#5d4d45}.w{padding:24px 30px}h1{margin:0;font-size:26px}p{margin:4px 0 6px;color:#8a7b70;font-size:14px}
.t span{display:inline-block;color:#fff;font-weight:800;border-radius:99px;padding:4px 14px;margin-top:12px}.r{display:flex;gap:8px;background:#faf8f5;border-radius:16px;padding:10px;margin-top:8px}.c{text-align:center;font-size:14px}.c b{display:block;margin-top:-2px;color:#7b6a60}</style>
<div class=w><h1>Theo &amp; Mia — expressions <span style="font-size:15px;color:#a2958a">v1 · for review</span></h1><p>Front view, identical scale. Only eyes, brows, mouth and blush change — head outline, nose, ears and hair are the approved geometry in every frame.</p>${rows}</div>`;
writeFileSync(`${SHEETS}expressions.html`, html);
render(`${SHEETS}expressions.html`, `${SHEETS}expressions.png`, 1440, 690, { scale: 1.5 });
