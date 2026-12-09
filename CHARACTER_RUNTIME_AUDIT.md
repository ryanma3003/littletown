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

## Stage 10A · Equipped clothing through activities

Rust already stores the equipped items in `Game.outfit`. Wardrobe commands update it, and save import validates the restored slot IDs against the catalogue and unlocked rewards. The visible costume change came from the Canvas renderer. For an exact starter preset, idle, walk, portraits and swings could draw a whole-body bitmap. Actions such as fishing and carrying used the articulated wardrobe. Theo’s bitmap has a blue jacket where his saved preset specifies the sun tee. Mia’s bitmap has a pink pinafore where her preset specifies a striped tee and skirt. Changing a single slot such as the hat could therefore change the entire visible costume.

Gameplay now paints the saved slots with the existing directional clothing layers and illustrated heads in all player poses. The swing uses the same hip-anchored seated rig as other front-facing seats. World and activity views read one immutable snapshot of the Rust outfit, refreshed on boot after save restoration and on the core’s outfit event. Fishing rods, held produce and toys, dishes and balls are drawn as activity props. They require no wardrobe writes. Existing save versions and item IDs still apply.

The original full-body strips remain available as art references. They do not contain interchangeable garments. Starter locomotion now shows the catalogue outfit on the same breathing and four-frame walking rig already used for customised outfits. Reproducing the baked jacket or pinafore exactly across poses would require registered garment art. No new clothing assets were introduced.

### Gameplay and verification

[Animated pond capture of Theo and Mia](docs/review/phase-10a-fishing.gif). Both characters wore a mint hoodie, red cap and yellow boots with their respective bottoms. Each was saved, reloaded in Chrome, moved in town, and used the fishing spot and its rod and cast controls. The capture pairs the two live pond canvases from cast into waiting.

- All 118 Rust tests passed. The browser integration suite passed 27 checks, including legacy save recovery. Its development-server offline check skipped by design.
- A new pixel regression reads the two real starter presets from WASM, equips only the red cap, and compares the visible lower garments before and after. It covers every frame of all 11 standard animations in four directions plus cast, ball, seated, slide and seesaw poses. The previous build failed on Theo’s first idle frame. The corrected build passed for both bodies.
- The art and navigation lab passed eight of nine checks, including directional animation and clothing bounds. Its existing prop-bounds check reports one-world-unit differences for picnic_fruit and pond_picnic. Stage 10A did not modify those props or their bounds.
- Static build 54e65c0904ba loaded under its service worker. At a 390 × 844 mobile viewport, Mia wore the sun dress and red cap in the bakery. After disabling the network and reloading, Play opened the home scene with all saved wardrobe slots intact. The directional head template also loaded offline.
- In headless desktop Chrome at 720 × 560 and DPR 1, 180 animation frames in the home scene averaged 60.1 FPS before and 60.3 FPS after. The renderer accounted for 7.58 MiB before and 7.55 MiB after across decoded art and sprite, ground and backdrop canvases. These short samples exclude browser and GPU overhead. Physical mobile hardware, long-session memory and sustained 30 FPS fallback remain unmeasured in this stage.

## Stage 10B · Wardrobe expansion

Theo and Mia can each wear the same 12 new catalogue pieces. The wardrobe offers them immediately and includes English and Indonesian item labels.

| Use | New pieces |
|---|---|
| Everyday | Daisy T-shirt |
| Garden | Gardening smock, field trousers, garden neckerchief |
| Pond | Fishing vest |
| Bakery | Baker’s apron, chef’s hat |
| Rain | Coral raincoat, puddle boots |
| Bedtime | Starry pyjama top and bottoms, bedtime slippers |

All pieces use the existing Canvas character rig and wardrobe icon painters. The apron, hat and neckerchief reuse fitted resident art. Pockets, buttons, cuffs and knee patches follow the articulated body and limbs. No additional runtime image or audio files were needed. The [animated wardrobe review](docs/review/phase-10b-wardrobe.webp) shows both children walking and casting in six outfit combinations.

### Validation

