# Little Town Adventures

A cosy 2.5D life-simulation and learning game for children aged 3–7. It runs in the browser, works offline once installed, and keeps everything on the device: no ads, no accounts, no chat, no tracking.

The child explores a small town with six places: **Home**, **Town Square**, **Benny's Bakery & Cafe**, the **Playground**, **Little School** and the **Animal Clinic**. Along the way they can:

- create their own boy or girl character the first time they play, then dress them up any time;
- cook and serve meals to visitors;
- chat with animal friends;
- find hidden treasures;
- play gentle learning games: colours, shapes, counting, animals, letters, everyday life and pet care.

| | |
|---|---|
| Core | Rust → WebAssembly with no crates (not even wasm-bindgen) |
| Frontend | HTML5, CSS3, vanilla JavaScript ES modules, Canvas 2D |
| Audio | Web Audio synthesis; narration through the Speech Synthesis API |
| Storage | IndexedDB (save), localStorage (language mirror only) |
| Offline | Service Worker + versioned Cache Storage |
| Download | **280 KB gzip / 241 KB brotli** for the whole game (1.09 MB raw, 48 files) |

## Quick start

Requirements: Rust (stable) with `rustup`, Node 18+ (only for the dev server), Python 3 and a POSIX shell. `wasm-opt` (Binaryen) and `brotli` are used when installed.

```sh
tools/build.sh                  # compiles Rust → WASM and assembles dist/
node tools/serve.mjs dist 8080  # open http://localhost:8080
```

For development without rebuilding the site, serve `web/` directly: `node tools/serve.mjs web 8081`. `build.sh` copies `game.wasm` into `web/` for this. The unbuilt service worker passes every request to the network, so edits show up on reload.

## How the Rust → WebAssembly build works

1. `cargo build --release --target wasm32-unknown-unknown` compiles `game/` as a `cdylib`. The release profile uses `opt-level = "s"`, LTO, one codegen unit, `panic = "abort"` and `strip`. The result is about 234 KB raw, 81 KB brotli.
2. The module has **no imports**. It exports a small C ABI (`#[no_mangle] extern "C"`, see `game/src/api.rs`), so JavaScript instantiates it with `WebAssembly.instantiateStreaming(fetch('game.wasm'), {})`. That's why neither wasm-bindgen nor wasm-pack is needed.
3. Data crosses the boundary through linear memory:
   - **Every frame**, JS writes a 16-float input block, calls `lt_frame(dt)` once, and reads a depth-sorted render list of 8 floats per drawable.
   - **Rare events** (a door, a reward) and UI commands (`wardrobe set hat cap_red`) travel as short UTF-8 text through an inbox/outbox buffer.
4. `tools/build.sh` then:
   - copies `web/` into `dist/` and adds `game.wasm` (run through `wasm-opt -Oz` when available);
   - writes a content hash and the full precache list into `dist/service-worker.js`;
   - pre-compresses text and wasm files to `.gz` and `.br`.

The same crate also builds as an `rlib`, so all game logic is unit-tested natively with `cargo test`.

## Project layout

```
game/                      Rust core (no dependencies)
  src/core/                game_state, game_loop (fixed 60 Hz step), event_system, time_manager, commands
  src/world/               map, shapes (collision geometry), collision, navigation (A*), camera, depth_sort
  src/character/           player, animation, wardrobe (incl. boy/girl body + presets), movement (4 directions)
  src/npc/                 npc, behaviour (state machine), dialogue (topic choice)
  src/activities/          cooking, serving (cafe), puzzles (learning), interactions
  src/education/           learning categories, difficulty levels, progression/rewards
  src/rendering/           renderer (culling, interpolation, render list), sprites (ABI), animation (effects)
  src/persistence/         save (versioned, checksummed), settings
  src/data.rs              parsers for web/assets/data/*.txt
  src/api.rs               the WebAssembly C ABI
web/
  index.html, service-worker.js, manifest.webmanifest
  styles/main.css
  scripts/main.js          boot, loop, events, autosave, offline/update handling
  scripts/engine/          wasm bridge, renderer (Canvas 2D), sprite cache, input
  scripts/ui/              menu, HUD, settings + parents' area, wardrobe, cooking, puzzles, dialogue, book, map, rewards
  scripts/art/             approved raster art, atlas metadata, wardrobe layers and dynamic compositors
  scripts/audio.js         Web Audio mixer, music, effects and NPC dialogue playback
  scripts/soundscape.js    Recorded animal calls, location ambience and spatial emitters
  scripts/i18n.js, storage.js
  assets/data/             scenes/*.txt, props, npcs, recipes, wardrobe, rewards, dialogue.json
  assets/localisation/     en.json, id.json
  assets/sprites/ui.svg    UI icon sprite
  dev/                     art galleries, collision & scale lab (lab.html + scenes/lab.txt), audio bench, browser test page (not shipped)
tools/                     build.sh, serve.mjs
deploy/                    Caddyfile, nginx.conf
docs/                      ARCHITECTURE.md, CHARACTERS.md (sprite spec), WORLD_SCALE.md (scale, bounds, collision), PERFORMANCE.md, PHASES.md
```

