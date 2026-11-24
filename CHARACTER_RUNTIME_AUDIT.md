# Phase 8B.1A · Character runtime audit

## Why the earlier integration failed

The player render command in `web/scripts/engine/renderer.js` passes the saved outfit, direction, animation and frame to `paintPlayer`. Before this correction that function always called `resolveLook → rigFor → paintPlayerRig`. The legacy head, hair, body, garments and limbs were drawn with Canvas paths and procedural transforms, then baked into the sprite cache. The creator and wardrobe previews called the same painter. A correct boy body identifier therefore still selected the old drawing.

The approved Theo art has independent profile drawings and an illustrated SVG source rig in `concept/characters/src/boy.mjs`. Its export pipeline already produced two breathing frames and four walking frames per direction. Each walking strip contains separately posed limbs. The right-knee plaster and profile hair are drawn per view. The previous export copied player WebPs only to `web/dev/player-art`. The studio loaded them directly. The release builder excludes dev, and the ordinary player painter had no lookup for those assets. Clearing browser caches or resetting a save cannot connect those paths.

The NPC branch does load redesigned artwork. Its source rectangles select one of five static views. Walking shifts the complete image vertically, and some front/back frames split and stretch the bottom portion. Activity transforms tilt the illustration or draw a prop over it. The legacy procedural NPC rig is a fallback. A directional view index supplies no temporal arm or knee poses.

## Simulation and rendering contract

Rust Mover resolves navigation and collision. The game loop feeds movement status and elapsed time to Player::update_anim. AnimState chooses walk or carry-walk, returns to idle when movement stops, and supports timed interaction poses. Its walk table advances four frames at eight fps. The ordinary speed is 150 world units per second. This clock matches the existing fixed-speed cycle but is not distance-driven at partial speed or on partial collision steps.

The renderer sorts the whole player at its ground position. Its cached 64 × 98 bake box uses anchor (32,92). The independent collision radius is 10. The approved source frame measures 296 × 613 with anchor (148,603). The prototype places that anchor at the simulation feet, using a single uniform scale. The carried dish is separately placed using the legacy carryPoint. Its hand alignment requires a carry pose.

## Stage 8B.1B review build

The gameplay painter, creator, wardrobe preview and player portrait now resolve Theo's production art. Eight WebP strips ship under web/assets/art. Decodes share the existing 10 MiB raster cache. Frame canvases reuse the renderer's existing bounded cache and repaint after decode. The release build enumerates these production paths for its content-hashed offline precache. Neither loading nor the lab writes a save migration.

The studio compares the original rig and the runtime painter. It offers four directions, playback speed, pause, single-step and travel. The lab walk link drives normal directional input against the real simulation. The in-place proof shows the existing four illustrated contact/passing poses. This is a four-frame prototype with rigid illustrated leg groups. It still needs visual approval of stride length, knee flexion and contact timing.

## Missing production assets and remaining checks

Theo's shipped frames bake his approved jacket, shorts, socks and shoes into the moving parts. They do not supply interchangeable wardrobe layers, alternate hairstyles, or dedicated carried-item, seated, wave and interaction poses. Those states currently show his idle or walking artwork. Existing outfit choices remain in the data but their alternatives are not displayed on this prototype. The approved source rig provides a starting point for registered per-garment, expression and attachment layers. The studio has no per-joint overlay for baked frames.

The game-yard recording and in-place loop are in docs/review. Rust tests passed (91). Sustained browser memory, before/after frame times, offline reload and save round-trip were not measured in this pass. The current source change is for approval and has not been deployed.

Review Theo before extending the approach to Mia. Subsequent approved stages cover one NPC activity prototype, the remaining NPCs, interactive objects and final integration.


## Stage 8B.1G integration

The release uses the approved Theo and Mia idle and walk sheets for their starting outfits. Custom outfits and action poses combine the illustrated head layers with the articulated wardrobe body. Hair, face, clothing, and carried items follow the selected view. The studio comparison uses each character’s starting outfit.

Release `c848a0a67c18` passed 94 native tests, 14 browser integration tests and nine collision and artwork lab checks. The lab waits for the registered images to decode before comparing directions, frames, garment bounds and ground contact. The studio showed all 12 characters. The development browser suite skips its service-worker check. A separate release test reloaded the game offline and fetched all 279 WebPs and eight wardrobe head templates. The wardrobe UI changed the preview and retained the selected shirt after saving and reloading.

The following short samples compare the existing release `ee3aade44f3e` and the integration build in isolated Chrome profiles on the same Mac, using a 390 × 844 viewport at DPR 2. Memory covers decoded images and allocated sprite, ground and backdrop canvases. Browser and GPU overhead are outside that accounting.

| Scene | FPS before / after | Draw time before / after (ms) | Accounted memory before / after (MiB) |
|---|---:|---:|---:|
| Home | 60.0 / 60.0 | 0.10 / 0.10 | 10.90 / 10.98 |
| Town | 60.0 / 60.0 | 0.26 / 0.21 | 32.23 / 33.84 |
| Bakery | 60.0 / 60.0 | 0.10 / 0.18 | 12.17 / 14.39 |
| School | 60.0 / 60.0 | 0.16 / 0.14 | 12.64 / 14.87 |
| Clinic | 60.0 / 60.0 | 0.09 / 0.10 | 13.26 / 15.49 |

The short runs held approximately 60 FPS in all five scenes. Physical phones, other browser engines and long-session memory behaviour still require device testing. Character and object motion recordings from the earlier stages are in `docs/review/`, including the hinged doors and alternating seesaw.

A same-origin update test saved a wardrobe change on the previous release, activated the rebuilt service worker and reloaded offline. The new cache replaced the previous one and the saved shirt persisted. During 12 alternating home and town visits, the final five town samples each held 5,660,328 decoded image bytes, 13 cached sprites and four ground chunks.
