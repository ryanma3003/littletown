import { timeOfDay } from './engine/daylight.js';
// Plays authored location beds, animal calls and local environmental sources with the game's context.
const FADE = 0.85;
const EFFECT_CACHE = 2 * 1024 * 1024;
const EFFECT_BUSES = {
  playerStep: 'steps', npcStep: 'steps', call: 'animalDuck', uiFoley: 'ui',
  interactionFoley: 'interaction', activityFoley: 'interaction', worldFoley: 'interaction', rideFoley: 'interaction', applianceFoley: 'interaction', toolFoley: 'interaction',
};
const UPDATE_SECONDS = 0.12;
const FOLEY_SLOTS = ['playerStep', 'npcStep', 'worldFoley', 'rideFoley', 'applianceFoley', 'toolFoley', 'interactionFoley', 'activityFoley', 'uiFoley'];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const distance = (x, y, point) => Math.hypot(x - point.x, y - point.y);

export function canHearAnimal(settings = {}, soundscape, species) {
  return settings.muted !== '1'
    && ['master', 'sfx', 'animals'].every(key => Number(settings[key] ?? 100) > 0)
    && Boolean(soundscape.data?.animals[species]?.length);
}

export function spatialMix(x, y, point, radius) {
  return {
    gain: clamp(1 - distance(x, y, point) / radius, 0, 1) ** 2,
    pan: clamp((point.x - x) / radius, -0.55, 0.55),
  };
}

export class Soundscape {
  constructor(audio) {
    this.audio = audio;
    this.data = null;
    this.scene = null;
    this.zone = null;
    this.bed = null;
    this.fading = null;
    this.fountain = null;
    this.accent = null;
    this.call = null;
    this.pending = {};
    this.cache = new Map();
    this.cacheBytes = 0;
    this.decoding = Promise.resolve();
    this.variation = new Map();
    this.updateAt = 0;
    this.accentAt = Infinity;
  }

  setScene(scene) {
    if (this.scene?.name !== scene?.name) {
      this._stopSlot('call');
      this._stopSlot('accent');
      this._stopSlot('fountain');
      this.zone = null;
      this.updateAt = 0;
      if (!scene) this._transition(null);
    }
    this.scene = scene;
  }

  update(x, y, tile, phase = 0.3, raining = false) {
    if (!this.data || !this.scene || !this.audio.ready) return;
    const { ctx } = this.audio;
    const now = ctx.currentTime;
    if (now < this.updateAt) return;
    this.updateAt = now + UPDATE_SECONDS;

    let zone = this.scene.name;
    if (zone === 'town' && raining) zone = 'rain';
    if (zone === 'town' && timeOfDay(phase) === 'night') zone = 'night';
    if (zone === 'town') {
      for (const place of this.scene.places) {
        const radius = this.data.zones[place.name];
        if (!radius) continue;
        const point = { x: (place.tx + 0.5) * tile, y: (place.ty + 0.5) * tile };
        if (distance(x, y, point) < radius + (this.zone === place.name ? tile : 0)) {
          zone = place.name;
          break;
        }
      }
    }
    if (zone !== this.zone) {
      this.zone = zone;
      this._stopSlot('accent');
      this._transition(this.data.beds[zone]);
      this.accentAt = now + 9 + Math.random() * 8;
    }

    const fountain = this.scene.name === 'town' && this.scene.props.find((p) => p?.visible && p.kind === 'fountain');
    this._updateFountain(x, y, fountain);
    if (now >= this.accentAt) {
      this.accentAt = now + 14 + Math.random() * 16;
      const variants = this.data.accents[zone];
      const id = this._variant('accent:' + zone, variants);
      if (id && !this.audio.speechActive) {
        const mix = this._accentPosition(id, x, y, tile);
        if (mix.gain > 0.015) this._play('accent', id, mix);
      }
    }
  }

  _accentPosition(id, x, y, tile) {
    const origin = this.data.assets[id].origin;
    if (!origin) return { gain: 0.45, pan: (Math.random() - 0.5) * 0.6 };
    const place = this.scene.places.find((p) => p.name === origin.place);
    const point = place
      ? { x: (place.tx + 0.5) * tile, y: (place.ty + 0.5) * tile }
      : this.scene.props.find((p) => p?.visible && p.kind === origin.prop && p.variant === origin.variant);
    if (!point) return { gain: 0, pan: 0 };
    const mix = spatialMix(x, y, point, origin.radius);
    return { gain: 0.65 * mix.gain, pan: mix.pan };
  }

