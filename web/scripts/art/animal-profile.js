// Profile contours in head-local coordinates, facing right. The ear, muzzle,
// brow and cheek are drawn separately so hats and expressions stay registered.
const paths = new Map();
function paint(c,d,fill,stroke='#684b39',width=.77) {
  let p=paths.get(d);
  if(!p){p=new Path2D(d);paths.set(d,p);}
  if(fill){c.fillStyle=fill;c.fill(p);}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
}
const skull={
  rabbit:'M-14 -7 Q-14 -16 -4 -16 Q5 -17 10 -10 Q12 -5 16 -3 Q21 -1 19 4 Q17 12 6 14 Q-4 17 -12 11 Q-19 5 -14 -7Z',
  fox:'M-16 -7 Q-14 -14 -3 -15 Q6 -16 11 -9 Q14 -2 23 -2 Q27 -2 26 1 Q22 10 7 13 L-4 17 L-15 12 L-19 12 L-16 9 L-21 8 Q-18 4 -16 -7Z',
  cat:'M-16 -7 Q-13 -16 -3 -16 Q6 -16 10 -8 Q12 -2 18 0 Q21 2 19 5 Q17 12 8 14 Q-3 18 -12 11 Q-19 6 -16 -7Z',
  dog:'M-14 -7 Q-13 -16 -5 -18 L-3 -20 Q-1 -21 1 -18 Q8 -19 12 -9 Q14 -3 19 -4 Q26 -5 24 2 Q24 12 13 15 Q0 19 -11 12 Q-18 7 -14 -7Z',
  mouse:'M-15 -5 Q-14 -15 -4 -16 Q5 -18 10 -9 Q14 -2 21 0 Q25 1 23 4 Q18 12 4 14 Q-4 16 -12 10 Q-18 5 -15 -5Z',
  pig:'M-16 -7 Q-13 -18 -1 -17 Q8 -17 12 -9 Q14 -4 20 -4 L21 5 Q17 14 5 15 Q-5 16 -13 11 Q-20 6 -16 -7Z'
};
const upright='M-10 -11 Q-17 -22 -17 -36 Q-17 -46 -12 -47 Q-6 -47 -3 -35 Q1 -21 -3 -11Z';
const point='M-13 -11 Q-13 -21 -8 -26 Q-5 -26 1 -13Z';
export function animalProfile(c,R,sp){
  const type=sp.snout, lop=sp.flop, tabby=sp.tabby;
  c.save();c.translate(R.head.x,R.head.y);c.scale(R.head.r/16,R.head.r/16);
  if(type==='rabbit'&&!lop){
    c.save();c.translate(6,-.4);c.rotate(.12);paint(c,upright,sp.fur);c.restore();
    paint(c,upright,sp.fur);paint(c,'M-10 -15 Q-16 -29 -14 -40 Q-11 -45 -7 -32 Q-4 -21 -6 -15Z','#efbba7',null);
  }
  if(type==='cat'||type==='fox'){
    c.save();c.translate(8,2);paint(c,point,sp.fur);c.restore();
  }
  paint(c,skull[type],sp.fur);
  if(type==='fox'){
    paint(c,'M-14 7 Q-7 8 0 4 Q7 0 14 1 L25 -1 Q24 8 9 12 L-3 16 L-15 11 L-12 10Z','#fae1c1',null);
  }else if(type==='dog'||lop){
    paint(c,'M6 4 Q11 -1 17 -2 Q23 -4 23 1 Q22 11 13 14 Q4 16 3 12 Q1 8 6 4Z',sp.muzzle,null);
  }
  if(type==='cat'||type==='fox'){
    paint(c,point,type==='fox'?'#795741':sp.fur);
    paint(c,'M-10 -13 L-8 -22 Q-5 -20 -2 -14Z',sp.earInner,null);
  }
  if(type==='mouse'){
    paint(c,'M-9 -9 C-22 -2 -30 -17 -23 -25 Q-13 -34 -6 -23 Q-2 -17 -6 -11Z',sp.fur);
    paint(c,'M-10 -10 Q-20 -5 -23 -16 Q-26 -24 -18 -25 Q-9 -27 -7 -18Z',sp.earInner,null);
  }
  if(type==='pig'){
    paint(c,'M-12 -14 Q-12 -21 -5 -20 Q2 -19 1 -10 Q0 -5 -5 -7Z',sp.fur);
    paint(c,'M16 -5 Q23 -8 24 -3 Q27 5 20 7 Q15 7 15 2Z',sp.snoutCol);
    paint(c,'M20 -2 Q19 0 20 2 M23 -3 L23 0',null,'#95685b',.9);
  }else{
    const x=type==='fox'?24:type==='mouse'?22:type==='dog'?22:17;
    c.save();c.translate(x,-1);paint(c,'M-2.5 -1.5 Q-.8 -3 2 -1.8 Q4 -.7 1.4 1.7 Q-.8 3.4 -2.5 -.2Z',type==='mouse'?'#ba8e83':'#604431');c.restore();
  }
  if(type==='dog'||lop){
    const length=lop?1.53:1;
    c.save();c.translate(-8,-9);c.rotate(R.anim==='walk'?.06*R.wag:0);c.scale(1,length);
    paint(c,'M-4 -4 Q2 -8 6 -1 Q10 7 8 18 Q7 27 -1 27 Q-11 27 -13 18 Q-13 10 -8 2Z',sp.earFur||sp.fur);c.restore();
  }
  const ex=type==='fox'?8:type==='mouse'?9:8.4;
  c.save();c.translate(ex,-5);
  if(R.eyes==='happy')paint(c,'M-1.5 0 Q0 -3 2 0',null);
  else{paint(c,'M-1.5 -1 Q-1.6 -4 .4 -3.8 Q2.4 -3.6 2.1 .4 Q1.8 3.4 -.1 2.7 Q-1.6 2 -1.5 -1Z','#493526',null);paint(c,'M.1 -2.1 L.45 -2.5',null,'#fff4de',.75);}
  paint(c,'M-2 -6.3 Q-.5 -8 1.6 -7.2',null,'#855f48',.8);c.restore();
  const x=type==='fox'?17:type==='mouse'?17:type==='pig'?14:13;
  c.save();c.translate(x,6);paint(c,R.mouth==='open'?'M-3 0 Q0 3 4 0 Q1 6 -3 0Z':'M-3 0 Q.4 3.5 4 .2',R.mouth==='open'?'#915f53':null);c.restore();
  if(type==='cat'||type==='mouse'){
    paint(c,'M10 4 L2 2 M10 6 L1 6 M10 7 L4 10',null,'#8b7160',.65);
    if(tabby)paint(c,'M-15 -5 Q-8 -4 0 -7 Q-4 -2 -15 -1Z M-15 2 Q-8 3 -2 0 Q-7 6 -14 6Z','#91858a',null);
  }
  c.restore();
}

