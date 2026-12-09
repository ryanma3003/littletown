// Bridge to the Rust core (game.wasm). See docs/ARCHITECTURE.md for the ABI.
// Per frame: JS writes the input block, calls frame() once, reads the render list.
// Everything else (UI actions, events, saves) uses short UTF-8 texts, never per frame.

export const DATA = { props: 0, scene: 1, npcs: 2, recipes: 3, wardrobe: 4, rewards: 5, adventures: 6 };
export const IN = { moveX: 0, moveY: 1, tap: 2, tapX: 3, tapY: 4, interact: 5, ui: 6, viewW: 7, viewH: 8 };
export const ENTRY = 8;

export class GameCore {
  static async load(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`game core not available (${res.status})`);
    let instance;
    if (WebAssembly.instantiateStreaming && (res.headers.get('content-type') || '').includes('application/wasm')) {
      ({ instance } = await WebAssembly.instantiateStreaming(res, {}));
    } else {
      ({ instance } = await WebAssembly.instantiate(await res.arrayBuffer(), {}));
    }
    return new GameCore(instance);
  }

  constructor(instance) {
    this.ex = instance.exports;
    this.memory = this.ex.memory;
    this.enc = new TextEncoder();
    this.dec = new TextDecoder();
    this.buffer = null;
    this.input = null;
    this.header = null;
  }

  /** Re-create typed views after WebAssembly memory growth detaches the old buffer. */
  views() {
    if (this.buffer !== this.memory.buffer) {
      this.buffer = this.memory.buffer;
      this.input = new Float32Array(this.buffer, this.ex.lt_input_ptr(), 16);
      this.header = new Float32Array(this.buffer, this.ex.lt_header_ptr(), 16);
      if (this.entries) {
        this.entries = new Float32Array(this.buffer, this.ex.lt_entries_ptr(), this.header[0] * ENTRY);
      }
    }
  }

  write(text) {
    const bytes = this.enc.encode(text);
    const ptr = this.ex.lt_inbox(bytes.length);
    new Uint8Array(this.memory.buffer, ptr, bytes.length).set(bytes);
    return bytes.length;
  }

  read(len) {
    // Commands, event drains and saves can grow memory between frames. Refresh
    // before the next input write, including for commands with an empty reply.
    if (this.buffer && this.buffer !== this.memory.buffer) this.views();
    if (!len) return '';
    return this.dec.decode(new Uint8Array(this.memory.buffer, this.ex.lt_out_ptr(), len));
  }

  init(seed) { this.ex.lt_init(seed >>> 0); }

  loadData(kind, text) {
    if (this.ex.lt_load(kind, this.write(text)) !== 0) throw new Error(this.read(this.lastErrorLen()));
  }

  finish() {
    if (this.ex.lt_finish() !== 0) throw new Error(this.read(this.lastErrorLen()));
    this.views();
  }

  lastErrorLen() { return this.ex.lt_out_len(); }

  /** Run a text command; returns the response text. */
  cmd(text) { return this.read(this.ex.lt_command(this.write(text))); }

  /** Response as an array of token arrays. */
  cmdLines(text) {
    return this.cmd(text).split('\n').filter(Boolean).map((l) => l.split(' '));
  }

  frame(dtMs) {
    const n = this.ex.lt_frame(dtMs);
    this.views();
    this.entries = new Float32Array(this.buffer, this.ex.lt_entries_ptr(), n * ENTRY);
    return n;
  }

  /** Pending events as token arrays (usually empty). */
  events() {
    const len = this.ex.lt_events();
    if (!len) return null;
    return this.read(len).split('\n').filter(Boolean).map((l) => l.split(' '));
  }

  exportSave() { return this.read(this.ex.lt_save_export()); }

  /** null on success, else an error name. */
  importSave(text) {
    const r = this.ex.lt_save_import(this.write(text));
    this.views();
    return r === 0 ? null : (this.read(this.lastErrorLen()) || 'error');
  }

  dirty() { return this.ex.lt_save_dirty() === 1; }

  memoryBytes() { return this.memory.buffer.byteLength; }
}