  _updateFountain(x, y, point) {
    const spec = this.data.fountain;
    if (!point || !spec) return;
    const mix = spatialMix(x, y, point, spec.radius);
    if (this.fountain) {
      if (this.fountain.fading) return;
      const now = this.audio.ctx.currentTime;
      this._setPosition(this.fountain, mix, now);
      if (mix.gain === 0) this._stopSlot('fountain', 0.3);
    } else if (mix.gain > 0.01 && !this.pending.fountain) {
      this._play('fountain', spec.id, mix);
    } else if (mix.gain === 0) {
      this.pending.fountain?.abort();
    }
  }

  animal(species, { position, listener, lesson = false } = {}) {
    if (!this.data || !this.audio.ready) return;
    const id = this._variant(species, this.data.animals[species]);
    if (!id) return;
    const mix = position && listener
      ? spatialMix(listener.x, listener.y, position, 260)
      : { gain: 1, pan: 0 };
    if (mix.gain > 0 && (lesson || !this.lessonCall)) this._play('call', id, { ...mix, lesson });
  }

  stopAnimal() {
    this._stopSlot('call');
  }

  footstep(surface, marker, position, listener) {
    const npc = !!position;
    const id = this._variant(surface, this.data?.footsteps?.[surface]);
    if (!id) return;
    const mix = npc ? spatialMix(listener.x, listener.y, position, 225) : { gain: 1, pan: 0 };
    if (mix.gain < 0.035 || (npc && this.pending.npcStep)) return;
    const pan = npc ? mix.pan : marker === 'foot_contact_left' ? -0.065 : 0.065;
    this._play(npc ? 'npcStep' : 'playerStep', id, {
      gain: mix.gain * (npc ? 0.62 : 1), pan, dry: true, expires: 0.18,
    });
  }

  cancelFootstep() {
    this.pending.playerStep?.abort();
  }

  foley(cue, { scope = cue === 'page' ? 'uiFoley' : 'interactionFoley', position, listener } = {}) {
    const id = this._variant('foley:' + cue, this.data?.foley?.[cue]);
    if (!id) return;
    const mix = position && listener
      ? spatialMix(listener.x, listener.y, position, 285) : { gain: 1, pan: 0 };
    if (mix.gain >= 0.035) this._play(scope, id, { ...mix, dry: true, expires: 0.22 });
  }

  stopFoley(scope) {
    if (scope) this._stopSlot(scope);
    else for (const slot of FOLEY_SLOTS) this._stopSlot(slot);
  }

  suspend() {
    for (const slot of ['call', 'accent', 'fountain', 'bed', 'fading']) this._stopSlot(slot);
    this.stopFoley();
    this.zone = null;
    this.updateAt = 0;
    this.accentAt = Infinity;
  }

  _variant(key, variants) {
    if (!variants?.length) return null;
    const previous = this.variation.get(key);
    const choices = variants.length > 1 ? variants.filter((value) => value !== previous) : variants;
    const id = choices[Math.floor(Math.random() * choices.length)];
    this.variation.set(key, id);
    return id;
  }

  async _transition(id) {
    this.pending.bed?.abort();
    if (this.bed?.id === id) return;
    if (!id) {
      if (this.bed) {
        this._stopSlot('fading');
        this.fading = this.bed;
        this.bed = null;
        this._fadeOut(this.fading, FADE);
      }
      return;
    }
    await this._play('bed', id);
  }

