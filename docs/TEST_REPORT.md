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
