# Nocturne Herbarium v3.0 — Phase 2 Performance Benchmark Report

This benchmark report compares the **v2.0 baseline** ([`docs/baseline-benchmark.json`](baseline-benchmark.json), commit `c43faca`) against the **Phase 2 WebGL optimization milestone** ([`docs/v3-phase2-benchmark.json`](v3-phase2-benchmark.json)) using the same automated harness ([`scripts/benchmark.mjs`](../scripts/benchmark.mjs)).

> [!IMPORTANT]
> **Measurement Environment & Limitations:**
> Every render measurement below was captured on **Windows 11 (`win32 10.0.26300`, 12 CPU threads)** in **headless Chromium `158.0.8127.108` at `1280×800` (`DPR 1`)** using **`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`** (`WEBGL_debug_renderer_info` unmasked renderer, `isSoftwareRasterizer: true`).
> Because SwiftShader rasterizes points and shaders on CPU threads, **`avgFps`, `medianMs`, and `p95Ms` measure CPU software rasterization throughput and are NOT hardware GPU timings.** `EXT_disjoint_timer_query` GPU timing is labeled `[Unavailable]` in the diagnostics HUD. Hardware GPU and physical mobile phone benchmarks remain **not run** in headless CI.

---

## 1. Key Phase 2 Gains vs. v2.0 Baseline

| Metric / Scenario | v2.0 Baseline (`896132a`) | Phase 2 Milestone | Change |
|---|---:|---:|---|
| `LilyBloom.html` (**Low** submitted verts) | `418,890` | `139,757` | **`-66.6%` verts** (`33.4%` of Ultra) |
| `LilyBloom.html` (**Medium** submitted verts) | `418,890` | `280,404` | **`-33.1%` verts** (`66.9%` of Ultra) |
| `LilyBloom.html` **Low** SwiftShader frame time | `133.3 ms` med (`233.3 ms` p95) | `83.3 ms` med (`83.4 ms` p95) | **`-37.5%` med, `-64.3%` p95** (`6.8 -> 13.9 FPS` CPU) |
| `QueenOfTheNight.html` **Low** submitted verts | `198,428` | `66,580` | **`-66.4%` verts** (`12.5 -> 23.4 FPS` CPU) |
| `BleedingHeart.html` **Low** submitted verts | `133,845` | `45,038` | **`-66.3%` verts** (`15.8 -> 23.1 FPS` CPU) |
| 5-Flower `Bouquet.html` **Low** verts / frame time | `123,164` / `91.6 ms` (`150.1 ms` p95) | `41,451` / `66.7 ms` (`91.7 ms` p95) | **`-66.3%` verts**, `-27.2%` med, `-38.9%` p95 |
| 8-Plant `Garden.html` **Low** verts / frame time | `89,737` / `74.9 ms` (`158.4 ms` p95) | `30,321` / `58.3 ms` (`66.7 ms` p95) | **`-66.2%` verts**, `12.3 -> 23.7 FPS` CPU |
| `LilyBloom.html` `1920×1080` PNG export | `3,330.8 ms` | `942.9 ms` | **`3.53×` faster** (`1280×800` cleanly restored) |
| Static scene paused (`wind = 0`, 1200ms idle) | `28` continuous draws | `0` draws | **100% idle draw elimination** |
| Ultra → Low live quality switch | `418,890 -> 418,890` (no-op) | `418,890 -> 139,757` (100% bloom kept) | **True runtime LOD prefix slicing** |
| 50-route navigation (`activeBuffers` / heap end) | `6` / `94,561 KB` | `6` / `85,198 KB` | **`-9.9%` JS heap** after 50 navigations |

---

## 2. Detailed Multi-Tier Comparison (`1280×800`, SwiftShader)

### Lightest Species (`BleedingHeart.html` — `133,845` verts, `11.34 MB` GPU)
| Tier | Baseline Verts | Phase 2 Verts | Ratio | Baseline Med/P95 CPU ms | Phase 2 Med/P95 CPU ms | Baseline CPU FPS | Phase 2 CPU FPS |
|---|---:|---:|---:|---:|---:|---:|---:|
| Low | `133,845` | `45,038` | `33.6%` | `66.6 / 108.3` | `50.0 / 66.7` | `15.8` | **`23.1`** |
| Medium | `133,845` | `90,109` | `67.3%` | `66.6 / 166.6` | `66.6 / 91.7` | `13.7` | **`15.2`** |
| Ultra | `133,845` | `133,845` | `100.0%` | `75.0 / 108.3` | `83.4 / 166.6` | `13.5` | `11.2` |

### Median Species (`QueenOfTheNight.html` — `198,428` verts, `16.76 MB` GPU)
| Tier | Baseline Verts | Phase 2 Verts | Ratio | Baseline Med/P95 CPU ms | Phase 2 Med/P95 CPU ms | Baseline CPU FPS | Phase 2 CPU FPS |
|---|---:|---:|---:|---:|---:|---:|---:|
| Low | `198,428` | `66,580` | `33.6%` | `83.4 / 124.9` | `50.0 / 58.3` | `12.5` | **`23.4`** |
| Medium | `198,428` | `133,455` | `67.3%` | `91.7 / 141.7` | `75.1 / 83.4` | `11.2` | **`12.8`** |
| Ultra | `198,428` | `198,428` | `100.0%` | `100.0 / 158.3` | `91.7 / 100.0` | `10.4` | `10.6` |

