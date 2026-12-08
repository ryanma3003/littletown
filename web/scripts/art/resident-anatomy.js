// Joint coordinates come from the simulation pose. Draw the ankle into the
// foot and the wrist into the palm so neither joint needs a separate end cap.
const ink = '#705344';
function finish(c, fill, width) {
  c.closePath(); c.fillStyle = fill; c.fill();
  c.strokeStyle = ink; c.lineWidth = width; c.stroke();
}

// Feet roll at the heel or toe. The cuff follows the shin's actual ankle
// attachment, so the roll never exposes an empty gap above the footwear.
export function townLeg(c, R, i, skin, shoe, trousers) {
  const { hip, knee, foot, pitch = 0 } = R.legs[i];
  const { b, s, side, up } = R;
  const heel = b.footW * (side ? .36 : .43);
  const toe = b.footW * (side ? (shoe ? .62 : .54) : .43);
  const footHeight = b.footH * (shoe ? .83 : .72);
  const pivot = pitch > 0 ? toe : -heel;
  const cos = Math.cos(pitch), sin = Math.sin(pitch);
  const point = (x, y) => ({
    x: foot.x + pivot + (x - pivot) * cos - y * sin,
    y: foot.y + (x - pivot) * sin + y * cos,
  });
  const ankle = point(0, -footHeight);
  const bend = knee || mixPoint(hip, ankle, .52);
  const cuff = mixPoint(ankle, bend, shoe ? .12 : .24);
  const facing = side ? 1 : 0;
  const footColor = shoe?.color || skin;

  c.save();
  c.translate(foot.x + pivot, foot.y);
  c.rotate(pitch);
  c.translate(-pivot, 0);
  const collar = b.legW * (shoe ? .40 : .33);
  const shaft = footHeight * (shoe ? 1.52 : 1.96);
  c.beginPath();
  c.moveTo(-collar, -shaft);
  c.quadraticCurveTo(-heel - .15 * s, -footHeight * .52, -heel, -.23 * s);
  c.quadraticCurveTo(-heel * .82, 0, -heel * .53, 0);
  c.lineTo(toe * .69, 0);
  c.quadraticCurveTo(toe, 0, toe, -footHeight * .32);
  c.quadraticCurveTo(toe * .95, -footHeight * (.63 - facing * .14), collar, -footHeight * .77);
  c.quadraticCurveTo(collar * .86, -footHeight, collar, -shaft);
  finish(c, footColor, .68 * s);

  c.beginPath();
  if (shoe) {
    c.moveTo(-heel * .89, -1.0 * s);
    c.quadraticCurveTo((toe - heel) * .37, -.73 * s, toe * .90, -1.1 * s);
  } else if (!up) {
    for (const offset of side ? [.46, .70] : [-.28, .19]) {
      c.moveTo(toe * offset, -.63 * s);
      c.quadraticCurveTo(toe * offset - .38 * s, -1.56 * s, toe * offset - .55 * s, -1.89 * s);
    }
  }
  c.strokeStyle = ink;
  c.lineWidth = .40 * s;
  c.stroke();
  c.restore();

  const hipEdge = offset(hip, bend, b.legW * .52);
  const kneeEdge = offset(hip, cuff, b.legW * .44);
  const cuffEdge = offset(bend, cuff, b.legW * .35);
  const edge = (p, o, sign) => [p.x + o.x * sign, p.y + o.y * sign];
  const leftKnee = edge(bend, kneeEdge, -1);
  const rightKnee = edge(bend, kneeEdge, 1);
  const leftCuff = edge(cuff, cuffEdge, -1);
  const rightCuff = edge(cuff, cuffEdge, 1);

  c.beginPath();
  c.moveTo(...edge(hip, hipEdge, -1));
  c.quadraticCurveTo(...leftKnee, ...leftCuff);
  c.quadraticCurveTo(cuff.x, cuff.y + .70 * s, ...rightCuff);
  c.quadraticCurveTo(...rightKnee, ...edge(hip, hipEdge, 1));
  finish(c, trousers.color, .76 * s);
  if (trousers.cuff) {
    c.beginPath();
    c.moveTo(leftCuff[0], leftCuff[1] - 1.35 * s);
    c.quadraticCurveTo(cuff.x, cuff.y - .65 * s, rightCuff[0], rightCuff[1] - 1.35 * s);
    c.strokeStyle = trousers.cuff;
    c.lineWidth = .83 * s;
    c.stroke();
  }
}

function mixPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function offset(a, b, radius) {
  const x = b.x - a.x, y = b.y - a.y;
  const length = Math.hypot(x, y) || 1;
  return { x: y / length * radius, y: -x / length * radius };
}

