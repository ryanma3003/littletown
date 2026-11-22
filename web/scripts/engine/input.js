// Input: keyboard (WASD / arrows, E / Space), mouse and touch taps on the world, and the
// optional on-screen joystick. All of them feed the same input block the Rust core reads,
// so every control scheme uses the same gameplay interaction system.

import { IN } from './wasm.js';

const KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};
const TAP_MAX_MOVE = 18; // px: anything longer is a drag, not a tap (forgiving for small hands)
const TAP_MAX_MS = 900;

export class Input {
  constructor(canvas, joystickEl, renderer) {
    this.renderer = renderer;
    this.held = new Set();
    this.joy = { x: 0, y: 0, id: null };
    this.tap = null;
    this.interact = false;
    this.blocked = false;
    this.anyGesture = null; // callback for the first user gesture (audio unlock)

    window.addEventListener('keydown', (e) => {
      this.gesture();
      if (this.blocked) return;
      if (KEYS[e.code]) {
        this.held.add(e.code);
        e.preventDefault();
      } else if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
        if (!e.repeat && document.activeElement === document.body) {
          this.interact = true;
          e.preventDefault();
        }
      }
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());

    const downs = new Map();
    canvas.addEventListener('pointerdown', (e) => {
      this.gesture();
      downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    });
    canvas.addEventListener('pointerup', (e) => {
      const d = downs.get(e.pointerId);
      downs.delete(e.pointerId);
      if (!d || this.blocked) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= TAP_MAX_MOVE && performance.now() - d.t < TAP_MAX_MS) {
        this.tap = this.renderer.screenToWorld(e.clientX, e.clientY);
      }
    });
    canvas.addEventListener('pointercancel', (e) => downs.delete(e.pointerId));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.bindJoystick(joystickEl);
  }

  gesture() {
    if (this.anyGesture) {
      const f = this.anyGesture;
      this.anyGesture = null;
      f();
    }
  }

  bindJoystick(el) {
    const knob = el.querySelector('.knob');
    const radius = () => el.clientWidth / 2;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy);
      const max = radius() * 0.6;
      if (len > max) {
        dx = (dx / len) * max;
        dy = (dy / len) * max;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      // Generous dead zone, full speed reached early: no precise thumb control needed.
      const k = Math.min(1, len / (max * 0.7));
      this.joy.x = len > 8 ? (dx / Math.max(len, 1e-3)) * k : 0;
      this.joy.y = len > 8 ? (dy / Math.max(len, 1e-3)) * k : 0;
    };
    const end = () => {
      this.joy = { x: 0, y: 0, id: null };
      knob.style.transform = '';
    };
    el.addEventListener('pointerdown', (e) => {
      this.gesture();
      this.joy.id = e.pointerId;
      el.setPointerCapture(e.pointerId);
      move(e);
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === this.joy.id) move(e); });
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  pressInteract() {
    this.interact = true;
  }

  /** Write this frame's input into the core's input block. */
  apply(core) {
    const inp = core.input;
    let mx = this.joy.x, my = this.joy.y;
    for (const k of this.held) {
      mx += KEYS[k][0];
      my += KEYS[k][1];
    }
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    const blocked = this.blocked;
    inp[IN.moveX] = blocked ? 0 : mx;
    inp[IN.moveY] = blocked ? 0 : my;
    inp[IN.ui] = blocked ? 1 : 0;
    if (this.tap && !blocked) {
      inp[IN.tap] = 1;
      inp[IN.tapX] = this.tap.x;
      inp[IN.tapY] = this.tap.y;
    }
    if (this.interact && !blocked) inp[IN.interact] = 1;
    this.tap = null;
    this.interact = false;
    const v = this.renderer.viewWorld();
    inp[IN.viewW] = v.w;
    inp[IN.viewH] = v.h;
  }
}
