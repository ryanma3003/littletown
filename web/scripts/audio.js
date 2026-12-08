/**
 * audio.js — Little Town Adventures sound system (Web Audio synthesis + speech narration).
 * SceneMusic and Soundscape route recordings through this mixer's AudioContext.
 * Bundled dialogue decodes on demand. The review bench still plays the original synthesized cues,
 * animal calls, ambience and music.
 *
 * API (every method is safe to call at any time, never throws, and is a no-op until unlock()
 * created an AudioContext; with no Web Audio support everything stays a no-op):
 *
 *   new AudioSystem()                 Creates no AudioContext (no autoplay before interaction).
 *   unlock()                          Call from a user gesture. Lazily creates + resumes the
 *                                     AudioContext. Idempotent. Starts music/ambience requested earlier.
 *   ready -> boolean                  Context exists, is running and the page is not suspended.
 *   setVolumes(settings)              Accepts partial settings, from 0..100, plus a muted boolean.
 *                                     Ambience and music have their own levels. Voice scales both
 *                                     speech channels. Effects scales animals, steps, interaction
 *                                     and UI channels. Buses sum through the master and compressor.
 *   playMusic(track)                  'menu'|'town'|'home'|'bakery'|'school'|'clinic'|null.
 *                                     1 s crossfade; null fades out. Calls before unlock() are remembered.
 *   setAmbience(kind)                 'town'|'indoor'|null (1 s fade). Remembered before unlock().
 *   sfx(name)                         'step','door','pop','tap','sparkle','collect','yum','cheer',
 *                                     'correct','tryagain','whoosh','swing','slide','splash','chop','mix',
 *                                     'sizzle','plate','wardrobe','reward','page','bell','quack','notice',
 *                                     'sleep','wash','bounce'. Repeats and competing decorative cues are limited.
 *   animal(id)                        'cow','dog','cat','duck','sheep','pig','frog','bird','horse','owl',
 *                                     'fish','bee' (0.4–1.2 s each, animals bus, 150 ms rate limit per id).
 *   babble(pitch=1, syllables=6) -> number
 *                                     Talk blips on the voice bus; pitch 0.6 (deep bear) .. 1.6 (tiny
 *                                     puppy). Replaces a babble still playing. Returns its duration in
 *                                     seconds (0 when nothing played).
 *   speak(text, lang='en', opts) -> boolean
 *                                     speechSynthesis narration. opts {rate=0.92, pitch=1.1, onend}.
 *                                     Voice: 'en' -> en-*, 'id' -> id-* or in-* (any BCP-47 base works).
 *                                     Volume equals the tapered master, voice and narrator levels.
 *                                     Speech takes over from equal or lower priority clips and ducks
 *                                     competing audio. `onend` fires on natural completion or error.
 *   stopSpeech()                      Cancels TTS and pending or playing clips.
 *   async playClip(url, options)      Plays on the chosen voice channel and ducks competing audio.
 *                                     onEnd receives true at natural end and false when interrupted.
 *                                     Resolves false on failure so the caller can try a fallback.
 *   suspend()                         Page hidden: suspends the context, pauses the scheduler, cancels speech.
 *   resume()                          Page visible again.
 *
 * How things are synthesised (all oscillators/noise sources are stopped and disconnected after use;
 * one 2 s white-noise buffer is created once and reused; no ScriptProcessor, no convolver):
 *   Music      Lookahead scheduler (setTimeout 100 ms, schedules 0.3 s ahead on ctx.currentTime).
 *              Each track is a deterministic 16-bar song (phrases A B A C) composed from a seeded RNG:
 *              major-pentatonic melody (chord tones on strong beats, cadence on the tonic), triad pad
 *              (detuned sine/triangle through a lowpass), sine bass, optional arpeggio, soft percussion
 *              (filtered-noise shaker / woodblock tick) and light bells, plus a per-track feedback echo.
 *              menu: C major 84 bpm dreamy bells + music-box arpeggio · town: G major 104 bpm swung
 *              plucks + shaker · home: F major 3/4 68 bpm music-box lullaby with harp · bakery: D major
 *              116 bpm bouncy marimba + woodblock · school: A major 96 bpm plucks + bells · clinic: Eb
 *              major 62 bpm calm airy pad + sparse bells. Instruments: pluck = triangle + octave sine
 *              with exponential decay; bell = sine partials 1/2.76/5.4; music box = sine + 4th partial;
 *              marimba = sine + 4x click partial; harp = sine + soft triangle overtone.
 *   Ambience   town: looping noise through band/lowpass with a 0.07 Hz LFO breeze + randomly timed,
 *              randomly panned sine-chirp bird calls. indoor: very faint lowpassed room tone + soft
 *              alternating clock tick-tock (bandpassed noise clicks).
 *   SFX        step: tiny lowpassed noise scuff + low sine thump, randomised pitch, very quiet ·
 *              door: wooden sine/noise thunk + two soft chime bells · pop: fast sine up-glide ·
 *              tap: short triangle click · sparkle: rising pentatonic bell run + airy noise shimmer ·
 *              collect: two rising plucks + bell glint · yum: two filtered 'nom' blips + rising vibrato
 *              'mm!' · cheer: major arpeggio + bell chord + shimmer · correct: two rising bell/marimba
 *              notes · tryagain: soft lowpassed triangle 'hmm?' that holds then rises (no buzzer) ·
 *              whoosh: bandpass noise sweep · swing: slow noise swell + 'wee' sine glide · slide:
 *              descending slide-whistle sine with vibrato · splash: lowpass-swept noise + bubble
 *              glides · chop: bandpassed noise tick + wooden sine thump · mix: two bandpass noise
 *              swirls + spoon clink · sizzle: tremolo highpassed noise + random crackles · plate:
 *              inharmonic sine partials (ceramic clink) · wardrobe: noise rustle + 'ta-da-da' plucks
 *              + bell · reward: arpeggio fanfare + sustained filtered triangle chord + sparkle ·
 *              page: rising bandpass noise flick · bell: handbell partials with a soft second strike ·
 *              quack: one duck quack · notice: two bubbly rising sine 'doo-dee' pings · sleep:
 *              descending music-box G-E-C over a soft low hum · wash: tremolo noise + bubbles ·
 *              bounce: triangle 'boing' with a decaying fast pitch wobble.
 *   Animals    cow: low sawtooth glide through a bandpass formant opening 'mm'->'oo' + sine body ·
 *              dog: two short falling sawtooth 'woof' bursts with noise · cat: FM sine glide up/down
 *              through a closing formant ('mi-aow') · duck: nasal square bursts through a narrow
 *              bandpass · sheep: sawtooth 'baa' with strong vibrato + tremolo · pig: two gravelly
 *              (40 Hz tremolo) low grunts + a rising 'oink' · frog: 32 Hz pulsed square 'rib-bit' ·
 *              bird: fast high sine chirps · horse: sawtooth whinny glide with fast vibrato/tremolo ·
 *              owl: soft lowpassed sine 'hoo ... hoo-hoo' with breath noise · fish: random sine bubble
 *              up-glides · bee: two beating sawtooths with wobble, panned across the stereo field.
 *   Babble     One sawtooth per babble through two vowel-formant bandpasses (F1/F2 retuned each
 *              syllable from an a/e/i/o/u table, scaled by pitch); a per-syllable gain envelope makes
 *              the blips, pitch hops between pentatonic steps with small word gaps.
 */

const XFADE = 1.0;        // s, music/ambience crossfade
const LOOKAHEAD = 0.3;    // s scheduled ahead of ctx.currentTime
const TICK_MS = 100;      // scheduler period
const CLIP_CACHE = 24;
const CLIP_CACHE_BYTES = 4 * 1024 * 1024;
export const SpeechPriority = Object.freeze({ feedback: 1, normal: 2, lesson: 3 });
const SPEECH_DUCK = { duck: 0.36, environmentDuck: 0.50, animalDuck: 0.46, stepsDuck: 0.56, interactionDuck: 0.62, uiDuck: 0.55 };
const FX_CHANNELS = ['steps', 'interaction', 'ui'];
const GUIDANCE_CUES = new Set(['correct', 'tryagain']);
const CUE_REPEAT_MS = {
  tap: 75, pop: 125, sparkle: 820, collect: 500, notice: 450, sleep: 1500,
  correct: 725, tryagain: 660, reward: 1550, cheer: 1000, bell: 1450,
};
const MUSIC_LEVEL = 0.55; // keeps music under sfx/voice at equal slider values

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const RHY = {
  4: [[0, 4], [0, 4, 6], [0, 2, 4], [0, 2, 4, 6], [0, 3, 4, 6], [0, 2, 3, 4, 6], [0, 1, 2, 4, 6], [0, 2, 4, 5, 6]],
  3: [[0], [0, 4], [0, 2, 4], [0, 3, 4], [0, 2, 3, 4], [0, 1, 2, 4]],
};
const CADENCE = { 4: [[0], [0, 4], [0, 2]], 3: [[0], [0, 4]] };
const WALK = [-2, -1, -1, 0, 1, 1, 2];

