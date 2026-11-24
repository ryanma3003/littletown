import { trackArt } from '../art/raster.js';
// Small DOM helpers shared by every screen, plus the overlay stack. While any overlay is open
// the world is paused for input (the Rust core gets `ui blocking`), but keeps animating.

import { i18n } from '../i18n.js';

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'ico');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', `assets/sprites/ui.svg#${name}`);
  svg.append(use);
  return svg;
}

/** Icon button with a localised accessible name. */
export function iconButton(name, ariaKey, onclick, cls = '') {
  return h('button', { class: cls, 'aria-label': i18n.t(ariaKey), onclick }, icon(name));
}

/** A crisp canvas of `size` CSS pixels painted by `paint(ctx, size)` in CSS-pixel units. */
export function pic(size, paint, cls) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const c = h('canvas', { class: cls, width: Math.round(size * dpr), height: Math.round(size * dpr), 'aria-hidden': 'true' });
  repaint(c, size, paint);
  return c;
}

const latestPaint = new WeakMap();
export function repaint(canvas, size, paint) {
  latestPaint.set(canvas,paint);
  const ctx = canvas.getContext('2d');
  const dpr = canvas.width / size;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  try {
    trackArt(() => paint(ctx,size), () => {
      if (latestPaint.get(canvas) === paint) repaint(canvas,size,paint);
    });
  } catch (e) {
    console.error('picture paint failed', e);
  }
}

export class Overlays {
  constructor(root, onChange) {
    this.root = root;
    this.stack = [];
    this.onChange = onChange;
  }

  get open() {
    return this.stack.length > 0;
  }

  /** Show `panel`; `onClose` runs once when it is closed. Returns a close function. */
  push(panel, { onClose, clear = false, label } = {}) {
    const lastFocus = document.activeElement;
    const wrap = h('div', { class: 'overlay' + (clear ? ' clear' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': label || '' }, panel);
    const entry = { wrap, onClose, closed: false, lastFocus };
    this.stack.push(entry);
    this.root.append(wrap);
    i18n.apply(wrap);
    const first = wrap.querySelector('button');
    if (first) first.focus({ preventScroll: true });
    this.onChange(this.open);
    return () => this.close(entry);
  }

  close(entry) {
    if (!entry || entry.closed) return;
    entry.closed = true;
    entry.wrap.remove();
    this.stack = this.stack.filter((e) => e !== entry);
    this.onChange(this.open);
    if (entry.lastFocus && entry.lastFocus.focus) entry.lastFocus.focus({ preventScroll: true });
    if (entry.onClose) entry.onClose();
  }

  closeTop() {
    this.close(this.stack[this.stack.length - 1]);
  }

  closeAll() {
    while (this.stack.length) this.closeTop();
  }
}

export function confetti(parent, n = 40) {
  const colors = ['#ef6f6c', '#f7d859', '#7cc96f', '#6fa8e8', '#b48be0', '#f59ac0'];
  const box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) {
    const p = h('i');
    p.style.left = Math.random() * 100 + '%';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = Math.random() * 0.6 + 's';
    p.style.animationDuration = 1.4 + Math.random() * 1.2 + 's';
    box.append(p);
  }
  parent.append(box);
  setTimeout(() => box.remove(), 3200);
}
