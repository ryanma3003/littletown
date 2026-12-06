// Dialogue: portrait, speech bubble with subtitles, recorded character voices,
// and illustrated answer choices with simple branching. Lines are predefined in
// assets/data/dialogue.json (structure) and the localisation files (words).
//
// dialogue.json: { "<npc>.<topic>": [ variant, … ] }, variant = [ node, … ],
// node = { "t": textKey, "c": [ { "i": icon, "p": picture, "t": textKey, "a": action, "n": nextNode } ] }
// Without choices a node continues to the next one. Actions: react:<happy|wave|surprised>,
// activity:<category>, open:<map|book>, farm:start, say:<textKey> (one reply line, then end).

import { h, icon, iconButton, pic } from './dom.js';
import { t } from '../i18n.js';
import { paintPicture } from '../art/index.js';
import { paintPortrait } from '../art/characters.js';
import { openPuzzle } from './puzzle.js';
import { openMap } from './map.js';
import { openBook } from './book.js';
import { openHarvestGuide } from './farming.js';
import { openPondGuide } from './pond.js';

export function openDialogue(app, npcId, topic, variant) {
  const npc = app.npcByName(npcId);
  if (!npc) return;
  const data = app.dialogueData;
  const list = data[`${npcId}.${topic}`] || data[`${npcId}.chat`] || data[`visitor.${topic}`] || data['visitor.visitor'];
  if (!list || !list.length) return;
  const nodes = list[variant % list.length];
  const visitor = topic === 'visitor';
  let index = 0;
  let react = 'happy';
  let after = null;
  let voiceKey;

  const line = h('p', { class: 'line' });
  const opts = h('div', { class: 'opts' });
  const next = iconButton('arrow-right', 'ui.next', () => advance(), 'next');
  const bubble = h('div', { class: 'bubble' }, h('div', { class: 'name' }, t(`npc.${npcId}`)), line, opts, next);
  const closedMouth = pic(150, (c) => paintPicture(c, `npc.${npcId}`, 150), 'portrait');
  const openMouth = pic(150, (c) => paintPortrait(c, npcId, 150, null, 2, 1), 'portrait');
  const showMouth = (open) => { closedMouth.hidden = open; openMouth.hidden = !open; };
  showMouth(false);
  const panel = h('div', { class: 'dialogue' }, h('div', {}, closedMouth, openMouth), bubble);
  const speak = () => app.narrateNpc(npcId, voiceKey, showMouth);
  const showLine = (key, text) => {
    voiceKey = key;
    line.textContent = text;
    speak();
  };

  const tools = h('div', { class: 'conversation-tools' },
    iconButton('voice', 'puzzle.replay', speak),
    iconButton('close', 'ui.close', () => end()));
  bubble.append(tools, h('small', { class: 'voice-credit', 'data-i18n': 'npc.voice_credit' }));
  const offer = () => {
    const prompt = t(`help.${npcId}`);
    showLine(`help.${npcId}`, npc.requestIcon + ' ' + prompt);
    next.hidden = true;
    tools.querySelector('.help-offer')?.remove();
    opts.replaceChildren(
      h('button', { onclick: () => { app.cmd('request accept'); end(); } }, icon('heart'), t('choice.yes_help')),
      h('button', { onclick: () => { react = 'wave'; end(); } }, icon('arrow-right'), t('choice.later')));
    opts.firstElementChild.focus();
  };
  if (!visitor && npc.requestIcon && npc.requestIcon !== '-' && app.core.cmdLines('request state')[0]?.[1] === '-') {
    tools.prepend(h('button', { class: 'help-offer', onclick: offer }, npc.requestIcon, ' ', t('help.offer')));
  }
  const show = () => {
    const node = nodes[index];
    const text = t(node.t, [`npc.${npcId}`]);
    showLine(node.t, text);
    const choices = node.c || [];
    opts.replaceChildren(...choices.map((ch) => h('button', { onclick: () => pick(ch) },
      ch.p ? pic(44, (c, size) => paintPicture(c, ch.p, size), 'dialogue-choice-picture') : ch.i ? icon(ch.i) : null,
      t(ch.t))));
    next.hidden = choices.length > 0;
    (choices.length ? opts.querySelector('button') : next).focus({ preventScroll: true });
  };

  const pick = (ch) => {
    app.audio.sfx('tap');
    const [verb, arg] = (ch.a || '').split(':');
    if (verb === 'farm' && arg === 'start' && app.cmd('farm adventure start').startsWith('ok')) {
      after = { verb, arg };
    }
    if (verb === 'pond' && (arg === 'guide' || app.cmd('pond adventure start').startsWith('ok'))) {
      after = { verb, arg };
    }
    if (verb === 'react') react = arg;
    if (verb === 'activity' || verb === 'open') after = { verb, arg };
    if (verb === 'say') {
      showLine(arg, t(arg, [`npc.${npcId}`]));
      opts.replaceChildren();
      next.hidden = false;
      index = Infinity;
      next.focus({ preventScroll: true });
      return;
    }
    if (typeof ch.n === 'number') {
      index = ch.n;
      show();
    } else {
      end();
    }
  };

  const advance = () => {
    app.audio.sfx('tap');
    if (index + 1 < nodes.length) {
      index++;
      show();
    } else {
      end();
    }
  };

  let close;
  const end = () => close();
  close = app.overlays.push(panel, {
    clear: true,
    label: t(`npc.${npcId}`),
    onClose: () => {
      app.audio.stopSpeech();
      if (!visitor) app.cmd(`dialogue end ${npc.index} ${react || '-'}`);
      if (after && after.verb === 'activity') {
        const lines = app.core.cmdLines(`puzzle start ${after.arg}`);
        if (lines.length && lines[0][0] !== 'err') openPuzzle(app, after.arg, lines);
      } else if (after?.verb === 'farm') openHarvestGuide(app);
      else if (after?.verb === 'pond') openPondGuide(app);
      else if (after && after.arg === 'map') openMap(app);
      else if (after && after.arg === 'book') openBook(app);
    },
  });
  show();
}