/** Track definitions. root = pad register tonic (midi). Steps are eighth notes. */
const TRACKS = {
  menu: {
    root: 60, bpm: 84, meter: 4, prog: [0, 5, 3, 4], prog2: [3, 4, 2, 5], seed: 11, density: 0.3,
    lead: 'bell', leadOct: 24, leadGain: 0.09, pad: 'sine', padGain: 0.05,
    bass: [[0, 0, 8]], bassOct: -24, bassGain: 0.16,
    arp: { steps: [0, 2, 4, 6], inst: 'musicbox', gain: 0.045, oct: 12 }, perc: null, bells: false, swing: 0,
  },
  town: {
    root: 55, bpm: 104, meter: 4, prog: [0, 3, 5, 4], prog2: [3, 4, 0, 5], seed: 23, density: 0.6,
    lead: 'pluck', leadOct: 12, leadGain: 0.15, pad: 'triangle', padGain: 0.035,
    bass: [[0, 0, 2], [3, 7, 1], [4, 0, 2], [6, 7, 1]], bassOct: -12, bassGain: 0.17,
    arp: null, perc: { steps: [1, 3, 5, 7], inst: 'shaker', gain: 0.03 }, bells: true, swing: 0.12,
  },
  home: {
    root: 53, bpm: 68, meter: 3, prog: [0, 3, 0, 4], prog2: [5, 3, 1, 4], seed: 37, density: 0.4,
    lead: 'musicbox', leadOct: 24, leadGain: 0.1, pad: 'sine', padGain: 0.05,
    bass: [[0, 0, 6]], bassOct: -12, bassGain: 0.16,
    arp: { steps: [2, 4], inst: 'harp', gain: 0.06, oct: 12 }, perc: null, bells: true, swing: 0,
  },
  bakery: {
    root: 62, bpm: 116, meter: 4, prog: [0, 4, 5, 3], prog2: [3, 0, 1, 4], seed: 41, density: 0.65,
    lead: 'marimba', leadOct: 12, leadGain: 0.16, pad: 'triangle', padGain: 0.03,
    bass: [[0, 0, 1], [2, 7, 1], [4, 0, 1], [6, 7, 1]], bassOct: -24, bassGain: 0.17,
    arp: null, perc: { steps: [2, 6], inst: 'tick', gain: 0.045 }, bells: false, swing: 0.18,
  },
  school: {
    root: 57, bpm: 96, meter: 4, prog: [0, 1, 4, 0], prog2: [3, 4, 2, 5], seed: 53, density: 0.55,
    lead: 'pluck', leadOct: 12, leadGain: 0.15, pad: 'triangle', padGain: 0.035,
    bass: [[0, 0, 3], [4, 7, 3]], bassOct: -12, bassGain: 0.16,
    arp: null, perc: { steps: [2, 6], inst: 'shaker', gain: 0.03 }, bells: true, swing: 0.06,
  },
  clinic: {
    root: 63, bpm: 62, meter: 4, prog: [0, 2, 3, 0], prog2: [5, 3, 1, 4], seed: 67, density: 0.25,
    lead: 'bell', leadOct: 24, leadGain: 0.08, pad: 'sine', padGain: 0.06,
    bass: [[0, 0, 8]], bassOct: -24, bassGain: 0.15,
    arp: null, perc: null, bells: true, swing: 0,
  },
};

const VOWELS = [[800, 1200], [500, 1900], [320, 2300], [500, 900], [350, 800]]; // a e i o u
const NOVELTY_VOICE = /albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|hysterical|grandpa|grandma|rocko|shelley|flo|eddy|reed|sandy/i;
const NICE_VOICE = /samantha|karen|moira|tessa|google|natural|female|damayanti|neural|premium|enhanced/i;

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const taper = (v) => (v / 100) * (v / 100);
const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Triad (midi) for scale degree `d` of the major key on `root`, kept within an octave above root. */
function triad(root, d) {
  return [0, 2, 4].map((k) => {
    const i = d + k;
    let m = root + MAJOR[i % 7] + 12 * Math.floor(i / 7);
    if (m > root + 12) m -= 12;
    return m;
  });
}

function chordPcs(d) {
  return [0, 2, 4].map((k) => MAJOR[(d + k) % 7]);
}

function snapToChord(idx, d) {
  const pcs = chordPcs(d);
  for (const off of [0, -1, 1, -2, 2]) {
    const i = idx + off;
    if (i >= 0 && i < PENTA.length && pcs.includes(PENTA[i] % 12)) return i;
  }
  return idx;
}

/** Deterministic 16-bar song: phrases A B A C (C cadences V -> I on the tonic). */
function compose(def) {
  const rnd = mulberry(def.seed);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const barSteps = def.meter * 2;
  const rhythms = RHY[def.meter];
  const rhythm = () => rhythms[clamp(Math.floor((def.density * 0.75 + rnd() * 0.45) * rhythms.length), 0, rhythms.length - 1)];
  const phrase = (prog, cadence) => {
    let idx = 4 + Math.floor(rnd() * 3);
    const motif = rhythm();
    const bars = [];
    for (let b = 0; b < 4; b++) {
      const chord = prog[b];
      const onsets = b === 3 ? (cadence ? [0] : pick(CADENCE[def.meter])) : b === 1 ? rhythm() : motif;
      const notes = [];
      for (let i = 0; i < onsets.length; i++) {
        const st = onsets[i];
        idx = clamp(idx + pick(WALK), 1, 9);
        if (st === 0 || st === barSteps / 2) idx = snapToChord(idx, chord);
        if (cadence && b === 3) idx = 5;
        const next = i + 1 < onsets.length ? onsets[i + 1] : barSteps;
        notes.push({ st, idx, len: next - st });
      }
      bars.push({ chord, notes });
    }
    return bars;
  };
  const A = phrase(def.prog, false);
  const B = phrase(def.prog2, false);
  const C = phrase([def.prog[0], def.prog[1], 4, 0], true);
  return {
    barSteps,
    bars: [...A, ...B, ...A, ...C],
    phraseOf: [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 2, 2, 2, 2],
  };
}

function rampParam(param, t, list) {
  for (const [dt, v, kind] of list) {
    if (kind === 'lin') param.linearRampToValueAtTime(v, t + dt);
    else param.exponentialRampToValueAtTime(Math.max(v, 0.0001), t + dt);
  }
}

function disconnectAll(nodes) {
  for (const n of nodes) {
    try { n.disconnect(); } catch { /* already gone */ }
  }
}

export class AudioSystem {
  constructor({ localVoicesOnly = false } = {}) {
    this._localVoicesOnly = localVoicesOnly;
    this.ctx = null;
    this._bus = null;
    this._noise = null;
    this._sfxEcho = null;
    this._vol = {
      master: 80, music: 60, sfx: 80, voice: 100, ambient: 80, npc_voice: 100,
      narrator: 100, animals: 100, steps: 100, interaction: 100, ui: 100, muted: false,
    };
    this._speechPriority = 0;
    this._speechChannel = 'narrator';
    this._nextCueAt = 0;
    this._answerCueUntil = 0;
    this._unlocked = false;
    this._suspended = false;
    this._track = null;
    this._cur = null;
    this._players = [];
    this._songs = new Map();
    this._ambKind = null;
    this._amb = null;
    this._timer = 0;
    this._tickBound = () => this._tick();
    this._lastSfx = new Map();
    this._babble = null;
    this._clip = null;
    this._clipRequest = null;
    this._clipDecode = Promise.resolve();
    this._clips = new Map();
    this._clipBytes = 0;
    this._utter = null;
    this._ttsVoices = [];
    this._ttsPrimed = false;
    try {
      const ss = globalThis.speechSynthesis;
      if (ss && typeof ss.getVoices === 'function') {
        const load = () => {
          try { this._ttsVoices = ss.getVoices() || []; } catch { /* ignore */ }
        };
        load();
        if (typeof ss.addEventListener === 'function') ss.addEventListener('voiceschanged', load);
        else ss.onvoiceschanged = load;
      }
    } catch { /* no TTS */ }
  }

  get ready() {
    return !!(this.ctx && this._bus && !this._suspended && this.ctx.state === 'running');
  }

