import { AudioSystem } from '../scripts/audio.js';
import { MUSIC_TRACKS } from '../scripts/music.js';
import { paintPicture } from '../scripts/art/index.js';
import { trackArt } from '../scripts/art/raster.js';
import { DEFAULT_OUTFIT } from '../scripts/art/characters.js';

const get = (id) => document.getElementById(id);
const metadata = async (name) => {
  const response = await fetch(new URL(`audio/metadata/${name}.json`, import.meta.url));
  if (!response.ok) throw new Error(`Unable to load ${name}`);
  return response.json();
};
const audio = new AudioSystem();
let active = null;
let revision = 0;
let pending = null;
let decoding = Promise.resolve();
let replay = null;
let reviewGain = null;
let selectedVoice;
let selectedProfile;
let selectedAnimal;
let selectedEnvironment;

function describe(status, metrics = '0 active clips · 0 bytes of retained clip PCM') {
  get('status').textContent = status;
  get('metrics').textContent = metrics;
}

function stop(status = 'Stopped.') {
  revision++;
  pending?.abort();
  pending = null;
  if (active) {
    const { source, gain } = active;
    active = null;
    source.onended = null;
    source.stop();
    source.disconnect();
    gain.disconnect();
  }
  audio.stopSpeech();
  audio._stopBabble();
  get('stop').disabled = true;
  describe(status);
}

function begin(action, status) {
  stop(status);
  replay = action;
  get('replay').disabled = false;
  get('stop').disabled = false;
  audio.unlock();
  return revision;
}

