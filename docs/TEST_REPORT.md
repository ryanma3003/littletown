# Stage 8A verification

Release 693aeb0d2dc4 built successfully. Native Rust suite result was 89 passed, 0 failed. The new transfer test approaches the home table, picks up its apple, sets it on a bakery table, switches scenes twice and verifies that retrieving it leaves one owner. Existing tests cover doors, navigation, collision, depth ordering, serving, wardrobe and save recovery.

The final Chrome development suite passed 13 tests, including the new WASM tap-to-transfer scenario. The development-only service-worker check skipped as designed. The collision lab passed all eight checks. The separate built-release test installed the service worker, reloaded with networking disabled and fetched all 261 cached WebP assets successfully. Browser automation reported no console errors or exceptions. The automated transfer tests use the scene transition command between locations. The walkthrough in INTERACTION_GUIDE.md uses the normal doors.

Physical touch devices, Firefox, Safari, Edge, extended session stability, a full offline activity walkthrough and update migration from a previous installation remain unverified in this stage. A parent or designer should review hand alignment, approach feel and tabletop legibility on a small screen.

## Files changed for this stage

- Rust simulation and content dispatch in game/src/activities/interactions.rs, game/src/character/movement.rs, game/src/core/commands.rs, game/src/core/event_system.rs, game/src/core/game_loop.rs and game/src/core/game_state.rs.
- Content in web/assets/data/props.txt, web/assets/data/scenes/home.txt, web/assets/localisation/en.json and web/assets/localisation/id.json.
- Browser integration in web/scripts/main.js, web/scripts/engine/renderer.js and web/scripts/ui/cooking.js. Browser regression coverage in web/dev/tests.js.
- README.md, PHASE_8_PLAN.md and the Stage 8A documents in docs (GAMEPLAY_SYSTEMS, INTERACTION_GUIDE, NPC_BEHAVIOUR_GUIDE, EDUCATIONAL_CONTENT_GUIDE, CONTENT_SCHEMA, SAVE_SYSTEM, PERFORMANCE_REPORT, TEST_REPORT and RELEASE_CHECKLIST).
- Generated web/game.wasm and the static dist build. Existing art and unrelated working-tree edits were preserved.

## Stage 8B verification

Release 95acd3f3ec1c passed 91 native Rust tests. Two added scenarios exercise all six residents using the shipped scene definitions. One verifies arrival at each authored station and return to the home activity. The other checks accepting, setting aside and restoring a request, reaching a matching prop or handing over a dish, and a single completion event.

The browser development suite passed 13 checks and skipped its development-only service-worker assertion. The collision lab passed 8 checks. A separate headless Chrome run opened the actual conversation with Mimi, selected the illustrated help offer, accepted, opened and closed the HUD reminder, selected a garden carrot and verified the thank-you and cleared reminder. The harness supplied world taps through the game's input block. The built release reloaded under offline emulation and all 261 WebP resources were available. Chrome reported no runtime errors in this run.

The browser flow covered Mimi directly. The other five requests were verified in Rust. Physical touch behaviour, native speech availability and long-session performance still require device review.

Two fresh-profile Chrome runs also verified the Indonesian request flow. Declining Mimi's invitation left the request slot empty. Accepting it on a second visit, saving and reloading restored the carrot reminder with the prompt “Bisa temukan wortel di kebunku?” Setting the request aside cleared the slot. Both runs finished without reported browser errors.

## Stage 9A verification

The unchanged gameplay source built successfully as release `58dc602fda4b` in a temporary copy. Stage 9A added planning and baseline documentation.