- 118 Rust tests passed. The browser suite passed 28 checks. Its development-server offline check skipped, and the release was tested separately.
- The new regression equipped every piece on both bodies, rendered its icon, and round-tripped the outfit through WASM save export/import. It checked the pixels changed by each garment over all four walk frames in each direction, across 384 samples. The existing animation and garment bounds checks passed. The lab still reports the two Stage 10A picnic prop bounds discrepancies.
- In the wardrobe UI, selecting the coral raincoat updated the equipped top. In mobile-sized Chrome, static release 22c2a2eea756 restored the coat and boots after saving in the bakery and reloading offline.
- A 180-frame home-scene sample in desktop Chrome at 720 × 560 and DPR 1 measured 60.1 FPS with the rainwear equipped. After previewing both children, the renderer accounted for 8.49 MiB across decoded art and canvases. Stage 10A measured 60.3 FPS and 7.55 MiB with a different outfit and warmed asset set. These are short desktop samples. Physical-device performance and total process memory were not measured.

## Stage 10C · Clothing adventures

The wardrobe’s gift tab lists five adventures in English and Indonesian. Each card names the activity and its reward. Tapping a locked garment also displays its requirement. Children earn the new colourways and field hat through the existing milestone system. They can then equip them in the usual wardrobe slots.

| Adventure | Completion | Reward |
|---|---|---|
| Little Farmer | Harvest a vegetable at the farm | Field hat |
| Pond Explorer | Catch, identify and release one fish | Reed-green fishing vest |
| Junior Chef | Prepare and serve two meals to bakery guests | Plum baker’s apron |
| Sharing Is Caring | Deliver the first harvest to Grandpa Henry or the produce basket to Mrs. Clara | Berry scarf |
| Rainy Day Adventure | Finish the library’s lantern story and find the umbrella | Lemon raincoat |

The sharing and rainy-day goals use existing playable activities. General-purpose gifting and live weather belong to later stages. The five rewards reuse existing articulated garment art. All twelve Stage 10B pieces remain available. New quest text uses the existing narration fallback, with no new voice recordings.

The existing save format records earned clothing independently of equipped slots. On import, the game credits milestones supported by saved activity progress, including recorded harvest deliveries. Earlier play that left no saved evidence cannot be reconstructed.

### Validation

- 119 native Rust tests passed, including reward checks at successful harvest, delivery, fish release and meal service, and a save migration test covering all five rewards.
- 28 browser integration checks passed. The development suite skipped its release-only offline check.
- In a separate mobile-sized Chrome run on static build 245b7c2728f9, the core rejected the locked lemon raincoat. Completing the eight lantern story actions unlocked it and preserved the equipped outfit. After a network-disabled reload, the wardrobe showed all five adventures and marked Rainy Day Adventure as earned. Selecting the coat explicitly equipped it.

## Stage 10D · Produce gifting

Theo and Mia can give apples, carrots, tomatoes and cabbages to Sophie, Noah, Amelia, Grandpa Henry and Mrs. Clara. Open a conversation, choose **Give a gift**, pick one piece of produce and confirm. The child and resident reach toward each other, the resident responds, and one item is deducted. The two apple-bearing trees in town now support harvesting. Existing First Harvest and market deliveries still use their original interactions.

The picker reads the held item, ordinary basket stock and grown-carrot basket stock from Rust. A gift uses matching held produce first, then ordinary basket stock, then a grown carrot if needed. Quest-reserved groceries stay with their adventure. A successful handoff advances Sharing Is Caring and saves progress. Cancelling, leaving or reloading before completion discards the offer. Repeated completion commands cannot consume a second item. Saves now optionally record held loose produce using stable crop IDs.

The handoff reuses the articulated passing pose and existing produce art. Clothing and equipment stay separate. Reduced motion uses two poses. Each recipient has English and Indonesian response text with the existing narration fallback. No new bitmap assets or recorded voice clips were needed.

### Validation