## Content is data

| To add… | Edit | Rust changes |
|---|---|---|
| a recipe | one line in `assets/data/recipes.txt` + `recipe.<id>` in each language | none |
| a reward or milestone | one line in `assets/data/rewards.txt` | none |
| a prop or furniture | a `kind` block in `props.txt` (visual box, collision shapes, use zone), a painter in `art/environment.js` | none |
| a scene object, collectible or map place | a line in `assets/data/scenes/*.txt` | none |
| an NPC line or branch | `assets/data/dialogue.json` + localisation keys | none |
| a clothing item | `wardrobe.txt` + a layer painter in `art/characters.js` | none |
| a language | `assets/localisation/<code>.json`, add the code to `LANGUAGES` in `scripts/i18n.js` | none |

All text, including subtitles, instructions and accessibility labels, comes from the localisation files. The `_voice` map matches NPC speech by character ID and dialogue key, for example `emma.dlg.emma.greet.1`. Production builds cache the bilingual clips for offline use and decode them when played. Recorded Phase 9 activity prompts and completion lines can be replayed in both languages. Other general narration uses an available local device voice. NPC dialogue and educational instructions also appear as text.

## Testing

| What | How |
|---|---|
| Rust unit tests: game state, movement, shape collision, A*, the collision lab (walk round / approach / depth / never stuck), NPC states, recipes, cafe loop, puzzles, progression, save validation, settings, long-session stability | `cargo test --manifest-path game/Cargo.toml` (88 tests) |
| Collision, scale and four-direction art lab | `/dev/lab.html` (overlays + "Run all" checks) |
| Browser integration: WASM init, canvas rendering, keyboard, tap and pointer input, localisation coverage in en and id, audio before and after a gesture, IndexedDB round trip, corrupted-save rejection, offline cache | Serve `web/` and open `/dev/tests.html`. The offline check runs when served from a build. |
| Approved art studio | Serve `web/` and open `/dev/art-studio.html` for turnarounds, animation, scale, props and the playable lab. |
| Audio Review Studio | Serve `web/` and open `/dev/audio-review.html` for the Phase 8 comparisons. Open `/dev/audio-review.html?stage=9K&voice=narrator` for the Phase 9K recordings or `/dev/audio-test.html` for the original sounds. See [the audit](AUDIO_AUDIT.md), [style guide](AUDIO_STYLE_GUIDE.md), [production manifest](web/dev/audio/metadata/production-manifest.json) and [licences](AUDIO_LICENSES.md). |
| Recorded soundscapes | Production loads the [soundscape manifest](web/assets/audio/environment.json) for wildlife recordings, location beds and spatial sources. The parents' settings show recording credits. |
| Art galleries | `/dev/gallery-env.html`, `gallery-characters.html`, `gallery-food.html`, `gallery-pictures.html` |
| Performance | Parents' area → "Performance numbers" overlay: FPS, frame times, WASM and JS memory, cache sizes. The console command `__littleTown.cmd('bench npcs 100')` adds wandering NPCs for load tests. See `docs/PERFORMANCE.md`. |

Offline check: build, load the site once, switch the browser offline (DevTools → Network → Offline), reload. The game boots and plays from the cache.

## Deployment (static files only)

