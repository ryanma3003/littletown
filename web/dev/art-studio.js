import { motionFrames } from '../scripts/art/object-motion.js';
import { FILES, NPC, FRAMES } from '../scripts/art/atlas.js';
import { paintNpc, paintPlayer, paintTechnicalReference, sheetLooks } from '../scripts/art/characters.js';
import { paintProp } from '../scripts/art/environment.js';
import { picture } from '../scripts/art/raster.js';

const el = id => document.getElementById(id);
const directions=['front','back','right','left','three_quarter'];
const refs=new Map();
function player(ctx,body,dir,motion,tick) {
  const animated=motion!=='standing' && dir!=='three_quarter';
  const count=animated ? (motion==='walk'?4:2) : 1;
  const key=body+'_'+(animated ? motion+'_'+dir+'_strip' : dir);
  if (!refs.has(key)) {
    const image=new Image(); image.src='player-art/'+key+'.webp'; refs.set(key,image);
  }
  const im=refs.get(key);
  if (!im.naturalWidth) return;
  const sw=im.width/count;
  ctx.drawImage(im,(tick%count)*sw,0,sw,im.height,-18,-73,36,74);
}
const figures=['boy','girl',...Object.keys(NPC)].map(id=>{
  const fig=document.createElement('figure'), canvas=document.createElement('canvas'), label=document.createElement('figcaption');
  label.textContent=({boy:'Theo',girl:'Mia'})[id]||id[0].toUpperCase()+id.slice(1);
  fig.append(canvas,label); el('lineup').append(fig); return {id,canvas};
});
for (const id of Object.keys(FILES).filter(id=>!id.startsWith('npc.')).sort()) el('asset').add(new Option(id,id));
el('asset').value=new URLSearchParams(location.search).has('objects')?'prop.swings':'prop.bench';
function context(c,w,h,z) {
  const width=Math.ceil(w*z),height=Math.ceil(h*z);
  if(c.width!==width || c.height!==height){c.width=width;c.height=height;}
  const ctx=c.getContext('2d');ctx.setTransform(z,0,0,z,0,0);ctx.clearRect(0,0,w,h);return ctx;
}
el('body').onchange = () => {
  el('walk-demo').href = 'lab.html?walk&body=' + el('body').value;
};
const friends = ['sophie', 'noah', 'amelia', 'clara', 'hazel', 'workshop_beaver'];
for (const id of [...Object.keys(NPC), ...friends]) el('npc-review').add(new Option(id === 'workshop_beaver' ? 'Toby the Beaver' : id[0].toUpperCase()+id.slice(1),id));
el('npc-review').value = 'benny';
function npcTiming(action) {
  const id = el('npc-review').value;
  if (['clara', 'hazel', 'workshop_beaver'].includes(id) && Number(action) === 9) return [16,12];
  if (id === 'mimi' && Number(action) === 9) return [12,8];
  if (id === 'benny' && bearTiming[action]) return bearTiming[action];
  if (friends.includes(id) && friendTiming[action]) return friendTiming[action];
  return ({0:[2,2],1:[8,12],2:[2,6],5:[2,4],6:[2,5],9:[2,3],10:[2,2]})[action];
}
const bearTiming = {0: [2,2], 1: [8,12], 2: [2,6], 6: [8,9], 9: [4,5]};
const friendTiming = {0: [16,8], 1: [16,24], 2: [12,8], 6: [12,10], 9: [12,8]};
let bearTime = 0;
let elapsed = 0, previous, paused = false;
el('pause').onclick = () => {
  paused = !paused;
  el('pause').textContent = paused ? 'Play' : 'Pause';
};
el('step').onclick = () => {
  paused = true;
  el('pause').textContent = 'Play';
  bearTime += 1000 / npcTiming(el('bear-action').value)[1];
  elapsed += el('motion').value === 'walk' ? 125 : 500;
};
function render(now) {
  if (!paused) {
    const delta = Math.min(now - (previous ?? now), 100) * parseFloat(el('speed').value);
    elapsed += delta;
    bearTime += delta;
  }
  previous = now;
  const z=Number(el('scale').value),dir=el('dir').value,m=el('motion').value;
  const tick=Math.floor(elapsed/(m==='walk'?125:500));
  const ctxPair = context(el('prototype'), 360, 110, z);
  const direction = directions.indexOf(dir);
  const walk = m === 'walk', frame = m === 'standing' ? 0 : tick % (walk ? 4 : 2);
  for (const [index, painter] of [paintTechnicalReference, paintPlayer].entries()) {
    ctxPair.save();
    const moving = walk && direction < 4 && el('travel').selectedIndex === 1;
    const offset = moving ? (elapsed * .10 % 80) - 40 : 0;
    ctxPair.translate(90 + index * 180 + (direction === 2 ? offset : direction === 3 ? -offset : 0),
      88 + (direction === 0 ? offset : direction === 1 ? -offset : 0) * .4);
    if (direction < 4) painter(ctxPair, sheetLooks[el('body').value], direction, walk ? 1 : 0, frame);
    else player(ctxPair,el('body').value,dir,'standing',0);
    ctxPair.restore();
  }
  const bear = context(el('bear-preview'), 120, 125, z);
  bear.translate(60, 117);
  const action = Number(el('bear-action').value);
  const [count, fps] = npcTiming(action);
  paintNpc(bear, el('npc-review').value, direction, action, Math.floor(bearTime * fps / 1000) % count);
  for(const {id,canvas} of figures){
    const ctx=context(canvas,84,128,z);ctx.translate(42,125);
    if(NPC[id] && walk) paintNpc(ctx,id,direction,1,Math.floor(elapsed * .012) % 8);
    else if(NPC[id])paintNpc(ctx,id,directions.indexOf(dir),m==='walk'?1:0,m==='standing'?0:tick%(m==='walk'?4:2));
    else player(ctx,id,dir,m,tick);
  }
  const key=el('asset').value, [,kind,variant,state]=key.split('.');
  const f=key.startsWith('prop.') && FRAMES[kind];
  const w=f?f.w:100,h=f?Math.max(f.ay,76)+Math.max(f.h-f.ay,4):105;
  const ctx=context(el('compare'),w+96,h,z);
  ctx.translate(22,f?Math.max(f.ay,76):100);player(ctx,'boy','front','standing',0);
  ctx.translate(46,0);player(ctx,'girl','front','standing',0);
  if(f){
    ctx.translate(28+f.ax,0);
    const active=variant==='open'||variant==='occupied'||variant?.startsWith('active-')||kind==='pet_basket'&&state!=='unwell';
    if(motionFrames[kind] && !variant){
      const count=motionFrames[kind], tick=Math.floor(elapsed/80);
      const phase=count===8 ? Math.round(7*(1-Math.cos(tick*Math.PI/12))/2) : tick%count;
      paintProp(ctx,kind,'',el('object-active').checked?1:0,phase);
    } else paintProp(ctx,kind,variant,active?1:0,Number(variant?.split('-')[1])||0);
  } else {ctx.translate(28,-96);picture(ctx,key,96);}
  requestAnimationFrame(render);
}
requestAnimationFrame(render);