  // This instrument belongs to one open activity. Closing it cuts any remaining note.
  openMiniInstrument() {
    let output;
    return {
      play: (key) => {
        if (!this.ready) return;
        if (!output) {
          output = this.ctx.createGain();
          output.connect(this._bus.interaction);
        }
        const pitch = [523.25, 659.25, 783.99][key];
        if (pitch) {
          const now = this.ctx.currentTime;
          const duck = this._bus.instrumentDuck.gain;
          duck.cancelScheduledValues(now);
          duck.setTargetAtTime(.35, now, .04);
          duck.setTargetAtTime(1, now + .5, .18);
          this._inst('marimba', now + .01, pitch, .45, .22, output);
        }
      },
      close: () => {
        if (!output) return;
        output.disconnect();
        output = null;
        const now = this.ctx.currentTime;
        const duck = this._bus.instrumentDuck.gain;
        duck.cancelScheduledValues(now);
        duck.setTargetAtTime(1, now, .16);
      },
    };
  }

  get speechActive() {
    return !!(this._clipRequest || this._utter);
  }

  unlock() {
    try {
      this._unlocked = true;
      this._primeTTS();
      if (!this.ctx) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) return;
        let ctx;
        try { ctx = new AC({ latencyHint: 'interactive' }); } catch { ctx = new AC(); }
        this.ctx = ctx;
        this._build();
        // iOS: a (silent) buffer started inside the gesture fully unlocks output.
        const silent = ctx.createBufferSource();
        silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        silent.connect(ctx.destination);
        silent.start(0);
        silent.onended = () => silent.disconnect();
        if (this._track) this._startTrack(this._track);
        if (this._ambKind) this._startAmb(this._ambKind);
      }
      if (!this._suspended && this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
        const p = this.ctx.resume();
        if (p && p.then) p.then(() => this._kick(), () => {});
      }
      this._kick();
    } catch { /* never throw */ }
  }

  setVolumes(v) {
    try {
      if (!v || typeof v !== 'object') return;
      for (const k of Object.keys(this._vol).filter((key) => key !== 'muted')) {
        const n = Number(v[k]);
        if (v[k] !== undefined && Number.isFinite(n)) this._vol[k] = clamp(n, 0, 100);
      }
      if (v.muted !== undefined) this._vol.muted = !!v.muted;
      this._applyVolumes(false);
      if (this._ttsVolume(this._speechChannel) <= 0.001) this.stopSpeech();
    } catch { /* never throw */ }
  }

  playMusic(track) {
    try {
      const name = track && Object.prototype.hasOwnProperty.call(TRACKS, track) ? track : null;
      const same = name === this._track;
      this._track = name;
      if (!this.ctx || !this._bus) return;
      if (same && (name ? this._cur && this._cur.name === name : !this._cur)) return;
      this._startTrack(name);
    } catch { /* never throw */ }
  }

  setAmbience(kind) {
    try {
      const k = kind === 'town' || kind === 'indoor' ? kind : null;
      const same = k === this._ambKind;
      this._ambKind = k;
      if (!this.ctx || !this._bus) return;
      if (same && (k ? this._amb && this._amb.kind === k : !this._amb)) return;
      this._startAmb(k);
    } catch { /* never throw */ }
  }

  sfx(name) {
    try {
      const fn = Object.prototype.hasOwnProperty.call(SFX, name) ? SFX[name] : null;
      if (!fn || !this.ready) return;
      const now = this.ctx.currentTime;
      const guidance = GUIDANCE_CUES.has(name);
      if (!guidance && (now < this._nextCueAt || now < this._answerCueUntil)) return;
      if (!this._limit(name, CUE_REPEAT_MS[name] ?? 110)) return;
      if (guidance) this._answerCueUntil = now + 0.66;
      this._nextCueAt = now + (name === 'reward' ? 1.35 : name === 'cheer' ? 0.72 : 0.075);
      fn.call(this, now + 0.01, this._bus.ui, this._sfxEcho);
    } catch { /* never throw */ }
  }

  animal(id) {
    try {
      const fn = Object.prototype.hasOwnProperty.call(ANIMALS, id) ? ANIMALS[id] : null;
      if (!fn || !this.ready || !this._limit('animal:' + id, 150)) return;
      fn.call(this, this.ctx.currentTime + 0.01, this._bus.animalDuck);
    } catch { /* never throw */ }
  }

  babble(pitch = 1, syllables = 6) {
    try {
      if (!this.ready) return 0;
      const c = this.ctx;
      const p = clamp(Number(pitch) || 1, 0.4, 2.2);
      const n = clamp(Math.round(Number(syllables)) || 1, 1, 60);
      this._stopBabble();
      const t0 = c.currentTime + 0.02;
      const syl = 0.068 / Math.sqrt(p);
      const base = 240 * p;
      const fs = Math.sqrt(p);
      const o = c.createOscillator();
      o.type = 'sawtooth';
      const f1 = c.createBiquadFilter();
      f1.type = 'bandpass';
      f1.Q.value = 3.5;
      const f2 = c.createBiquadFilter();
      f2.type = 'bandpass';
      f2.Q.value = 5;
      const g2 = c.createGain();
      g2.gain.value = 0.7;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      const env = c.createGain();
      env.gain.setValueAtTime(0, t0);
      o.connect(f1).connect(env);
      o.connect(f2).connect(g2).connect(env);
      env.connect(lp).connect(this._bus.voice);
      const steps = [0, 2, 4, 7, -3, 2, 4];
      let t = t0;
      let word = 0;
      let wordLen = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        const semi = steps[Math.floor(Math.random() * steps.length)] - (i === n - 1 ? 3 : 0);
        const f = base * Math.pow(2, semi / 12);
        const [F1, F2] = VOWELS[Math.floor(Math.random() * VOWELS.length)];
        o.frequency.setValueAtTime(f, t);
        o.frequency.exponentialRampToValueAtTime(f * 0.93, t + syl * 0.8);
        f1.frequency.setValueAtTime(F1 * fs, t);
        f2.frequency.setValueAtTime(F2 * fs, t);
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.28, t + 0.008);
        env.gain.exponentialRampToValueAtTime(0.002, t + syl * 0.85);
        env.gain.linearRampToValueAtTime(0, t + syl * 0.95);
        t += syl;
        if (++word >= wordLen) {
          word = 0;
          wordLen = 2 + Math.floor(Math.random() * 4);
          t += syl * 0.6;
        }
      }
      const nodes = [o, f1, f2, g2, lp, env];
      o.start(t0);
      o.stop(t + 0.05);
      o.onended = () => {
        disconnectAll(nodes);
        if (this._babble && this._babble.o === o) this._babble = null;
      };
      this._babble = { o };
      return t - t0;
    } catch {
      return 0;
    }
  }

  canSpeak(priority = SpeechPriority.normal) {
    return priority >= this._speechPriority;
  }

  speak(text, lang = 'en', opts = {}) {
    try {
      const ss = globalThis.speechSynthesis;
      const U = globalThis.SpeechSynthesisUtterance;
      if (!this._unlocked || this._suspended || !ss || !U || text == null || text === '') return false;
      const priority = opts?.priority ?? SpeechPriority.normal;
      if (!this.canSpeak(priority)) return false;
      const vol = this._ttsVolume('narrator');
      if (vol <= 0.001) return false;
      const code = String(lang || 'en').toLowerCase().replace('_', '-');
      const voice = this._pickVoice(code);
      const base = code.split('-')[0];
      // Voice list may still be loading (Chrome): only trust the default voice for English.
      if (!voice && (this._localVoicesOnly || this._ttsVoices.length > 0 || base !== 'en')) return false;
      this.stopSpeech();
      const o = opts || {};
      const u = new U(String(text));
      u.lang = voice ? voice.lang : 'en-US';
      if (voice) u.voice = voice;
      u.rate = Number.isFinite(o.rate) ? o.rate : 0.92;
      u.pitch = Number.isFinite(o.pitch) ? o.pitch : 1.1;
      u.volume = vol;
      const done = () => {
        if (this._utter !== u) return;
        this._utter = null;
        this._speechPriority = 0;
        this._duck(false);
        if (typeof o.onend === 'function') {
          try { o.onend(); } catch { /* caller error */ }
        }
      };
      u.onend = done;
      u.onerror = done;
      this._utter = u; // Keep a reference so Chrome delivers onend.
      this._speechPriority = priority;
      this._speechChannel = 'narrator';
      this._duck(true);
      try {
        if (typeof ss.resume === 'function') ss.resume();
        ss.speak(u);
      } catch (error) {
        this.stopSpeech();
        throw error;
      }
      return true;
    } catch {
      return false;
    }
  }

  stopSpeech() {
    try {
      this._clipRequest?.abort();
      this._clipRequest = null;
      this._speechPriority = 0;
      const ss = globalThis.speechSynthesis;
      if (this._utter) {
        this._utter = null;
        if (ss) ss.cancel();
      }
      if (this._clip) {
        const clip = this._clip;
        clip.finish(false);
        try { clip.source.stop(); } catch { /* not started */ }
      }
      this._duck(false);
    } catch { /* never throw */ }
  }

  async playClip(url, { onStart, onEnd, channel = 'narrator', priority = SpeechPriority.normal } = {}) {
    if (!this.canSpeak(priority)) return true;
    if (!this.ctx || !this._bus || !url || !this._unlocked || this._suspended || this._ttsVolume(channel) <= 0.001) return false;
    this.stopSpeech();
    const request = new AbortController();
    this._clipRequest = request;
    this._speechPriority = priority;
    this._speechChannel = channel;
    const { signal } = request;
    try {
      const c = this.ctx;
      // Web Audio decodes cannot be interrupted once started.
      await this._clipDecode;
      if (signal.aborted) return true;
      let buf = this._clips.get(url);
      if (buf) {
        this._clips.delete(url);
        this._clips.set(url, buf);
      } else {
        const res = await fetch(url, { signal });
        if (!res.ok) return false;
        const data = await res.arrayBuffer();
        if (signal.aborted) return true;
        const decode = this._decode(data);
        this._clipDecode = decode.then(() => {});
        buf = await decode;
        if (signal.aborted) return true;
        if (!buf) return false;
        this._cacheClip(url, buf);
      }
      if (!this.ready) return false;
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(this._bus[channel]);
      return await new Promise((resolve) => {
        const clip = { url, source: src, samples: buf.getChannelData(0), rate: buf.sampleRate, start: c.currentTime };
        clip.finish = (completed) => {
          src.onended = null;
          src.disconnect();
          if (this._clip === clip) {
            this._clip = null;
            if (this._clipRequest === request) {
              this._clipRequest = null;
              this._speechPriority = 0;
            }
            this._duck(false);
          }
          resolve(true);
          try { onEnd?.(completed); } catch { /* caller error */ }
        };
        src.onended = () => clip.finish(true);
        src.start(clip.start);
        this._clip = clip;
        this._duck(true);
        try { onStart?.(); } catch { /* caller error */ }
      });
    } catch {
      return signal.aborted;
    } finally {
      if (this._clipRequest === request) {
        this._clipRequest = null;
        this._speechPriority = 0;
      }
    }
  }

  _cacheClip(url, buffer) {
    const bytes = (b) => b.length * b.numberOfChannels * Float32Array.BYTES_PER_ELEMENT;
    const size = bytes(buffer);
    if (size > CLIP_CACHE_BYTES) return;
    while (this._clips.size >= CLIP_CACHE || this._clipBytes + size > CLIP_CACHE_BYTES) {
      const oldest = this._clips.keys().next().value;
      this._clipBytes -= bytes(this._clips.get(oldest));
      this._clips.delete(oldest);
    }
    this._clips.set(url, buffer);
    this._clipBytes += size;
  }

  /** Sample a short window of the active recording for the existing two-frame mouth pose. */
  mouthOpen() {
    const clip = this._clip;
    if (!clip) return false;
    const start = Math.max(0, Math.floor((this.ctx.currentTime - clip.start) * clip.rate));
    const end = Math.min(start + Math.floor(clip.rate * 0.025), clip.samples.length);
    let sum = 0;
    let count = 0;
    for (let i = start; i < end; i += 8) {
      sum += clip.samples[i] ** 2;
      count++;
    }
    return count > 0 && sum / count > 0.0008;
  }

  suspend() {
    try {
      this._suspended = true;
      if (this._timer) clearTimeout(this._timer);
      this._timer = 0;
      this.stopSpeech();
      this._stopBabble();
      if (this.ctx && this.ctx.state === 'running') {
        const p = this.ctx.suspend();
        if (p && p.catch) p.catch(() => {});
      }
    } catch { /* never throw */ }
  }

  resume() {
    try {
      this._suspended = false;
      if (!this.ctx) return;
      if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
        const p = this.ctx.resume();
        if (p && p.then) p.then(() => this._kick(), () => {});
      }
      this._kick();
    } catch { /* never throw */ }
  }

  // ---------------------------------------------------------------- graph & volumes

  _build() {
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    comp.connect(c.destination);
    const master = c.createGain();
    master.connect(comp);
    const music = c.createGain();
    const duck = c.createGain();
    const instrumentDuck = c.createGain();
    music.connect(duck).connect(instrumentDuck).connect(master);
    const sfx = c.createGain();
    sfx.connect(master);
    const voice = c.createGain();
    voice.connect(master);
    const bus = { out: comp, master, music, duck, instrumentDuck, sfx, voice };
    const gainTo = (destination) => {
      const gain = c.createGain();
      gain.connect(destination);
      return gain;
    };
    bus.environmentDuck = gainTo(master);
    bus.ambient = gainTo(bus.environmentDuck);
    bus.animals = gainTo(sfx);
    bus.animalDuck = gainTo(bus.animals);
    bus.npc_voice = gainTo(voice);
    bus.narrator = gainTo(voice);
    for (const key of FX_CHANNELS) {
      bus[`${key}Duck`] = gainTo(sfx);
      bus[key] = gainTo(bus[`${key}Duck`]);
    }
    this._bus = bus;
    this._sfxEcho = this._makeEcho(bus.ui, 0.19, 0.25, 0.22).input;
    const len = Math.floor(c.sampleRate * 2);
    const nb = c.createBuffer(1, len, c.sampleRate);
    const data = nb.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noise = nb;
    this._applyVolumes(true);
  }

  _applyVolumes(instant) {
    const b = this._bus;
    if (!this.ctx || !b) return;
    const v = this._vol;
    const t = this.ctx.currentTime;
    const set = (param, val) => {
      if (instant) param.setValueAtTime(val, t);
      else param.setTargetAtTime(val, t, 0.04);
    };
    set(b.master.gain, v.muted ? 0 : taper(v.master));
    set(b.music.gain, taper(v.music));
    set(b.sfx.gain, taper(v.sfx));
    set(b.voice.gain, taper(v.voice));
    for (const key of ['ambient', 'npc_voice', 'narrator', 'animals', ...FX_CHANNELS]) {
      set(b[key].gain, taper(v[key]));
    }
  }

  _ttsVolume(channel) {
    const v = this._vol;
    return v.muted ? 0 : clamp(taper(v.voice) * taper(v.master) * taper(v[channel]), 0, 1);
  }

  _duck(on) {
    if (!this.ctx || !this._bus) return;
    const now = this.ctx.currentTime;
    for (const [key, level] of Object.entries(SPEECH_DUCK)) {
      this._bus[key].gain.setTargetAtTime(on ? level : 1, now, on ? 0.075 : 0.28);
    }
  }

  /** Feedback echo: input -> delay -> lowpass -> (feedback) ; lowpass -> wet -> dest. */
  _makeEcho(dest, time, fb, wet) {
    const c = this.ctx;
    const input = c.createGain();
    const delay = c.createDelay(1);
    delay.delayTime.value = time;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    const fbg = c.createGain();
    fbg.gain.value = fb;
    const wg = c.createGain();
    wg.gain.value = wet;
    input.connect(delay).connect(lp);
    lp.connect(fbg).connect(delay);
    lp.connect(wg).connect(dest);
    return { input, nodes: [input, delay, lp, fbg, wg] };
  }

  _limit(key, ms) {
    const t = nowMs();
    const last = this._lastSfx.get(key);
    if (last !== undefined && t - last < ms) return false;
    this._lastSfx.set(key, t);
    return true;
  }

  _primeTTS() {
    if (this._ttsPrimed) return;
    try {
      const ss = globalThis.speechSynthesis;
      const U = globalThis.SpeechSynthesisUtterance;
      if (!ss || !U || ss.speaking) return;
      // iOS Safari only allows speech after a speak() inside a user gesture.
      const u = new U(' ');
      if (this._localVoicesOnly) {
        const local = ss.getVoices().find((voice) => voice.localService);
        if (!local) return;
        u.voice = local;
        u.lang = local.lang;
      }
      u.volume = 0;
      ss.speak(u);
      this._ttsPrimed = true;
    } catch { /* ignore */ }
  }

  _pickVoice(code) {
    let voices = this._ttsVoices;
    if (!voices.length) {
      try { voices = globalThis.speechSynthesis.getVoices() || []; this._ttsVoices = voices; } catch { return null; }
    }
    const base = code.split('-')[0];
    const bases = base === 'id' ? ['id', 'in'] : [base];
    const full = code.includes('-') ? code : base === 'en' ? 'en-us' : base === 'id' ? 'id-id' : code;
    let best = null;
    let bestScore = -1;
    for (const v of voices) {
      if (this._localVoicesOnly && !v.localService) continue;
      const l = String(v.lang || '').toLowerCase().replace('_', '-');
      if (!bases.some((b) => l === b || l.startsWith(b + '-'))) continue;
      if (NOVELTY_VOICE.test(v.name || '')) continue;
      let s = 0;
      if (l === full || (base === 'id' && l === 'in-id')) s += 4;
      if (v.localService) s += 2;
      if (NICE_VOICE.test(v.name || '')) s += 2;
      if (v.default) s += 1;
      if (s > bestScore) {
        best = v;
        bestScore = s;
      }
    }
    return best;
  }

  _decode(data) {
    return new Promise((resolve) => {
      try {
        const p = this.ctx.decodeAudioData(data, (b) => resolve(b), () => resolve(null));
        if (p && p.then) p.then(resolve, () => resolve(null));
      } catch {
        resolve(null);
      }
    });
  }

  _stopBabble() {
    if (!this._babble) return;
    const { o } = this._babble;
    this._babble = null;
    try { o.stop(); } catch { /* ignore */ }
  }

  // ---------------------------------------------------------------- scheduler

  _kick() {
    if (this._timer || this._suspended || !this.ctx) return;
    if (!this._players.length && !this._amb) return;
    this._tick();
  }

  _tick() {
    this._timer = 0;
    const c = this.ctx;
    if (!c || this._suspended) return;
    try {
      const now = c.currentTime;
      const horizon = now + LOOKAHEAD;
      for (let i = this._players.length - 1; i >= 0; i--) {
        const p = this._players[i];
        if (p.stopAt !== null && now > p.stopAt + 0.3) {
          disconnectAll([p.fade, ...p.echo.nodes]);
          this._players.splice(i, 1);
          continue;
        }
        while (p.nextTime < now) { // fell behind (throttled timer): skip, keep the bar position
          p.nextTime += p.stepDur;
          p.step++;
        }
        const limit = p.stopAt === null ? horizon : Math.min(horizon, p.stopAt);
        while (p.nextTime < limit) {
          this._step(p, p.nextTime);
          p.nextTime += p.stepDur;
          p.step++;
        }
      }
      const a = this._amb;
      if (a) {
        if (a.next < now) a.next = now + 0.05;
        while (a.next < horizon) {
          if (a.kind === 'town') {
            this._birdCall(a.next, a.gain);
            a.next += rand(2.5, 8);
          } else {
            this._clockTick(a.next, a.gain, a.tock = !a.tock);
            a.next += 1;
          }
        }
      }
    } catch { /* keep the loop alive */ }
    if (this._players.length || this._amb) this._timer = setTimeout(this._tickBound, TICK_MS);
  }

  _fadeOut(param, t) {
    if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(t);
    else {
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
    }
    param.linearRampToValueAtTime(0, t + XFADE);
  }

  _startTrack(name) {
    const c = this.ctx;
    const t = c.currentTime;
    if (this._cur) {
      this._fadeOut(this._cur.fade.gain, t);
      this._cur.stopAt = t + XFADE;
      this._cur = null;
    }
    if (!name) return;
    const def = TRACKS[name];
    let song = this._songs.get(name);
    if (!song) {
      song = compose(def);
      this._songs.set(name, song);
    }
    const fade = c.createGain();
    fade.gain.setValueAtTime(0, t);
    fade.gain.linearRampToValueAtTime(MUSIC_LEVEL, t + XFADE);
    fade.connect(this._bus.music);
    const stepDur = 30 / def.bpm;
    const echo = this._makeEcho(fade, stepDur * 3, 0.3, 0.3);
    const p = { name, def, song, fade, echo, stepDur, step: 0, nextTime: t + 0.06, stopAt: null };
    this._players.push(p);
    this._cur = p;
    this._kick();
  }

  _step(p, t) {
    const { def, song, stepDur: sd } = p;
    const bs = song.barSteps;
    const s = p.step % (bs * song.bars.length);
    const bi = Math.floor(s / bs);
    const st = s % bs;
    const bar = song.bars[bi];
    const tt = st & 1 ? t + def.swing * sd : t;
    const chord = triad(def.root, bar.chord);
    const out = p.fade;
    const wet = p.echo.input;
    if (st === 0 && def.pad) this._pad(t, chord.map(mtof), bs * sd, def.padGain, def.pad, out);
    for (const [bst, semi, len] of def.bass) {
      if (bst === st) this._inst('bass', tt, mtof(def.root + def.bassOct + MAJOR[bar.chord] + semi), len * sd, def.bassGain, out);
    }
    if (def.arp) {
      const k = def.arp.steps.indexOf(st);
      if (k >= 0) {
        const m = chord[k % 3] + def.arp.oct + 12 * Math.floor(k / 3);
        this._inst(def.arp.inst, tt, mtof(m), 2 * sd, def.arp.gain, out, wet);
      }
    }
    for (const n of bar.notes) {
      if (n.st === st) this._inst(def.lead, tt, mtof(def.root + def.leadOct - 12 + PENTA[n.idx]), n.len * sd, def.leadGain, out, wet);
    }
    if (def.perc && def.perc.steps.includes(st)) this._inst(def.perc.inst, tt, 0, sd, def.perc.gain, out);
    if (def.bells) {
      if (song.phraseOf[bi] > 0 && st === 0) this._inst('bell', t, mtof(chord[1] + 24), 1, 0.03, out, wet);
      if (bi % 4 === 3 && st === bs - 2) {
        for (let i = 0; i < 3; i++) this._inst('bell', t + (i * sd) / 2, mtof(chord[i] + 24), 1, 0.025, out, wet);
      }
    }
  }

  _pad(t, freqs, dur, gain, type, out) {
    const c = this.ctx;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    lp.Q.value = 0.5;
    lp.connect(out);
    const a = Math.min(0.6, dur * 0.3);
    freqs.forEach((f, i) => {
      this._v({
        t, type, f, dur: dur + 0.5, a, hold: dur * 0.45, peak: gain, out: lp,
        detune: (i - 1) * 4, cleanup: i === freqs.length - 1 ? [lp] : null,
      });
    });
  }

  _inst(name, t, f, dur, gain, out, send) {
    switch (name) {
      case 'pluck':
        this._v({ t, type: 'triangle', f, dur: clamp(dur * 1.5, 0.3, 1.0), a: 0.004, peak: gain, out, send });
        this._v({ t, f: f * 2, dur: 0.2, a: 0.003, peak: gain * 0.25, out });
        break;
      case 'harp':
        this._v({ t, f, dur: 0.9, a: 0.003, peak: gain, out, send });
        this._v({ t, type: 'triangle', f: f * 2, dur: 0.12, a: 0.002, peak: gain * 0.2, out });
        break;
      case 'bell':
        this._v({ t, f, dur: 1.4, a: 0.003, peak: gain, out, send });
        this._v({ t, f: f * 2.76, dur: 0.35, a: 0.002, peak: gain * 0.22, out });
        this._v({ t, f: f * 5.4, dur: 0.12, a: 0.002, peak: gain * 0.08, out });
        break;
      case 'musicbox':
        this._v({ t, f, dur: 1.0, a: 0.003, peak: gain, out, send });
        this._v({ t, f: f * 4, dur: 0.12, a: 0.002, peak: gain * 0.15, out });
        break;
      case 'marimba':
        this._v({ t, f, dur: 0.45, a: 0.003, peak: gain, out, send });
        this._v({ t, f: f * 4, dur: 0.07, a: 0.002, peak: gain * 0.3, out });
        break;
      case 'bass':
        this._v({ t, f, dur: Math.max(0.25, dur), a: 0.012, hold: dur * 0.4, peak: gain, out });
        this._v({ t, type: 'triangle', f, dur: Math.max(0.2, dur * 0.6), a: 0.01, peak: gain * 0.3, out });
        break;
      case 'shaker':
        this._n({ t, dur: 0.06, a: 0.012, peak: gain, out, filter: { type: 'highpass', f: 6500 } });
        break;
      case 'tick':
        this._v({ t, f: 950, ramp: [[0.05, 720]], dur: 0.06, a: 0.001, peak: gain, out });
        this._v({ t, type: 'triangle', f: 1900, dur: 0.025, a: 0.001, peak: gain * 0.3, out });
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------- ambience

  _startAmb(kind) {
    const c = this.ctx;
    const t = c.currentTime;
    if (this._amb) {
      const old = this._amb;
      this._fadeOut(old.gain.gain, t);
      for (const s of old.sources) {
        try { s.stop(t + XFADE + 0.1); } catch { /* ignore */ }
      }
      old.sources[0].onended = () => disconnectAll(old.nodes);
      this._amb = null;
    }
    if (!kind) return;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + XFADE);
    gain.connect(this._bus.ambient);
    const src = c.createBufferSource();
    src.buffer = this._noise;
    src.loop = true;
    const nodes = [gain, src];
    const sources = [src];
    if (kind === 'town') {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 600;
      bp.Q.value = 0.6;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      const bg = c.createGain();
      bg.gain.value = 0.03;
      const lfo = c.createOscillator();
      lfo.frequency.value = 0.07;
      const lg = c.createGain();
      lg.gain.value = 0.018;
      lfo.connect(lg).connect(bg.gain);
      src.connect(bp).connect(lp).connect(bg).connect(gain);
      lfo.start(t);
      sources.push(lfo);
      nodes.push(bp, lp, bg, lfo, lg);
    } else {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 220;
      lp.Q.value = 0.5;
      const bg = c.createGain();
      bg.gain.value = 0.025;
      src.connect(lp).connect(bg).connect(gain);
      nodes.push(lp, bg);
    }
    src.start(t, Math.random() * 1.5);
    this._amb = { kind, gain, sources, nodes, next: t + (kind === 'town' ? rand(1, 3) : 0.5), tock: false };
    this._kick();
  }

  _birdCall(t, out) {
    const pan = rand(-0.6, 0.6);
    const peak = rand(0.025, 0.04);
    if (Math.random() < 0.35) {
      // two-note whistle "tweet-tweeoo"
      this._v({ t, f: 2900, ramp: [[0.08, 3400]], dur: 0.1, a: 0.01, peak, out, pan });
      this._v({ t: t + 0.16, f: 3300, ramp: [[0.2, 2300]], dur: 0.24, a: 0.02, peak, out, pan });
      return;
    }
    const n = 2 + Math.floor(Math.random() * 3);
    const base = rand(2800, 3800);
    const up = Math.random() < 0.5;
    for (let i = 0; i < n; i++) {
      const tt = t + i * rand(0.08, 0.12);
      const d = rand(0.05, 0.08);
      this._v({ t: tt, f: up ? base : base * 1.3, ramp: [[d * 0.8, up ? base * 1.35 : base * 0.9]], dur: d, a: 0.005, peak, out, pan });
    }
  }

  _clockTick(t, out, tock) {
    this._n({ t, dur: 0.02, a: 0.001, peak: 0.022, out, filter: { type: 'bandpass', f: tock ? 2000 : 2700, Q: 4 } });
  }

  // ---------------------------------------------------------------- primitives

  /**
   * One oscillator voice with envelope. Options: t, type, f, ramp [[dt, f, 'exp'|'lin']], dur, a, hold,
   * peak, out, send, detune, filter {type, f, Q, ramp}, vib {rate, depth, depthEnd, delay},
   * trem {rate, depth}, fm {ratio, index, indexEnd}, pan (number or [from, to]), cleanup [nodes].
   * Returns the end time.
   */
  _v(o) {
    const c = this.ctx;
    const t = o.t;
    const dur = o.dur ?? 0.2;
    const end = t + dur;
    const a = Math.min(o.a ?? 0.005, dur * 0.5);
    const hold = Math.max(0, Math.min(o.hold ?? 0, dur - a - 0.01));
    const osc = c.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.ramp) rampParam(osc.frequency, t, o.ramp);
    if (o.detune) osc.detune.value = o.detune;
    const nodes = [osc];
    const sources = [osc];
    let head = osc;
    if (o.filter) {
      const bq = c.createBiquadFilter();
      bq.type = o.filter.type || 'lowpass';
      bq.frequency.setValueAtTime(o.filter.f, t);
      bq.Q.value = o.filter.Q ?? 0.7;
      if (o.filter.ramp) rampParam(bq.frequency, t, o.filter.ramp);
      head.connect(bq);
      head = bq;
      nodes.push(bq);
    }
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.peak, t + a);
    if (hold > 0) g.gain.setValueAtTime(o.peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    head.connect(g);
    nodes.push(g);
    let tail = g;
    if (o.trem) {
      const tg = c.createGain();
      tg.gain.value = 1 - o.trem.depth;
      const lfo = c.createOscillator();
      lfo.frequency.value = o.trem.rate;
      const lg = c.createGain();
      lg.gain.value = o.trem.depth;
      lfo.connect(lg).connect(tg.gain);
      g.connect(tg);
      tail = tg;
      sources.push(lfo);
      nodes.push(tg, lfo, lg);
    }
    if (o.vib) {
      const lfo = c.createOscillator();
      lfo.frequency.value = o.vib.rate;
      const lg = c.createGain();
      const d0 = o.vib.delay ? 0 : o.vib.depth;
      lg.gain.setValueAtTime(d0, t);
      if (o.vib.delay) lg.gain.linearRampToValueAtTime(o.vib.depth, t + o.vib.delay);
      if (o.vib.depthEnd !== undefined) lg.gain.linearRampToValueAtTime(o.vib.depthEnd, end);
      lfo.connect(lg).connect(osc.frequency);
      sources.push(lfo);
      nodes.push(lfo, lg);
    }
    if (o.fm) {
      const mod = c.createOscillator();
      mod.frequency.setValueAtTime(o.f * o.fm.ratio, t);
      if (o.ramp) rampParam(mod.frequency, t, o.ramp.map(([dt, v, k]) => [dt, v * o.fm.ratio, k]));
      const mg = c.createGain();
      mg.gain.setValueAtTime(o.f * o.fm.index, t);
      if (o.fm.indexEnd !== undefined) mg.gain.linearRampToValueAtTime(o.f * o.fm.indexEnd, end);
      mod.connect(mg).connect(osc.frequency);
      sources.push(mod);
      nodes.push(mod, mg);
    }
    if (o.pan !== undefined && typeof c.createStereoPanner === 'function') {
      const p = c.createStereoPanner();
      if (Array.isArray(o.pan)) {
        p.pan.setValueAtTime(o.pan[0], t);
        p.pan.linearRampToValueAtTime(o.pan[1], end);
      } else p.pan.value = o.pan;
      tail.connect(p);
      tail = p;
      nodes.push(p);
    }
    tail.connect(o.out);
    if (o.send) tail.connect(o.send);
    if (o.cleanup) nodes.push(...o.cleanup);
    for (const s of sources) {
      s.start(t);
      s.stop(end + 0.03);
    }
    osc.onended = () => disconnectAll(nodes);
    return end;
  }

  /** Filtered noise burst. Options: t, dur, a, hold, peak, out, send, filter {type, f, Q, ramp}, trem, pan. */
  _n(o) {
    const c = this.ctx;
    const t = o.t;
    const dur = o.dur ?? 0.1;
    const end = t + dur;
    const a = Math.min(o.a ?? 0.005, dur * 0.5);
    const hold = Math.max(0, Math.min(o.hold ?? 0, dur - a - 0.01));
    const src = c.createBufferSource();
    src.buffer = this._noise;
    const nodes = [src];
    const sources = [src];
    let head = src;
    if (o.filter) {
      const bq = c.createBiquadFilter();
      bq.type = o.filter.type || 'lowpass';
      bq.frequency.setValueAtTime(o.filter.f, t);
      bq.Q.value = o.filter.Q ?? 0.7;
      if (o.filter.ramp) rampParam(bq.frequency, t, o.filter.ramp);
      head.connect(bq);
      head = bq;
      nodes.push(bq);
    }
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.peak, t + a);
    if (hold > 0) g.gain.setValueAtTime(o.peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    head.connect(g);
    nodes.push(g);
    let tail = g;
    if (o.trem) {
      const tg = c.createGain();
      tg.gain.value = 1 - o.trem.depth;
      const lfo = c.createOscillator();
      lfo.frequency.value = o.trem.rate;
      const lg = c.createGain();
      lg.gain.value = o.trem.depth;
      lfo.connect(lg).connect(tg.gain);
      g.connect(tg);
      tail = tg;
      sources.push(lfo);
      nodes.push(tg, lfo, lg);
    }
    if (o.pan !== undefined && typeof c.createStereoPanner === 'function') {
      const p = c.createStereoPanner();
      p.pan.value = o.pan;
      tail.connect(p);
      tail = p;
      nodes.push(p);
    }
    tail.connect(o.out);
    if (o.send) tail.connect(o.send);
    src.start(t, Math.random() * 1.6);
    src.stop(end + 0.03);
    for (let i = 1; i < sources.length; i++) {
      sources[i].start(t);
      sources[i].stop(end + 0.03);
    }
    src.onended = () => disconnectAll(nodes);
    return end;
  }

  _bell(t, f, peak, dur, out, send) {
    this._v({ t, f, dur, a: 0.003, peak, out, send });
    this._v({ t, f: f * 2.76, dur: dur * 0.4, a: 0.002, peak: peak * 0.3, out });
    this._v({ t, f: f * 5.4, dur: dur * 0.15, a: 0.002, peak: peak * 0.1, out });
  }

  _bubble(t, out, f = rand(320, 700), peak = 0.09) {
    this._v({ t, f, ramp: [[0.05, f * 2.4]], dur: 0.07, a: 0.003, peak, out });
  }
}

