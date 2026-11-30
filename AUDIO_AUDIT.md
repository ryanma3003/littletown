# Little Town Adventures audio audit

Stage A baseline and Stage B–E audio verification, 25–26 November 2026.

## Source inventory

The production tree contained zero recorded audio files. Both localisation `_voice` maps are empty. The shipped audio implementation is in [audio.js](web/scripts/audio.js), with event consumers in [main.js](web/scripts/main.js), [dialogue.js](web/scripts/ui/dialogue.js), [puzzle.js](web/scripts/ui/puzzle.js) and activity UI modules. Rust emits gameplay cues and animation state through its event queue. The audit found no human recordings, licensed sound libraries, pre-rendered neural clips, or direct external audio API calls in production. Browser speech may select either local or network-backed platform voices. The prototype files described below live under `web/dev/`.

| Existing source or cue | Finding | Classification |
| --- | --- | --- |
| Emma, Benny, Mimi, Oliver, Luna, Max, Pip, Coco, Kiki, Bun | Sawtooth babble with vowel filters, rhythmic randomness and per-character pitch from `npcs.txt`. Used under browser speech and for some notices, customer arrivals and reactions. Has no intelligible phonemes, appropriate stress or authored emotions. | Requires replacement as a voice |
| English and Indonesian dialogue | Browser SpeechSynthesis reads localised strings when narration is enabled. Language match depends on host voice inventory. All NPCs use the same selected voice for each locale, at the same default rate and pitch. No NPC has an assigned recorded voice. | Requires replacement |
| Educational prompts, praise, retries and general narration | Same browser speech path. Visible prompts and replay are already present. Animal quiz sounds can begin 300 ms after the prompt and overlap slow speech. Clips for fixed lines, vocabulary and dynamic variants are absent. | Requires replacement; offline recordings missing |
| Theo and Mia | No existing player speech or recorded reactions. `yum` is a shared synthetic cue, including NPC contexts. | Missing |
| `cow`, `dog`, `cat`, `sheep`, `pig`, `horse` | Sawtooth or FM-sine glides, formant filters, noise and/or vibrato. They approximate the pitch contour of calls but lack the recorded articulation and natural detail needed for identification. | Requires replacement |
| `duck`, `frog` | Filtered square-wave bursts. Duck is also used at the town pond. The unused-in-game `quack` SFX recipe shares the duck generator. | Requires replacement |
| `bird`, `owl`, `bee` | High sine chirps, filtered sine hoots and beating sawtooths respectively. Bird has no defined species. Town ambience has an additional generated chirp recipe. | Requires replacement |
| `fish` | Oscillator bubbles also used as the fishbowl interaction. Suitable concept for water movement. Unsuitable as a fish vocalisation or a species identification cue. | Unsuitable for educational animal calls |
| Clinic kitten, puppy, bunny and chick | Pet care has illustrated and narrated feedback. The props and pet-care path have no dedicated recordings. | Missing |
| `step` | Randomised noise scuff and sine thump. Rust emits a single variant on a 0.3 s timer while the player mover reports motion. No terrain lookup, foot-contact frame marker or NPC steps. | Requires replacement |
| Town ambience | Filtered shared white noise with a slow breeze LFO and randomly timed, panned synthetic chirps. No source distance and no garden or playground layers. | Requires replacement |
| Indoor ambience | Lowpassed noise and a repeating one-second filtered noise clock tick. Shared by home, bakery, school and clinic. Their distinct room tones and sparse location activity are absent. | Requires replacement; dedicated location beds missing |
| Music `menu`, `town`, `home`, `bakery`, `school`, `clinic` | Six deterministic, original 16-bar Web Audio arrangements. Existing crossfade and music-only speech duck. Soft accompaniment worth retaining for later context and repetition review. | Requires minor processing and mix review |
| `door`, `wardrobe`, `page`, `plate` | Noise and pitched partials. Door adds chimes and wardrobe adds plucks. Page has a useful short noise envelope but no real paper or book movement. Plate uses sine partials. | Requires replacement |
| `swing`, `slide`, `bounce`, `splash`, `wash` | Filtered noise and pitch glides approximate movement, water and play. Triggered as action or UI cues, with no sustained contact marker for pours or playground motion. | Requires replacement |
| `chop`, `mix`, `sizzle`, `yum` | Noise, sine or triangle partials and random crackles. Kitchen actions are driven by UI commands. No recorded utensils, contents, pan or human reaction. | Requires replacement |
| `pop`, `tap`, `whoosh`, `notice` | Short oscillator or filtered noise cues. Appropriate for abstract UI uses. Some physical actions share them and need material-specific audio later. | Approved for abstract cues |
| `sparkle`, `collect`, `cheer`, `reward`, `bell`, `sleep` | In-code tonal cues and filtered noise. Suitable identities for magic, rewards, bell and sleep. Award sound layering and the repetitiveness of identical cues need review in context. | Requires minor processing |
| `correct`, `tryagain` | Gentle rising tones. Retry avoids a buzzer. Keep the tonal intent and check balance against the spoken feedback. | Approved for abstract feedback |
| Other object Foley | No dedicated recordings for furniture, refrigerator, clothing, cups, drawers, brushes, toys, watering can, settling into a chair or hand/contact actions. Some have no cue and some reuse UI or wardrobe sounds. | Missing |

