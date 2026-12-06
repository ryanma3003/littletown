import { paintFishingPlayer } from './characters.js';

const INK = '#765748';
const TAU = Math.PI * 2;
const smooth = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

function fill(ctx, colour, stroke = 0, ink = INK) {
  ctx.fillStyle = colour;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = stroke;
    ctx.strokeStyle = ink;
    ctx.stroke();
  }
}

function oval(ctx, x, y, rx, ry, colour, stroke = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); fill(ctx, colour, stroke);
}

function fishBody(ctx, orange) {
  ctx.beginPath(); ctx.moveTo(-12,-1);
  ctx.bezierCurveTo(-4, orange ? -12 : -16, 11, orange ? -11 : -15, 18,-3);
  ctx.bezierCurveTo(22,4, 8,orange ? 10 : 14, -2,orange ? 8 : 10);
  ctx.quadraticCurveTo(-8,5,-12,1); ctx.closePath();
}

/** A profile shared by the scene, identification cards and album. */
export function paintPondFish(ctx, fish, size, phase = 0) {
  const orange = fish === 'goldfish';
  const tail = Math.sin(phase) * 2;
  ctx.save(); ctx.translate(size * .51, size * .53); ctx.scale(size / 45, size / 45);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-10, -1);
  ctx.quadraticCurveTo(-17,-7,-21,-7+tail);
  ctx.quadraticCurveTo(-21,-3,-18,0);
  ctx.quadraticCurveTo(-21,3,-20,7+tail);
  ctx.quadraticCurveTo(-16,6,-10,2); ctx.closePath();
  fill(ctx, orange ? '#df9357' : '#a1ad79', .85);

  ctx.beginPath(); ctx.moveTo(-8,-6);
  if (orange) ctx.quadraticCurveTo(-4,-15,6,-13);
  else {
    for (const [x,y] of [[-6,-12],[-3,-15],[0,-14],[3,-16],[6,-14],[9,-14]]) ctx.lineTo(x,y);
  }
  ctx.quadraticCurveTo(9,-12,12,-6); ctx.closePath();
  fill(ctx, orange ? '#e39b60' : '#8c9e72', .8);
  fishBody(ctx, orange); fill(ctx, orange ? '#e9a45f' : '#aaba88', 1.05);

  ctx.save(); fishBody(ctx, orange); ctx.clip();
  oval(ctx, 1, 4.6, 16, 5.7, orange ? '#f4c480' : '#d7ca8e');
  if (orange) {
    ctx.strokeStyle = '#bb7848'; ctx.lineWidth = .48;
    for (const y of [-3, .8, 4.1]) for (const x of [-7,-3,1,5]) {
      ctx.beginPath(); ctx.moveTo(x,y-1.2); ctx.quadraticCurveTo(x+2.4,y,x,y+1.2); ctx.stroke();
    }
  } else {
    ctx.strokeStyle = '#738363'; ctx.lineWidth = 1.65;
    for (const x of [-7,-3,1,5]) {
      ctx.beginPath(); ctx.moveTo(x,-9); ctx.quadraticCurveTo(x-1.4,0,x+.9,7); ctx.stroke();
    }
    oval(ctx, 12, 3, 4.8, 2.7, '#7d9f9d');
    oval(ctx, 7.5,-2.1, 1.8, 2.05, '#3c5554');
  }
  ctx.restore();

  ctx.beginPath(); ctx.moveTo(7,-1);
  ctx.quadraticCurveTo(3,6,-2,4.2); ctx.quadraticCurveTo(1,1,7,-1); ctx.closePath();
  fill(ctx, orange ? '#e5a361' : '#9da97b', .61);
  oval(ctx, 13,-3.8, 1.8, 1.8, '#fff3d5');
  oval(ctx, 13.4,-3.85, 1.10, 1.17, '#433c34');
  oval(ctx, 13.65,-4.25, .32, .35, '#ffffff');
  ctx.beginPath(); ctx.moveTo(16.8,1.05); ctx.quadraticCurveTo(18.0,1.55,19.0,.9);
  ctx.strokeStyle = INK; ctx.lineWidth = .6; ctx.stroke();
  ctx.restore();
}

export function paintRodCard(ctx, size) {
  ctx.save(); ctx.scale(size / 48, size / 48);
  ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 3.8;
  ctx.beginPath(); ctx.moveTo(6,40); ctx.quadraticCurveTo(19,27,42,8); ctx.stroke();
  ctx.strokeStyle = '#cf9d68'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(42,9); ctx.lineTo(43,34); ctx.strokeStyle = '#758a86'; ctx.lineWidth = 1; ctx.stroke();
  oval(ctx,43,35,2.3,3.3,'#e59783',.65); oval(ctx,12,37,4,3.8,'#96b8b2',.95);
  ctx.restore();
}

export const POND_FRAME = { width: 440, height: 228 };