1. `tools/build.sh`
2. Upload `dist/` to any HTTPS static host. There is no backend.
3. Use `deploy/Caddyfile` (automatic HTTPS) or `deploy/nginx.conf`. Both set:
   - `application/wasm`;
   - pre-compressed brotli/gzip;
   - `no-cache` for `index.html`, `service-worker.js` and the manifest, with short caching for everything else;
   - a single-page fallback;
   - a strict CSP with no external origins;
   - security headers.

**Updates:** a new build gets a new cache version. The new service worker installs in the background and waits; the parents' area shows "A new version is ready". Applying it reloads into the new version. Save data in IndexedDB is never touched by updates.

**Vercel:** Import the repository and keep the project root at the folder containing `vercel.json`, `tools/`, and `game/`. The committed configuration installs the build dependencies, compiles WebAssembly, and publishes `dist/`. Deploy the commit that contains `vercel.json` so Vercel uses these settings.

**Local HTTPS** (to test on a phone on the same network): create a certificate, e.g. with `mkcert`, then `TLS_CERT=cert.pem TLS_KEY=key.pem node tools/serve.mjs dist 8443`. `http://localhost` already counts as a secure context.

## Privacy and child safety

- No network requests other than the game's own files.
- No analytics, ads, accounts, chat, user-generated content, external links or location access.
- Progress stays in this browser's IndexedDB. The save holds only outfit choices, unlocked rewards, counters and settings: nothing personal.
- The parents' area is behind a multiplication question. It holds the learning level, narration, calmer motion, larger text, storage and offline status, updates, and "start over".
- Feedback is always encouraging. There are no scores, timers, streaks, failure screens, loot boxes or currency.

## Browser support

Any browser with WebAssembly, Canvas 2D and ES modules (Chrome/Edge 89+, Firefox 89+, Safari 15+). Features degrade gracefully:

- no Web Audio → silent;
- no speech voice for the language → subtitles only;
- no IndexedDB → the game plays but cannot keep progress, and the parents' area says so;
- no service worker → online only.

See `docs/PERFORMANCE.md` for what was measured and on which devices.

## Stage 8A gameplay review

Follow the [table interaction walkthrough](docs/INTERACTION_GUIDE.md) to carry the home apple to the bakery. The [Phase 8 plan](PHASE_8_PLAN.md) records the starting audit and stage boundaries. See the [test report](docs/TEST_REPORT.md), [performance measurements](docs/PERFORMANCE_REPORT.md) and [staging checklist](docs/RELEASE_CHECKLIST.md) for verification.

## Stage 8B gameplay review

Choose Garden on the map and talk to Mimi to try an illustrated help request. The [NPC behaviour guide](docs/NPC_BEHAVIOUR_GUIDE.md) covers the six resident routines, request flow and content authoring.

## Stage 9B gameplay review

Meet Leo in Mimi’s Garden and play the illustrated carrot activity. The [character guide](docs/CHARACTER_GUIDE.md) links the play walkthrough, directional animation review and bilingual voice samples for Leo, Grandpa Henry and Oscar.

## Stage 9C first harvest

Open **Mimi’s Garden** on the map, meet Grandpa Henry, grow and deliver a carrot, then cook with a second one. See the [farming guide](FARMING_SYSTEM.md) for the playable route and save behaviour.

Choose **Farmyard** on the map to give a hen, a duck and a sheep their own feed and fresh water. Collect eggs from the hen’s nest and play the three-animal sound-matching activity. [Farmyard play guide](FARMING_SYSTEM.md#care-for-the-farm-animals)

Choose **Willow Pond** on the map, talk to Oscar, and use the fish sign on the bank to cast a line. The Fish album in your book records each fish after you release it. [Willow Pond play guide](POND_SYSTEM.md)

## Stage 9F friendship and cooperative play

Choose **Playground** on the map to meet Noah and Amelia, or **Willow Pond** to meet Sophie. Invite a friend to walk with you, play together, and look for your shared memories in the book. [Friendship and playground guide](FRIENDSHIP_SYSTEM.md)

## Stage 9G picnic adventure

Talk to Amelia at the Playground to start **A Picnic with Friends**. Gather strawberries at the Farmyard, pack two fruit sandwiches at Benny’s Bakery, then share the basket at Willow Pond. [Adventure guide](ADVENTURE_SYSTEM.md)