Dialogue and player animation were traced through [Rust interaction events](game/src/core/game_loop.rs), the [NPC behaviour state machine](game/src/npc/behaviour.rs), and [player animation updates](game/src/character/player.rs). Facing and talk pose are driven by the interaction lifecycle. Browser speech end does not drive mouth motion. Dialogue closure calls `stopSpeech`, but pending clip decodes are not currently invalidated by that call in the gameplay engine. Interaction cues generally follow the triggering event or command. They lack reusable contact markers and cancellation on interruption. The prototype comparison player handles stale requests within the developer studio.

## Stage A measurements

Headless Chrome 158 on macOS at 48 kHz, master 80, music 60, SFX 80, voice 100. Peak hold sampled every 15 ms from the game compressor output in the existing audio bench. Short samples were metered over 1.5 seconds. Music was metered over 2.6 seconds per scene during the normal crossfade. Noise/randomised recipes vary slightly.

| Measurement | Result |
| --- | --- |
| Production compressed audio and decoded recorded clips | 0 bytes and 0 buffers |
| Resident shared noise buffer after audio unlock | 384,000 bytes, calculated from the actual Float32 mono buffer |
| Music measured peaks | Menu −24.9, town −22.9, home −24.6, bakery −23.4, school −24.2, clinic −26.5 dBFS |
| Other measured peaks | Town ambience −38.7, step −27.5, door −19.3, correct −18.0, reward −15.1, cat −21.5, low-register babble −17.5 dBFS |
| Speech inventory | Chrome enumerated local English and Indonesian voices and network-backed options. OS speech bypasses the Web Audio meter, so these measurements exclude its output. |
| Existing clip infrastructure | On-demand fetch and decode with a 24-entry LRU. No decoded-byte ceiling. There were no production files to exercise it. |

The Web Audio context is created on user interaction and suspended on visibility change. Short cues rate-limit repeat triggers per ID. There is no global instance cap or distance attenuation for effects. Music ducks to 45% of its pre-duck bus gain while narration is active. Ambience rides the SFX bus and is not ducked. Only master, music, SFX and voice have independent gains. Rust persists the existing volume, mute and narration settings, and dialogue and instruction panels display text.

## Stage B measurements and review limits

On 25 November 2026, the user approved all six Emma samples, all six Benny samples and all three authentic cat recordings. Approval applies to those recordings in the production manifest.

The Stage B studio presented twelve voice candidates, three authentic cat clips and one captured original synthesized cat call. Those 16 MP3s total **497,600 compressed bytes**. FFmpeg decoded every MP3 and measured a maximum candidate peak of **−3.3 dBFS** before the review volume control. Voice peaks ranged from −7.4 to −3.3 dBFS, and cat peaks ranged from −13.7 to −9.7 dBFS. MP3 duration ranged from 1.99 to 5.78 seconds for speech and 1.13 to 3.00 seconds for the cat. The review player reports actual decoded PCM in Chrome. The largest Stage B clip occupied **1,110,016 bytes** at 48 kHz mono. Studio playback decodes on demand and retains at most one clip. That figure excludes the engine's shared noise buffer and browser decoder overhead. Stage B review files were excluded from the release precache during the approval stage.

For one raw Indonesian Emma master encoded at 24 kHz mono, MP3 at 64 kbps used 51,500 bytes, AAC-LC/M4A at 64 kbps used 57,322 bytes, and Opus/Ogg at 48 kbps used 33,347 bytes. Chrome reported likely support for all three. MP3 was selected for the first comparison using the existing dev server's audio MIME mapping. These encode sizes are a single-sample, different-bitrate comparison. Mobile and Safari codec playback and relative codec fidelity still need validation.