function shoreline(ctx, clock) {
  ctx.fillStyle = '#d9e6bd'; ctx.fillRect(0,0,440,228);
  ctx.beginPath(); ctx.moveTo(159,0);
  ctx.bezierCurveTo(136,53,197,91,178,146);
  ctx.bezierCurveTo(170,176,145,204,153,228);
  ctx.lineTo(440,228); ctx.lineTo(440,0); ctx.closePath();
  const water = ctx.createLinearGradient(0,0,30,228);
  water.addColorStop(0,'#a8d0ce'); water.addColorStop(1,'#7cb6be');
  fill(ctx, water, 5, '#d0d6a9');

  for (const [i, x, y] of [[0,269,29],[1,386,85],[2,210,105],[3,407,169],[4,222,194],[5,328,209],[6,321,59]]) {
    ctx.beginPath(); ctx.moveTo(x - 16,y);
    ctx.quadraticCurveTo(x,y + Math.sin(clock * 1.6 + i) * 3,x + 17,y + 1);
    ctx.strokeStyle = '#e4f0df9a'; ctx.lineWidth = 1.25; ctx.stroke();
  }
  for (const [x, y, r] of [[327,119,13],[349,125,10],[395,39,12]]) {
    ctx.beginPath(); ctx.moveTo(x,y); ctx.ellipse(x,y,r,r*.51,-.11,.48,TAU-.35); ctx.closePath();
    fill(ctx,'#87a477',.8,'#678779');
  }
  for (const [x,y] of [[29,58],[114,36],[63,190],[131,214],[15,145]]) {
    ctx.beginPath(); ctx.moveTo(x-4,y-2); ctx.lineTo(x,y); ctx.lineTo(x+3,y-5);
    ctx.strokeStyle = '#94ac78'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  oval(ctx,125,184,32,8,'#c8b18b');
  oval(ctx,103,184,17,4,'#a69b7480');
}

export function paintFishingScene(ctx, outfit, stage, fish, progress, clock, quietMotion = false) {
  const t = quietMotion ? 0 : clock;
  const ease = smooth(progress);
  shoreline(ctx, t);
  const actor = { x: 109, y: 184, scale: 1.66 };
  ctx.save(); ctx.translate(actor.x,actor.y); ctx.scale(actor.scale,actor.scale);
  const tip = paintFishingPlayer(ctx, outfit, stage, quietMotion && stage === 'casting' ? .84 : progress, t);
  ctx.restore();

  const splash = (x,y,r) => {
    ctx.beginPath(); ctx.ellipse(x,y,r,Math.max(1.4,r*.32),0,0,TAU);
    ctx.strokeStyle = '#e8f6eb'; ctx.lineWidth = 1.35; ctx.stroke();
  };
  if (tip) {
    const x = actor.x + tip.x * actor.scale, y = actor.y + tip.y * actor.scale;
    const reeling = stage === 'reeling', bite = stage === 'bite';
    const aimed = stage === 'casting' || stage === 'waiting' || bite || reeling;
    const flight = stage === 'casting' ? Math.max(0,(progress-.36)/.64) : 1;
    const reach = aimed ? smooth(flight) : 0;
    const target = { x: reeling ? mix(307,217,ease) : 307,
      y: reeling ? mix(154,164,ease) : 154 + (bite ? Math.sin(t*7)*3.4 : Math.sin(t*2.8)*1.1) };
    const float = { x: mix(x,target.x,reach), y: mix(y+12,target.y,reach) - Math.sin(flight*Math.PI)*36 };
    ctx.beginPath(); ctx.moveTo(x,y); ctx.quadraticCurveTo((x+float.x)/2,float.y+8,float.x,float.y);
    ctx.strokeStyle = '#586e6e'; ctx.lineWidth = .95; ctx.stroke();
    oval(ctx,float.x,float.y,3.5,4.7,'#fff0d4',.65);
    oval(ctx,float.x,float.y+1.5,3.1,2,'#ce816f');
    if (reach > .98) splash(float.x,float.y+4,(bite ? 14 : 8) + Math.sin(t*3)*2.2);
    if (bite) {
      splash(float.x,float.y+4,24+Math.sin(t*5)*3);
      ctx.fillStyle='#fff4d0'; ctx.fillRect(float.x-1.5,float.y-29,3,9);
      oval(ctx,float.x,float.y-16.5,1.6,1.6,'#fff4d0');
    }
  }

  if (fish && ['observe','identified','releasing'].includes(stage)) {
    const moving = stage === 'releasing';
    const x = moving ? mix(220,366,ease) : 220, y = moving ? mix(163,199,ease) : 162;
    const size = (fish === 'goldfish' ? 38 : 48) * (moving ? mix(1,.51,ease) : 1);
    ctx.save(); ctx.globalAlpha = moving ? mix(1,.12,ease) : 1;
    ctx.translate(x-size/2,y-size/2);
    paintPondFish(ctx,fish,size,t*4); ctx.restore();
    if (moving) splash(x-14,y+7,7+13*ease);
  }
}
