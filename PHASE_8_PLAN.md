# Phase 8 audit and review gates

Stage 8A extends the existing Rust simulation, binary frame buffer and Canvas client. The audit below records the starting state. See docs/STAGE_F_VALIDATION.md for the previous release's measurements and the distinction between the live wardrobe rig and approved character sheets.

| System | Starting status | Evidence and work remaining |
|---|---|---|
| World, terrain, art loading, anchors, depth and collision | Complete for existing scenes | SceneRuntime builds geometry independently of sprite bounds. Preserve approved assets and layouts. |
| Input, navigation and approach | Contains known bugs | Pointer, stick, HUD and keyboard share the simulator. Immediate target activation can leave an older target pending. Partial routes give poor destination feedback. |
| Interaction and world state | Partial | Prop kinds select actions and zones. Timed states and collectibles exist. Surfaces need transferable contents. |
| Carrying and serving | Partial | Kitchen plates and cafe guests use Dish. Add reversible transfers and prevent accidental replacement. |
| Core events | Requires improvement | Frame-drained text events use an uncapped String. Bound backlog. |
| NPC behaviour and dialogue | Partial | Active-scene simulation, distance throttling, greetings, authored dialogue and cafe customers exist. Purposeful schedules and resumable requests need 8B. |
| Home and clothing | Partial | Outfit slots, presets, previews, routines and unlocks exist. Expand daily life and check directional alignment in 8C. |
| Cooking and cafe | Partial | Ingredient/container/step recipes and seating exist. Extend breakfast, serving and cleaning in 8D. |
| Outdoor play, clinic and creativity | Partial | Prop poses and care puzzles exist. Plant growth and a saved free-drawing canvas are missing (8E). |
| Education and difficulty | Partial | Category sessions, hints and level-aware choices exist. Extend memory and illustrated narration in 8F. |
| Progress and persistence | Partial | Rust serialises settings, outfit and progression. IndexedDB backs up saves. Extend versioned schema to location, requests and world objects in 8G. |
| Offline distribution | Complete for previous release | Static build generates a versioned precache. Repeat offline checks on each release. |
| Audio and localisation | Partial | Browser audio, bilingual strings and authored lines exist. Verify bundled essential bilingual narration in 8H. |
| Accessibility, camera, rendering and diagnostics | Partial | Viewport-scaled Canvas, camera bounds, quality budgets, lab and frame diagnostics exist. Device, accessibility and extended memory checks remain. |

## Stage 8A acceptance

Walk from spawn to an authored surface, pick up its food, change direction, place it on another surface, revisit the scene and retrieve the same contents. A new tap or hand action cancels a pending interaction. Occupied tables and occupied hands must preserve both items. Keep per-frame transfers out of the JS bridge. Regression risks include stale HUD state, drawing order, cafe seating, navigation near table legs and duplicate pickup events. Test these alongside the existing Rust and browser suites. Subsequent stages require separate human approval.

## Stage 8B review

Six residents now alternate between their existing activity spots and authored secondary stations. The dialogue UI offers optional illustrated requests, a narration replay and an exit. Five requests use existing world props and Benny receives a carried dish. The active request is restored by resident ID. The behaviour guide includes the playthrough and content format. Stage 8C remains subject to review.
