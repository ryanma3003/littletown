// Localisation. All visible text, subtitles, activity instructions and accessibility labels
// come from assets/localisation/<lang>.json. Gameplay code only passes keys.
//
// Each language file may contain `_meta` (name, speech language tag) and `_voice` (optional
// map of key -> compressed voice clip URL). NPC keys include the character ID because
// several characters share the same dialogue text.

export const LANGUAGES = ['en', 'id'];
const FALLBACK = 'en';

class I18n {
  constructor() {
    this.lang = FALLBACK;
    this.dict = {};
    this.fallback = {};
    this.meta = {};
    this.voice = {};
  }

  async load(lang) {
    if (!LANGUAGES.includes(lang)) lang = FALLBACK;
    const get = async (l) => {
      const r = await fetch(`assets/localisation/${l}.json`);
      if (!r.ok) throw new Error(`missing language ${l}`);
      return r.json();
    };
    if (!Object.keys(this.fallback).length) this.fallback = await get(FALLBACK);
    this.dict = lang === FALLBACK ? this.fallback : await get(lang);
    this.lang = lang;
    this.meta = this.dict._meta || {};
    this.voice = this.dict._voice || {};
    document.documentElement.lang = lang;
    this.apply(document);
  }

  has(key) {
    return key in this.dict || key in this.fallback;
  }

  /** Translate `key`; `{0}`, `{1}` … are replaced with params (themselves keys when known). */
  t(key, params) {
    let s = this.dict[key] ?? this.fallback[key];
    if (s === undefined) {
      console.warn('missing text', key);
      return key;
    }
    if (params) s = s.replace(/\{(\d)\}/g, (_, i) => (params[i] === undefined ? '' : this.has(params[i]) ? this.t(params[i]) : params[i]));
    return s;
  }

  /** Optional recorded clip for a key in this language. */
  clip(key, params = []) {
    const template = this.dict[key] ?? this.fallback[key] ?? '';
    const argumentsInOrder = new Set(Array.from(template.matchAll(/\{(\d)\}/g), (match) => Number(match[1])));
    const indexes = [...argumentsInOrder].sort((a, b) => a - b);
    const variant = [key, ...indexes.map((index) => params[index])].join('|');
    return this.voice[variant] || null;
  }

  npcClip(character, key) {
    return this.clip(`${character}.${key}`);
  }

  /** Fill `data-i18n` (text) and `data-i18n-aria` (aria-label) attributes in `root` and below. */
  apply(root) {
    const all = (sel) => (root.matches && root.matches(sel) ? [root] : []).concat([...root.querySelectorAll(sel)]);
    all('[data-i18n]').forEach((el) => { el.textContent = this.t(el.dataset.i18n); });
    all('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', this.t(el.dataset.i18nAria)); });
  }
}

export const i18n = new I18n();
export const t = (k, p) => i18n.t(k, p);
