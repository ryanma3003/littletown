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