Licensing is documented in [AUDIO_LICENSES.md](AUDIO_LICENSES.md). The technical results cover sources, levels, timing, decoded sizes and playback controls. Natural acting, native pronunciation and emotion, microphone noise audibility, perceived loudness, and compression quality still need listening review. No original human sessions or native-language listening panel were available during this pass. Laptop speaker, mobile speaker, headphone and long-session checks remain open.

## Stage C bilingual NPC collection

The Stage C bundle contains **202 NPC clips** across six residents and four café visitors. Each language has 101 recordings. This includes authored dialogue and choice replies, resident requests and thanks, and the café responses to each supported recipe. Each character has a distinct Supertonic 3 preset across both languages. Twelve approved Stage B recordings were carried forward byte for byte. The user approved the full Stage C cast on 25 November 2026. General narration and puzzle feedback currently use the legacy narration path.

The game resolves each recording by character and dialogue key. A resident's existing talk frames follow the speech envelope during dialogue, with a closed mouth during pauses and idle after playback. The portrait uses the same two-frame treatment for residents and visitors. Reduced motion disables the mouth movement. Advancing, closing, changing language or leaving the scene cancels the previous recording. Replay uses the displayed line's original audio ID. Subtitles and the underlying interaction state persist independently of speech playback.

| Stage C check | Measured result |
| --- | --- |
| Encoded library | 6,305,336 bytes, mono MP3. FFmpeg decoded all 202 files. Durations run from 1.34 to 7.85 seconds. Highest measured peak was −3.0 dBFS. |
| Offline Chromium release | Reloaded with networking disabled. The service worker cached all 101 English and all 101 Indonesian MP3s. Sampled dialogue and a café response played in both languages. |
| Browser decoded clip cache | Zero decoded recordings at startup. After exercising 20 dialogue files and a café response per language, the cache held 8,013,000 bytes after the English pass and 8,117,680 after the Indonesian pass at 48 kHz. The cache is limited to 8 MiB and 24 references. Measurements exclude the shared sound-effects buffer and browser audio overhead. |
| Regression checks | 97 Rust tests passed. The developer Chromium suite had 16 passes and one skipped release-only precache check. The isolated release test covered that precache check. |

Independent native-language review and mobile or Safari playback validation remain open. The Studio exposes the full cast and line transcripts.

## Stage D recorded wildlife and soundscapes

The game uses recordings for all eleven sound-quiz animals. Clinic accents include a cat purr, chick peeps and rabbit eating. Fish appear in visual and habitat rounds, and the optional fishbowl interaction plays recorded water movement. Silent animal quizzes present a picture clue. On supported devices the recorded clue follows the spoken question, and closing a quiz cancels the pending or playing clue.

Town, garden, playground, home, bakery, school and clinic each have a recorded location loop. The garden and playground crossfade as the player enters and leaves their existing mapped areas. The fountain, ducks and selected clinic or garden accents use the player and source coordinates for simple distance attenuation and limited stereo panning. Bed changes use a smooth 850 ms crossfade. Sparse accents are timed 14–30 seconds apart after an initial pause and skip while speech is active. Environment volume follows the existing effects setting and ducks while speech is playing. That leaves the existing save schema and settings keys intact.

| Stage D check | Result |
| --- | --- |
| Compressed asset size | 30 MP3s, 957,644 bytes total. FFmpeg decoded each file. Highest peak was −4.5 dBFS prior to the game mixer. |
| Runtime resources | A single existing AudioContext, two location beds during crossfade, one fountain loop when nearby and one accent and call at a time. The 2 MiB decoded one-shot cache is separate from currently playing beds and loops. |
| Measured at 48 kHz | Town-to-garden crossfade held 9,216,000 decoded PCM bytes across two stereo beds. The mono fountain loop held 1,008,000 bytes. The one-shot cache held 1,368,400 bytes after the offline sample pass. |
| Local Chromium playthrough | All seven location beds played. Crossfade, fountain proximity and release, cat take rotation, actual Rust duck interaction, and world audio release on the menu were verified. |
| Offline release | All 30 MP3s were present after an offline reload. Town and garden beds, the clinic bed, the fountain, cat and owl played from the service-worker cache. No recordings were decoded at cold start. |
| Quiz and regression checks | A muted animal quiz showed an accessible picture clue. A normal quiz played an animal recording and stopped it on close. Ambience ducked during dialogue and restored afterwards. All 98 Rust tests passed. |