async function playFile(path, label, category, volume = 1, storage) {
  const token = begin(() => playFile(path, label, category, volume, storage), `Loading ${label}…`);
  const request = new AbortController();
  pending = request;
  try {
    const ctx = audio.ctx;
    if (!ctx) throw new Error('Web Audio is unavailable');
    if (!reviewGain) {
      reviewGain = ctx.createGain();
      reviewGain.connect(ctx.destination);
    }
    setVolume();
    if (ctx.state !== 'running') await ctx.resume();
    await decoding;
    if (token !== revision) return;
    const directory = storage === 'game' ? '../assets/audio' : 'audio';
    const response = await fetch(new URL(`${directory}/${path}`, import.meta.url), { signal: request.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const compressed = await response.arrayBuffer();
    if (token !== revision) return;
    const compressedBytes = compressed.byteLength;
    const decode = ctx.decodeAudioData(compressed);
    decoding = decode.then(() => {}, () => {});
    const buffer = await decode;
    if (token !== revision) return;
    pending = null;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(gain).connect(reviewGain);
    source.onended = () => { if (token === revision) stop(`Finished ${label}.`); };
    active = { source, gain };
    const bytes = buffer.length * buffer.numberOfChannels * Float32Array.BYTES_PER_ELEMENT;
    describe(`Playing ${label}.`,
      `${category} · 1 active clip · ${compressedBytes.toLocaleString()} compressed bytes · ${bytes.toLocaleString()} decoded PCM bytes · ${ctx.sampleRate.toLocaleString()} Hz`);
    source.start();
  } catch (error) {
    if (token === revision) stop(`Playback failed for ${label}. ${error.message}.`);
  }
}

async function playLegacyVoice(line, profile) {
  const token = begin(() => playLegacyVoice(line, profile), 'Playing original voice.');
  try {
    if (audio.ctx && audio.ctx.state !== 'running') await audio.ctx.resume();
  } catch { /* Browser speech can still play if Web Audio is unavailable. */ }
  if (token !== revision) return;
  const original = audio.babble(profile.legacyPitch, Math.min(14, 3 + Math.round(line.text.length / 10)));
  const spoken = audio.speak(line.text, line.language, {
    onend: () => { if (token === revision) stop('Finished original voice.'); },
  });
  if (token !== revision) return;
  if (spoken) describe('Playing original browser speech and character babble.', 'Legacy voice channel · browser-managed speech');
  else if (original) {
    describe('No matching browser voice. Playing the original character babble.');
    setTimeout(() => { if (token === revision) stop('Finished original babble.'); }, original * 1000 + 100);
  } else stop('Original voice is unavailable on this browser.');
}

function setVolume() {
  const value = +get('volume').value;
  audio.setVolumes({ master: value });
  if (reviewGain) {
    reviewGain.gain.setTargetAtTime((value / 100) ** 2, audio.ctx.currentTime, 0.025);
  }
}

function addOptions(select, options) {
  select.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
}

function hasRecording(entry) {
  return entry?.status === 'approved' || entry?.status === 'review-candidate';
}

function reviewStatus(entry) {
  if (entry.status !== 'approved') return 'Awaiting approval';
  return entry.approvedStage ? `Approved in Stage ${entry.approvedStage}` : 'Approved';
}

function paintPortrait(canvas, id) {
  canvas.dataset.picture = id;
  canvas.hidden = id === 'narrator';
  if (canvas.hidden) return;
  const ctx = canvas.getContext('2d');
  const paint = () => {
    if (canvas.dataset.picture !== id) return;
    ctx.clearRect(0, 0, 128, 128);
    if (id === 'boy' || id === 'girl') {
      paintPicture(ctx, 'player', 128, { ...DEFAULT_OUTFIT, body: id });
    } else paintPicture(ctx, id, 128);
  };
  trackArt(paint, paint);
}

try {
  const [profiles, manifest, soundscape] = await Promise.all([
    metadata('voice-profiles'), metadata('production-manifest'),
    fetch('../assets/audio/environment.json').then((response) => {
      if (!response.ok) throw new Error('Unable to load the production soundscape');
      return response.json();
    }),
  ]);
  const character = get('character');
  const language = get('language');
  const lineSelect = get('line');
  const species = get('species');
  const variation = get('variation');
  const environment = get('environment');
  const foleyCategory = get('foley-category');
  const foleyRecording = get('foley-recording');
  const musicTrack = get('music-track');
  const names = {
    cat: 'Domestic cat', hen: 'Hen', cow: 'Cow', dog: 'Dog', duck: 'Duck', sheep: 'Sheep', pig: 'Pig',
    frog: 'Pig frog', bird: 'European goldfinch', horse: 'Horse', owl: 'Tawny owl',
    bee: 'Honeybee', fish: 'Fishbowl', rabbit: 'Rabbit', chick: 'Chick',
  };
  let lines = [];

  function refreshLine() {
    selectedVoice = lines.find((entry) => entry.id === lineSelect.value);
    const playable = hasRecording(selectedVoice);
    get('transcript').textContent = selectedVoice?.text || 'Script pending.';
    get('transcript').lang = language.value;
    get('voice-source').textContent = playable
      ? `${selectedVoice.source}. ${reviewStatus(selectedVoice)}.`
      : selectedVoice?.status === 'script-required' ? 'Recording script required.' : 'Recording missing.';
    get('old-voice').disabled = !(selectedVoice?.key.startsWith('dlg.') && selectedProfile.legacyPitch);
    get('new-voice').disabled = !playable;
    get('new-voice').textContent = selectedVoice?.status === 'approved' ? 'Play approved voice' : 'Play candidate voice';
  }

  function refreshVoice() {
    selectedProfile = profiles.find((profile) => profile.id === character.value);
    const { id, species, age, personality, delivery, emotions, pronunciation, source } = selectedProfile;
    const picture = id === 'boy' || id === 'girl' || id === 'narrator' ? id : `npc.${id}`;
    paintPortrait(get('portrait'), picture);
    get('profile').textContent = `${species} · ${age} · ${personality}. ${delivery} ${emotions}. ${pronunciation} ${source || 'Casting pending.'}`;
    const previous = lineSelect.selectedOptions[0]?.dataset.key;
    lines = reviewVoices.filter((entry) => entry.character === id && entry.language === language.value);
    addOptions(lineSelect, lines.map((entry) => [entry.id, `${entry.emotion} · ${entry.key}`]));
    lines.forEach((entry, index) => { lineSelect.options[index].dataset.key = entry.key; });
    const initial = lines.find((entry) => entry.key === previous)
      || lines.find((entry) => entry.approvedStage === 'B') || lines.find(hasRecording) || lines[0];
    if (initial) lineSelect.value = initial.id;
    refreshLine();
  }

  function refreshAnimal() {
    selectedAnimal = soundscape.assets[variation.value];
    get('old-animal').hidden = species.value !== 'cat';
    get('new-animal').textContent = 'Play recording';
    showSource(get('animal-source'), selectedAnimal);
  }

  function showSource(element, entry) {
    const source = document.createElement('a');
    source.textContent = entry.creator;
    source.href = entry.source;
    element.replaceChildren(source, ` · ${entry.license} · ${reviewStatus({ status: entry.review, approvedStage: entry.approvedStage })}`);
  }

  function refreshSpecies() {
    const id = species.value;
    const ids = [...soundscape.animals[id]];
    if (id === 'cat') ids.push('animals.cat.sleepy-purr');
    addOptions(variation, ids.map((key) => [key, soundscape.assets[key].label]));
    paintPortrait(get('pet'), id === 'chick' ? 'pet.chick.happy' : id === 'rabbit' ? 'pet.bunny.happy' : `animal.${id}`);
    refreshAnimal();
  }

  function refreshEnvironment() {
    selectedEnvironment = soundscape.assets[environment.value];
    showSource(get('environment-source'), selectedEnvironment);
  }

  const foleyGroups = new Map();
  for (const [id, entry] of Object.entries(soundscape.assets)) {
    const [family, material] = id.split('.');
    if (family !== 'footsteps' && family !== 'foley') continue;
    const title = material[0].toUpperCase() + material.slice(1);
    const group = family === 'footsteps' ? `Footsteps · ${title}` : title;
    if (!foleyGroups.has(group)) foleyGroups.set(group, []);
    foleyGroups.get(group).push([id, entry.label]);
  }
  const showFoleySource = () => showSource(get('foley-source'), soundscape.assets[foleyRecording.value]);
  const refreshFoley = () => {
    addOptions(foleyRecording, foleyGroups.get(foleyCategory.value));
    showFoleySource();
  };

  const query = new URLSearchParams(location.search);
  const stage = query.get('stage') === '9K' ? '9K' : null;
  const reviewVoices = stage ? manifest.voices.filter(entry => entry.stage === stage) : manifest.voices;
  const reviewProfiles = stage ? profiles.filter(profile => reviewVoices.some(entry => entry.character === profile.id)) : profiles;
  addOptions(character, reviewProfiles.map(({ id, name }) => [id, name]));
  const requestedVoice = query.get('voice');
  if (reviewProfiles.some(({ id }) => id === requestedVoice)) character.value = requestedVoice;
  addOptions(species, Object.entries(names));
  const backgrounds = [...new Set([...Object.values(soundscape.beds), soundscape.fountain.id, 'ambience.garden.leaves'])];
  addOptions(environment, backgrounds.map((id) => [id, soundscape.assets[id].label]));
  addOptions(foleyCategory, [...foleyGroups.keys()].map((group) => [group, group]));
  addOptions(musicTrack, MUSIC_TRACKS.map((name) => [name, name[0].toUpperCase() + name.slice(1)]));
  musicTrack.onchange = () => stop('Selection changed.');
  get('play-music').onclick = () => playFile(`music/${musicTrack.value}.mp3`, musicTrack.selectedOptions[0].text, 'Music', 1, 'game');
  character.onchange = language.onchange = () => { stop('Selection changed.'); refreshVoice(); };
  lineSelect.onchange = () => { stop('Selection changed.'); refreshLine(); };
  variation.onchange = () => { stop('Selection changed.'); refreshAnimal(); };
  species.onchange = () => { stop('Selection changed.'); refreshSpecies(); };
  environment.onchange = () => { stop('Selection changed.'); refreshEnvironment(); };
  foleyCategory.onchange = () => { stop('Selection changed.'); refreshFoley(); };
  foleyRecording.onchange = () => { stop('Selection changed.'); showFoleySource(); };
  get('old-voice').onclick = () => playLegacyVoice(selectedVoice, selectedProfile);
  get('new-voice').onclick = () => playFile(selectedVoice.path, selectedVoice.id, selectedVoice.category === 'narration' ? 'Narration' : 'NPC voice', manifest.defaults.volume, selectedVoice.storage);
  get('old-animal').onclick = () => playFile('animals/cat/original-synth.mp3', 'original synthesized cat call', 'Animal');
  const audition = (entry, category) => playFile(entry.file.slice('assets/audio/'.length), entry.label, category, entry.volume, 'game');
  get('new-animal').onclick = () => audition(selectedAnimal, 'Animal');
  get('play-environment').onclick = () => audition(selectedEnvironment, 'Environment');
  get('play-foley').onclick = () => audition(soundscape.assets[foleyRecording.value], foleyCategory.value);
  get('replay').onclick = () => replay?.();
  get('stop').onclick = () => stop();
  get('volume').oninput = setVolume;
  setVolume();
  refreshVoice();
  refreshSpecies();
  refreshEnvironment();
  refreshFoley();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stop('Playback stopped when the studio was hidden.'); audio.suspend(); }
    else audio.resume();
  });
} catch (error) {
  describe(`Unable to open the audio gallery. ${error.message}.`);
}
