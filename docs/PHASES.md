# Development phases and acceptance status

Each phase was built on top of a working build and verified before moving on. Verification means automated Rust tests (`cargo test`), the in-browser test page (`web/dev/tests.html`), and play-throughs in headless Chromium (desktop 1280×800 and a 390×844 touch phone viewport).

| Phase | Delivered | Verified by |
|---|---|---|
| 1 Engine foundation | Rust crate with no dependencies and a C ABI; JS wasm bridge; fixed-step loop with interpolation; Canvas renderer; sprite cache; keyboard, pointer and joystick input; smooth clamped camera | `time_manager`, `camera` and `depth_sort` tests; browser tests for WASM init, canvas and input |
| 2 World | Five data-driven scenes (town 40×30 plus 4 interiors); tile collision with wall sliding; A* with fallback to the closest reachable tile; doors and doormats; fade transitions; parallax backdrop; flat-prop ground layer | `collision`, `navigation`, `map` and `data` tests; `starts_at_home_and_walks_out_into_town`; `tapping_a_building_enters_it` |
| 3 Characters | Player built from layers on a shared rig with 11 animations; 6 resident NPCs plus 4 cafe visitors; NPC state machine IDLE → WANDER → NOTICE_PLAYER → INTERACT → RETURN_TO_ACTIVITY with cooldowns and level of detail | `behaviour` tests (wander/return, notice once plus cooldown, freeze during dialogue, no noticing while a menu is open) |
| 4 Gameplay | Wardrobe (23 clothing items plus 24 appearance options); data-driven cooking (5 recipes, 4 containers, 3 steps, drag-and-drop or tap); cafe ordering and serving; branching dialogue; 10 collectibles; routines (sleep, snack, wash, play, rest …) | `cooking` and `wardrobe` tests; `full_cafe_loop_rewards_any_dish`; `collectibles_are_found_once`; browser play-through of cook → plate → carry → serve → reward |
| 5 Education | 7 categories (colours, shapes, counting/addition, animals and sounds and habitats, letters and words, everyday life, pet care); 3 parent-chosen levels; gentle growth within a level; hints, never failure | `puzzles` tests (every question well formed at every level, hints, counting/addition correctness, care order) |
| 6 User experience | Main menu, HUD, settings, language picker, parents' area behind a gate; English and Indonesian; synthesised audio with 4 volume buses and mute; narration with subtitles; touch controls; reduced motion and larger text | Browser localisation-coverage tests (every activity, dialogue and label in en and id); audio test before and after a gesture; screenshots |
| 7 Persistence | Versioned, checksummed save with backup and corrupted-save recovery; IndexedDB; service worker with versioned precache; controlled updates | `save` and `settings` tests; IndexedDB round trip and corrupted-save browser tests; offline reload of the built site; update flow (new version waits, applies on request, old cache removed, save kept) |
| 8 Optimisation | Culling, NPC level of detail, buffers with no per-frame allocation, bounded caches, low graphics mode, pause when hidden, measurement overlay and NPC bench | `docs/PERFORMANCE.md` |

## Final acceptance criteria

| # | Criterion | Status |
|---|---|---|
| 1 | Launches in a modern browser | ✔ Chromium verified; Firefox/Safari not yet run (see PERFORMANCE.md) |
| 2 | Move around the town | ✔ tap-to-move, keyboard, joystick |
| 3 | All six locations | ✔ Home, Town Square, Bakery & Cafe, Playground, School, Clinic (plus garden and pond) |
| 4 | Enter and leave buildings | ✔ walk into a door / tap the building; walk onto the doormat |
| 5 | Human and animal NPCs | ✔ Emma plus 5 animal residents plus 4 visitors |
| 6 | Customise clothing and appearance | ✔ 13 slots, live preview, saved |
| 7 | Prepare and serve meals | ✔ |
| 8 | NPCs respond | ✔ notice/wave, dialogue reactions, eating and thanks, heart bubbles |
| 9 | Educational mini-games playable | ✔ 7 categories × 3 levels |
| 10 | English and Indonesian | ✔ 509 keys each, coverage tested |
| 11 | Desktop and mobile controls | ✔ |
| 12 | Progress persists locally | ✔ IndexedDB, verified across reloads |
| 13 | Essential gameplay offline | ✔ verified with network emulation |
| 14 | No public chat or personal data | ✔ no network use beyond the game's own files; strict CSP |
| 15 | Memory and rendering measured | ✔ PERFORMANCE.md |
| 16 | Stable during extended gameplay | ✔ 4-minute browser soak plus the Rust long-session test; no memory growth |
| 17 | Modular, documented, maintainable | ✔ README, ARCHITECTURE, module headers |

## Known limitations and next steps

- **Real devices.** Firefox, Safari, physical phones and tablets still need a test pass.
- **Recorded voices.** None ship. The game uses speech synthesis where the device has a voice for the language, and always shows subtitles. Recorded clips can be added per language without code changes (`_voice` map).
- **Fonts.** The UI uses the system's rounded font stack; no font files are bundled.
- **Deploy configs.** `deploy/Caddyfile` and `deploy/nginx.conf` were written but not run, because neither server is installed in the build environment.
