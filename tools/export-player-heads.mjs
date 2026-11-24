// Registered face and hair layers from the approved turnaround source.
import { writeFileSync, mkdirSync } from 'node:fs';
import { head, HEAD, ears, face, HT } from '../concept/characters/src/body.mjs';
import { mx, resetIds } from '../concept/characters/src/lib.mjs';
import * as boy from '../concept/characters/src/boy.mjs';
import * as girl from '../concept/characters/src/girl.mjs';

const output = new URL('../web/assets/art/heads/',import.meta.url);
mkdirSync(output,{recursive:true});
for (const model of [boy,girl]) {
  for (const view of ['front','back','right','left']) {
    const side=view==='right'||view==='left', sign=view==='left'?-1:1;
    const v=side?'side':view;
    resetIds(model.name+view);
    const hair=model.hairLayers(view,side?mx(HEAD.side,sign):HEAD[v],sign);
    const features={};
    for(const expression of ['neutral','happy','thinking','surprised','excited']){
      features[expression]=v==='back'?'':face(v,sign,{expr:expression,lash:model===girl});
    }
    const parts={back:hair.back,skull:head(v,sign),ears:ears(v,sign),front:hair.front,features,
      transform:HT('CONTENT')};
    writeFileSync(new URL(model.name+'-'+view+'.json',output),JSON.stringify(parts));
  }
}
