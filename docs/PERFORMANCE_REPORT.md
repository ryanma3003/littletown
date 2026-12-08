# Stage 8A performance

Release 693aeb0d2dc4, headless Chrome, 390 × 844 CSS pixels at DPR 2 on the development Mac. Each scene was sampled for a one-second window after a 2.4-second settling period. The frame loop was running. These samples do not measure sustained interactive load.

| Scene | FPS | Worst frame (ms) | Mean simulation (ms) | Mean draw and HUD (ms) | Estimated textures (MiB) |
|---|---:|---:|---:|---:|---:|
| home | 60.0 | 16.8 | 0.056 | 0.121 | 10.90 |
| town | 60.0 | 16.8 | 0.075 | 0.310 | 32.60 |
| bakery | 60.0 | 16.8 | 0.077 | 0.264 | 14.83 |
| school | 60.0 | 16.8 | 0.057 | 0.185 | 15.48 |
| clinic | 60.0 | 16.8 | 0.030 | 0.078 | 16.09 |

Initial WASM linear memory was 1,216 KiB in the browser suite. The release contains 312 files and 4,350,595 uncompressed bytes, including 283,482 bytes of WASM. Generated gzip copies of compressible files total 318,272 bytes and exclude WebP payloads. Texture estimates use renderer accounting and exclude browser/GPU overhead. Total process memory, input latency, startup percentiles and 10/30/60-minute memory trends remain unmeasured.

For a repeat measurement, serve the release locally, inspect window.__littleTown.perfSample and renderer.stats() after settling in each scene, and record viewport, DPR, device and sampling duration. Use the browser performance profiler for frame distributions and process memory.

## Stage 8B measurements

Release 95acd3f3ec1c, same headless Chrome viewport and sampling method as the Stage 8A table. The player completed Mimi's request before sampling. WASM is 286,604 bytes and the release totals 4,359,850 uncompressed bytes.

| Scene | FPS | Worst frame (ms) | Mean simulation (ms) | Mean draw and HUD (ms) |
|---|---:|---:|---:|---:|
| home | 56.1 | 83.3 | 0.037 | 0.135 |
| town | 60.0 | 16.8 | 0.039 | 0.243 |
| bakery | 60.0 | 16.8 | 0.044 | 0.215 |
| school | 60.0 | 16.8 | 0.039 | 0.105 |
| clinic | 60.0 | 16.8 | 0.033 | 0.148 |

Home included an 83.3 ms frame in this short sample. The run did not isolate its cause. Physical-device and extended-session performance remain open.

## Stage 9A baseline

Fresh local release `58dc602fda4b`, built from `3b0e253` in a temporary copy using `tools/build.sh`. The existing game ran in headless Chromium 158 on an 8 GB Apple M1 Mac, macOS 26.6.1, at 390 × 844 CSS pixels and DPR 2. This is a desktop browser at a narrow viewport.

### First launch and offline storage

| Measurement | Result |
| --- | --- |
| First-launch encoded response bodies through main-menu readiness | 347,127 and 509,798 bytes in two cold-profile samples, summed from unique completed same-origin navigation and resource entries. The second snapshot includes more image requests that finished before sampling. The figures exclude service-worker installation fetches and response headers. |
| Full offline cache | 908 entries, 19,052,940 bytes (18.17 MiB) summed from cached response bodies. Cache Storage implementation overhead is excluded. |
| Estimated full precache transfer with precompressed files | 17,816,316 bytes (16.99 MiB) for the response bodies, using the smallest shipped representation of each precached file. The service worker itself and HTTP overhead are additional. The initial 5–10 MB target needs separate accounting for first launch and full offline installation. |
| Build and media | 19,103,209 bytes for original release files including the service worker. MP3s account for 13,464,848 bytes and WebP for 3,807,546 bytes. WASM is 301,014 bytes raw, 102,328 bytes Brotli. |
| Cold WASM and audio | 1,245,184 bytes of WASM linear memory. Audio diagnostics reported zero decoded PCM before interaction. |

### Active runtime snapshots

Measured with playback unlocked. Each row is the most recent one-second performance window after a 2.4-second settling period. Town arrival used the normal doorway. Other scene positions were set with the built-in debug command. Art combines decoded source textures, baked sprites, ground chunks and backdrop estimates. Rows share caches, so scene order can affect the totals. PCM accounts for unique JS-visible decoded buffers and excludes native music decoding. Simulation and draw are CPU-side timings. Browser/GPU allocation overhead and total process memory are outside these estimates.