- 121 Rust tests passed, including cancelled and repeated offers, empty stock, recipient changes, held and basket inventory, grown carrots, quest credit, and save restoration. The browser integration suite passed 28 checks and skipped its development-server offline check.
- In mobile-sized Chrome, Theo and Mia each picked an apple, approached Sophie, cancelled at confirmation, then gave the apple. The verified results included one deduction, one quest increment, their equipped outfits intact, and offline reloads. [View the two handoffs](docs/review/phase-10d-gifting.gif).
- On final static build 1e82a246ceee, Mia harvested a carrot, gave it to Mrs. Clara with Indonesian text and reduced motion, and reloaded the result offline. These checks used desktop Chrome mobile emulation. Physical phone and long-session performance testing remain open.

## Stage 10E · Day and night

A town day takes 30 minutes of active play by default. Parents can choose 10, 30 or 60 minutes. Rust advances the clock during interactive world play and pauses it during menus, blocking activities and transitions. The browser stops the loop when hidden. The home bed advances the clock to morning during the sleep fade. Time changes leave outfits and quest availability alone.

The optional save record `day_clock` stores millionths of a cycle. Older saves start in the morning. The clock requests a checkpoint about every 30 seconds during play, and menu and page-hide saves capture the current phase. The renderer reads header slot 11 and blends morning, daylight, sunset and night over the outdoor scene. Windows and lamps use the existing prop depth order. The moon and stars appear in the northern sky. Interiors keep their regular lighting. The location label includes the phase in English and Indonesian where the HUD has space.

Night reuses the wind recording with frog and leaf accents. The existing soundscape handles crossfades and indoor audio. The lighting uses Canvas shapes over approved artwork and requires no additional textures or recordings.

### Validation

- 123 Rust tests passed, covering clock progression, pause, wraparound, sleep, save restoration and invalid clock records. The development browser suite passed 28 checks and skipped its release-only offline check.
- [Four gameplay captures](docs/review/phase-10e-daylight.webp) show the bakery and library during an accelerated cycle. The capture used a one-minute test setting. A separate check at the streetlights confirmed the lamps lit at night.
- Static build `98d91132dd2d` switched from the town ambience to the wind bed at night. The menu held phase 0.826704. With networking disabled, Chrome reloaded at 0.826712 after one playable frame with the same outfit, 30-minute setting and Indonesian label “Rumah · Malam”.
- In headless Chrome at 390 × 844 and DPR 2, settled town-square samples reached 60 FPS during both day and night, matching the [Stage 9A baseline](docs/PERFORMANCE_REPORT.md). Mean draw and HUD time was 0.85 ms by day and 0.47 ms by night versus 0.64 ms in the baseline. Estimated WASM, art and decoded audio combined were 46.4 MiB and 50.9 MiB versus 42.2 MiB. The samples shared warming caches. These one-second readings exclude browser overhead, GPU memory and native audio decoding. Physical-device, sustained memory and low-end fallback testing remain open.

## Stage 10F · Clear and rainy weather

Parents can choose Automatic, Clear or Rainy in English or Indonesian. Automatic weather starts with four minutes of clear play followed by two and a half minutes of rain, then repeats. The schedule pauses during overrides, menus, blocking activities and inactivity. Sleeping changes the day clock independently. Optional save records preserve the weather selection and elapsed ticks. Older saves start clear in automatic mode.

Rain covers both watering steps for exposed farm seeds and sprouts, including seeds planted during a shower. The outdoor plots also receive rain while the player is indoors. Players inspect and harvest the carrot themselves. The ten outdoor residents walk to individual shelter spots around trees and the clinic and return to their routines when skies clear. Conversations and following companions take priority. The rainwear hint uses the existing subtitle and narration system once per shower. Players choose their own clothing.

