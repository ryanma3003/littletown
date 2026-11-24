// Benny's drawing space is the approved front elevation, 186 × 327 at the soles.
// x=0 follows the spine. A segment's end is the next segment's joint.
const INK = '#694831', FUR = '#c99768', SHADOW = '#ac794e';
const CREAM = '#fbefdc', APRON = '#f9e9d9', PINK = '#f2c8ba';
const curves = new Map();
function shape(c, d, fill, stroke = INK, width = 1.75) {
  let path = curves.get(d);
  if (!path) {
    path = new Path2D(d);
    curves.set(d, path);
  }
  if (fill) { c.fillStyle = fill; c.fill(path); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(path); }
}
function patch(c,x,y,rx,ry,color) {
  c.beginPath(); c.ellipse(x,y,rx,ry,0,0,Math.PI*2); c.fillStyle=color; c.fill();
}
function local(c,x,y,angle,draw) {
  c.save(); c.translate(x,y); c.rotate(angle); draw(); c.restore();
}
function wash(c,x,y,r,light,dark) {
  const gradient=c.createRadialGradient(x-r*.35,y-r*.45,1,x,y,r);
  gradient.addColorStop(0,light); gradient.addColorStop(1,dark); return gradient;
}
function ear(c,x,y) {
  local(c,x,y,0,()=>{
    shape(c,'M-15 4 C-21 -17 5 -23 13 -9 Q21 3 8 13 Q-6 20 -15 4Z',FUR);
    shape(c,'M-9 3 C-13 -9 1 -14 7 -7 Q14 3 4 9Z','#e7b79c',null);
  });
}
function hat(c) {
  shape(c,'M-30 48 C-49 42 -47 12 -31 9 Q-21 4 -13 8 C-7 -4 12 -4 20 8 C41 3 51 23 41 37 Q37 44 29 48 L26 61 Q0 69 -27 59Z',wash(c,-4,25,51,'#fff8ec','#e7d6c1'));
  shape(c,'M-29 44 Q0 36 30 44 L26 59 Q0 53 -26 60Z',CREAM);
  shape(c,'M-23 31 Q-17 34 -16 41 M18 30 Q15 34 15 40',null,'#c5ae97',1.4);
}
function head(c,side,back,talking) {
  if (!side) { ear(c,-37,65); ear(c,37,65); }
  const outline=side?'M-41 70 Q-36 48 -9 50 Q16 49 30 71 Q33 83 45 89 Q63 91 65 99 Q64 120 45 132 Q23 146 -9 138 Q-43 136 -51 117 Q-57 96 -41 70Z':'M-41 76 Q-34 53 -12 52 Q16 45 34 63 Q43 71 47 86 Q66 118 44 132 Q26 147 -5 143 Q-40 144 -53 125 Q-64 109 -41 76Z';
  shape(c,outline,wash(c,-5,95,73,'#d0a275','#bb895b'));
  if (side) ear(c,-20,67);
  if (!back) {
    shape(c,side?'M25 100 Q39 87 52 91 Q69 93 65 105 Q62 121 43 133 Q20 145 15 128 Q11 113 25 100Z':'M-30 108 Q-24 91 -3 91 Q18 88 29 108 Q40 132 17 139 Q-8 148 -25 136 Q-37 129 -30 108Z',wash(c,0,110,62,'#ffecd6','#edd4b6'),null);
    for (const x of side?[25]:[-17,17]) {
      patch(c,x,86,side?3.1:4.4,6.3,'#3f291f'); patch(c,x-1,83.8,1.1,1.5,'#fff3d9');
      local(c,x,69,0,()=>shape(c,'M-5 1 Q0 -5 5 -1',null,INK,2.8));
    }
    local(c,side?58:0,100,0,()=>{
      shape(c,'M-11 -3 Q-8 -9 4 -7 Q15 -6 12 0 Q9 8 1 9 Q-8 8 -11 1Z','#61412d');
      shape(c,'M-5 -4 Q0 -6 5 -4',null,'#a17c59',1.3);
    });
    local(c,side?46:0,116,0,()=>{
      if(talking) shape(c,'M-12 1 Q-1 9 12 1 Q9 16 0 14 Q-8 13 -12 1Z','#715041');
      else shape(c,'M-13 1 Q-2 15 13 1',null,INK,1.9);
    });
  }
  local(c,side?-7:0,0,side?-.085:0,()=>hat(c));
}
function torso(c,side,back) {
  if(side) shape(c,'M-42 242 C-65 249 -73 227 -66 215 Q-56 199 -43 213 Q-35 225 -42 242Z',wash(c,-54,222,21,'#d4a77a',SHADOW));
  shape(c,side?'M-28 136 Q0 125 22 148 Q44 172 48 214 Q53 245 38 266 Q14 288 -25 279 Q-55 275 -56 246 Q-62 189 -41 153Z':'M-45 140 Q-23 126 9 129 Q43 129 56 154 Q77 185 73 239 Q72 276 41 286 Q-8 301 -47 279 Q-76 261 -70 215 Q-70 167 -45 140Z',wash(c,-7,202,98,'#d5a778',SHADOW));
  if(back) {
    shape(c,'M-48 143 L-38 137 L47 215 L38 221Z M45 140 L54 147 L-39 221 L-48 214Z',APRON);
    shape(c,'M-67 199 Q0 211 66 198 L68 210 Q0 222 -68 211Z',CREAM);
    shape(c,'M-1 208 Q-37 185 -34 212 Q-31 231 -4 214 L-16 240 L-6 243 L2 216 L15 242 L21 237 L8 212 Q37 230 35 207 Q32 191 4 205Z',APRON);
    shape(c,'M-14 263 Q-18 244 -1 238 Q15 235 18 253 Q24 266 8 270 Q-7 275 -14 263Z',FUR);
  } else {
    shape(c,side?'M-34 138 Q-5 129 22 163 L31 167 Q49 203 53 268 Q36 280 -5 274 Q5 247 -4 203 Q-10 160 -34 147Z':'M-37 137 L-24 137 L-24 162 L26 162 L25 137 L37 137 L39 163 Q42 189 54 208 L66 266 Q19 283 -66 270 L-54 206 Q-41 177 -37 162Z',wash(c,2,205,99,'#fff4e7','#efddc9'));
    shape(c,side?'M35 213 L51 212 L52 248 Q35 253 29 237 Q26 227 29 215Z':'M-32 212 Q0 214 32 212 Q38 249 8 252 Q-22 257 -30 237Z',PINK,'#b4806c',1.55);
  }
}
// Build a single tapered contour around shoulder/elbow/wrist or hip/knee/ankle.
// The outline follows the joint chain through flexion, keeping the bend continuous.
function chain(c,start,a,b,lengths,widths,color,ankle=false) {
  const [l1,l2]=lengths;
  const mid=[start[0]+Math.sin(a)*l1,start[1]+Math.cos(a)*l1];
  const end=[mid[0]+Math.sin(b)*l2,mid[1]+Math.cos(b)*l2];
  const edge=(point,angle,r)=>[point[0]+Math.cos(angle)*r,point[1]-Math.sin(angle)*r];
  const side=k=>[edge(start,a,k*widths[0]),edge(mid,(a+b)/2,k*widths[1]),edge(end,b,k*widths[2])];
  const [s,m,e]=side(1),[u,n,v]=side(-1);
  // Approach and leave each joint along its own bone; round only the corner.
  function bend(from, joint, to) {
    const near = (p, axis) => joint[axis] + (p[axis] - joint[axis]) * .38;
    c.lineTo(near(from,0),near(from,1));
    c.quadraticCurveTo(...joint,near(to,0),near(to,1));
    c.lineTo(...to);
  }
  c.beginPath(); c.moveTo(...s); bend(s,m,e);
  if (ankle) c.lineTo(...v); // The foot supplies the sole.
  else c.quadraticCurveTo(end[0]+Math.sin(b)*widths[2]*1.9,end[1]+Math.cos(b)*widths[2]*1.9,...v);
  bend(v,n,u);
  c.quadraticCurveTo(start[0]-Math.sin(a)*widths[0]*1.9,start[1]-Math.cos(a)*widths[0]*1.9,...s);
  c.closePath(); c.fillStyle=color; c.fill(); c.strokeStyle=INK;c.lineWidth=1.7;c.stroke();
  return end;
}
function foot(c,x,y,side,back,color) {
  local(c,x,y,0,()=>{
    shape(c,side?'M-16 -7 Q-11 -17 3 -14 Q10 -8 22 -7 Q34 -4 31 5 Q28 11 10 11 L-12 10 Q-21 8 -16 -7Z':'M-22 3 Q-23 -9 -12 -14 Q3 -21 15 -11 Q25 -4 24 5 Q21 12 0 11 Q-21 13 -22 3Z',color);
    if(!back)shape(c,side?'M22 -4 Q28 1 23 7 M15 -3 Q20 2 16 8':'M-12 -3 Q-16 2 -13 8 M9 -3 Q14 0 12 8',null,'#906241',1.3);
  });
}
// A palm-forward greeting. The forearm swings around the elbow; the wrist
// follows a fraction later. One contour joins the paw, forearm and shoulder.
function wavingArm(c,phase,bob) {
  const elbowX = -79, elbowY = 164 + bob;
  const swing = .22 * Math.sin(phase);
  const wristX = elbowX + 30 * Math.sin(swing);
  const wristY = elbowY - 30 * Math.cos(swing);
  const tilt = swing + .18 * Math.sin(phase - .6);
  function paw(x,y) {
    return [wristX + x*Math.cos(tilt) - y*Math.sin(tilt),
      wristY + x*Math.sin(tilt) + y*Math.cos(tilt)];
  }
  c.save();
  c.beginPath();
  c.moveTo(-43,143+bob);
  c.bezierCurveTo(-53,136+bob,-62,146+bob,-68,153+bob);
  c.bezierCurveTo(-69,148+bob,...paw(10,7),...paw(10,0));
  c.bezierCurveTo(...paw(16,-6),...paw(18,-15),...paw(13,-16));
  c.quadraticCurveTo(...paw(10,-17),...paw(8,-13));
  c.bezierCurveTo(...paw(8,-27),...paw(1,-30),...paw(-6,-27));
  c.bezierCurveTo(...paw(-15,-28),...paw(-19,-16),...paw(-13,-5));
  c.quadraticCurveTo(...paw(-10,0),...paw(-11,6));
  c.bezierCurveTo(elbowX-14,elbowY-2,elbowX-14,elbowY+13,elbowX-5,elbowY+16);
  c.bezierCurveTo(-73,186+bob,-54,175+bob,-46,164+bob);
  c.quadraticCurveTo(-36,151+bob,-43,143+bob);
  c.closePath();
  c.fillStyle=wash(c,-66,146,64,'#d0a070',SHADOW); c.fill();
  c.strokeStyle=INK; c.lineWidth=1.7; c.stroke();
  local(c,wristX,wristY,tilt,()=>{
    shape(c,'M-10 -23 Q-12 -20 -11 -17 M-3 -26 Q-5 -23 -4 -21',null,'#986e4d',1.2);
    shape(c,'M-7 -9 C-9 -15 -3 -18 0 -16 Q8 -15 6 -9 Q3 -6 -1 -7 Q-5 -5 -7 -9Z','#b58163',null);
  });
  c.restore();
}
export function paintBenny(c,dir,anim,frame) {
  const side=dir===2||dir===3, back=dir===1;
  const walk=anim===1, mix=anim===9, wave=anim===6, talk=anim===2;
  const count=walk||wave?8:mix?4:2, phase=frame/count*Math.PI*2;
  const bob=walk?-2*Math.sin(phase)**2:Math.cos(phase)*.85;
  c.save(); c.scale((dir===3?-1:1)*108/324.5,108/324.5); c.translate(0,-324.5);
  c.lineCap='round'; c.lineJoin='round';
  function leg(k) {
    const swing=walk?Math.cos(phase)*k:0;
    const lift=walk?Math.max(0,k*Math.sin(phase)):0;
    const hip=[side?5*k:30*k,253+bob];
    const upper=side?.39*swing:.07*k+.045*swing;
    const lower=side?.28*swing-.60*lift:.025*k;
    const ankle=chain(c,hip,upper,lower,[32,29-lift*(side?2:8)],[21,20,15],side&&k<0?SHADOW:FUR,true);
    foot(c,...ankle,side,back,side&&k<0?SHADOW:FUR);
  }
  function arm(k) {
    const swing=walk?k*Math.cos(phase):0;
    const shoulder=[side?(-8+4*k):54*k,155+bob];
    let upper=side?-.18-.32*swing:.26*k+.07*swing;
    // Flex the forearm relative to its parent, leading the paw on the forward swing.
    const flex = side ? .76 - .14*swing : -k*(.18 + .12*Math.max(0,swing));
    let lower=upper+flex;
    if (wave && k < 0) {
      wavingArm(c,phase,bob);
      return;
    }
    if(mix){upper=.08*k;lower=-k*(1.38+.19*Math.cos(phase));}
    if(talk&&k>0){
      upper=side ? -.14 : .38;
      lower=side ? .95+.18*Math.cos(phase) : -.45-.18*Math.cos(phase);
    }
    const paw=chain(c,shoulder,upper,lower,[39,38],[17,15,14],side&&k<0?SHADOW:wash(c,shoulder[0],184,87,'#d0a070','#b98455'));
    const pawLines = side ? 'M4 1 Q6 6 5 10 M10 -1 Q12 3 10 7' : 'M-7 -2 Q-9 5 -5 10 M3 0 Q3 7 7 10';
    local(c,...paw,-lower,()=>shape(c,pawLines,null,'#946b48',1.5));
    return paw;
  }
  if(side){leg(-1);arm(-1);} else leg(-1);
  leg(1);
  local(c,0,bob,0,()=>torso(c,side,back));
  local(c,side?1:0,bob+(walk?.55*Math.sin(phase):0),talk?.015*Math.cos(phase):0,()=>head(c,side,back,talk&&frame%2));
  const whiskHand=side?null:arm(-1); arm(1);
  if(mix&&whiskHand){
    local(c,...whiskHand,-.30+.16*Math.sin(phase),()=>{
      shape(c,'M-2 -3 Q0 -6 2 -3 L2 12 L-2 12Z','#be8a57');
      shape(c,'M0 11 C-10 19 -7 30 0 30 C8 30 10 20 0 11Z M0 11 Q-3 24 0 30',null,'#80766b',1.8);
    });
    local(c,0,235,0,()=>{
      shape(c,'M-36 -7 Q0 -15 36 -7 Q31 17 12 23 Q-25 34 -36 -7Z','#eed0a7');
      shape(c,'M-36 -7 Q0 -16 36 -7 Q18 2 -7 0 Q-27 0 -36 -7Z','#bd8f65');
    });
  }
  c.restore();
}
