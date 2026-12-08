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

export class Storage {
  constructor() {
    this.db = null;
    this.memory = new Map();
    this.ok = false;
    this.error = null;
    this.lastWritten = null;
    this.saveWrites = Promise.resolve();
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

  /** Persist snapshots in request order, including a change back to the previous value. */
  writeSave(text) {
    this.saveWrites = this.saveWrites.then(async () => {
      if (text === this.lastWritten) return true;
      const ok = await this.put('save', text);
      if (ok) this.lastWritten = text;
      return ok;
    });
    return this.saveWrites;
  }

  async clearSave() {
    await this.saveWrites;
    if (this.ok) {
      try {
        const tx = this.db.transaction(STORE, 'readwrite');
        const store = tx.objectStore(STORE);
        store.delete('save');
        store.delete('save-backup');
        await new Promise((resolve, reject) => {
          tx.oncomplete = resolve;
          tx.onabort = tx.onerror = () => reject(tx.error);
        });
      } catch (error) {
        this.error = String(error);
        return false;
      }
    }
    this.memory.delete('save');
    this.memory.delete('save-backup');
    this.lastWritten = null;
    return true;
  }
}

export const storage = new Storage();

/** Prefer the validated primary, then the validated backup. Leave unreadable saves available. */
export async function restoreSave(core, local = storage) {
  const primary = await local.get('save');
  if (primary !== null && core.importSave(primary) === null) {
    await local.put('save-backup', primary);
    local.lastWritten = primary;
    return 'ok';
  }
  const backup = await local.get('save-backup');
  if (backup !== null && core.importSave(backup) === null) {
    if (primary !== null) await local.put(`save-corrupt-${Date.now()}`, primary);
    await local.writeSave(backup);
    return 'recovered';
  }
  return primary !== null || backup !== null ? 'unreadable' : 'new';
}

export const prefs = {
  get(k, d) {
    try { return localStorage.getItem('lt.' + k) ?? d; } catch { return d; }
  },
  set(k, v) {
    try { localStorage.setItem('lt.' + k, v); } catch { /* private mode: fine */ }
  },
};
