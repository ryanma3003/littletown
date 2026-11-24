// Joint coordinates come from the simulation pose. Draw the ankle into the
// foot and the wrist into the palm so neither joint needs a separate end cap.
const ink = '#705344';
function finish(c, fill, width) {
  c.closePath(); c.fillStyle = fill; c.fill();
  c.strokeStyle = ink; c.lineWidth = width; c.stroke();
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
    } else {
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
  const {sh,el,hand}=R.arms[i], w=R.b.armW;
  const angle=(p,q)=>Math.atan2(q.x-p.x,q.y-p.y);
  const upper=angle(sh,el), lower=angle(el,hand);
  const normal=(p,a,r)=>[p.x+Math.cos(a)*r,p.y-Math.sin(a)*r];
  const elbowAngle=Math.atan2(Math.sin(upper)+Math.sin(lower),Math.cos(upper)+Math.cos(lower));
  const before=(p,q,k)=>[p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k];
  const edge=(a,b,d)=>{
    c.lineTo(...before(b,a,.38)); c.quadraticCurveTo(...b,...before(b,d,.38));c.lineTo(...d);
  };
  // The hand point is also the prop grip. Place the wrist just behind it.
  const size=R.b.handR, grip=Boolean(R.prop)||R.anim==='eat';
  const human=R.handType==='human', hoof=R.handType==='hoof';
  const wrist={x:hand.x-Math.sin(lower)*size*.65,y:hand.y-Math.cos(lower)*size*.65};
  const mirror=R.side?1:i===0?1:-1;
  const at=(x,y)=>[wrist.x+(Math.cos(lower)*x*mirror+Math.sin(lower)*y)*size,
    wrist.y+(-Math.sin(lower)*x*mirror+Math.cos(lower)*y)*size];
  const near=k=>[normal(sh,upper,k*w*.48),normal(el,elbowAngle,k*w*.46),at(k*mirror*.51,0)];
  const [s,e,p]=near(mirror), [u,n,v]=near(-mirror);
  c.beginPath();c.moveTo(...s);edge(s,e,p);
  if (hoof) {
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
  c.quadraticCurveTo(...at(-.65,.34),...v);edge(v,n,u);finish(c,skin,.72*R.s);
  if(sleeve){
    const t=sleeve.len;
    const cuff=t<=.5 ? before([sh.x,sh.y],[el.x,el.y],t*2)
      : before([el.x,el.y],[wrist.x,wrist.y],(t-.5)*2);
    const cap={x:cuff[0],y:cuff[1]}, a=t<=.5?upper:lower;
    c.beginPath(); c.moveTo(...normal(sh,upper,w*.58));
    if(t>.5)edge(normal(sh,upper,w*.58),normal(el,elbowAngle,w*.57),normal(cap,a,w*.56));
    else c.lineTo(...normal(cap,a,w*.56));
    c.lineTo(...normal(cap,a,-w*.56));
    if(t>.5)edge(normal(cap,a,-w*.56),normal(el,elbowAngle,-w*.57),normal(sh,upper,-w*.58));
    else c.lineTo(...normal(sh,upper,-w*.58));
    c.quadraticCurveTo(sh.x,sh.y-3*R.s,...normal(sh,upper,w*.58));
    finish(c,sleeve.color,.76*R.s);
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
