import { generatedBitmap } from './raster.js';

const templates=new Map();
const baseHair={
  boy:['#7b4a2d','#5a321d','#b07a50'],
  girl:['#8c4a2a','#66311a','#c2825a']
};
function template(body,view){
  const key=body+'-'+view;
  if(!templates.has(key)){
    const url=new URL('../../assets/art/heads/'+key+'.json',import.meta.url);
    templates.set(key,fetch(url).then(response=>{
      if(!response.ok) throw Error('Missing player head '+key);
      return response.json();
    }).catch(error=>{templates.delete(key);throw error;}));
  }
  return templates.get(key);
}
export function approvedHead(look,view,expression,withHair){
  const {body,skinId,haircolor,eyes}=look;
  const key=['head',body,view,skinId,haircolor,eyes,expression,withHair].join('|');
  return generatedBitmap(key,async()=>{
    const p=await template(body,view);
    const profile=view==='left'||view==='right';
    const face=p.features[expression]||p.features.neutral;
    const features=eyes==='sleepy' && view!=='back'
      ? '<g transform="translate(0 -446) scale(1 .80) translate(0 446)">'+face+'</g>' : face;
    const glints=eyes==='sparkle' && expression!=='happy' && view==='front'
      ? '<path fill="#fff9e4" d="M-43 -449l2 -4 1 4 4 1 -4 1 -1 4 -2 -4 -4 -1z M37 -449l2 -4 1 4 4 1 -4 1 -1 4 -2 -4 -4 -1z"/>' : '';
    const hair=withHair?p.front:'';
    const layers=(withHair?p.back:'')+(profile?p.skull+features+p.ears:p.ears+p.skull+features)+glints+hair;
    let drawing=p.transform.replace('CONTENT',()=>layers);
    if(skinId!=='skin2'){
      for(const [color,replacement] of [['#ffe1cd',look.skin],['#f4c0a4',look.skinShade],['#e3a487',look.skinDeep]]){
        drawing=drawing.replaceAll(color,replacement);
      }
    }
    if(haircolor!==(body==='boy'?'brown':'dark')){
      for(const [i,col] of baseHair[body].entries())drawing=drawing.replaceAll(col,[look.hairColor,look.hairShade,look.hairLight][i]);
    }
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="152" height="146" viewBox="-152 -610 304 292">'+drawing+'</svg>';
    return new Blob([svg],{type:'image/svg+xml'});
  });
}
