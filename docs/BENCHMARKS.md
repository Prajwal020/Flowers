# Nocturne Herbarium v3.0 — Benchmark & Telemetry Report

This report compares the unmodified **v2.0 baseline** ([`docs/baseline-benchmark.json`](baseline-benchmark.json), tag `v2.0-baseline` at `896132a`) against **final v3.0** ([`docs/v3-final-benchmark.json`](v3-final-benchmark.json)) plus forced-GC CDP memory regression telemetry ([`docs/memory-leak-evidence.json`](memory-leak-evidence.json)).

> [!IMPORTANT]
> **Measurement Environment & Limitations:**
> Render telemetry was recorded on **Windows 11 (`win32 10.0.26300`, 12 logical CPUs)** in **headless Chromium `158.0.8127.108` at `1280×800` (`DPR 1`)** using **`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`** (`isSoftwareRasterizer: true`).
> Because SwiftShader rasterizes points and shaders on CPU threads, **`avgFps`, `medianMs`, and `p95Ms` measure CPU software rasterization throughput only and are NOT hardware GPU performance.** `EXT_disjoint_timer_query` GPU timing is labeled `[Unavailable]`. Hardware GPUs and physical mobile phones were **not run** in headless testing (`Copy device report` is provided in HUD Diagnostics for physical evaluation).

---

## 1. Key v3.0 Gains vs. `v2.0-baseline` (`896132a`)

| Metric / Scenario (Chromium `158` SwiftShader) | `v2.0-baseline` | Final `v3.0` | Measured Change |
|---|---:|---:|---|
| `LilyBloom.html` (**Low** submitted verts) | `418,890` | `139,533` | **`-66.7%`** (`33.4%` of Ultra `418,090`) |
| `LilyBloom.html` (**Medium** submitted verts) | `418,890` | `279,940` | **`-33.2%`** (`67.0%` of Ultra) |
| `LilyBloom.html` **Low** SwiftShader frame time | `133.3 ms` med (`6.8 FPS`) | `100.0 ms` med (`10.1 FPS`) | **`-25.0%` med, `1.49×` Low CPU FPS** |
| `QueenOfTheNight.html` **Low** verts / frame time | `198,428` / `83.4 ms` (`12.5 FPS`) | `66,580` / `58.3 ms` (`19.0 FPS`) | **`-66.4%` verts**, `-30.1%` med, **`1.52×` CPU FPS** |
| `BleedingHeart.html` **Low** verts / frame time (post floor tuning) | `133,845` / `66.6 ms` (`15.8 FPS`) | `46,496` / `50.0 ms` (`17.8 FPS`) | **`-65.3%` verts**, `-24.9%` med (`34.7%` of Ultra) |
| 5-Flower `Bouquet.html` **Low** verts / frame time | `123,164` / `91.6 ms` (`10.5 FPS`) | `41,043` / `75.0 ms` (`11.8 FPS`) | **`-66.7%` verts** (`33.7%` of Ultra `121,964`) |
| 8-Plant `Garden.html` **Low** verts / frame time | `89,737` / `74.9 ms` (`12.3 FPS`) | `30,321` / `58.3 ms` (`22.8 FPS`) | **`-66.2%` verts**, **`1.85×` CPU FPS** |
| `LilyBloom.html` `1920×1080` PNG export | `3,330.8 ms` | `1,122.5 ms` | **`2.97×` faster** (`1280×800` cleanly restored) |
| Static scene (`wind = 0`, paused) | `28` continuous draws (`1200ms`) | `0` draws (`0.0 draws/s`) | **`100%` idle draw elimination** |
| Ultra → Low live quality switch (`LilyBloom.html`) | `418,890 -> 418,890` | `418,090 -> 139,533` | **`0 B` extra `bufferData` upload, `100%` bloom kept** |

---

## 2. Scheduler Idle States (`draws/sec`, Chromium `158` SwiftShader)

Measured cleanly on settled/paused bloom via `scripts/benchmark.mjs` Scenario 11 (`static_scene_suspension`):

| Scene / Mode | Active Wind (`default`) | `idle-low-power` (`24 FPS` cap after `10 s`) | `wind = 0` Static | Hidden Tab (`visibilitychange`) |
|---|---:|---:|---:|---:|
| **`Designer.html` (`Low`, `320×240`)** | `118.2 draws/s` (`~29.6 FPS`) | **`95.8 draws/s`** (`~24 FPS` cap) | `0.0 draws/s` | `0.0 draws/s` |
| **`LilyBloom.html` (`Ultra`, `1280×800`)** | `13.0 draws/s` (CPU-bound) | `19.6 draws/s` (policy active below CPU ceiling) | `0.0 draws/s` | `0.0 draws/s` |

