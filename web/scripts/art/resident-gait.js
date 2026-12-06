// One stride follows the resident mover at 80 world units per second.
// The 24 fps samples keep the existing two footstep contacts per cycle.
export const RESIDENT_STRIDE = { frames: 16, fps: 24, speed: 80 };
const STEP_DISTANCE = RESIDENT_STRIDE.speed * RESIDENT_STRIDE.frames / (2 * RESIDENT_STRIDE.fps);
const TAU = Math.PI * 2;

function swingPosition(t) {
  // Leave and meet the ground at the same backward speed as the stance foot.
  return -0.5 - t + 2 * t * t * (3 - 2 * t);
}

export function articulateResidentWalk(pose, frame, style, carrying) {
  const { b, side, up, legs, arms } = pose;
  const phase = (frame / RESIDENT_STRIDE.frames) % 1;
  const step = phase * TAU;
  const weight = Math.sin(step);
  const bounce = Math.cos(2 * step - 0.4);
  const sway = side ? .36 * weight : style.sway * weight * .75;
  const rise = bounce * style.bounce;
  // The front and rear poses foreshorten travel on the shallow ground plane.
  const depth = 0.43;
  const facing = up ? -1 : 1;

  pose.torsoX += sway;
  pose.shoulderY += rise;
  pose.hipY += rise * 0.7;
  pose.waistY += rise * 0.7;
  // Keep the gaze steady as shoulders trade weight beneath the neck.
  pose.head.x += side ? .15 * Math.sin(step - .62) : sway * .34;
  pose.head.y += rise * .18 + .09 * Math.cos(2 * step + .58);
  pose.headTilt = side ? .016 * Math.sin(2 * step - .50) : .021 * Math.sin(step - .38);
  pose.sway = Math.sin(step - 0.75);
  pose.wag = Math.sin(step - 0.95);

  for (const [i, leg] of legs.entries()) {
    const t = (phase + i * 0.5) % 1;
    const planted = t < 0.5;
    const swing = t * 2 - 1;
    const travel = STEP_DISTANCE * (planted ? 0.5 - t * 2 : swingPosition(swing));
    const clearance = planted ? 0 : style.lift * Math.sin(Math.PI * swing) ** 2 * (side ? .84 : .61);

    leg.hip.x += sway;
    leg.hip.y += rise * 0.7;
    leg.foot.x += side ? travel : (i ? 1 : -1) * clearance * 0.09;
    leg.foot.y = side ? -clearance : facing * travel * depth - clearance;
    const dx = leg.foot.x - leg.hip.x;
    const dy = leg.foot.y - b.footH * .64 - leg.hip.y;
    const span = Math.max(1, Math.hypot(dx, dy));
    const length = Math.hypot(-b.hipY - b.footH * .64, STEP_DISTANCE / 2);
    const flex = Math.min(b.legW * .46, Math.sqrt(Math.max(0, length ** 2 - span ** 2)) * .28);
    leg.knee = {
      x: leg.hip.x + dx * .49 + (side ? dy / span * flex : (i ? .44 : -.44)),
      y: leg.hip.y + dy * .52 - (side ? dx / span * flex : clearance * .09),
    };
    if (side) {
      // Heel touch, flat stance, toe push-off, then a relaxed ankle in swing.
      const stepProgress = t * 2;
      leg.pitch = planted
        ? -.085 * Math.max(0, 1 - stepProgress * 5) ** 2
          + .15 * Math.max(0, (stepProgress - .72) / .28) ** 2
        : .15 * Math.cos(swing * Math.PI) + .065 * swing ** 2;
    }

    const arm = arms[i];
    arm.sh.x += sway;
    arm.sh.y += rise;
    const swingArm = Math.cos(step + i * Math.PI);
    const shoulderAngle = -swingArm * style.arms;
    const elbowAngle = shoulderAngle + 0.24 - 0.17 * swingArm;
    const upper = b.armLen * 0.50, lower = b.armLen * 0.46;
    if (carrying) {
      arm.el.x += sway * 0.8;
      arm.el.y += rise * 0.7;
      arm.hand.x += sway * 0.6;
      arm.hand.y += rise * 0.55;
    } else if (side) {
      arm.el = { x: arm.sh.x + Math.sin(shoulderAngle) * upper, y: arm.sh.y + Math.cos(shoulderAngle) * upper };
      arm.hand = { x: arm.el.x + Math.sin(elbowAngle) * lower, y: arm.el.y + Math.cos(elbowAngle) * lower };
    } else {
      const foreshorten = 0.5 - facing * swingArm * 0.5;
      arm.hand.x += sway * 0.6 + (i ? 1 : -1) * (0.8 - foreshorten * 1.4);
      arm.hand.y += rise - foreshorten * b.armLen * 0.22;
      arm.el.x = (arm.sh.x + arm.hand.x) * 0.5 + (i ? 1 : -1) * 1.1;
      arm.el.y = (arm.sh.y + arm.hand.y) * 0.5 + foreshorten;
      const towardViewer = !up && swingArm < 0;
      arm.layer = towardViewer ? 'front' : 'back';
    }
  }

  // Draw the grounded/nearest foot last where the two outlines cross.
  if (!side) pose.legOrder = legs[0].foot.y > legs[1].foot.y ? [1, 0] : [0, 1];
}