// ---------------------------------------------------------------- sound recipes
// Each recipe runs with `this` = AudioSystem: (t start time, out bus, echo send).

const SFX = {
  step(t, out) {
    const p = rand(0.85, 1.15);
    this._n({ t, dur: 0.07, a: 0.004, peak: 0.05, out, filter: { type: 'lowpass', f: 700 * p, Q: 0.8 } });
    this._v({ t, f: 110 * p, ramp: [[0.06, 60 * p]], dur: 0.08, a: 0.004, peak: 0.07, out });
  },
  door(t, out, echo) {
    this._v({ t, f: 150, ramp: [[0.15, 70]], dur: 0.18, a: 0.003, peak: 0.2, out });
    this._n({ t, dur: 0.12, a: 0.002, peak: 0.12, out, filter: { type: 'lowpass', f: 500 } });
    this._bell(t + 0.12, 1046.5, 0.08, 0.7, out, echo);
    this._bell(t + 0.24, 1318.5, 0.07, 0.8, out, echo);
  },
  pop(t, out) {
    const p = rand(0.9, 1.1);
    this._v({ t, f: 300 * p, ramp: [[0.07, 1100 * p]], dur: 0.12, a: 0.002, peak: 0.18, out });
  },
  tap(t, out) {
    this._v({ t, type: 'triangle', f: 1000, ramp: [[0.05, 800]], dur: 0.06, a: 0.002, peak: 0.14, out });
    this._v({ t, f: 2000, dur: 0.03, a: 0.001, peak: 0.04, out });
  },
  sparkle(t, out, echo) {
    [1046.5, 1318.5, 1568, 2093, 2637].forEach((f, i) => this._bell(t + i * 0.06, f, 0.06, 0.5, out, echo));
    this._n({ t, dur: 0.45, a: 0.08, peak: 0.018, out, filter: { type: 'highpass', f: 8000 } });
  },
  collect(t, out, echo) {
    this._v({ t, type: 'triangle', f: 988, dur: 0.12, a: 0.003, peak: 0.16, out });
    this._v({ t: t + 0.08, type: 'triangle', f: 1318.5, dur: 0.4, a: 0.003, peak: 0.16, out, send: echo });
    this._bell(t + 0.08, 2637, 0.035, 0.4, out);
  },
  yum(t, out) {
    for (const dt of [0, 0.16]) {
      this._v({ t: t + dt, type: 'triangle', f: 300, ramp: [[0.1, 240]], dur: 0.12, a: 0.01, peak: 0.2, out, filter: { f: 900 } });
    }
    this._v({
      t: t + 0.34, type: 'triangle', f: 330, ramp: [[0.25, 495]], dur: 0.45, a: 0.03, hold: 0.15, peak: 0.17, out,
      filter: { f: 1200 }, vib: { rate: 6, depth: 8, delay: 0.2 },
    });
  },
  cheer(t, out, echo) {
    [523.25, 659.25, 784, 1046.5].forEach((f, i) => this._v({ t: t + i * 0.07, type: 'triangle', f, dur: 0.35, a: 0.003, peak: 0.13, out }));
    [1046.5, 1318.5, 1568].forEach((f) => this._bell(t + 0.28, f, 0.05, 0.7, out, echo));
    this._n({ t: t + 0.25, dur: 0.6, a: 0.1, peak: 0.02, out, filter: { type: 'highpass', f: 7000 } });
  },
  correct(t, out, echo) {
    this._bell(t, 1046.5, 0.11, 0.35, out, echo);
    this._v({ t, type: 'triangle', f: 523.25, dur: 0.25, a: 0.003, peak: 0.08, out });
    this._bell(t + 0.11, 1568, 0.12, 0.6, out, echo);
    this._v({ t: t + 0.11, type: 'triangle', f: 784, dur: 0.5, a: 0.003, peak: 0.09, out });
  },
  tryagain(t, out) {
    this._v({
      t, type: 'triangle', f: 294, ramp: [[0.18, 294, 'lin'], [0.5, 392]], dur: 0.62, a: 0.06, hold: 0.3, peak: 0.16, out,
      filter: { f: 900, Q: 1 }, vib: { rate: 5, depth: 4, delay: 0.25 },
    });
    this._v({ t, f: 588, ramp: [[0.18, 588, 'lin'], [0.5, 784]], dur: 0.55, a: 0.06, hold: 0.25, peak: 0.025, out });
  },
  whoosh(t, out) {
    this._n({ t, dur: 0.45, a: 0.12, peak: 0.5, out, filter: { type: 'bandpass', f: 300, Q: 1.5, ramp: [[0.18, 2200], [0.42, 500]] } });
  },
  swing(t, out) {
    this._n({ t, dur: 0.7, a: 0.25, peak: 0.3, out, filter: { type: 'bandpass', f: 400, Q: 1.2, ramp: [[0.35, 1200], [0.7, 400]] } });
    this._v({ t, f: 520, ramp: [[0.35, 780, 'lin'], [0.7, 520, 'lin']], dur: 0.7, a: 0.2, peak: 0.06, out });
  },
  slide(t, out) {
    this._v({ t, f: 1400, ramp: [[0.6, 420]], dur: 0.65, a: 0.03, hold: 0.4, peak: 0.12, out, vib: { rate: 9, depth: 18 } });
    this._v({ t, type: 'triangle', f: 700, ramp: [[0.6, 210]], dur: 0.6, a: 0.03, hold: 0.35, peak: 0.04, out });
  },
  splash(t, out) {
    this._n({ t, dur: 0.55, a: 0.005, peak: 0.22, out, filter: { type: 'lowpass', f: 4000, Q: 0.5, ramp: [[0.5, 600]] } });
    for (let i = 0; i < 4; i++) this._bubble(t + rand(0.05, 0.4), out, rand(400, 700), 0.06);
  },
  chop(t, out) {
    const p = rand(0.9, 1.1);
    this._n({ t, dur: 0.05, a: 0.001, peak: 0.14, out, filter: { type: 'bandpass', f: 2500 * p, Q: 1.5 } });
    this._v({ t, f: 220 * p, ramp: [[0.08, 90]], dur: 0.09, a: 0.002, peak: 0.15, out });
  },
  mix(t, out) {
    for (const dt of [0, 0.28]) {
      this._n({ t: t + dt, dur: 0.28, a: 0.08, peak: 0.5, out, filter: { type: 'bandpass', f: 600, Q: 1.4, ramp: [[0.14, 1400], [0.28, 700]] } });
    }
    this._v({ t: t + 0.3, f: 2600, dur: 0.08, a: 0.001, peak: 0.04, out });
  },
  sizzle(t, out) {
    this._n({ t, dur: 0.8, a: 0.05, hold: 0.4, peak: 0.06, out, filter: { type: 'highpass', f: 3500 }, trem: { rate: 23, depth: 0.5 } });
    for (let i = 0; i < 8; i++) {
      this._n({ t: t + rand(0, 0.7), dur: 0.015, a: 0.001, peak: rand(0.04, 0.09), out, filter: { type: 'bandpass', f: rand(4000, 6500), Q: 2 } });
    }
  },
  plate(t, out) {
    this._v({ t, f: 2200, dur: 0.35, a: 0.001, peak: 0.08, out });
    this._v({ t, f: 3700, dur: 0.2, a: 0.001, peak: 0.05, out });
    this._v({ t, f: 5200, dur: 0.1, a: 0.001, peak: 0.025, out });
    this._n({ t, dur: 0.04, a: 0.001, peak: 0.05, out, filter: { type: 'lowpass', f: 800 } });
  },
  wardrobe(t, out, echo) {
    this._n({ t, dur: 0.3, a: 0.04, peak: 0.14, out, filter: { type: 'bandpass', f: 1800, Q: 0.8 }, trem: { rate: 14, depth: 0.5 } });
    [784, 988, 1175].forEach((f, i) => this._v({ t: t + 0.12 + i * 0.08, type: 'triangle', f, dur: 0.25, a: 0.003, peak: 0.11, out }));
    this._bell(t + 0.36, 1568, 0.06, 0.7, out, echo);
  },
  reward(t, out, echo) {
    [523.25, 659.25, 784].forEach((f, i) => this._v({ t: t + i * 0.1, type: 'triangle', f, dur: 0.25, a: 0.003, peak: 0.14, out }));
    [523.25, 659.25, 784, 1046.5].forEach((f) => {
      this._v({ t: t + 0.32, type: 'triangle', f, dur: 0.9, a: 0.02, hold: 0.25, peak: 0.06, out, filter: { f: 2500 }, send: echo });
    });
    SFX.sparkle.call(this, t + 0.35, out, echo);
  },
  page(t, out) {
    this._n({ t, dur: 0.2, a: 0.05, peak: 0.35, out, filter: { type: 'bandpass', f: 900, Q: 0.9, ramp: [[0.16, 3200]] } });
    this._n({ t: t + 0.15, dur: 0.06, a: 0.005, peak: 0.08, out, filter: { type: 'highpass', f: 3000 } });
  },
  bell(t, out, echo) {
    this._bell(t, 1318.5, 0.13, 1.4, out, echo);
    this._bell(t + 0.16, 1318.5, 0.05, 0.8, out);
  },
  quack(t, out) {
    quack.call(this, t, out, 1);
  },
  notice(t, out) {
    this._v({ t, f: 660, ramp: [[0.08, 880]], dur: 0.18, a: 0.005, peak: 0.16, out });
    this._v({ t: t + 0.13, f: 880, ramp: [[0.08, 1175]], dur: 0.3, a: 0.005, peak: 0.16, out });
  },
  sleep(t, out, echo) {
    [784, 659.25, 523.25].forEach((f, i) => this._inst('musicbox', t + i * 0.28, f, 1, 0.09, out, echo));
    this._v({ t, f: 261.6, dur: 1.3, a: 0.3, hold: 0.4, peak: 0.04, out });
  },
  wash(t, out) {
    this._n({ t, dur: 0.7, a: 0.15, hold: 0.2, peak: 0.17, out, filter: { type: 'bandpass', f: 1200, Q: 0.7 }, trem: { rate: 6, depth: 0.4 } });
    for (let i = 0; i < 6; i++) this._bubble(t + rand(0, 0.6), out, rand(350, 800), 0.09);
  },
  bounce(t, out) {
    this._v({
      t, type: 'triangle', f: 180, ramp: [[0.08, 420], [0.4, 300]], dur: 0.45, a: 0.004, hold: 0.05, peak: 0.18, out,
      vib: { rate: 14, depth: 40, depthEnd: 0 },
    });
  },
};