export function residentLeg(c,R,i,fur,shoe) {
  const {hip,knee,foot} = R.legs[i], b = R.b;
  const ankleY = foot.y - b.footH*.64;
  const mid = knee || {x:(hip.x+foot.x)/2,y:(hip.y+ankleY)/2};
  const calf=b.legW*.48, ankle=b.legW*.31, toe=b.footW*(R.side?.76:.52);
  c.save();
  if (R.dir === 0 && R.handType !== 'human') {
    // The toe box widens equally either side of the ankle in a frontal view.
    const x=foot.x, y=foot.y, half=b.footW*.46;
    const toeBox=()=>{
      c.bezierCurveTo(x-ankle,y-2.8*R.s,x-half,y-3.2*R.s,x-half,y-1.8*R.s);
      c.bezierCurveTo(x-half,y-.45*R.s,x-half*.65,y-.38*R.s,x,y-.38*R.s);
      c.bezierCurveTo(x+half*.65,y-.38*R.s,x+half,y-.45*R.s,x+half,y-1.8*R.s);
      c.bezierCurveTo(x+half,y-3.2*R.s,x+ankle,y-2.8*R.s,x+ankle,ankleY);
    };
    c.beginPath();c.moveTo(hip.x-calf,hip.y);
    c.quadraticCurveTo(mid.x-calf,mid.y,x-ankle,ankleY);
    toeBox();
    c.quadraticCurveTo(mid.x+calf,mid.y,hip.x+calf,hip.y);
    finish(c,fur,.75*R.s);
    if (shoe) {
      const top=y-(shoe.boot?10.6*R.s:b.footH*.71);
      c.beginPath();c.moveTo(x-ankle,top);
      c.lineTo(x-ankle,ankleY);toeBox();c.lineTo(x+ankle,top);
      c.quadraticCurveTo(x,top+.75*R.s,x-ankle,top);
      finish(c,shoe.color,.82*R.s);
    } else if (!R.up && R.handType !== 'human') {
      c.beginPath();
      const hoof=R.handType==='hoof';
      for (const offset of hoof?[0]:[-.31,.31]) {
        const tx=x+half*offset;
        c.moveTo(tx,y-.55*R.s);
        c.quadraticCurveTo(tx,y-1.4*R.s,tx+half*offset*.16,y-(hoof?2.8:1.95)*R.s);
      }
      c.strokeStyle=ink;c.lineWidth=.5*R.s;c.stroke();
    }
    c.restore();
    return;
  }
  c.beginPath(); c.moveTo(hip.x-calf,hip.y);
  if (R.legs[i].pitch !== undefined) {
    c.bezierCurveTo(hip.x-calf,hip.y+(mid.y-hip.y)*.6,mid.x-calf,mid.y-calf*.5,mid.x-calf,mid.y);
    c.bezierCurveTo(mid.x-calf,mid.y+calf*.6,foot.x-ankle,ankleY-calf*.6,foot.x-ankle,ankleY);
    // Rotate the foot outline about the ankle. Its upper edge stays on the shin.
    c.save();c.translate(foot.x,ankleY);c.rotate(R.legs[i].pitch);c.translate(-foot.x,-ankleY);
  } else c.quadraticCurveTo(mid.x-calf*1.1,mid.y,foot.x-ankle,ankleY);
  c.quadraticCurveTo(foot.x-ankle*1.35,foot.y-.6,foot.x-ankle,foot.y-.48);
  c.bezierCurveTo(foot.x-ankle*.2,foot.y-.12,foot.x+toe*.83,foot.y-.14,foot.x+toe,foot.y-1);
  c.bezierCurveTo(foot.x+toe*1.12,foot.y-2.8,foot.x+ankle*1.16,ankleY+.35,foot.x+ankle,ankleY-1);
  if (R.legs[i].pitch !== undefined) {
    c.restore();c.bezierCurveTo(foot.x+ankle,ankleY-calf,mid.x+calf,mid.y+calf*.7,mid.x+calf,mid.y);
    c.bezierCurveTo(mid.x+calf,mid.y-calf*.65,hip.x+calf,hip.y+calf,hip.x+calf,hip.y);
  } else c.quadraticCurveTo(mid.x+calf*1.1,mid.y,hip.x+calf,hip.y);
  finish(c,fur,.75*R.s);
  if(shoe){
    if (R.legs[i].pitch) {
      c.translate(foot.x,ankleY);c.rotate(R.legs[i].pitch);c.translate(-foot.x,-ankleY);
    }
    const boot=shoe.boot, height=boot?10.6*R.s:b.footH*.71;
    const heel=foot.x-b.footW*.41, front=foot.x+toe+.6*R.s;
    const top=foot.y-height;
    c.beginPath();c.moveTo(heel,top);
    c.quadraticCurveTo(foot.x,top+(boot?1:2)*R.s,foot.x+ankle+.8*R.s,top);
    c.quadraticCurveTo(foot.x+ankle,foot.y-3.6*R.s,front-2*R.s,foot.y-3*R.s);
    c.quadraticCurveTo(front+.6*R.s,foot.y-2.5*R.s,front,foot.y-.8*R.s);
    c.quadraticCurveTo((front+heel)/2,foot.y+.05*R.s,heel,foot.y-.55*R.s);
    c.quadraticCurveTo(heel-.55*R.s,foot.y-2.6*R.s,heel,top);
    finish(c,shoe.color,.82*R.s);
  }
  c.restore();
}

