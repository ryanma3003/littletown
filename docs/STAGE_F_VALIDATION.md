# Stage F integration and validation

The release build uses 261 WebPs for the approved scene artwork, pictures and NPC turnarounds. Multiple representations of an item share the same image resource. Source PNGs and developer review sheets stay outside the release. The ten NPCs use directional atlases and runtime motion. Their turnaround approvals covered standing views. Work accessories, walking, seating and small animated prop effects are runtime adaptations.

The playable child still uses the pre-existing wardrobe rig. Theo and Mia’s locked PNG turnarounds and idle/walk strips are available in the art studio. The approved character sheets depict fixed outfits; the live wardrobe supports independently selected garments and body details. Free-form cooking continues through the existing dish compositor, while matching finished recipes use approved paintings.

## Gameplay, art and offline checks

- All 88 Rust tests passed. The suite covers building entrances, tree-trunk clearance, approaches, depth ordering, reachable paths, interaction and save behaviour.
- Chromium passed 12 browser integration tests, including decoded-image alias sharing, touch mapping, keyboard movement, wardrobe persistence, localisation and save recovery. The development page skips its service-worker assertion.
- The release was separately installed and reloaded with Chromium networking disabled. The service worker controlled the reloaded game and all 261 WebP requests succeeded offline.
- The playable collision lab passed all eight checks. The studio displayed all 12 characters. No browser exceptions or console errors were recorded in this run.

## Before and after

The baseline was a copy of the existing release taken before editing. Both runs used isolated headless Chromium profiles on the same Mac, a 390 × 844 CSS-pixel mobile viewport and device pixel ratio 2. The game loop ran while the harness moved the child to fixed points in each scene. Samples are one-second windows after a 2.4-second settling interval. Results describe steady-state rendering in this test environment. Physical phone, Safari, Firefox and long-session GPU behaviour remain unmeasured.

| Scene | FPS before / after | Draw and HUD CPU, ms before / after | Accounted texture memory, MiB before / after | Decoded source images, MiB after |
|---|---:|---:|---:|---:|
| Home | 60.0 / 60.0 | 0.13 / 0.09 | 8.47 / 10.88 | 2.56 |
| Town | 60.0 / 60.0 | 0.30 / 0.24 | 26.33 / 32.59 | 5.53 |
| Bakery | 60.0 / 60.0 | 0.13 / 0.26 | 11.76 / 14.94 | 3.43 |
| School | 60.0 / 60.0 | 0.16 / 0.15 | 12.14 / 15.58 | 3.67 |
| Clinic | 60.0 / 60.0 | 0.18 / 0.08 | 12.18 / 16.20 | 4.13 |

The memory calculation uses the dimensions of successfully decoded images and allocated sprite, backdrop and ground canvases at four bytes per pixel. It excludes browser-internal copies, GPU driver overhead and the display framebuffer. The additional source-image memory peaked in the sampled town scene. The bakery showed the largest increase in draw and HUD CPU time in this short comparison. The frame rate stayed at the 60 Hz display ceiling.

## Review controls

Serve `web/` with `node tools/serve.mjs web 8080` after building. Open `/dev/art-studio.html` for five directions, player animation previews, enlarged facial inspection, a common baseline, environment comparisons and gameplay-size rendering. Open `/dev/lab.html?run` for the playable test yard and checks. The lab can show the core navigation grid, ground anchors, collision shapes, interaction zones, visual bounds and sort lines.

Run `cargo test --manifest-path game/Cargo.toml` for the native suite and `bash tools/build.sh` to generate the release in `dist/`.