function quack(t, out, n) {
  for (let i = 0; i < n; i++) {
    const tt = t + i * 0.2;
    this._v({ t: tt, type: 'square', f: 340, ramp: [[0.12, 260]], dur: 0.16, a: 0.01, hold: 0.04, peak: 0.45, out, filter: { type: 'bandpass', f: 1100, Q: 5 } });
    this._n({ t: tt, dur: 0.1, a: 0.005, peak: 0.06, out, filter: { type: 'bandpass', f: 1100, Q: 3 } });
  }
}

const ANIMALS = {
  cow(t, out) {
    const ramp = [[0.25, 128], [0.9, 92]];
    this._v({
      t, type: 'sawtooth', f: 105, ramp, dur: 1.1, a: 0.15, hold: 0.5, peak: 0.3, out,
      filter: { type: 'bandpass', f: 380, Q: 2.5, ramp: [[0.3, 750], [1.0, 420]] }, vib: { rate: 5, depth: 2 },
    });
    this._v({ t, f: 105, ramp, dur: 1.0, a: 0.15, hold: 0.45, peak: 0.08, out });
  },
  dog(t, out) {
    for (const dt of [0, 0.22]) {
      this._v({
        t: t + dt, type: 'sawtooth', f: 380, ramp: [[0.03, 430], [0.13, 220]], dur: 0.16, a: 0.008, peak: 0.24, out,
        filter: { type: 'bandpass', f: 900, Q: 1.6, ramp: [[0.12, 500]] },
      });
      this._n({ t: t + dt, dur: 0.06, a: 0.003, peak: 0.07, out, filter: { type: 'bandpass', f: 1200, Q: 1 } });
    }
  },
  cat(t, out) {
    this._v({
      t, f: 520, ramp: [[0.18, 780], [0.6, 560]], dur: 0.7, a: 0.05, hold: 0.25, peak: 0.2, out,
      fm: { ratio: 1, index: 1.2, indexEnd: 0.4 }, filter: { type: 'bandpass', f: 1500, Q: 1.2, ramp: [[0.2, 2000], [0.65, 900]] },
      vib: { rate: 6, depth: 8, delay: 0.35 },
    });
  },
  duck(t, out) {
    quack.call(this, t, out, 3);
  },
  sheep(t, out) {
    this._v({
      t, type: 'sawtooth', f: 360, ramp: [[0.7, 330]], dur: 0.85, a: 0.06, hold: 0.35, peak: 0.26, out,
      filter: { type: 'bandpass', f: 1000, Q: 2, ramp: [[0.1, 1200], [0.8, 800]] }, vib: { rate: 7, depth: 22 }, trem: { rate: 7, depth: 0.35 },
    });
  },
  pig(t, out) {
    for (const dt of [0, 0.18]) {
      this._v({
        t: t + dt, type: 'sawtooth', f: 160, ramp: [[0.05, 190], [0.14, 120]], dur: 0.15, a: 0.01, peak: 0.4, out,
        filter: { type: 'bandpass', f: 600, Q: 3 }, trem: { rate: 40, depth: 0.6 },
      });
    }
    this._v({
      t: t + 0.4, type: 'sawtooth', f: 150, ramp: [[0.1, 230], [0.22, 170]], dur: 0.24, a: 0.01, peak: 0.4, out,
      filter: { type: 'bandpass', f: 700, Q: 3 }, trem: { rate: 40, depth: 0.5 },
    });
    this._n({ t, dur: 0.12, a: 0.005, peak: 0.04, out, filter: { type: 'lowpass', f: 600 } });
  },
  frog(t, out) {
    this._v({ t, type: 'square', f: 190, dur: 0.16, a: 0.01, hold: 0.08, peak: 0.32, out, filter: { type: 'bandpass', f: 700, Q: 3 }, trem: { rate: 32, depth: 0.9 } });
    this._v({
      t: t + 0.2, type: 'square', f: 240, ramp: [[0.14, 200]], dur: 0.16, a: 0.01, hold: 0.06, peak: 0.32, out,
      filter: { type: 'bandpass', f: 800, Q: 3 }, trem: { rate: 32, depth: 0.9 },
    });
  },
  bird(t, out) {
    for (let i = 0; i < 6; i++) {
      const tt = t + i * 0.09 + (i >= 4 ? 0.2 : 0);
      const f = rand(2500, 2900);
      this._v({ t: tt, f, ramp: [[0.03, 4200], [0.06, 3000]], dur: 0.07, a: 0.005, peak: 0.12, out });
    }
  },
  horse(t, out) {
    this._v({
      t, type: 'sawtooth', f: 520, ramp: [[0.15, 880], [0.5, 700], [1.0, 380]], dur: 1.05, a: 0.04, hold: 0.3, peak: 0.21, out,
      filter: { type: 'bandpass', f: 1400, Q: 1.5, ramp: [[0.2, 1800], [1.0, 700]] }, vib: { rate: 11, depth: 40, delay: 0.1 }, trem: { rate: 11, depth: 0.4 },
    });
  },
  owl(t, out) {
    for (const [dt, d] of [[0, 0.35], [0.5, 0.18], [0.75, 0.35]]) {
      this._v({ t: t + dt, f: 400, ramp: [[d, 360]], dur: d, a: 0.06, hold: d * 0.4, peak: 0.14, out, filter: { f: 900 } });
      this._n({ t: t + dt, dur: d, a: 0.06, peak: 0.01, out, filter: { type: 'lowpass', f: 600 } });
    }
  },
  fish(t, out) {
    for (let i = 0; i < 6; i++) this._bubble(t + i * 0.12 + rand(0, 0.06), out, rand(300, 700), 0.14);
  },
  bee(t, out) {
    for (const f of [210, 216]) {
      this._v({
        t, type: 'sawtooth', f, dur: 1.0, a: 0.12, hold: 0.6, peak: 0.085, out,
        filter: { f: 1100, Q: 2 }, vib: { rate: 5, depth: 18 }, pan: [-0.7, 0.7],
      });
    }
  },
};

/** Lists for menus/tests. */
export const MUSIC_TRACKS = Object.keys(TRACKS);
export const SFX_NAMES = Object.keys(SFX);
export const ANIMAL_IDS = Object.keys(ANIMALS);