export function residentArm(c,R,i,skin,sleeve) {
  const {sh,el,hand,handPose,palmTurn=0,seamlessSleeve}=R.arms[i], w=R.b.armW;
  const angle=(p,q)=>Math.atan2(q.x-p.x,q.y-p.y);
  const upper=angle(sh,el), lower=angle(el,hand);
  const normal=(p,a,r)=>[p.x+Math.cos(a)*r,p.y-Math.sin(a)*r];
  const elbowAngle=Math.atan2(Math.sin(upper)+Math.sin(lower),Math.cos(upper)+Math.cos(lower));
  const before=(p,q,k)=>[p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k];
  const edge=(a,b,d,path=c)=>{
    path.lineTo(...before(b,a,.38)); path.quadraticCurveTo(...b,...before(b,d,.38));path.lineTo(...d);
  };
  // The hand point is also the prop grip. Place the wrist just behind it.
  const size=R.b.handR, grip=Boolean(R.prop)||R.anim==='eat';
  const human=R.handType==='human', hoof=R.handType==='hoof';
  const wrist={x:hand.x-Math.sin(lower)*size*.65,y:hand.y-Math.cos(lower)*size*.65};
  const fruitCradle = handPose === 'fruit-cradle';
  const mirror = fruitCradle ? (R.up ? 1 : -1) : R.side ? 1 : i === 0 ? 1 : -1;
  const at=(x,y)=>{
    const palm = lower + palmTurn * Math.min(y, 1);
    return [wrist.x+(Math.cos(palm)*x*mirror+Math.sin(palm)*y)*size,
      wrist.y+(-Math.sin(palm)*x*mirror+Math.cos(palm)*y)*size];
  };
  const near=k=>[normal(sh,upper,k*w*.48),normal(el,elbowAngle,k*w*.46),at(k*mirror*.51,0)];
  const [s,e,p]=near(mirror), [u,n,v]=near(-mirror);
  const onCradle = (x, y) => [hand.x + (R.up ? -x : x) * size, hand.y + y * size];
  const rodGrip = handPose === 'rod-grip';
  const raisedPaw = handPose === 'paw-open' || handPose === 'paw-back' || handPose === 'paw-edge';
  const onPaw = (x, y) => [hand.x + (i ? x : -x) * size, hand.y + y * size];
  c.beginPath();c.moveTo(...s);edge(s,e,p);
  if (rodGrip || raisedPaw) {
    // Keep these silhouettes oriented to the viewer. The forearm enters through
    // the near side of the paw, and the rod remains anchored at its center.
    const depth = rodGrip && R.prop.towardCamera ? R.prop.cast : 0;
    const rx = size * (rodGrip ? (R.up ? .91 : .97 + .21 * depth) : R.side ? .93 : .77);
    const ry = size * (rodGrip ? (R.up ? .89 : .77 + .27 * depth) : R.side ? .56 : .93);
    const incoming = Math.atan2((wrist.y - hand.y) / ry, (wrist.x - hand.x) / rx);
    const start = incoming + .88, end = incoming + Math.PI * 2 - .88;
    const point = a => [hand.x + rx * Math.cos(a), hand.y + ry * Math.sin(a)];
    const distance = ([x, y]) => Math.hypot(x - p[0], y - p[1]);
    const reverse = distance(point(end)) < distance(point(start));
    const entry = reverse ? end : start;
    c.quadraticCurveTo(...p, ...point(entry));
    c.ellipse(hand.x, hand.y, rx, ry, 0, entry, reverse ? start : end, reverse);
    c.lineTo(...v);
  } else if (fruitCradle) {
    // The fingers curl up around the fruit while the forearm joins the base of the palm.
    c.bezierCurveTo(...onCradle(-.51,.75),...onCradle(.70,.82),...onCradle(1.06,.39));
    c.bezierCurveTo(...onCradle(1.36,.07),...onCradle(1.34,-.63),...onCradle(.99,-.61));
    c.quadraticCurveTo(...onCradle(.77,-.60),...onCradle(.69,-.17));
    c.quadraticCurveTo(...onCradle(.31,.02),...onCradle(.04,-.12));
    c.quadraticCurveTo(...onCradle(-.17,-.44),...onCradle(-.50,-.33));
    c.quadraticCurveTo(...onCradle(-.68,-.28),...v);
  } else if (handPose === 'palm') {
    const tip = human ? 1.78 : 1.43;
    c.quadraticCurveTo(...at(.78,.55),...at(.70,tip-.22));
    c.quadraticCurveTo(...at(.60,tip+.12),...at(.40,tip-.03));
    c.quadraticCurveTo(...at(.20,tip+.22),...at(.02,tip+.02));
    c.quadraticCurveTo(...at(-.35,tip+.13),...at(-.43,.86));
    // In a front wave this is the chest-facing side of the palm.
    c.bezierCurveTo(...at(-.75,1.15),...at(-1.08,1.04),...at(-.94,.67));
    c.quadraticCurveTo(...at(-.82,.36),...at(-.63,.24));
  } else if (handPose === 'grip') {
    c.bezierCurveTo(...at(.86,.24),...at(.92,.99),...at(.54,1.25));
    c.quadraticCurveTo(...at(.06,1.51),...at(-.46,1.22));
    c.quadraticCurveTo(...at(-.91,1.04),...at(-.77,.58));
  } else if (hoof) {
    c.bezierCurveTo(...at(.68,.45),...at(.81,1.12),...at(.38,1.26));
    c.quadraticCurveTo(...at(.15,1.31),...at(.05,1.03));
    c.quadraticCurveTo(...at(-.38,1.53),...at(-.58,1.12));
  } else {
    c.bezierCurveTo(...at(.58,.18),...at(grip?1.22:.98,.35),...at(grip?.89:.84,.78));
    c.quadraticCurveTo(...at(.67,.99),...at(.48,.69));
    const pointing=human && R.prop?.kind==='point' && i===1;
    const tip=pointing?2.1:grip?1.08:human?1.74:1.43;
    c.bezierCurveTo(...at(.62,tip),...at(.26,tip+.14),...at(.06,tip));
    c.bezierCurveTo(...at(-.36,pointing?.95:tip+.08),...at(-.68,pointing?.85:tip-.13),...at(-.67,.88));
  }
  if (!rodGrip && !raisedPaw && !fruitCradle) c.quadraticCurveTo(...at(-.65,.34),...v);
  edge(v,n,u);finish(c,skin,.72*R.s);
  if (rodGrip) {
    c.beginPath();
    if (R.up) {
      c.moveTo(...onPaw(.32,-.50)); c.quadraticCurveTo(...onPaw(.48,-.12),...onPaw(.39,.29));
      c.moveTo(...onPaw(-.04,-.56)); c.quadraticCurveTo(...onPaw(.09,-.23),...onPaw(.04,.20));
    } else {
      // The thumb is tucked around the far side of the handle. Two short
      // creases describe the curled fingers on the visible face of the grip.
      for (const y of [-.21, .18]) {
        c.moveTo(...onPaw(.51,y-.07));
        c.quadraticCurveTo(...onPaw(.14,y-.16),...onPaw(-.24,y+.06));
      }
    }
    c.strokeStyle=ink; c.lineWidth=(R.up ? .45 : .36)*R.s; c.stroke();
  } else if (handPose === 'paw-open' || handPose === 'paw-back') {
    c.beginPath();
    if (handPose === 'paw-open') {
      c.moveTo(...onPaw(-.42,.12));
      c.quadraticCurveTo(...onPaw(-.10,-.25),...onPaw(.34,-.16));
    } else {
      c.moveTo(...onPaw(-.23,-.46)); c.lineTo(...onPaw(-.24,-.15));
      c.moveTo(...onPaw(.17,-.49)); c.lineTo(...onPaw(.17,-.18));
    }
    c.strokeStyle=ink; c.lineWidth=.42*R.s; c.stroke();
  } else if (fruitCradle) {
    c.beginPath();
    c.moveTo(...onCradle(.91,-.16));
    c.quadraticCurveTo(...onCradle(.77,.18),...onCradle(.52,.24));
    c.strokeStyle=ink; c.lineWidth=.36*R.s; c.stroke();
  } else if (handPose === 'palm' || handPose === 'grip') {
    c.beginPath();
    c.moveTo(...at(-.50,.80));
    c.quadraticCurveTo(...at(-.26,.56),...at(.14,.59));
    c.strokeStyle=ink; c.lineWidth=.48*R.s; c.stroke();
  }
  if(sleeve){
    const t=sleeve.len;
    const cuff=t<=.5 ? before([sh.x,sh.y],[el.x,el.y],t*2)
      : before([el.x,el.y],[wrist.x,wrist.y],(t-.5)*2);
    const cap={x:cuff[0],y:cuff[1]}, a=t<=.5?upper:lower;
    const start=normal(sh,upper,w*.58), end=normal(sh,upper,-w*.58);
    const outside=normal(cap,a,w*.56), inside=normal(cap,a,-w*.56);
    const outline=new Path2D();
    outline.moveTo(...start);
    if(t>.5)edge(start,normal(el,elbowAngle,w*.57),outside,outline);
    else outline.lineTo(...outside);
    outline.lineTo(...inside);
    if(t>.5)edge(inside,normal(el,elbowAngle,-w*.57),end,outline);
    else outline.lineTo(...end);
    const shirt = new Path2D(outline);
    if(seamlessSleeve) shirt.quadraticCurveTo(sh.x-Math.sin(upper)*3*R.s,sh.y-Math.cos(upper)*3*R.s,...start);
    else shirt.quadraticCurveTo(sh.x,sh.y-3*R.s,...start);
    shirt.closePath();
    c.fillStyle=sleeve.color; c.fill(shirt);
    c.strokeStyle=ink; c.lineWidth=.76*R.s;
    // The shirt body supplies the outline at a connected shoulder.
    c.stroke(seamlessSleeve?outline:shirt);
  }
}