The town renderer uses up to 192 rain streaks and 62 ground impacts, with smaller limits on low quality and static effects for reduced motion. Water tiles show expanding rings. Rooms keep their existing ambience and have no rain graphics. The outdoor rain loop uses a nine-second crossfaded, filtered excerpt from ジダネ’s public-domain [Rain.ogg](https://commons.wikimedia.org/wiki/File:Rain.ogg). The 71 KiB MP3 loads through the existing ambience system and ships with the offline cache. The suggestion uses the narration fallback. No dedicated voice recording was added.

### Validation

- 126 Rust tests passed. Checks include both watering stages, planting during rain, indoor watering, pause, weather wraparound, save restoration, invalid settings and all ten residents reaching their shelter tiles. The development browser suite passed 28 checks and skipped its release-only offline check.
- [Four pond captures](docs/review/phase-10f-weather.webp) show clear and rainy conditions during daytime and nighttime on static build `2971cb079b79`. The run used an accelerated day and explicit weather selections. Both languages displayed the suggestion. Home stayed dry with room ambience. With networking disabled, Chrome restored the weather and outfit and played the rain loop again outdoors.
- Settled town-square samples at 390 × 844 and DPR 2 in headless Chrome measured 60 FPS in both conditions. Mean draw and HUD time was 0.77 ms clear and 0.87 ms rainy, compared with 0.47 ms in the Stage 10E night sample. Estimated WASM, art and decoded audio combined were 73.6 MiB clear and 68.6 MiB rainy versus 50.9 MiB in Stage 10E. This run warmed caches at a larger viewport before switching to mobile size. The one-second samples exclude browser and GPU overhead. Physical devices, sustained memory use and low-end fallback remain for integration testing.

## Stage 10G · Integration and release validation

The final local release is `b27c2c2d8901`. The static build contains 1,275 files totaling 31,083,306 raw bytes, including 424,468 bytes of WebAssembly. The release build generated compressed assets. No new artwork or recordings were needed for this stage.

### Fixes and regression checks

- Entering town expanded WASM memory from 1,245,184 to 1,310,720 bytes and detached the old 16-float input view. The JS bridge now restores views after commands and save operations, so the first tap after a scene change reaches Rust.
- A new browser regression plays both characters through a rainy nighttime planting, harvest, cancelled gift, confirmed gift to Mrs. Clara, repeated confirmation and reload. It checks the first tap, single deduction, sharing reward, outfit and both clocks.
- The picnic fruit and pond picnic visual rectangles now match the existing sprite bounds. All nine visual, collision and animation lab checks passed. All 126 Rust tests and 29 development browser checks passed. The development suite skipped its release-only service worker check.
- Chrome upgraded the previous local build through the waiting service worker, preserved the rainy setting and retained a single 1,275-entry release cache including the rain recording. Theo in English and Mia in Indonesian harvested carrots, cancelled and then completed gifts to Mrs. Clara. Both offline reloads preserved the coral raincoat, gift credit and scarf unlock with empty hands. Mia's handoff also ran offline with reduced motion.

### Performance

The old eviction threshold of 24 chunks exceeded the town's 20 chunks. The renderer now budgets 18 MiB for high-quality ground canvases and 8 MiB for low quality, with room for the visible set on wide screens. It discards the least recently used offscreen chunks first.

| Mobile-sized Chrome check | Before | After |
| --- | ---: | ---: |
| Peak cached ground in four high-quality town sweeps | 37.06 MiB | 16.68 MiB |
| Peak tracked memory in the same sweeps | 94.45 MiB | 74.99 MiB |
| Peak tracked memory in four low-quality sweeps | — | 32.42 MiB |

The sweep sampled ten locations per lap at 390 × 844 CSS pixels and DPR 2. It retained the same town renderer between locations to measure cache growth. On the final release the rainy square reached 60 FPS with 0.75 ms mean draw and HUD time. The [Stage 9A baseline](docs/PERFORMANCE_REPORT.md) recorded 60 FPS and 0.64 ms at the square. Injecting 50 ms frames triggered automatic low quality at DPR 1. Five subsequent one-second samples under Chrome's 4× CPU slowdown measured 60 FPS each.

An accelerated hour covered two 30-minute day cycles, all four lighting and weather combinations, 60 location changes and six saves. The test advanced four 250 ms core frames per simulated second and rendered every fourth frame. Tracked memory at 10, 30 and 60 simulated minutes was 66.71, 61.95 and 62.27 MiB. The sampled peak was 77.77 MiB and WASM stayed at 1.625 MiB. The equipped outfit survived all checkpoints.

Tracked memory sums WASM, decoded art, sprite and ground canvases, backdrop and decoded audio. JS heap, browser overhead, GPU allocations and native media buffers are outside this estimate. The accelerated run and CPU throttling leave real-time hour-long playback and physical low-end phone performance unverified.
