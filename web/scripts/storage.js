// Local persistence. IndexedDB holds the save (primary + last good backup); localStorage only
// mirrors the language so the very first screen is in the right language. Nothing ever leaves
// the device. If storage is unavailable (private mode, quota) the game keeps working in memory
// and the parent area shows that progress cannot be kept.

const DB = 'little-town';
const STORE = 'kv';

function req(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

class Storage {
  constructor() {
    this.db = null;
    this.memory = new Map();
    this.ok = false;
    this.error = null;
    this.lastWritten = null;
  }

  async open() {
    try {
      if (!('indexedDB' in window)) throw new Error('IndexedDB unavailable');
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      this.db = await Promise.race([req(r), new Promise((_, rej) => setTimeout(() => rej(new Error('IndexedDB timeout')), 4000))]);
      this.ok = true;
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } catch (e) {
      this.error = String(e && e.message || e);
      this.ok = false;
    }
    return this.ok;
  }

  async get(key) {
    if (!this.ok) return this.memory.get(key) ?? null;
    try {
      const tx = this.db.transaction(STORE, 'readonly');
      return (await req(tx.objectStore(STORE).get(key))) ?? null;
    } catch (e) {
      this.error = String(e);
      return this.memory.get(key) ?? null;
    }
  }

  async put(key, value) {
    this.memory.set(key, value);
    if (!this.ok) return false;
    try {
      const tx = this.db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
      return true;
    } catch (e) {
      this.error = String(e && e.message || e);
      return false;
    }
  }

  async del(key) {
    this.memory.delete(key);
    if (!this.ok) return;
    try {
      const tx = this.db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(key);
    } catch (e) {
      this.error = String(e);
    }
  }

  /** Write the save only if it changed. */
  async writeSave(text) {
    if (text === this.lastWritten) return true;
    const ok = await this.put('save', text);
    if (ok) this.lastWritten = text;
    return ok;
  }
}

export const storage = new Storage();

export const prefs = {
  get(k, d) {
    try { return localStorage.getItem('lt.' + k) ?? d; } catch { return d; }
  },
  set(k, v) {
    try { localStorage.setItem('lt.' + k, v); } catch { /* private mode: fine */ }
  },
};
