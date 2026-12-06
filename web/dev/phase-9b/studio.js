import { ANIMS, PROTOTYPE_ACTIONS, PROTOTYPE_NAMES, paintNpc, paintPlayer, sheetLooks } from '../../scripts/art/characters.js';
import { RESIDENT_STRIDE } from '../../scripts/art/resident-gait.js';

const get = id => document.getElementById(id);
const cast = get('prototype-cast');
const direction = get('prototype-direction');
const action = get('prototype-action');
const pause = get('prototype-pause');
const step = get('prototype-step');
const lineup = get('prototype-lineup');
const ctx = lineup.getContext('2d');
const poses = [
  ['1', 'Walk in place'], ['travel', 'Walk across'], ['0', 'Idle'], ['turn', 'Turn'], ['2', 'Talk'],
  ['6', 'Wave'], ['3', 'Happy reaction'], ['10', 'Sit'], ['pickup', 'Pick up'],
  ['7', 'Hold'], ['give', 'Give'], ['receive', 'Receive'], ['play', 'Play'],
  ['9', 'Occupation'],
];
const occupations = { leo: 'Check a carrot', grandpa_henry: 'Water the garden', oscar: 'Cast a line' };
const workTiming = { leo: [16, 12], grandpa_henry: [24, 16], oscar: [24, 16] };
const turn = [0, 2, 1, 3];
let time = 0;
let previous;
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let visible = true;

for (const [id, name] of Object.entries(PROTOTYPE_NAMES)) cast.add(new Option(name, id));
for (const [id, name] of poses) action.add(new Option(name, id));
pause.textContent = paused ? 'Play' : 'Pause';

function refresh() {
  const id = cast.value;
  get('prototype-views').src = new URL(id + '-views.webp', import.meta.url).href;
  get('prototype-views').alt = `${PROTOTYPE_NAMES[id]} in five directions`;
  get('prototype-voice').href = 'audio-review.html?voice=' + id;
  [...action.options].find(item => item.value === '9').textContent = occupations[id];
  time = 0;
}

function timing() {
  if (action.value === '1' || action.value === 'travel') return [RESIDENT_STRIDE.frames, RESIDENT_STRIDE.fps];
  if (action.value === '0') return [16, 8];
  if (action.value === '3' || action.value === '6') return [12, 10];
  if (action.value === '2' && cast.value === 'oscar') return [12, 8];
  if (action.value === '9') return workTiming[cast.value];
  if (action.value === 'turn') return [4, 2];
  const pose = ANIMS[action.value] || PROTOTYPE_ACTIONS[action.value];
  return [pose.frames, pose.fps];
}

cast.onchange = refresh;
action.onchange = direction.onchange = () => { time = 0; };
pause.onclick = () => {
  paused = !paused;
  pause.textContent = paused ? 'Play' : 'Pause';
};
step.onclick = () => {
  paused = true;
  pause.textContent = 'Play';
  time += 1000 / timing()[1];
};
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(lineup);

function paint(now) {
  if (!paused) time += Math.min(now - (previous ?? now), 100);
  previous = now;
  if (visible) {
    const id = cast.value;
    const [count, fps] = timing();
    const turning = action.value === 'turn';
    const travel = action.value === 'travel';
    const walking = travel || action.value === '1';
    const directionValue = +direction.value;
    const cycle = time / 1000;
    // Match the world speed for two full strides, then show the return walk.
    const travelTime = 2 * RESIDENT_STRIDE.frames / RESIDENT_STRIDE.fps;
    const returning = travel && Math.floor(cycle / travelTime) % 2 === 1;
    const sampleTime = travel ? cycle % travelTime : cycle;
    const frame = Math.floor(sampleTime * fps + .00001) % count;
    const dir = returning ? directionValue ^ 1
      : turning ? turn[(turn.indexOf(directionValue) + frame) % turn.length] : directionValue;
    const anim = turning ? 0 : walking ? 1 : (ANIMS[action.value] ? +action.value : action.value);
    const position = travel ? (sampleTime - travelTime / 2) * RESIDENT_STRIDE.speed : 0;
    const scale = travel ? 1.35 : 2;
    const ground = travel ? 227 + (dir < 2 ? position * (dir === 0 ? 1 : -1) * scale : 0) : 252;
    const center = 320 + (dir >= 2 ? position * (dir === 2 ? 1 : -1) * scale : 0);
    ctx.clearRect(0, 0, lineup.width, lineup.height);
    ctx.fillStyle = '#eee4d4';
    ctx.fillRect(0, travel ? 227 : 252, lineup.width, 2);
    const defaultFrame = Math.floor(cycle * 8) % 4;
    const lineupActors = travel
      ? [{ x: center, y: ground, name: PROTOTYPE_NAMES[id], draw: () => paintNpc(ctx, id, dir, 1, frame) }]
      : [
        { x: 130, y: ground, name: 'Theo', draw: () => paintPlayer(ctx, sheetLooks.boy, dir, walking ? 1 : 0, defaultFrame) },
        { x: 320, y: ground, name: PROTOTYPE_NAMES[id], draw: () => paintNpc(ctx, id, dir, anim, frame) },
        { x: 510, y: ground, name: 'Mia', draw: () => paintPlayer(ctx, sheetLooks.girl, dir, walking ? 1 : 0, defaultFrame) },
      ];
    ctx.font = '17px system-ui';
    ctx.textAlign = 'center';
    for (const actor of lineupActors) {
      ctx.save();
      ctx.translate(actor.x, actor.y);
      ctx.scale(scale, scale);
      actor.draw();
      ctx.restore();
      ctx.fillStyle = '#836954';
      ctx.fillText(actor.name, travel ? lineup.width / 2 : actor.x, 312);
    }
  }
  requestAnimationFrame(paint);
}

refresh();
requestAnimationFrame(paint);