### Heaviest Species (`LilyBloom.html` — `418,890` verts, `35.26 MB` GPU)
| Tier | Baseline Verts | Phase 2 Verts | Ratio | Baseline Med/P95 CPU ms | Phase 2 Med/P95 CPU ms | Baseline CPU FPS | Phase 2 CPU FPS |
|---|---:|---:|---:|---:|---:|---:|---:|
| Low | `418,890` | `139,757` | `33.4%` | `133.3 / 233.3` | `83.3 / 83.4` | `6.8` | **`13.9`** |
| Medium | `418,890` | `280,404` | `66.9%` | `150.0 / 158.2` | `133.3 / 150.0` | `7.7` | `7.4` |
| Ultra | `418,890` | `418,890` | `100.0%` | `166.7 / 175.0` | `166.6 / 166.7` | `7.1` | `6.1` |

### Composite Scenes (Bouquet & Garden)
| Scene / Tier | Baseline Verts | Phase 2 Verts | Baseline CPU FPS / Med ms | Phase 2 CPU FPS / Med ms | Draws / Frame |
|---|---:|---:|---|---|---:|
| **5-Flower Bouquet** — Low | `123,164` | `41,451` | `10.5 FPS` / `91.6 ms` | **`14.5 FPS` / `66.7 ms`** | `4` |
| **5-Flower Bouquet** — Medium | `123,164` | `82,979` | `9.1 FPS` / `108.3 ms` | **`9.9 FPS` / `91.6 ms`** | `4` |
| **8-Plant Garden** — Low | `89,737` | `30,321` | `12.3 FPS` / `74.9 ms` | **`23.7 FPS` / `58.3 ms`** | `5` |
| **8-Plant Garden** — Medium | `89,737` | `60,607` | `13.5 FPS` / `83.4 ms` | **`15.0 FPS` / `75.0 ms`** | `5` |

---

## 3. Architectural Optimizations Implemented & Measured Tradeoffs

1. **In-Place Deterministic American Flag LOD Sort ([`src/geometry/lod.js`](../src/geometry/lod.js)):**
   - Replaced uniform vertex submission across all tiers with a 64-bucket counting sort over `aSF.x` (prioritizing stems in `[0, 0.22)` so Low retains complete stems/silhouettes) paired with `gl.drawArrays` prefix slicing.
   - An initial out-of-place scratch-buffer implementation added `+37 MB` heap and `+418k` `.subarray()` wrapper allocations; replacing it with an in-place **American Flag Sort** (`< 1 KB` temporary scratch) returned `LilyBloom` peak JS heap back down to baseline (`44,109 KB` vs `43,955 KB`).
   - **Tradeoff:** Sorting up to `418,890` 88-byte vertices eagerly on load adds `~100–750 ms` to one-time initial `firstDrawMs` on complex species (`LilyBloom` `firstDrawMs` `791.7 -> 1,543.9 ms`; `QueenOfTheNight` `593.5 -> 1,005.6 ms`) while `Designer.html` startup improved (`333.1 -> 226.2 ms`). Static species under `12 MB` (such as `BleedingHeart` `11.34 MB` and `BirdOfParadise` `11.74 MB`) retain trimmed CPU arrays in the bounded LRU palette cache (`+~12 MB` heap when cached), whereas larger species above `12 MB` drop temporary builders immediately after GPU upload.
2. **Demand-Driven Render Scheduler ([`src/engine/scheduler.js`](../src/engine/scheduler.js)):**
   - Separates ambient wind/particle clock `t` from bloom progress, pauses rendering on `document.hidden` and `IntersectionObserver` off-screen visibility, and suspends `rAF` at `0 FPS` (`0` draws over `1,200 ms`) whenever paused, settled, and `windStrength === 0` (or reduced motion).
3. **Draw-Path State Reduction ([`src/webgl/shaders.js`](../src/webgl/shaders.js), [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js)):**
   - Pins vertex attribute indices `0..6` via `bindAttribLocation` (enabling arrays once at `initGPU`), caches bound VBOs (`lastBoundBuf`) and per-frame shared uniforms (`frameTag`), and writes camera transforms into a preallocated `Float32Array` (`rotationMatrixInto`) with `60ms` debounced resize.
4. **Capture Safety & Export Speedup ([`src/export/mediaExporter.js`](../src/export/mediaExporter.js)):**
   - Switched WebGL context to `preserveDrawingBuffer: false`, triggering synchronous render + `gl.finish()` directly prior to PNG readback, enforcing WebGL `MAX_TEXTURE_SIZE`/`MAX_RENDERBUFFER_SIZE`/`MAX_VIEWPORT_DIMS`, and guaranteeing viewport/quality/pause restoration in `finally`. `1920×1080` PNG export measured **`942.9 ms`** vs **`3,330.8 ms`** baseline.
5. **Lifecycle Registry & 50-Cycle Leak Verification ([`src/webgl/resources.js`](../src/webgl/resources.js)):**
   - Centralized buffer/program/timer/observer/object-URL disposal verified zero leaked buffers or programs across 50 rapid palette rebuilds plus `WEBGL_lose_context` recovery and `pagehide` teardown (`6 -> 0` live buffers, `2 -> 0` live programs).
6. **Note on `Tour.html` Telemetry:**
   - In both baseline and Phase 2 `benchmark.mjs` top-window hooks (`renderer: unavailable`), `Tour.html` renders individual species inside child iframes rather than a top-level WebGL canvas; per-frame timing (`medianMsCpu` `158.3 -> 133.2 ms`) reflects compositor cadence cleanly.
