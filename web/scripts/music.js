// Scene music streams through the same bus and dialogue ducking as the rest of the mix.
export const MUSIC_TRACKS = ['menu', 'town', 'home', 'bakery', 'school', 'clinic'];
export const musicFile = (name) => new URL(`../assets/audio/music/${name}.mp3`, import.meta.url).href;
const FADE = 1.4;

export class SceneMusic {
  constructor(audio) {
    this.audio = audio;
    this.track = null;
    this.decks = [];
    this.current = null;
    this.pending = null;
    this.hidden = false;
  }

  play(track) {
    if (!MUSIC_TRACKS.includes(track)) return;
    this.track = track;
    this.unlock();
  }

  resume() {
    this.hidden = false;
    this.unlock();
  }

  unlock(prime = false) {
    if (this.hidden || !this.track || !this.audio.ctx || this.pending?.track === this.track) return;
    if (!this.decks.length) {
      this.decks = Array.from({ length: 2 }, () => {
        const media = new Audio();
        media.loop = true;
        media.preload = 'none';
        const ctx = this.audio.ctx;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        ctx.createMediaElementSource(media).connect(gain).connect(this.audio._bus.music);
        return { media, gain, track: null, timer: 0, level: 0, primed: false };
      });
    }
    if (prime) {
      // Gesture-based browsers grant playback permission per media element.
      // Prime the free deck in the same gesture that starts the menu deck.
      const free = this.decks.find((deck) => !deck.track && !deck.primed);
      const spare = free && this.decks.find((deck) => deck !== free);
      const deck = spare && !spare.track && !spare.primed ? spare
        : this.current && free;
      if (deck) this._prime(deck);
    }
    if (this.pending) this._release(this.pending.deck);
    this.pending = null;
    if (this.current?.media.paused) this.current.media.play().catch(() => {});
    if (this.current?.track === this.track) return;

    const deck = this.decks.find((item) => item !== this.current);
    // Wait for the retiring deck so rapid travel cannot cut off a fade or start a third track.
    if (deck.timer) return;
    this._release(deck);
    deck.track = this.track;
    deck.media.src = musicFile(deck.track);
    const request = { deck, track: deck.track };
    this.pending = request;
    deck.media.play().then(() => {
      if (this.pending !== request) return;
      this.pending = null;
      deck.primed = true;
      const retiring = this.current;
      this.current = deck;
      this._fade(deck, 1);
      if (retiring) {
        this._fade(retiring, 0);
        retiring.timer = setTimeout(() => {
          this._release(retiring);
          this.unlock();
        }, FADE * 1000 + 60);
      }
    }, () => {
      if (this.pending !== request) return;
      this.pending = null;
      this._release(deck);
    });
  }

  _prime(deck) {
    const src = musicFile('silence');
    deck.media.src = src;
    deck.media.play().then(() => {
      deck.primed = true;
      if (!deck.track && deck.media.src === src) deck.media.pause();
    }, () => {});
  }

  suspend() {
    this.hidden = true;
    this.pending = null;
    for (const deck of this.decks) {
      if (deck === this.current) deck.media.pause();
      else this._release(deck);
    }
  }

  _fade(deck, target) {
    const now = this.audio.ctx.currentTime;
    const param = deck.gain.gain;
    const progress = Math.max(0, Math.min(1, (now - deck.fadeStart) / FADE));
    const level = Number.isFinite(progress)
      ? deck.level + (deck.target - deck.level) * progress
      : deck.level;
    param.cancelScheduledValues(now);
    param.setValueAtTime(level, now);
    param.linearRampToValueAtTime(target, now + FADE);
    Object.assign(deck, { level, target, fadeStart: now });
  }

  _release(deck) {
    clearTimeout(deck.timer);
    deck.timer = 0;
    const now = this.audio.ctx.currentTime;
    deck.gain.gain.cancelScheduledValues(now);
    deck.gain.gain.setValueAtTime(0, now);
    if (deck.track) {
      deck.media.pause();
      deck.media.removeAttribute('src');
      deck.media.load();
    }
    Object.assign(deck, { track: null, level: 0, fadeStart: undefined });
  }
}