The user approved the Stage D collection on 26 November 2026. The [Audio Review Studio](web/dev/audio-review.html) exposes the source and status for each recording. Mobile and headphone listening are pending.

## Stage E recorded Foley and foot contacts

The Stage E library adds three step recordings per surface for grass and flowers, paths, plaza stone, sand, garden soil, wood floors, tile floors, and carpet or doormats. Rust selects the material at the contact point. The child's four-frame walk uses contact frames 0 and 2, and the eight-frame NPC walk uses 0 and 4. The child’s walk clock follows displacement after collision, so slowing down separates impacts and standing still produces no new contacts. NPC steps have distance attenuation and use the current viewport to suppress off-screen playback. Contact events are cues for audio. They do not change navigation or save data.

The existing render state supplies markers for visible doors, wardrobes, the refrigerator, playground equipment, the kitchen sink, stovetop and easel. Cooking sounds follow the utensil animation’s contact times. Serving and placing ordinary objects use the state-change events for visible placement or pickup. Closing the cooking overlay and interrupting a ride cancel stale audio. Cloth, sitting, paper, ceramic, kitchen, wooden toy and ball cues use locally bundled recordings. The watering can, cup and drawer recordings can be auditioned in the Studio. The game has no standalone watering-can, cup or drawer action.

| Stage E check | Result |
| --- | --- |
| Encoded assets | 58 mono MP3s and 157,544 compressed bytes. FFmpeg decoded all files. The highest peak was −15.4 dBFS before the game mixer. |
| Contact timing | Chromium observed five contacts during 65 full-speed simulation frames and two at 45% input. Idle and physically blocked movement generated no further contacts. The fixture exercised both contact markers, wardrobe opening and closing, a knife contact, cancellation after closing cooking, and viewport culling for NPC footstep audio. |
| Offline release | All 58 recordings were installed in the service-worker cache. Every surface and representative door, plate, pour, pan and swing cues played after an offline reload. No recordings were decoded at boot. The effects cache held 625,256 decoded bytes after the fixture, within the existing 2 MiB bound. |
| Review and regressions | All 58 recordings played in the Studio with source credits. All 99 Rust tests passed. Physical mobile speakers and headphones remain for listening review. |

The user approved all 58 Stage E recordings on 26 November 2026.

## Stage F music and mixer

The original music already had location-specific tempos and 16-bar phrases. It used synthetic bells, pads and percussion. The six acoustic arrangements retain the themes and cadence, with harp and piano for the menu, plucked harp and flute in town, soft piano and harp at home, light marimba in the bakery, marimba with flute at school, and sparse piano and harp in the clinic. The arrangement wraps note and room tails around each musical boundary. Two reusable media elements stream from the same origin into the shared Web Audio mixer. Scene changes fade over 1.4 seconds, wait for the incoming track to start, and coalesce rapid changes.

Ambient volume has its own slider. Detailed controls in the parents’ area adjust character dialogue, narration, animals, footsteps, interactions and interface. The main Voices and Effects sliders control their respective groups. Older saves inherit their effects level for ambience. The save version is unchanged.

A single speech slot covers recorded dialogue and narration, including browser speech when used. Lesson instructions take priority over ordinary dialogue and praise. During speech the music gain falls to 36% and the ambience gain to 50% of their set levels. Nearby animal, footstep, interaction and interface sounds also duck. An animal quiz cue has priority over an ordinary animal call. Gain recovers gradually once speech finishes. The master compressor limits peaks from coincident sounds.

| Stage F check | Result |
| --- | --- |
| Music mastering | All six stereo MP3s measured −24.46 to −24.44 LUFS integrated after encoding. Measured true peaks ranged from −9.51 to −6.56 dBTP. The tracks span 33–62 seconds and use 2,085,264 bytes combined. The separate unlock file uses 980 bytes. |
| Loop and transition checks | Decoded sample discontinuities at the six loop boundaries ranged from 0.00009 to 0.00119 of full scale. Chromium streamed all six tracks, looped the bakery score, retained the latest requested scene during rapid travel, and released the retiring media deck after its fade. |
| Priority and routing | An incoming lesson preempted recorded NPC dialogue, and an NPC request could not interrupt a pending lesson. A world animal could not replace a quiz clue. Measured speech-time music and ambience gains were 0.364 and 0.503. Each detailed slider reached its own gain and was stored in IndexedDB. |
| Offline release | With network access disabled, all six tracks and the unlock file came from the precache. Chromium streamed menu, school and clinic music, and looped the clinic score after seeking. Full and partial cached responses matched the encoded bytes. |
| Review | The Studio played all six arrangements. The original scores remain available on the comparison bench. Physical speaker and headphone listening, mobile Safari and extended performance validation remain for Stage G. |

