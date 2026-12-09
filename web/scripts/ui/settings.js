// Settings (child-friendly: icons + sliders), language picker, and the parents' area behind a
// simple grown-up gate. The parents' area holds difficulty, narration and accessibility
// options, storage/offline status, updates and progress reset.

import { h, icon, iconButton } from './dom.js';
import { i18n, t, LANGUAGES } from '../i18n.js';

function closeable(app, panel, label) {
  let close;
  panel.prepend(iconButton('close', 'ui.close', () => close(), 'close-btn'));
  close = app.overlays.push(panel, { label });
  return close;
}

function slider(app, key, ico) {
  const input = h('input', { type: 'range', min: 0, max: 100, step: 5, value: app.settings[key], 'aria-label': t(`settings.${key}`) });
  input.addEventListener('change', () => {
    app.setSetting(key, input.value);
    app.audio.sfx(key === 'voice' ? 'notice' : 'pop');
  });
  return h('div', { class: 'setting' }, icon(ico), h('div', {}, h('label', { 'data-i18n': `settings.${key}` }), input));
}

function choiceRow(app, key, options, after) {
  const row = h('div', { class: 'row' });
  const render = () => {
    row.replaceChildren(...options.map(([value, label]) => h('button', {
      class: 'pill' + (app.settings[key] === value ? ' on' : ''),
      'aria-pressed': String(app.settings[key] === value),
      onclick: async () => {
        await app.setSetting(key, value);
        app.audio.sfx('tap');
        render();
        if (after) after(value);
      },
    }, t(label))));
  };
  render();
  return row;
}

export function openSettings(app) {
  app.readSettings();
  const panel = h('div', { class: 'panel settings' },
    h('h2', { 'data-i18n': 'settings.title' }),
    slider(app, 'master', 'sound'),
    slider(app, 'music', 'music'),
    slider(app, 'sfx', 'sparkle'),
    slider(app, 'voice', 'voice'),
    slider(app, 'ambient', 'sound'),
    h('div', { class: 'setting' }, icon('mute'), choiceRow(app, 'muted', [['0', 'settings.sound_on'], ['1', 'settings.sound_off']])),
    h('div', { class: 'setting' }, icon('hand'), choiceRow(app, 'movement', [['tap', 'settings.move_tap'], ['joystick', 'settings.move_joystick']])),
    h('div', { class: 'setting' }, icon('star'), choiceRow(app, 'quality', [['auto', 'settings.q_auto'], ['high', 'settings.q_high'], ['low', 'settings.q_low']])),
    h('div', { class: 'row' },
      h('button', { class: 'big-btn', onclick: () => openLanguage(app) }, icon('globe'), h('span', { 'data-i18n': 'menu.language' })),
      h('button', { class: 'big-btn', onclick: () => openParentGate(app) }, icon('parent'), h('span', { 'data-i18n': 'menu.parents' })),
    ),
  );
  closeable(app, panel, t('settings.title'));
}

export function openLanguage(app) {
  app.readSettings();
  const panel = h('div', { class: 'panel settings' }, h('h2', { 'data-i18n': 'menu.language' }));
  const row = h('div', { class: 'row' });
  const render = () => row.replaceChildren(...LANGUAGES.map((l) => h('button', {
    class: 'big-btn pill' + (app.settings.lang === l ? ' on' : ''),
    lang: l,
    'aria-pressed': String(app.settings.lang === l),
    onclick: async () => {
      await app.setSetting('lang', l);
      app.audio.sfx('pop');
      i18n.apply(document);
      app.say(t('lang.hello'), { key: 'lang.hello' });
      render();
    },
  }, t(`lang.${l}`))));
  render();
  panel.append(row);
  closeable(app, panel, t('menu.language'));
}

/** A question small children cannot answer yet; no personal data involved. */
export function openParentGate(app) {
  const a = 3 + Math.floor(Math.random() * 6);
  const b = 4 + Math.floor(Math.random() * 5);
  const answer = a * b;
  const options = new Set([answer]);
  while (options.size < 4) options.add(answer + (Math.floor(Math.random() * 13) - 6) || answer + 7);
  const opts = [...options].sort(() => Math.random() - 0.5);
  let close;
  const updateStatus = h('p', { class: 'note', role: 'status', hidden: true });
  const update = h('button', { class: 'big-btn', onclick: async () => {
    update.disabled = true;
    if (await app.applyUpdate()) return;
    update.disabled = false;
    updateStatus.hidden = false;
    updateStatus.textContent = t('parent.update_wait');
  } }, icon('refresh'), t('parent.update'));
  const panel = h('div', { class: 'panel parent' },
    h('h2', { 'data-i18n': 'parent.gate' }),
    h('p', { class: 'gate-q' }, `${a} × ${b} = ?`),
    h('div', { class: 'row' }, ...opts.map((n) => h('button', {
      class: 'pill', onclick: () => {
        close();
        if (n === answer) openParent(app);
      },
    }, String(n)))),
  );
  panel.prepend(iconButton('close', 'ui.close', () => close(), 'close-btn'));
  close = app.overlays.push(panel, { label: t('parent.gate') });
}

