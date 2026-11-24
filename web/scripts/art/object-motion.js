// Component coordinates refer to a 128 × 128 view of each approved illustration.
// Scale back into the prop's world-space rectangle before drawing.
const houseDoors = {
  house_home: [44, 68, 78, 120], house_bakery: [47, 73, 80, 121],
  house_school: [49, 75, 80, 121], house_clinic: [49, 67, 79, 120],
};
export const motionFrames = {
  house_home:8, house_bakery:8, house_school:8, house_clinic:8,
  wardrobe:8, fridge:8, swings:24, seesaw:24, kitchen_sink:8, clinic_sink:8,
  stove:8, sandbox_toys:12, duck:8, fountain:12, easel:8, color_easel:8
};
const swingMask = new Path2D('M38 19 H59 V91 H61 V111 H38 V91 Z');
const beamMask = new Path2D('M0 0 H128 V68 H0Z');
const standMask = new Path2D('M37 128 L39 111 L45 102 L53 60 Q55 44 64 46 Q73 45 76 62 L85 103 L89 111 L91 128Z');
const field = new Path2D('M0 0 H128 V128 H0Z');
function clipped(c,path,draw){
  c.save(); c.clip(path); draw(); c.restore();
}
function except(c,path,draw){
  const mask=new Path2D(field);mask.addPath(path);
  c.save();c.clip(mask,'evenodd');draw();c.restore();
}
// Project a textured leaf about a vertical jamb. Distance to the viewer
// changes along its width, so the grip grows and follows an arc in depth.
function doorLeaf(c,im,box,hinge,free,angle,backTexture) {
  const [,top,,bottom]=box, height=bottom-top, center=(top+bottom)/2;
  const span=free-hinge, cos=Math.cos(angle), sin=Math.sin(angle);
  const back=cos<0 && backTexture;
  const texture=back ? backTexture.image : im;
  const source=back ? backTexture.box : [hinge,top,free,bottom];
  const zoom=1/(1-.105*sin);
  const edgeX=hinge+span*cos*zoom;
  const edgeTop=center+(top-center)*zoom+height*.065*sin;
  const edgeBottom=edgeTop+height*zoom;
  if(Math.abs(edgeX-hinge)<.02)return;
  const A=[hinge,top], B=[edgeX,edgeTop], C=[edgeX,edgeBottom], D=[hinge,bottom];
  const sx=Math.min(source[0],source[2])*texture.width/128;
  const sy=source[1]*texture.height/128;
  const sw=Math.abs(source[2]-source[0])*texture.width/128;
  const sh=(source[3]-source[1])*texture.height/128;
  // Map the full texture onto two joined triangles, avoiding seams from
  // individually sampling narrow strips of the illustrated panel.
  function triangle(vertices,xAxis,yAxis,origin){
    c.save();c.beginPath();c.moveTo(...vertices[0]);c.lineTo(...vertices[1]);
    c.lineTo(...vertices[2]);c.closePath();c.clip();
    c.transform(...xAxis,...yAxis,...origin);
    if(source[2]<source[0]){c.translate(1,0);c.scale(-1,1);}
    c.drawImage(texture,sx,sy,sw,sh,0,0,1,1);c.restore();
  }
  triangle([A,B,C],[B[0]-A[0],B[1]-A[1]],[0,C[1]-B[1]],A);
  triangle([A,C,D],[C[0]-D[0],C[1]-D[1]],[0,height],A);
}
function entrance(c,im,box,t,double,fridge=false){
  if(t<=0)return;
  const [l,top,r,b]=box,mid=(l+r)/2;
  const arch=new Path2D();
  arch.moveTo(l,b);arch.lineTo(l,top+(fridge?1:15));
  if(fridge)arch.lineTo(r,top);
  else arch.bezierCurveTo(l,top-4,r,top-4,r,top+15);
  arch.lineTo(r,b);arch.closePath();
  clipped(c,arch,()=>{
    c.fillStyle=fridge?'#d4dfd4':'#594435';c.fillRect(l,top,r-l,b-top);
    if(fridge)for(const y of [top+20,top+41]){
      c.fillStyle='#f7eee0';c.fillRect(l+3,y,r-l-6,2);
      c.fillStyle='#a6b4a7';c.fillRect(l+3,y+2,r-l-6,1);
    }
  });
  // Arched doors need an alpha mask on the leaf itself. Copy the registered
  // panel once per source image so the masonry above the arch stays fixed.
  let panel=panels.get(im);
  if(!panel){
    panel=document.createElement('canvas');panel.width=im.width;panel.height=im.height;
    const g=panel.getContext('2d');g.scale(im.width/128,im.height/128);
    clipped(g,arch,()=>g.drawImage(im,0,0,128,128));panels.set(im,panel);
  }
  const angle=t*Math.PI*.46;
  if(double)doorLeaf(c,panel,box,l,mid,angle);
  doorLeaf(c,panel,box,r,double?mid:l,angle);
}
const panels=new WeakMap();
export const seesawAngle=frame=>Math.sin(frame*Math.PI/12)*.19;
const seesawAspect=120.46/56;
export function rideSeat(kind,frame) {
  if (kind === 'bench') return [[29, 64, 99][Math.floor(frame / 2)], 74];
  if (kind === 'sofa') return [[31, 64, 97][Math.floor(frame / 2)], 83];
  if (kind === 'waiting_chairs') return [frame < 2 ? 30 : 96, 70];
  const phase=Math.sin(frame*Math.PI/12);
  if(kind==='slide'){
    const t=Math.max(0,Math.min(1,(frame-3)/18));
    const ease=t*t*(3-2*t);
    return [48+65*ease,34+76*ease+7*Math.sin(Math.PI*ease)];
  }
  if(kind==='swings'){
    const angle=phase*.105;
    return [48.5-85*Math.sin(angle),19+85*Math.cos(angle)];
  }
  const angle=seesawAngle(frame);
  return [64-49*Math.cos(angle)+35*Math.sin(angle)/seesawAspect,
    70-49*seesawAspect*Math.sin(angle)-35*Math.cos(angle)];
}
export function paintObjectMotion(c,kind,im,layout,state,frame,openWardrobe){
  if(!motionFrames[kind] || (!state && kind!=='fountain'))return false;
  const [x,y,w,h]=layout;
  c.save();c.translate(x,y);c.scale(w/128,h/128);
  const full=()=>c.drawImage(im,0,0,128,128);
  const progress=Math.min(1,frame/7);
  if(kind==='swings'){
    except(c,swingMask,full);
    c.translate(48.5,19);c.rotate(Math.sin(frame*Math.PI/12)*.105);c.translate(-48.5,-19);
    clipped(c,swingMask,full);
  }else if(kind==='seesaw'){
    clipped(c,standMask,full);
    c.save();c.translate(64,70);c.scale(1,seesawAspect);c.rotate(seesawAngle(frame));c.scale(1,1/seesawAspect);c.translate(-64,-70);
    clipped(c,beamMask,()=>{
      full();
      // The stand obscures the middle of the board in the master.
      c.drawImage(im,im.width*.33,im.height*.29,im.width*.05,im.height*.22,54,37,21,28);
    });c.restore();clipped(c,standMask,full);
  }else if(kind==='sandbox_toys'){
    const handle=new Path2D('M77 68 L88 22 Q92 6 113 17 L119 23 L109 39 L99 42 L90 70Z');
    except(c,handle,full);
    c.translate(83,67);c.rotate(Math.sin(frame*Math.PI/6)*.09);c.translate(-83,-67);
    clipped(c,handle,full);
  }else if(kind==='duck'){
    const bill=new Path2D('M4 34 Q15 35 25 31 L29 38 Q20 47 7 42Z');
    except(c,bill,full);
    c.translate(26,35);c.rotate(-.14*Math.sin(frame*Math.PI/7));c.translate(-26,-35);
    clipped(c,bill,full);
  }else if(kind==='wardrobe' && openWardrobe){
    if(progress===0){full();c.restore();return true;}
    const spread=128*(101.88/86.52-1)/2;
    // Keep the cabinet carcass in place. Only expose the open master inside
    // the two jambs; its already-open leaves are textures for the reverse faces.
    full();
    const opening=new Path2D();opening.rect(13,22,102,83);
    clipped(c,opening,()=>c.drawImage(openWardrobe,-spread,0,128+2*spread,128));
    const angle=progress*Math.PI*.584;
    doorLeaf(c,im,[13,22,64,105],13,64,angle,
      {image:openWardrobe,box:[26,24,1,105]});
    doorLeaf(c,im,[64,22,115,105],115,64,angle,
      {image:openWardrobe,box:[102,24,127,105]});
  }else{
    full();
    if(houseDoors[kind])entrance(c,im,houseDoors[kind],progress,kind==='house_bakery'||kind==='house_school');
    if(kind==='fridge')entrance(c,im,[2,50,125,122],progress,false,true);
    if(kind==='kitchen_sink'||kind==='clinic_sink'){
      c.strokeStyle='rgba(137,202,218,.9)';c.lineWidth=2;
      const tx=kind==='kitchen_sink'?74:63;
      c.beginPath();c.moveTo(tx,22);c.quadraticCurveTo(tx-1,28,tx,34);c.stroke();
      for(let i=0;i<3;i++){c.beginPath();c.arc(tx+(i-1)*2,33+(frame+3*i)%8,.9,0,Math.PI*2);c.stroke();}
    }
    if(kind==='stove'){
      c.strokeStyle='#e99948';c.lineWidth=1.4;
      c.beginPath();c.ellipse(30,30,9+frame%2,3,0,0,Math.PI*2);c.stroke();
    }
    if(kind==='fountain'){
      c.strokeStyle='rgba(240,255,254,.78)';c.lineWidth=1.15;
      for(const sign of [-1,1])for(let i=0;i<3;i++){
        const f=((frame+4*i)%12)/12;
        const dx=64+sign*(26+f*6),dy=68+f*23;
        c.beginPath();c.moveTo(dx,dy);c.lineTo(dx+sign*.6,dy+3);c.stroke();
      }
    }
    if(kind==='easel'||kind==='color_easel'){
      c.lineCap='round';c.lineWidth=2.2;c.strokeStyle='#758e76';
      c.beginPath();c.moveTo(40,51);c.quadraticCurveTo(48,45,48+progress*16,47-progress*7);c.stroke();
    }
  }
  c.restore();return true;
}