The user approved Stage F on 26 November 2026.

## Stage G offline audio and performance

The release packages 264 new narration clips, 132 per language. They cover the existing lesson questions and their parameter combinations, praise, retry, clinic care, café instructions, and selected interface prompts. The clips use the exact localised text for questions. For example, the addition question has separate full recordings for each number pair. NPC lines and lesson instructions play from bundled files. Optional device narration for other text is limited to voices the device reports as local. The user approved Stage G and its 264 recorded narration clips on 28 November 2026. The Studio records that approval for each clip.

The build checks that every audio path referenced by localisation or the soundscape manifest is present, alongside all six music tracks and the unlock clip. Installation writes the precache in batches of 24 and activates only when every batch succeeds. An interrupted update leaves the existing release active. Audio supports byte-range seeking from local HTTP and the offline cache. Cache versions include the service worker and the file list. Switching the built game from Stage F to Stage G preserved the IndexedDB save byte for byte, including outfit, language and audio levels. The old release cache was cleared after the update activated. In a separate test, a staged update missing a required narration file was discarded, and the previous release reloaded and played with networking disabled.

### Compressed files and decoded audio

| Check | Result |
| --- | --- |
| Release content | 908 precached files. All 561 MP3s decoded with FFmpeg and occupied 13,464,848 compressed bytes. This includes 202 existing NPC clips and 264 new narration clips. The release contains no PCM masters or voice model. |
| Narration encoding | 3,958,080 bytes total at 48 kbps, 24 kHz mono. Clips range from 1.08 to 5.66 seconds. Measured integrated loudness ranged from −24.75 to −20.70 LUFS, with a highest true peak of −4.12 dBTP. |
| Codec comparison | One addition line encoded to 18,524 bytes as MP3 at 48 kbps, 19,638 bytes as AAC at 48 kbps, and 11,415 bytes as Opus at 36 kbps. All three decoded and advanced through native media playback in both tested engines. An aligned signal-to-residual check on that line returned 22.7 dB for MP3, 15.3 dB for AAC and 20.3 dB for Opus. This single sample gives a size and waveform comparison. The release keeps mono MP3 at 48 kbps for the new narration and retains the previously approved encodes. |
| Cold boot and playback | Zero decoded audio bytes and zero music decks before interaction. The speech cache has a 4 MiB cap and the one-shot effects cache has a 2 MiB cap. Rapidly returning to a fading location reuses its decoded loop. The diagnostic counts unique JavaScript-accessible PCM buffers, including active effects and speech. Music streams through two reusable media elements. Native media decoder allocations are outside the PCM measurement. |

### Browser and regression checks

The four browser configurations installed the complete cache before network access was disabled. Each then reloaded, played English and Indonesian NPC dialogue, narrated a generated addition question and café instructions in both languages, looped a music track after seeking, and showed a picture clue with the animal channel muted.

| Engine | Desktop | Mobile profile |
| --- | --- | --- |
| Chromium 158 | Passed | Passed with Pixel 7 emulation |
| Playwright WebKit 27.2 | Passed | Passed with iPhone 15 emulation |

All 100 Rust tests and 16 browser regression tests passed. The browser suite’s service-worker check was skipped on the development URL and covered by the release matrix. The Studio played an addition clip in each language. It records the Stage F music and Stage G narration approvals.

The mobile runs used desktop browser engines with mobile profiles. Physical-device, speaker and headphone checks and native-language listening review remain open.

### Extended gameplay

A 303-second desktop Chromium run made 120 scene transitions and repeatedly triggered speech, footsteps, animals and interaction sounds. Peak retained PCM was 15,803,200 bytes (15.07 MiB). The speech and effects caches peaked at 4,189,448 and 2,096,760 bytes respectively, both within their configured caps. The test observed up to two music streams and five active soundscape effects on one AudioContext. There were 902 decode requests, at most two in flight at once, and zero in flight after the run. All four 75-second checkpoints sampled about 60 fps. WASM memory was 1.56 MiB at every checkpoint. A simulated page hide stopped speech and effects, paused music, and suspended the context. Returning resumed playback in the same context.