  async _play(slot, id, { gain = 1, pan = 0, lesson = false, dry = false, expires = Infinity } = {}) {
    const entry = this.data?.assets[id];
    if (!entry || !this.audio.ready) return;
    this.pending[slot]?.abort();
    const request = new AbortController();
    const { signal } = request;
    this.pending[slot] = request;
    if (lesson) this.lessonCall = request;
    const requestedAt = this.audio.ctx.currentTime;
    try {
      const reusable = slot === 'bed' && this.fading?.id === id ? this.fading.source.buffer : null;
      const buffer = reusable || await this._load(entry, signal);
      if (!buffer || signal.aborted || !this.audio.ready) return;
      const now = this.audio.ctx.currentTime;
      if (now - requestedAt > expires) return;
      if (slot === 'bed' && this.bed) {
        this._stopSlot('fading');
        this.fading = this.bed;
        this.bed = null;
        this._fadeOut(this.fading, FADE);
      } else {
        this._stopTrack(this[slot]);
      }
      const ctx = this.audio.ctx;
      const source = ctx.createBufferSource();
      const volume = ctx.createGain();
      const stereo = slot !== 'bed' && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      source.buffer = buffer;
      source.loop = !!entry.loop;
      source.connect(volume);
      const output = this.audio._bus[lesson ? 'animals' : EFFECT_BUSES[slot] || 'ambient'];
      if (stereo) volume.connect(stereo).connect(output);
      else volume.connect(output);
      const track = { id, source, volume, stereo, baseGain: entry.volume, gain, pan, bytes: buffer.length * buffer.numberOfChannels * 4 };
      const attack = slot === 'bed' ? FADE : dry ? 0.008 : 0.04;
      volume.gain.setValueAtTime(0, now);
      volume.gain.linearRampToValueAtTime(gain * entry.volume, now + attack);
      if (stereo) stereo.pan.value = pan;
      source.onended = () => {
        this._release(track);
        if (this[slot] === track) this[slot] = null;
        if (this.fading === track) this.fading = null;
        if (this.lessonCall === track) this.lessonCall = null;
      };
      source.start();
      if (lesson) this.lessonCall = track;
      this[slot] = track;
    } catch {
      // A scene can still run if its optional background file cannot be loaded.
    } finally {
      if (this.pending[slot] === request) delete this.pending[slot];
      if (this.lessonCall === request) this.lessonCall = null;
    }
  }

  _setPosition(track, { gain, pan }, now) {
    if (Math.abs(gain - track.gain) > 0.003) {
      track.gain = gain;
      track.volume.gain.setTargetAtTime(gain * track.baseGain, now, 0.06);
    }
    if (track.stereo && Math.abs(pan - track.pan) > 0.005) {
      track.pan = pan;
      track.stereo.pan.setTargetAtTime(pan, now, 0.06);
    }
  }

  _fadeOut(track, seconds) {
    if (track.fading) return;
    track.fading = true;
    const now = this.audio.ctx.currentTime;
    const gain = track.volume.gain;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else {
      const value = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(value, now);
    }
    gain.linearRampToValueAtTime(0, now + seconds);
    track.source.stop(now + seconds);
  }

  _stopSlot(slot, fade = 0) {
    if (slot === 'call') this.lessonCall = null;
    this.pending[slot]?.abort();
    if (!this[slot]) return;
    if (fade) this._fadeOut(this[slot], fade);
    else {
      this._stopTrack(this[slot]);
      this[slot] = null;
    }
  }

  _stopTrack(track) {
    if (!track) return;
    track.source.stop();
    this._release(track);
  }

  _release(track) {
    track.source.onended = null;
    track.source.disconnect();
    track.volume.disconnect();
    track.stereo?.disconnect();
  }

  async _load(entry, signal) {
    const path = entry.file;
    let buffer = this.cache.get(path);
    if (buffer) {
      this.cache.delete(path);
      this.cache.set(path, buffer);
      return buffer;
    }
    const response = await fetch(path, { signal });
    if (!response.ok) return null;
    const bytes = await response.arrayBuffer();
    // Queue decode tasks to cap transient memory during scene changes.
    const task = this.decoding.then(async () => {
      if (signal.aborted) return null;
      const cached = this.cache.get(path);
      if (cached) return cached;
      const decoded = await this.audio._decode(bytes);
      if (decoded && !entry.loop && !signal.aborted) {
        const size = decoded.length * decoded.numberOfChannels * 4;
        if (size <= EFFECT_CACHE) {
          while (this.cacheBytes + size > EFFECT_CACHE) {
            const key = this.cache.keys().next().value;
            const old = this.cache.get(key);
            this.cacheBytes -= old.length * old.numberOfChannels * 4;
            this.cache.delete(key);
          }
          this.cache.set(path, decoded);
          this.cacheBytes += size;
        }
      }
      return decoded;
    });
    this.decoding = task.then(() => {}, () => {});
    return await task;
  }
}
