// Idle / walk poses for the four gameplay directions (front, back, left, right).
// Poses only move whole parts of the approved rig (body bob, leg lift / swing, arm swing),
// so the character's design, proportions and facial anatomy are untouched in every frame.
export const ANIMS = { idle: { frames: 2, fps: 2 }, walk: { frames: 4, fps: 8 } };
export const DIRS = ['front', 'back', 'left', 'right'];

export function pose(anim, dir, f) {
  const side = dir === 'left' || dir === 'right', s = dir === 'left' ? -1 : 1;
  if (anim === 'idle') return f === 0 ? {} : { bob: 2.5, head: 1 };           // breathe: settle 2.5 units, head 1 more
  // walk: 0 contact, 1 passing, 2 contact (other leg), 3 passing
  const bob = [1, -5, 1, -5][f];
  if (!side) {
    const lift = (k) => `translate(0 -14)`, sw = [4, 0, -4, 0][f];
    return {
      bob,
      legs: f === 1 ? { b: lift() } : f === 3 ? { a: lift() } : f === 0 ? { a: 'translate(0 -3)' } : { b: 'translate(0 -3)' },
      arms: { a: `rotate(${sw} -64 -336)`, b: `rotate(${sw} 64 -336)` },
    };
  }
  const th = [24, 0, -24, 0][f];
  const near = `rotate(${-s * th} ${2 * s} -195)` + (f === 3 ? ' translate(0 -12)' : '');
  const far = `rotate(${s * th} ${-5 * s} -195)` + (f === 1 ? ' translate(0 -12)' : '');
  return { bob, legs: { near, far }, arms: { near: `rotate(${s * th * .75} ${-5 * s} -336)` } };
}
