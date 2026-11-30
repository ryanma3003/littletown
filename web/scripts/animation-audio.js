// Read the same prop frames and rider flag used by the Canvas renderer.
import { ENTRY } from './engine/wasm.js';

const watched = new Set(['wardrobe', 'fridge', 'kitchen_sink', 'clinic_sink', 'stove',
  'swings', 'seesaw', 'slide', 'sandbox_toys', 'easel', 'color_easel']);

function crossed(previous, current, marker) {
  return current >= previous
    ? previous < marker && marker <= current
    : marker > previous || marker <= current;
}

export function propCue(kind, state, frame, priorState, priorFrame, riding) {
  if (!state) return null;
  const before = state === priorState ? priorFrame : -1;
  if (kind.startsWith('house_') || kind === 'wardrobe') {
    const prefix = kind === 'wardrobe' ? 'wardrobe' : 'door';
    if (state === 3 && before < 1 && frame >= 1) return prefix + '_open';
    if (state === 4 && (priorState !== 4 || priorFrame > 2) && frame <= 2) return prefix + '_close';
  } else if (kind === 'fridge') {
    if ((priorState !== state || priorFrame === 0) && frame >= 1) return 'fridge_open';
    if (priorFrame > 1 && frame <= 1) return 'fridge_close';
  } else if ((kind === 'swings' || kind === 'seesaw') && riding) {
    if (crossed(before, frame, 6) || crossed(before, frame, 18)) return kind === 'swings' ? 'swing' : 'seesaw';
  } else if (kind === 'slide' && riding && before < 4 && frame >= 4) {
    return 'slide';
  } else if ((kind === 'easel' || kind === 'color_easel') && crossed(before, frame, 3)) {
    return 'brush';
  } else if (priorState !== state) {
    if (kind === 'kitchen_sink' || kind === 'clinic_sink') return 'wash';
    if (kind === 'stove') return 'boil';
    if (kind === 'sandbox_toys') return 'sand_toy';
  }
  return null;
}

export class AnimationAudio {
  constructor(soundscape) {
    this.soundscape = soundscape;
    this.props = new Map();
    this.frame = 0;
    this.ride = -1;
  }

  reset() {
    this.props.clear();
    this.ride = -1;
    this.soundscape.stopFoley();
  }

  update(core, scene, count) {
    if (!scene) return;
    const { entries, header } = core;
    const frameNumber = ++this.frame;
    let ride = -1;
    let walking = false;
    for (let i = 0; i < count * ENTRY; i += ENTRY) {
      if (entries[i] !== 2) continue;
      if (entries[i + 7] & 16) ride = entries[i + 1];
      walking = entries[i + 5] === 1 || entries[i + 5] === 8;
      break;
    }
    if (!walking) this.soundscape.cancelFootstep();
    if (ride !== this.ride) this.soundscape.stopFoley('rideFoley');
    this.ride = ride;

    for (let i = 0; i < count * ENTRY; i += ENTRY) {
      if (entries[i] !== 1) continue;
      const id = entries[i + 1];
      const prop = scene.props[id];
      if (!prop || !(watched.has(prop.kind) || prop.kind.startsWith('house_'))) continue;
      const state = entries[i + 5];
      const frame = entries[i + 6];
      const prior = this.props.get(id);
      const consecutive = prior?.seen === frameNumber - 1;
      const previousState = consecutive ? prior.state : 0;
      const previousFrame = consecutive ? prior.frame : -1;
      if (prior) Object.assign(prior, { state, frame, seen: frameNumber });
      else this.props.set(id, { state, frame, seen: frameNumber });
      if (previousState === state && previousFrame === frame) continue;
      if (!state && previousState) {
        if (prop.kind.endsWith('_sink') || prop.kind === 'stove') this.soundscape.stopFoley('applianceFoley');
        continue;
      }
      const riding = id === ride;
      const cue = propCue(prop.kind, state, frame, previousState, previousFrame, riding);
      if (!cue) continue;
      const useAppliance = cue === 'wash' || cue === 'boil';
      const scope = riding ? 'rideFoley' : useAppliance ? 'applianceFoley' : 'worldFoley';
      this.soundscape.foley(cue, {
        scope, position: { x: entries[i + 2], y: entries[i + 3] },
        listener: { x: header[6], y: header[7] },
      });
    }
  }
}