| Location | FPS | Worst frame (ms) | Mean simulation (ms) | Mean draw and HUD (ms) | WASM (MiB) | Estimated art (MiB) | Estimated PCM (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Home | 60.0 | 16.8 | 0.020 | 0.111 | 1.19 | 11.23 | 4.76 |
| Town, home entrance | 60.0 | 16.7 | 0.103 | 0.333 | 1.50 | 24.73 | 4.78 |
| Town square | 60.0 | 16.8 | 0.097 | 0.637 | 1.56 | 34.88 | 5.79 |
| Garden | 60.0 | 16.8 | 0.035 | 0.233 | 1.56 | 32.92 | 4.83 |
| Pond | 60.0 | 16.7 | 0.051 | 0.234 | 1.56 | 37.28 | 4.83 |
| Bakery | 60.0 | 16.8 | 0.059 | 0.161 | 1.56 | 18.01 | 4.85 |
| School | 60.0 | 16.8 | 0.020 | 0.228 | 1.56 | 18.86 | 4.85 |
| Clinic | 60.0 | 16.8 | 0.046 | 0.144 | 1.56 | 19.25 | 2.65 |

- Walking south to the Home doormat from world position `(408, 504)` took about **456 ms** from scripted keydown to the town scene switch, and **888 ms** until the fade returned to zero, including the approach. The authored fade is 280 ms each way. The single observed run is an end-to-end doorway sample.
- Ten scripted key presses on a clear Home tile reached the first detected simulation position change in **16.1–33.5 ms**, median **16.8 ms**, as sampled on animation frames. Display latency and physical touch latency remain unmeasured.
- After an offline reload, starting the existing Benny clip in English and then Indonesian brought observed PCM to **5.56 MiB**. The speech cache accounted for about **0.80 MiB** at the second sample.
- An earlier cold-profile run captured a slow window during startup and cache measurement at about **46.2 FPS**, with the displayed worst interval capped at **250 ms** by the browser loop. The cause was not isolated. The table describes settled play.
- This baseline does not establish memory stability under sustained gameplay or the low-powered 30 FPS fallback. Stage 9L should repeat the samples and run 10-, 30- and 60-minute sessions with normal inputs, real mobile browsers and memory profiling. Compare builds at the same viewport, DPR, quality, audio settings and interaction path.

To repeat, serve a fresh built release on loopback, use a new browser profile and capture Performance Navigation and Resource Timing through menu readiness. Once the service worker controls the page, count and sum the Cache Storage response bodies. During play use `__littleTown.perfSample`, `renderer.stats()`, `core.memoryBytes()` and `audioStats()` from the game diagnostics. For a door sample compare input time, scene switch and zero fade. Collect per-press timestamps and the first position change for the input sample.

## Stage 9B package and runtime spot check

Release `0b87d7517f3b` contains 919 precached entries and 19,462,952 bytes of original files including the service worker. This is 11 additional precached entries and about 0.34 MiB of original payload over Stage 9A. Leo’s voice files total 328,568 bytes and his head atlas is 19,534 bytes. The 480 × 110 atlas represents about 0.20 MiB as one decoded RGBA image. The Henry and Oscar review images, voice files and masters are outside the release.

A settled garden sample at 950 × 720, DPR 1 in headless Chromium 158 on the baseline Mac recorded 60.0 FPS, a 16.8 ms worst frame, mean simulation/draw times of 0.030/0.118 ms, 1.50 MiB of WASM linear memory and about 5.49 MiB of retained PCM. Renderer estimates total about 38.55 MiB across decoded source art, baked sprites and ground. This run used the game map and walked from Home, so its viewport and cache history differ from the Stage 9A sample. It establishes a working spot check for Stage 9B.

The Stage 9B motion revision, `5ac03dc75353`, replaced the runtime head texture with Canvas drawing and uses sixteen walk samples while keeping the renderer’s existing bounded sprite cache. A fresh settled garden sample at 950 × 720, DPR 1 recorded 60.0 FPS, a 16.8 ms worst frame, 0.033/0.237 ms mean simulation/draw times, and 1.50 MiB of WASM linear memory. Renderer instrumentation reported about 42.29 MiB across decoded sources, baked sprites and ground. Cache contents vary with movement and camera history, so this is a spot check.

## Stage 9L production endurance

Release `0e6f3df372b0` ran in desktop Chromium 158 on Apple-silicon macOS 26.7.3, at 1280 × 600 CSS pixels inside the developer harness and DPR 2. Quality began on High and changed automatically to Low during the run. The workload uses real animation frames. It rotates through building exits and entries, all six mini-game stations, complete and cancelled fishing rounds, growing and storing carrots, inviting and dismissing Noah, multiple NPC dialogues, and repeated Market Morning deliveries. The harness uses controlled position changes between distant activities and normal world taps and game commands within each scenario. A separate browser test covers full map routes.

Performance samples were collected roughly every two seconds. The art total includes decoded source art, cached sprites, terrain chunks, and the backdrop. Audio PCM includes JS-visible playing and cached decoded buffers. The estimates exclude process and GPU overhead. The 4 MiB speech cache and 2 MiB one-shot cache have separate columns so they can be compared with their budgets.

| Elapsed | Samples | Median FPS | FPS p05 | Worst frame (ms) | Simulation p95 (ms) | Draw p95 (ms) | WASM peak (MiB) | Art p95 / peak (MiB) | Overlay peak (MiB) | PCM peak (MiB) | Speech peak (MiB) | One-shot peak (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 min | 299 | 60.00 | 59.01 | 66.90 | 0.07 | 1.18 | 1.63 | 67.16 / 69.86 | 1.57 | 15.07 | 4.00 | 1.67 |
| 30 min | 894 | 60.00 | 31.94 | 250.00 | 0.13 | 3.40 | 1.63 | 66.18 / 69.86 | 1.57 | 15.83 | 4.00 | 1.76 |
| 60 min | 1,790 | 60.00 | 31.94 | 250.00 | 0.11 | 2.75 | 1.63 | 63.75 / 69.86 | 1.57 | 15.89 | 4.00 | 1.82 |

At minute 10, the workload had recorded 39 fishing sessions, 39 carrot harvests, 39 invitations and dismissals, and six Market Morning completions. Every building and mini-game appeared in the activity counts. At minute 30, the workload had recorded 118 fishing sessions, 118 carrot harvests, 118 invitations and dismissals, 17 Market Morning completions, and zero scripted gameplay errors. Automatic quality dropped to Low before the 30-minute checkpoint. The final five minutes of that window had a median of 33.87 FPS and a 5th percentile of 28.52 FPS. The loop caps reported frame intervals at 250 ms. After the 30-minute checkpoint, switching between browser test tabs suspended the game while the fixture still used wall-clock deadlines. The fixture logged 12 scenario timeouts clustered around the suspension and resumption. By 41:30, gameplay had resumed and reached 24 Market Morning completions, with no further timeouts and a recent median of 60 FPS. The maintained fixture now pauses deadlines along with the game loop. The run reached 60 minutes of active rendering in a single browser session. It completed 236 fishing sessions, 79 releases, 236 harvests, 236 invitations and dismissals, and 34 Market Morning deliveries. No new scenario timeouts appeared after 33:01. During the final five minutes, the 5th percentile was 59.94 FPS, estimated art memory was 33.77 MiB at p95, and Chromium-reported JS heap was 23.98 MiB at p95. WASM linear memory stayed at or below 1.63 MiB across all checkpoints.

The follow-up package `0df648309684`, which includes the Follow Noah motion correction, contains 30,976,601 bytes across 1,272 original files. Its offline precache is 30,907,395 bytes in original response bodies, or an estimated 29,330,696 bytes with the smallest shipped response representation for each file. Full offline installation still exceeds the 5–10 MB initial-transfer target. First-launch transfer, per-feature memory comparisons against the Stage 9A baseline, physical-device responsiveness and browser/GPU process memory are separate checks.

To reproduce the endurance run, copy `web/dev/phase-9l.html` and `web/dev/phase-9l.js` under `dev/` in a disposable copy of the production build. Serve it on a fresh loopback port, open the harness before a service worker claims that origin, and start the run. Checkpoints appear at 10, 30, and 60 minutes of active rendering. The updated harness pauses its scenario deadlines when the tab is hidden, matching the game loop. Running on a separate origin keeps the fixture away from player saves.
