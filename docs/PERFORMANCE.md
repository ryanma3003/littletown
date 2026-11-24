# Performance

[Stage F measurements for the illustrated release](STAGE_F_VALIDATION.md) include the mobile-viewport before/after comparison and decoded WebP memory. The measurements below describe the earlier procedural release.

## Earlier release

| Target | Budget | Measured |
|---|---|---|
| Initial download (compressed) | 5–10 MB | **0.28 MB gzip / 0.24 MB brotli** (48 files, 1.09 MB raw) |
| WebAssembly binary | — | 234 KB raw, 95 KB gzip, 81 KB brotli |
| Active memory | 50–100 MB | WASM linear memory 1.1–1.25 MB; JS heap 8–11 MB; canvas caches ≤ 36 MB (sprite cache capped at 40 MB high / 20 MB low quality) |
| Frame rate | 60 FPS | 60 FPS steady in every scenario below (vsync-capped) |

The download is tiny because nothing is shipped as images or audio files. All art is painted procedurally with Canvas 2D and baked into caches on first use, and all music and sound effects are synthesised with Web Audio.

## Measurements

Environment: Apple Silicon Mac (macOS, arm64), headless Chromium driven by automation, viewport 1280×800 at device pixel ratio 1, graphics quality "high". The numbers come from the in-game performance overlay (`App.trackPerf`, 1-second windows):

- **sim**: one `lt_frame` call, which runs the fixed-step simulation and builds the render list;
- **draw**: the JS time spent issuing Canvas 2D calls. GPU raster time is not included.

| Scenario | FPS | worst frame | sim / frame | draw / frame | render entries | WASM | JS heap | sprite cache | ground cache |
|---|---|---|---|---|---|---|---|---|---|
| Startup (home) | 60 | 18.6 ms | 0.022 ms | 0.11 ms | 13 | 1.13 MB | 8.2 MB | 2.1 MB (13) | 9.1 MB (4 chunks) |
| After visiting every location | 60 | 18.7 ms | 0.028 ms | 0.12 ms | 13 | 1.19 MB | 8.4 MB | 12.2 MB (68) | 9.1 MB |
| Town square, 6 NPCs | 60 | 18.6 ms | 0.041 ms | 0.16 ms | 26 | 1.19 MB | 10.9 MB | 14.7 MB | 13.6 MB (6) |
| Town + 50 extra NPCs | 60 | 18.6 ms | 0.060 ms | 0.15 ms | 40 | 1.19 MB | 11.1 MB | 15.6 MB | 13.6 MB |
| Town + 100 extra NPCs | 60 | 18.6 ms | 0.062 ms | 0.13 ms | 52 | 1.19 MB | 11.5 MB | 16.6 MB | 13.6 MB |
| Town + 200 extra NPCs | 60 | 18.2 ms | 0.063 ms | 0.15 ms | 83 | 1.25 MB | 10.7 MB | 16.8 MB | 13.6 MB |
| After a 4-minute soak (43 map trips, repeated building entries) | 60 | 18.7 ms | 0.033 ms | 0.12 ms | 13 | 1.25 MB | 8.4 MB | 22.6 MB (128) | 9.1 MB |

How to read these numbers:

- **Worst frame.** The ~18.6 ms worst frame is vsync jitter (one 60 Hz frame is 16.7 ms). Simulation plus drawing stays under 0.3 ms of CPU per frame.
- **Extra NPCs.** These come from `bench npcs N`; they wander the whole town. Only NPCs near the camera are drawn (culling), and NPCs more than 10 tiles from the child think 4×/s instead of 60×/s. That is why 200 extra NPCs cost about 0.02 ms more per frame.
- **Memory over time.** WASM memory stays essentially flat over the session. Nothing is allocated per frame: the render list, event buffer, A* buffers, NPC paths and the effects pool are reused. The JS heap returns to its startup level after the soak. The sprite cache grows with variety but is bounded by its budget, with least-recently-used eviction. Ground chunks of scenes the child leaves are released.
- **Rust tests.** `long_session_is_stable` and `reuses_buffers_across_many_calls` check the same properties on the host.

## How to reproduce

1. Open the game and go to the parents' area → "Performance numbers". The overlay shows live FPS, frame times, entries, WASM/JS memory and cache sizes.
2. In the browser console, `__littleTown.cmd('bench npcs 100')` adds wandering NPCs to the current scene, and `__littleTown.cmd('bench clear')` removes them.
3. `__littleTown.perfSample` holds the last one-second sample.

## Optimisation techniques in place

- Fixed 60 Hz simulation, separate from rendering, with interpolated drawing. If a frame comes late, at most 0.25 s is simulated in one go.
- One WASM call per frame. Input goes in as one memory block and the render list comes out as one `Float32Array` view. Text crosses the boundary only for rare events and UI commands.
- Static background caching: ground tiles and flat props are painted once into 8×8-tile chunks and drawn with a 1-unit overlap so no seams show. Chunks outside the view are evicted.
- Sprites are baked lazily at render resolution into a cache with a byte budget and LRU eviction. Cache keys are per pose and frame. The single current player outfit is composited from its layers, so there are no sprite sheets per clothing combination. Leaving a scene drops its prop sprites.
- Culling in Rust: only props, characters and items that can touch the view are emitted.
- NPC level of detail: NPCs in other scenes are frozen, and distant NPCs update at 4 Hz.
- Collision checks only the few tiles under each character, using circle-versus-tile tests. A* runs on small grids (at most 1,200 tiles) with buffers reused between calls.
- The page stops completely when hidden: no `requestAnimationFrame`, audio context suspended, save flushed.
- Low graphics mode: device pixel ratio 1, lower cache resolution, half the effect budget, no parallax or cloud shadows, half the sprite budget. In "auto" mode it switches on when the device reports 2 GB of memory or less, 2 CPU cores or fewer, or after 4 consecutive seconds below 40 FPS.

## Not yet measured

These still need a pass on real hardware before release:

- Firefox and Safari: everything above is Chromium.
- Physical phones and tablets: the mobile layout was checked in a 390×844 touch viewport, but performance was not measured on a device.
- Long sessions on a low-end Android device.
- Audio playback on iOS hardware.
- Headless WebKit hangs when an `AudioContext` is created, so audio was only exercised in Chromium. This is a limitation of the test harness, not of Safari.
