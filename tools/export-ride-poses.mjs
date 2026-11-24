// Run from the project root. The shared seat anchor is at the child's pelvis.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { render } from '../concept/characters/src/render.mjs';
import { resetIds } from '../concept/characters/src/lib.mjs';
import * as boy from '../concept/characters/src/boy.mjs';
import * as girl from '../concept/characters/src/girl.mjs';

for (const model of [boy,girl]) {
  resetIds(model.name);
  const pose = {
    legs: {a:'translate(-24 -192) rotate(8) scale(1 .65) translate(24 192)',
      b:'translate(24 -192) rotate(-8) scale(1 .65) translate(-24 192)'},
    arms: {a:'rotate(-15 -64 -336)', b:'rotate(15 64 -336)'}
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="152" height="307" viewBox="-152 -603 304 614">${model.draw('front',pose)}</svg>`;
  const tmp=mkdtempSync(join(tmpdir(),'ride-pose-'));
  try {
    const html=join(tmp,'pose.html'), png=join(tmp,'pose.png');
    writeFileSync(html,'<!doctype html><body style="margin:0">'+svg+'</body>');
    render(html,png,152,307,{transparent:true});
    execFileSync('cwebp',['-quiet','-q','92',png,'-o',`web/assets/art/${model.name}_ride.webp`]);
  } finally { rmSync(tmp,{recursive:true,force:true}); }
}