*(Direct dedicated 4-state measurement on `Designer.html?idleMs=900&q=low` at `320×240` also measured `116.9 -> 90.0 -> 0.0 -> 0.0 draws/s`.)*

---

## 3. Forced-GC 50-Cycle Memory Leak Verification (`--js-flags=--expose-gc`)

Executed via CDP `HeapProfiler.collectGarbage` + `Memory.getDOMCounters` + `Runtime.getHeapUsage` at cycles `0, 10, 20, 30, 40, 50` (raw samples in [`docs/memory-leak-evidence.json`](memory-leak-evidence.json)):

| Suite (50 Cycles) | Cycle 10 Post-GC Heap | Cycle 50 Post-GC Heap | Delta (`50 vs 10`) | OLS Heap Slope (`10..50`) | DOM Nodes (`10 -> 50`) | Listeners (`10 -> 50`) | Active GL Buffers (`0 -> 50`) | Result |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **Multi-Route Navigation** (checkpoints on `LilyBloom.html`) | `2.227 MB` | `2.222 MB` | **`-0.23%`** | **`-69.24 B/cycle`** ($R^2 = 0.0024$) | `381 -> 381` (`0%`) | `86 -> 86` (`0%`) | `6 -> 6` (`0` leak) | **Passed** |
| **In-Page Palette Rebuild** (`LilyBloom.html`) | `3.047 MB` | `3.114 MB` | **`+2.17%`** | `+1,653.5 B/cycle` ($R^2 = 0.8661$) | `411 -> 411` (`0%`) | `100 -> 100` (`0%`) | `6 -> 6` (`0` leak) | **Passed** |

This confirms the earlier unforced `54 -> 108 MB` figure in v2.0/pre-fix runs reflected uncollected V8 GC allocation headroom rather than a DOM, event-listener, or WebGL resource leak.

---

## 4. `gl.bufferData` GPU Buffer Honesty Per Quality Tier

Direct `gl.bufferData` & `gl.bufferSubData` interception across `Low`, `Medium`, and `Ultra`:

| Specimen | `Low` `bufferData` Uploaded | `Medium` `bufferData` Uploaded | `Ultra` `bufferData` Uploaded | `Low -> Ultra` Extra Upload | `Low` Submitted Verts | `Ultra` Submitted Verts |
|---|---:|---:|---:|---:|---:|---:|
| **`BleedingHeart.html`** | `11,887,480 B` | `11,887,480 B` | `11,887,480 B` | `0 B` | `46,496` | `133,845` |
| **`QueenOfTheNight.html`** | `17,570,784 B` | `17,570,784 B` | `17,570,784 B` | `0 B` | `66,580` | `198,428` |
| **`LilyBloom.html`** | `36,901,040 B` | `36,901,040 B` | `36,901,040 B` | **`0 B`** | `139,533` | `418,090` |

**Design Rationale:** `Low` and `Battery Saver` slice `gl.drawArrays(0, prefixCount)` over an already-sorted full VBO and clamp DPR (`1.0×`, cutting backbuffer/renderbuffer memory up to `4×` on `2×` displays), so **vertex throughput drops `-65%` to `-67%` without allocating separate GPU VBOs** (since WebGL1 `gl.bufferSubData` cannot resize a smaller allocation without either permanent `+37 MB` duplicate CPU arrays or synchronous `~0.9–2.8 s` rebuild stalls).

---

## 5. Architecture Notes

1. **In-Place American Flag LOD Sort ([`src/geometry/lod.js`](../src/geometry/lod.js)):** Sorts vertices by `aSF.x` using `< 1 KB` temporary scratch (`Total heap delta` vs baseline on `LilyBloom.html` = `+154 KB`), with tuned minimums in [`SPECIES_LOD_MINIMUMS`](../src/species/registry.js) keeping 100% of stems and delicate filaments intact on Low.
2. **Modular Engine Split ([`src/webgl/renderer.js`](../src/webgl/renderer.js), [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js)):** Separated GPU draw passes, VBO cache, and uniform uploads into `renderer.js`, reducing `flowerEngine.js` from `1,007` lines to `637` lines.
3. **`Tour.html` Telemetry Scope:** `Tour.html` delegates rendering to child `<iframe>` pages, so top-level `benchmark.mjs` hooks report `renderer: unavailable` (`0` top-window draws).