| Check | Fresh result |
| --- | --- |
| Native suite | **100 passed, 0 failed.** Covers existing movement and doors, shape collision, navigation, animation, café cooking/serving, puzzles, harvest carry and transfer, requests, lessons, save validation and simulation stability. |
| Browser development suite | **14 passed, 0 failed, 1 skipped** in Chromium 158 at a 390 × 844 viewport. Passed WASM startup, rendering and shared art, input including pointer translation, both locale coverage checks, initial audio safety, character persistence, save round trip and corrupted-save rejection. The service-worker assertion skipped on the development origin. |
| Built release offline | A fresh profile installed all 908 entries in the versioned cache. With browser network emulation offline, the release reloaded into Home, fetched the local English and Indonesian Benny clips, and reported active decoded playback for each. The automated run reported no page exceptions. |
| Normal doorway and performance | A scripted movement key crossed the Home doormat into town. Settled frame samples, estimated art/PCM, WASM memory, input-to-simulation and cache sizes are in the [performance baseline](PERFORMANCE_REPORT.md#stage-9a-baseline). |

The browser run was headless desktop Chromium, including the narrow viewport. Physical touch, native Safari and Firefox, both-language listening review, full offline activity completion, update migration and 10-, 30- and 60-minute browser sessions were outside this baseline run. Existing Phase 8 audio validation remains recorded in the [audio audit](../AUDIO_AUDIT.md).

## Stage 9B verification

Release `0b87d7517f3b` built successfully. The [character guide](CHARACTER_GUIDE.md) describes the review controls and the playable route.

| Check | Observed result |
| --- | --- |
| Rust | **101 passed, 0 failed.** Added a point-and-walk encounter test for Leo, including the saved first meeting and Mimi’s request slot. The resident station test now checks all authored stations, including Leo’s walk and return. |
| Browser integration suite | **14 passed, 0 failed, 1 skipped** in headless Chromium 158. The skipped check expects a release service worker and is covered separately below. |
| Playable Leo encounter | Used the game map to walk into the existing garden, then clicked Leo on the canvas. In English, the invitation opened the illustrated choice, tomato produced the hint, carrot produced the success line, and corresponding recorded clips played. Closed the conversation and saved. [Gameplay capture](review/phase-9b-leo.webp) |
| Offline and touch | With the release cache installed and the browser offline, reloaded the save, switched to Indonesian and used emulated touch through the encounter at 390 × 844, DPR 2. Leo recognised a returning player, both choice pictures were available, the carrot choice worked by touch, and the Indonesian invitation, clue and success recordings played offline. The existing request slot stayed free. |
| Character and audio studio | Compared eight distinct walk frames at one anchor for each of four directions and all three characters. Each work animation changed visibly across sampled poses. Used the Audio Review Studio to start the English and Indonesian greetings for all three candidates. All 26 MP3s decoded successfully as 24 kHz mono. The browser reported no page exceptions. |

Casting, native-language pronunciation, animation feel on a physical device and extended performance await review. The release played on a desktop browser and an emulated touch viewport.

### Stage 9B motion revision

Release `5ac03dc75353` built successfully. **101 Rust tests passed.** Chromium’s development suite reported **15 passed, 0 failed, 1 skipped**, with the separate release run covering service-worker installation and offline play. The new browser assertion checks side-view stance compensation against the 80-unit/sec movement rate and visible lower-body changes in all four directions for all three characters. An additional render check observed sixteen distinct full-body samples in every direction.

The English garden flow reached the tomato hint and the carrot success response. The Indonesian touch flow reached the recorded success line after an offline reload. All three studio greetings started in both languages. Chromium reported no page exceptions. [Walk-cycle capture](review/phase-9b-walk-cycles.gif)

### Stage 9B profile and gait follow-up

Release `22ac0f0ef0ee` passed 101 Rust tests and 15 Chromium development checks. The development service-worker check skipped as expected. The release run completed the English garden activity and the Indonesian touch flow after an offline reload. Inspected the revised profiles and gait in the Art Studio. The walk test now also bounds head movement during each side-view stride. [Updated walk cycles](review/phase-9b-walk-cycles.gif)

## Stage 9C verification

Release `24e2a56729be` built successfully. **104 Rust tests passed**, including v1 migration, the first-harvest adventure, and the ownership of a carrot through the basket, a table and cooking. The Chromium development suite recorded **15 passed, 0 failed, 1 skipped** with no page exceptions. The development service-worker check is covered by the separate release run.

In the release browser run, Grandpa Henry offered My First Harvest, the plot advanced to a sprout, and IndexedDB restored that sprout after an offline reload. The recorded English instruction played offline. The player finished the plant, harvested the carrot, stored it in the basket, took it back and delivered it to Henry. The adventure completed and the vegetable soup recipe reward appeared. [Harvest screen](review/phase-9c-farm.webp)

In the home kitchen, a separate grown carrot survived closing the cooking panel after adding it to the dish. Reopening the panel and cooking it with a potato and tomato produced the recognised vegetable soup. Plating removed the original carrot from the save. The offline Indonesian play check reached the soil instruction and started Henry’s recorded clip. All 38 packaged English and Indonesian Henry recordings decoded successfully.

## Stage 9D verification

Release `dbd3d80c6e1f` built successfully. **106 Rust tests passed.** The farmyard tests exercise normal navigation to each pen, correct and incorrect feed, one-time eggs, save restoration, and all three recognition rounds. The Chromium development suite reported **15 passed, 0 failed, 1 skipped**. The skipped service-worker check was covered on the installed release.

In the browser, the map led to all three pens. A wrong feed gave a retry, and the correct food and water worked for the hen, duck and sheep. Both eggs were collected, and the recognition activity finished after one round for each species. The hen, duck and sheep playback controls were exercised. The new hen MP3 decoded as 24 kHz mono.

The installed release booted with its local HTTP server stopped. In Indonesian, the player reached the farmyard, fed and watered the hen, collected one egg and saved. After another offline reload, the care marks and one collected egg were restored. The player collected the remaining egg and used the hen sound control without reported browser errors.

The release precaches 960 files. Its raw package grew by 38,552 bytes from the reviewed pre-9D build `315e8000ecef`. The care card allocates one 720 × 416 canvas, about 1.14 MiB at four bytes per pixel. Extended sessions and physical-device listening are separate review checks.

## Stage 9L integration

The Apple-silicon macOS runs used Chromium 158 via the in-app browser. The final regression suite used staging package `0df648309684`. The historical upgrade and endurance runs used `0e6f3df372b0`, which preceded the Follow Noah gesture adjustment.

| Check | Observed result |
| --- | --- |
| Native regression suite | 118 passed. Includes fishing release and cancellation, farm ownership and migration, cooperative play, and one-time adventure completion. |
| Desktop production browser suite | 27 automatic checks passed with no skips. Three additional gesture-triggered audio checks passed. The suite covers 14 named destinations, all seven building doors, the six Stage 9J stations, Market Morning, the Nature Trail, Hazel’s books, Toby’s workshop, the nine Phase 9 residents’ directional poses, and the raised-hand cue in Follow Noah’s reduced-motion mode. |
| Historical save | Exported a real version 1 fixture from Phase 8 commit `3b0e253`. Confirmed the existing character and outfit, bunny sticker, Mimi’s active request, and Indonesian preferences after migration. |
| Interrupted and completed update | Installed the historical build, served the new worker with its WASM temporarily unavailable, and observed the candidate fail installation while the old build stayed active. Reinstating the WASM let the new worker wait for approval. Applying the update loaded the same save in version 2. |
| Offline launch and playback | After stopping the historical-update server, the new build launched in Indonesian and opened the saved Mimi reminder. The release cache contained all locale voice paths and soundscape files. English and Indonesian audio playback and cancellation passed in the release browser fixture. The final package also reopened from cache with its server stopped. |
| Touch, keyboard, and accessibility | The browser suite exercised touch pointer events, keyboard movement, modal focus restoration, narrated prompts, and picture cues when muted. A separate 390 × 650 CSS pixel production preview exercised the character creator, the laundry station, replay, and keyboard sorting. Physical-device testing remains open. |

The audio files passed a full decoder check for all 132 Stage 9K recordings and eight farm and trail recording variants. This verifies readability of the audio. Native-language listening review remains open.

The final package uses the full gesture in Follow Noah and selects a raised-hand frame for reduced motion. Both animation checks passed in the production browser suite. Native Safari coverage remains open.

The sustained run recorded 10-, 30-, and 60-minute checkpoints using live animation frames and scripted inputs. The earlier fixture logged 12 scenario timeouts around background suspension and resumption. The maintained fixture now pauses scenario deadlines while the game loop is suspended. The measured run resumed and reached minute 60 with no further timeouts. [Performance report](PERFORMANCE_REPORT.md)