// Eight distance-sampled poses: contact, load, midstance, toe-off, release,
// folded swing, passing, reach. One half-cycle separates the two limbs.
const strideX=[1,.52,.04,-.47,-.94,-.58,.06,.72];
const clearance=[0,0,0,0,.08,.17,.15,.07];
const toeAngle=[-.15,0,0,.07,.30,.36,.13,-.10];
function bend(root,end,length,outward){
  const dx=end.x-root.x,dy=end.y-root.y,d=Math.max(.001,Math.hypot(dx,dy));
  const h=Math.sqrt(Math.max(0,length*length-.25*d*d))*outward;
  return {x:(root.x+end.x)/2+h*dy/d,y:(root.y+end.y)/2-h*dx/d};
}
export function sideStride(R,frame,sp){
  const b=R.b, compact=sp.snout==='dog'||sp.snout==='pig';
  const length=-b.hipY-b.footH*.64;
  const reach=length*(compact?.43:.52);
  for(let i=0;i<2;i++){
    const k=(frame+i*4)%8, leg=R.legs[i], arm=R.arms[i];
    leg.foot={x:leg.hip.x+strideX[k]*reach,y:-clearance[k]*length};
    const ankle={x:leg.foot.x,y:leg.foot.y-b.footH*.64};
    leg.knee=bend(leg.hip,ankle,length*.52,1);
    leg.pitch=toeAngle[k];
    const beat=k*Math.PI/4;
    // The upper arm counter-swings. Increasing elbow flexion on the forward
    // swing brings the paw up while the trailing arm extends behind the hip.
    const upper=-.48*Math.cos(beat), lower=upper+.30-.24*Math.cos(beat-.35);
    const humerus=b.armLen*.54,forearm=b.armLen*.49;
    arm.el={x:arm.sh.x+Math.sin(upper)*humerus,y:arm.sh.y+Math.cos(upper)*humerus};
    arm.hand={x:arm.el.x+Math.sin(lower)*forearm,y:arm.el.y+Math.cos(lower)*forearm};
  }
  R.head.x+=.42*Math.sin(frame*Math.PI/4);
}