// Right-facing artwork; the rig's view transform supplies the left profile.
const profileBun=new Path2D('M-12 -5 Q-18 -3 -20 -8 Q-24 -10 -21 -14 Q-22 -18 -18 -19 Q-16 -23 -12 -21 Q-8 -22 -6 -18 Q-2 -16 -5 -12 Q-4 -8 -9 -7Z');
const hairLocks=new Path2D('M-18 -10 Q-21 -13 -18 -15 Q-15 -17 -15 -14 M-15 -18 Q-12 -21 -10 -17 M-11 -5 Q-13 -10 -8 -12 M-6 -4 Q-6 -8 -2 -10 Q0 -11 1 -14');
const profileFace=new Path2D('M-10 -7 C-8 -16 4 -17 9 -11 Q13 -8 12 -4 Q12 -2 12.7 -.7 L15.7 2 Q16.5 3.4 13.4 3.8 Q12.6 4 13.2 5.1 Q14 5.9 12.9 6.6 Q13.4 7.5 12.3 7.9 Q12.4 11.5 9.3 12 Q5.4 12.7 1.1 10.5 L.4 15 L-5 14.5 L-4.4 8.3 Q-12 5 -10 -7Z');
const profileHair=new Path2D('M-9 9 Q-14 5 -14 -3 C-16 -11 -9 -17 -2 -17 Q8 -18 11 -11 Q12 -9 11 -8 Q7 -10 5 -6 Q2 -3 1 1 Q0 3 -1 2 Q-4 -1 -5 2 Q-6 5 -3 6 Q-1 8 -3 10 Q-7 11 -9 9Z');
export function emmaProfile(c,R,look){
  c.save();c.translate(R.head.x,R.head.y);c.scale(R.head.r/15,R.head.r/15);
  const path=(p,fill)=>{c.fillStyle=fill;c.fill(p);c.strokeStyle=ink;c.lineWidth=.82;c.stroke(p);};
  path(profileBun,look.hairColor);path(profileFace,look.skin);path(profileHair,look.hairColor);
  c.strokeStyle='#795540';c.lineWidth=.65;c.stroke(hairLocks);c.strokeStyle=ink;
  c.beginPath();c.moveTo(7.3,-4);c.quadraticCurveTo(9.3,-5.4,11.1,-4.4);c.stroke();
  c.beginPath();c.ellipse(10.25,-1.65,1.05,1.65,0,0,Math.PI*2);c.fillStyle='#46332a';c.fill();
  c.beginPath();c.moveTo(10.5,6.5);c.quadraticCurveTo(11.8,R.mouth==='open'?8:7,13.0,6.45);c.stroke();
  c.beginPath();c.arc(-2.4,6.6,.82,0,Math.PI*2);c.fillStyle='#e5b95e';c.fill();c.restore();
}