function toggle(app, key, labelKey) {
  return h('div', { class: 'setting' }, h('span'), h('div', {},
    h('label', { 'data-i18n': labelKey }),
    choiceRow(app, key, [['1', 'parent.on'], ['0', 'parent.off']])));
}

export function openParent(app) {
  app.readSettings();
  const off = app.offline || {};
  const storageLine = {
    ok: 'parent.save_ok', new: 'parent.save_ok', recovered: 'parent.save_recovered', unreadable: 'parent.save_unreadable', failed: 'parent.save_failed',
  }[app.saveStatus] || 'parent.save_ok';
  const offlineLine = !off.supported ? 'parent.offline_unsupported' : off.ready ? 'parent.offline_ready' : 'parent.offline_pending';
  const perfBtn = h('button', { class: 'pill', onclick: () => { app.setPerfOverlay(!app.perf.on); perfBtn.classList.toggle('on', app.perf.on); } }, t('parent.perf'));
  perfBtn.classList.toggle('on', app.perf.on);
  const assets = Object.values(app.soundscape.data?.assets || {});
  const recordings = new Map(assets.map((entry) => [entry.source, entry]));
  const credits = h('details', { class: 'note' }, h('summary', { 'data-i18n': 'parent.audio_credits' }),
    h('p', { 'data-i18n': 'parent.audio_edits' }),
    h('p', {}, h('span', { 'data-i18n': 'parent.music_credits' }), ' ',
      h('a', { href: 'https://versilian-studios.com/vsco-community/', target: '_blank', rel: 'noopener noreferrer' }, 'VSCO 2 CE'),
      ' · ', h('a', { href: 'https://versilian-studios.com/vcsl/', target: '_blank', rel: 'noopener noreferrer' }, 'VCSL'),
      ' · ', h('a', { href: 'https://creativecommons.org/publicdomain/zero/1.0/', target: '_blank', rel: 'noopener noreferrer' }, 'CC0')),
    h('ul', {}, [...recordings.values()].map((entry) => h('li', {}, entry.creator, ' · ',
      h('a', { href: entry.source, target: '_blank', rel: 'noopener noreferrer' }, new URL(entry.source).hostname + ' · ' + entry.original),
      ' · ', h('a', { href: entry.licenseURL, target: '_blank', rel: 'noopener noreferrer' }, entry.license)))));
  const panel = h('div', { class: 'panel parent' },
    h('h2', { 'data-i18n': 'parent.title' }),
    h('p', { 'data-i18n': 'parent.intro' }),
    h('div', { class: 'setting' }, icon('puzzle'), h('div', {},
      h('label', { 'data-i18n': 'parent.difficulty' }),
      choiceRow(app, 'difficulty', [['1', 'parent.level1'], ['2', 'parent.level2'], ['3', 'parent.level3']]))),
    h('div', { class: 'setting' }, h('span'), h('div', {},
      h('label', { 'data-i18n': 'parent.day_minutes' }),
      choiceRow(app, 'day_minutes', ['10', '30', '60'].map(value => [value, 'parent.minutes_' + value])))),
    h('div', { class: 'setting' }, h('span'), h('div', {},
      h('label', { 'data-i18n': 'parent.weather' }),
      choiceRow(app, 'weather', ['auto', 'clear', 'rain'].map(value => [value, 'weather.' + value])))),
    toggle(app, 'narration', 'parent.narration'),
    h('p', { class: 'note', 'data-i18n': 'audio.voice_credit' }),
    h('details', { class: 'note' },
      h('summary', { 'data-i18n': 'settings.audio_mix' }),
      slider(app, 'npc_voice', 'voice'),
      slider(app, 'narrator', 'voice'),
      slider(app, 'animals', 'sound'),
      slider(app, 'steps', 'sound'),
      slider(app, 'interaction', 'hand'),
      slider(app, 'ui', 'sound')),
    credits,
    toggle(app, 'reduce_motion', 'parent.reduce_motion'),
    toggle(app, 'large_text', 'parent.large_text'),
    h('p', { class: 'note' }, t(storageLine), ' ', t(offlineLine)),
    off.update ? update : null, updateStatus,
    h('p', { class: 'note', 'data-i18n': 'parent.privacy' }),
    h('div', { class: 'row' },
      perfBtn,
      h('button', { class: 'pill', onclick: () => confirmReset(app) }, icon('trash'), t('parent.reset')),
    ),
    h('p', { class: 'note' }, `Little Town Adventures ${app.version || ''}`),
  );
  closeable(app, panel, t('parent.title'));
}

function confirmReset(app) {
  let close;
  const resetStatus = h('p', { class: 'note', role: 'status', hidden: true });
  const reset = h('button', { class: 'pill', onclick: async () => {
    reset.disabled = true;
    if (await app.resetProgress()) return;
    reset.disabled = false;
    resetStatus.hidden = false;
    resetStatus.textContent = t('parent.save_failed');
  } }, t('parent.reset_yes'));
  const panel = h('div', { class: 'panel parent' },
    h('h2', { 'data-i18n': 'parent.reset_q' }),
    h('div', { class: 'row' },
      h('button', { class: 'pill', onclick: () => close() }, t('parent.cancel')),
      reset,
    ), resetStatus,
  );
  close = app.overlays.push(panel, { label: t('parent.reset_q') });
}
