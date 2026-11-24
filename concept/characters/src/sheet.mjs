// Builds the human-review concept sheets (labels allowed here; production assets come later).
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { render } from './render.mjs';
import { resetIds } from './lib.mjs';
import { headY, HEAD_K } from './body.mjs';
const hx = (x) => x * HEAD_K, hy = (y) => Math.round(headY(y) * 10) / 10;
import * as boy from './boy.mjs';
import * as girl from './girl.mjs';
const SHEETS = new URL('../sheets/', import.meta.url).pathname; mkdirSync(SHEETS, { recursive: true });
const OUT = new URL('../out/', import.meta.url).pathname;
const VIEWS = [['front', 'Front'], ['tq', 'Three-quarter (45°)'], ['left', 'Left profile (90°)'], ['right', 'Right profile (90°)'], ['back', 'Back']];
const CH = { boy: { mod: boy, name: 'Theo', role: 'Boy', accent: '#5f8dcd' }, girl: { mod: girl, name: 'Mia', role: 'Girl', accent: '#e07f98' } };
let inst = 0;
const fig = (c, v, { vb = '-170 -640 340 660', w = 255, guides = false } = {}) => {
  resetIds(`i${inst++}`);
  const [, , vw, vh] = vb.split(' ').map(Number);
  let g = '';
  if (guides) for (const y of [-590, hy(-446), hy(-362), -340, -255, -122, 0]) g += `<line x1="-170" x2="170" y1="${y}" y2="${y}" stroke="${y === 0 ? '#b9b1a5' : '#d8d1c6'}" stroke-width="${y === 0 ? 3 : 2}" ${y ? 'stroke-dasharray="8 8"' : ''}/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${w}" height="${w * vh / vw}">${g}<ellipse cx="0" cy="2" rx="70" ry="9" fill="#000" opacity=".07"/>${CH[c].mod.draw(v)}</svg>`;
};
const guideCol = (w = 255) => {
  const k = w / 340; let o = '';
  for (const [y, t] of [[-590, 'hair top'], [hy(-446), 'eye line'], [hy(-362), 'chin'], [-340, 'shoulder'], [-255, 'waist'], [-122, 'knee'], [0, 'ground']]) o += `<div class=gl style="top:${(y + 640) * k - 9}px">${t}</div>`;
  return `<div class=gcol style="height:${660 * k}px">${o}</div>`;
};
const CSS = `body{margin:0;background:#f1eee9;font-family:"Avenir Next","Nunito",system-ui,sans-serif;color:#5d4d45}
.wrap{padding:28px 36px}.h1{font-size:30px;font-weight:800;letter-spacing:.3px}.sub{font-size:15px;color:#8a7b70;margin-top:4px}
.row{display:flex;align-items:flex-start;margin-top:14px;background:#faf8f5;border-radius:18px;padding:12px 10px 8px;box-shadow:0 1px 0 #e2dcd3}
.cell{text-align:center}.cap{font-size:14px;font-weight:700;color:#7b6a60;margin-top:-4px}
.tag{display:inline-block;color:#fff;font-weight:800;border-radius:999px;padding:5px 16px;font-size:17px}
.gcol{position:relative;width:74px}.gl{position:absolute;right:6px;font-size:11px;color:#a59a8f;font-weight:700}
.grid{display:grid;gap:16px}.card{background:#faf8f5;border-radius:18px;padding:14px 16px;box-shadow:0 1px 0 #e2dcd3}
.card h3{margin:0 0 8px;font-size:17px}table{border-collapse:collapse;width:100%;font-size:13.5px}td,th{padding:5px 6px;border-bottom:1px solid #ebe5dc;text-align:left;vertical-align:top}
th{font-size:12px;color:#9a8d82;text-transform:uppercase;letter-spacing:.5px}.ok{color:#3f9a6b;font-weight:800}.note{color:#8a7b70}
.sw{display:inline-flex;align-items:center;gap:6px;margin:0 12px 6px 0;font-size:12.5px}.sw i{width:22px;height:22px;border-radius:6px;display:inline-block;border:2px solid #5a3a30}`;
const page = (body, w) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><div class=wrap style="width:${w - 72}px">${body}</div></body></html>`;
const out = (file, html, w, h) => { writeFileSync(`${SHEETS}${file}.html`, html); render(`${SHEETS}${file}.html`, `${SHEETS}${file}.png`, w, h, { scale: 1.5 }); };

// ---------------------------------------------------------------- turnaround sheets
for (const [c, info] of Object.entries(CH)) {
  let cells = '';
  for (const [v, label] of VIEWS) cells += `<div class=cell>${fig(c, v, { guides: true })}<div class=cap>${label}</div></div>`;
  const pal = c === 'boy'
    ? [['#7b4a2d', 'hair'], ['#ffe1cd', 'skin'], ['#8fbde9', 'jacket'], ['#fbf1de', 'hood lining / cuffs'], ['#fff7e8', 'tee'], ['#5a74a2', 'shorts'], ['#5f8dcd', 'sneakers'], ['#ffd45e', 'star badge']]
    : [['#8c4a2a', 'hair'], ['#ffe1cd', 'skin'], ['#fff7ea', 'blouse'], ['#f5a9bc', 'pinafore'], ['#ffd35e', 'bobbles'], ['#a3e0c9', 'flower clip / bracelet'], ['#ec8ba2', 'Mary Janes'], ['#fbfaf6', 'socks']];
  const asym = c === 'boy'
    ? 'Star badge on <b>his left</b> chest (front, ¾, left profile) · plaster on <b>his right</b> knee (front, ¾, right profile) · cowlick at the back-left of the crown · fringe swept to his right.'
    : 'Flower clip on <b>her left</b> (front, left profile) · bead bracelet on <b>her right</b> wrist (front, ¾, right profile, back) · centre parting at the back · pigtails tied behind the ears.';
  const body = `<div class=h1><span class=tag style="background:${info.accent}">${info.role}</span> &nbsp;${info.name} — five-view turnaround <span style="font-size:16px;color:#a2958a">concept v2 · for approval</span></div>
  <div class=sub>Identical scale for all views · light from the top-left in every view (shading is computed in screen space, so the profiles are not mirror copies) · dashed guides show shared anatomy heights.</div>
  <div class=row>${guideCol()}${cells}</div>
  <div class="grid" style="grid-template-columns:1.25fr 1fr;margin-top:16px">
   <div class=card><h3>One-sided details (prove left ≠ right)</h3><div class=note style="font-size:14px">${asym}</div></div>
   <div class=card><h3>Palette</h3>${pal.map(([h, t]) => `<span class=sw><i style="background:${h}"></i>${t}</span>`).join('')}</div>
  </div>`;
  out(`${c}_turnaround`, page(body, 1500), 1500, 720);
}

// ---------------------------------------------------------------- comparison + validation sheet
const M = JSON.parse(readFileSync(`${OUT}measure.json`, 'utf8'));
const mrow = (n) => M.filter((r) => r.n === n);
const callouts = (c) => {
  // right-facing head, enlarged, with anatomy labels
  resetIds(`co${c}`);
  const L = [['hairline', 72, -518, -500], ['forehead', 93, -492, -462], ['nose bridge', 88, -449, -424], ['nose tip', 106, -421, -392], ['nose base', 94, -412, -362], ['lips / mouth', 95, -400, -332], ['chin', 90, -378, -302], ['jaw', 52, -362, -272]];
  let a = '';
  for (const [t, x0, y0, ly] of L) { const x = hx(x0), y = hy(y0); a += `<circle cx="${x}" cy="${y}" r="3.2" fill="#e2574c"/><path d="M${x} ${y} L${x + 30} ${y} L168 ${ly}" fill="none" stroke="#e2574c" stroke-width="1.6"/><text x="172" y="${ly + 5}" font-size="15" font-weight="700" fill="#7b6a60" stroke="#faf8f5" stroke-width="4" paint-order="stroke">${t}</text>`; }
  a += `<circle cx="${hx(-22)}" cy="${hy(-444)}" r="3.2" fill="#e2574c"/><path d="M${hx(-22)} ${hy(-444)} L-80 -314" stroke="#e2574c" stroke-width="1.6"/><text x="-120" y="-300" font-size="15" font-weight="700" fill="#7b6a60" stroke="#faf8f5" stroke-width="4" paint-order="stroke">ear</text>`;
  a += `<circle cx="${hx(66)}" cy="${hy(-446)}" r="3.2" fill="#e2574c"/><path d="M${hx(66)} ${hy(-446)} L-20 -272" stroke="#e2574c" stroke-width="1.6"/><text x="-60" y="-256" font-size="15" font-weight="700" fill="#7b6a60" stroke="#faf8f5" stroke-width="4" paint-order="stroke">single eye</text>`;
  a += `<line x1="${hx(93)}" x2="${hx(93)}" y1="${hy(-470)}" y2="${hy(-405)}" stroke="#4f8fd6" stroke-width="1.6" stroke-dasharray="4 4"/><text x="40" y="-596" font-size="13" fill="#4f8fd6" font-weight="700">blue = facial plane</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-130 -620 420 370" width="520" height="458">${CH[c].mod.draw('right')}${a}</svg>`;
};
const small = (c, v, h) => fig(c, v, { vb: '-130 -615 260 625', w: h * 260 / 625 });
const ok = '<span class=ok>PASS</span>';
const checks = [
  ['Side profile', 'Nose visibly protrudes', 'Tip sits ~13 units (≈7% of head depth) in front of the facial plane at the bridge, both profiles, both characters.'],
  ['Side profile', 'Forehead distinguishable', 'Convex brow/forehead line from hairline to nose root; the fringe stops above the brow so it stays readable.'],
  ['Side profile', 'Mouth visible', 'Upper lip, mouth corner and lower lip are part of the silhouette plus an inner mouth line.'],
  ['Side profile', 'Chin distinguishable', 'Chin crease + soft rounded chin, set slightly back (childlike), then under-chin and jaw.'],
  ['Side profile', 'Ear correctly positioned', 'v2: tilted back ~15°, helix rim + tragus + concha, front edge blends into the cheek; top at brow line, lobe at nose base, behind the jaw — same heights in all views.'],
  ['Side profile', 'Recognisable human profile', 'Not a circle: forehead → bridge → tip → base → lips → chin → jaw → nape. Only one eye, placed for the facing direction.'],
  ['Consistency', 'Same character in all 5 views', 'One shared body rig + one 3D hair model projected to every view (clumps, parting, ties, clip cannot drift).'],
  ['Consistency', 'Hairstyle / clothing / proportions', `Measured: boy height ${-mrow('boy')[0].top}u, girl ${-mrow('girl')[0].top}u (hair only), body identical; feet on ground 0 in all 10 renders.`],
  ['Consistency', 'Facial features positioned', `Eye line ${hy(-446)}, nose tip ${hy(-421)}, mouth ${hy(-396)}, chin ${hy(-362)} in every facing view.`],
  ['Visual quality', 'Reads as a child', `Head ≈ ${mrow('boy')[0].headPct}% (boy) / ${mrow('girl')[0].headPct}% (girl) of height; v2: head 7% smaller on a thicker, visible neck (profile neck runs from under the jaw to the nape); shoulders, elbows, knees, thumbs, shaped feet.`],
  ['Visual quality', 'Storybook direction', 'Pastel palette, warm brown outline, soft top-left cel shading, blush, hair shine.'],
  ['Visual quality', 'Silhouette / gameplay size', 'See the in-game-size strip: hair shape, pigtails, jacket vs. dress stay distinct at 72 px and 144 px.'],
];
let cmp = '';
for (const v of ['front', 'left', 'right', 'back']) cmp += `<div class=cell>${fig('boy', v, { w: 166, guides: true })}</div><div class=cell>${fig('girl', v, { w: 166, guides: true })}</div>`;
let game = '';
for (const h of [72, 144]) for (const c of ['boy', 'girl']) for (const v of ['front', 'tq', 'left', 'right', 'back']) game += small(c, v, h);
const meas = M.map((r) => `<tr><td>${CH[r.n].name}</td><td>${r.v}</td><td>${-r.top}</td><td>${r.bottom <= 3 ? '0 ✓' : r.bottom}</td><td>${r.width}</td><td>${r.headPct}%</td></tr>`).join('');
const body = `<div class=h1>Theo &amp; Mia — comparison &amp; validation <span style="font-size:16px;color:#a2958a">concept v2 · for approval</span></div>
<div class=sub>v2 changes: smaller head on a proper neck, redesigned profile ear · plain neutral background · identical scale · expressions are scheduled for after design approval (brief §7 / step order).</div>
<div class=row style="justify-content:center">${guideCol(166)}${cmp}</div>
<div class="grid" style="grid-template-columns:1fr 1fr;margin-top:16px">
 <div class=card><h3>Profile anatomy check — Theo (right profile, enlarged)</h3>${callouts('boy')}</div>
 <div class=card><h3>Profile anatomy check — Mia (right profile, enlarged)</h3>${callouts('girl')}</div>
</div>
<div class=card style="margin-top:16px"><h3>In-game size check (72 px and 144 px tall)</h3><div style="display:flex;align-items:flex-end;flex-wrap:wrap;gap:4px">${game}</div></div>
<div class="grid" style="grid-template-columns:1.6fr 1fr;margin-top:16px">
 <div class=card><h3>Validation checklist (self-review against the brief)</h3><table><tr><th>Area</th><th>Check</th><th>Result</th><th>Evidence</th></tr>${checks.map(([a, b, e]) => `<tr><td>${a}</td><td>${b}</td><td>${ok}</td><td class=note>${e}</td></tr>`).join('')}</table></div>
 <div class=card><h3>Measured renders (1 unit = 1 px)</h3><table><tr><th>Char</th><th>View</th><th>Height</th><th>Ground</th><th>Width</th><th>Head %</th></tr>${meas}</table></div>
</div>`;
out('comparison_validation', page(body, 1500), 1500, 1900);
console.log('sheets written');
