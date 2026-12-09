# Nocturne Herbarium v3.0 — Final Engineering & Release Report

**Repository:** `https://github.com/Prajwal020/Flowers`  
**Live Deployment:** `https://prajwal020.github.io/Flowers/`  
**Baseline Tag (Remote Verified):** `v2.0-baseline` (`896132a`)  
**Release Version (`package.json` & `sw.js`):** `3.0.0`  
**Measurement Environment:** Windows 11 (`win32 10.0.26300`, 12 logical CPUs), headless `Chromium 158.0.8127.108` (`1280×800`, `DPR 1`), `WEBGL_debug_renderer_info` = `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` (`isSoftwareRasterizer: true`).

> [!IMPORTANT]
> **Renderer & Hardware Transparency:** All FPS, median frame time, and p95 frame time figures below were captured on the **SwiftShader CPU software rasterizer** (never physical GPUs). Hardware GPU execution (`Windows/macOS desktop GPUs`, `iOS/Android mobile GPUs`), **`Microsoft Edge`** (headless Launchpad error in sandbox), and **`Apple Safari` (macOS/iOS)** were **not run**. Owner instructions for real-device telemetry (`Copy device report`) and GitHub repository metadata live in [`docs/MOBILE_CHECKLIST.md`](MOBILE_CHECKLIST.md) and [`docs/RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md).

---

## 1. Initial Audit & Baseline Diagnostics (`v2.0-baseline`)

Starting from [`docs/BASELINE.md`](BASELINE.md) (tag `v2.0-baseline`, [`docs/baseline-benchmark.json`](baseline-benchmark.json)), all 8 initial weaknesses were verified with line-level evidence:
1. **Shader-only LOD:** `LilyBloom.html` submitted all `418,890` vertices across `Low`, `Medium`, and `Ultra`.
2. **Unconditional `rAF` Loop & Unthrottled Default Wind:** Stationary scenes with wind active kept rendering at full display cadence even when untouched and paused; bloom pause froze uniform `t`.
3. **`preserveDrawingBuffer: true` Retained Backbuffer:** Slowed frame composition (`3,330.8 ms` `1080p` PNG export).
4. **Monolithic Engine (`flowerEngine.js` grew to `1,007` lines):** Coupled WebGL passes, buffer uploads, HUD wiring, and diagnostics formatting.
5. **PRNG Contamination & Heap Overhead:** `buildAtmosphere()` mutated `_seed`, `Dandelion.html` mixed `Math.random()`, and naive scratch sorting spiked temporary heap.
6. **Gossamer Scanlines & Botanical Overlaps:** `addGossamerWeb` drew same-Z horizontal bars; `MorningGlory.html` leaf geometry touched inner throats; `Bouquet.html` heart/wreath compositions lacked woven stems.
7. **Unproven 50-Cycle Memory Delta:** Unforced GC navigation showed `54 -> 108 MB` without forced-GC regression proof.
8. **Missing Cross-Browser & Visual Baseline Tooling:** Missing Firefox/WebKit/Mobile Playwright configs, CSP headers, modal focus traps, non-destructive storage rescue, and fixed-seed contact-sheet visual baselines.

---

## 2. Final v3.0 Modular Architecture

Zero production dependencies; strict directed acyclic ES module graph (`29` source modules, **`0` circular imports** verified programmatically):

| Layer | Modules | Responsibility |
|---|---|---|
| **Engine & Demand Scheduling** | [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js) (`637 lines`), [`src/engine/scheduler.js`](../src/engine/scheduler.js), [`src/engine/bloomController.js`](../src/engine/bloomController.js) | Lifecycle orchestrator, decoupled bloom/wind clocks, `idle` (`0 FPS`), **`idle-low-power` (`24 FPS` cap after `10 s` inactivity with instant wake-on-input)**, hidden/off-screen suspension. |
| **WebGL Renderer & Resources** | [`src/webgl/renderer.js`](../src/webgl/renderer.js), [`src/webgl/shaders.js`](../src/webgl/shaders.js), [`src/webgl/resources.js`](../src/webgl/resources.js) | Encapsulated shader programs, pinned attributes (`0..6`), VBO/timer/observer/URL tracking, `2`-entry bounded LRU cache (`<= 12 MB`), depth cueing, context loss recovery. |
| **Geometry, Math & LOD** | [`src/math/prng.js`](../src/math/prng.js), [`src/geometry/primitives.js`](../src/geometry/primitives.js), [`src/geometry/lod.js`](../src/geometry/lod.js), [`src/particles/atmosphere.js`](../src/particles/atmosphere.js) | FNV-1a seeds, zero-alloc `posInto`/`normalInto` & `addStemCurve`, in-place 64-bucket **American Flag Sort** (`< 1 KB` scratch), 3D multi-angle `addGossamerWeb`. |
| **Camera, Perf & Audio** | [`src/camera/controller.js`](../src/camera/controller.js), [`src/performance/manager.js`](../src/performance/manager.js), [`src/audio/engine.js`](../src/audio/engine.js) | Orbit/pinch touch, pointer-interruptible presets (`1/2/3`), `60`-sample percentiles, `fpsCap`, `batterySaver`, `computeLinearRegression()`, `generateDeviceReport()`, `formatPerfHudText()`, WebAudio synth. |
| **UI, Accessibility & Exporters** | [`src/ui/hud.js`](../src/ui/hud.js), [`src/ui/settingsWiring.js`](../src/ui/settingsWiring.js), [`src/ui/focusTrap.js`](../src/ui/focusTrap.js), [`src/export/mediaExporter.js`](../src/export/mediaExporter.js), [`src/export/plyExporter.js`](../src/export/plyExporter.js), [`src/export/htmlGiftExporter.js`](../src/export/htmlGiftExporter.js) | Zero `innerHTML` DOM builders, modal `Tab`/`Escape` focus traps, keyboard shortcuts, PNG/Transparent/WebM exports, binary `.ply` point clouds, self-contained offline `.html` gift cards. |
| **Species, Studios & Storage** | [`src/species/registry.js`](../src/species/registry.js), [`src/bouquet/`](../src/bouquet/composer.js), [`src/garden/composer.js`](../src/garden/composer.js), [`src/designer/generator.js`](../src/designer/generator.js), [`src/storage/`](../src/storage/recovery.js) | Tuned `SPECIES_LOD_MINIMUMS` (`<= 35%`), woven garland bouquets, 8-plant gardens, parametric designer, non-destructive `Raw Recovery` JSON export, `#v=2` sharing, `sw.js` `v3.0.0`. |

---

## 3. Measured Results (`v2.0-baseline` vs. Final v3.0)

Source files: [`docs/baseline-benchmark.json`](baseline-benchmark.json), [`docs/v3-final-benchmark.json`](v3-final-benchmark.json), and [`docs/memory-leak-evidence.json`](memory-leak-evidence.json) (all Chromium `158` SwiftShader unless noted):

- **Prefix LOD Vertex Reductions:** `LilyBloom.html` Low submitted vertices dropped **`-66.7%`** (`418,890 -> 139,533`; `Medium` `279,940`, `Ultra` `418,090`); `QueenOfTheNight.html` dropped **`-66.4%`** (`198,428 -> 66,580`); `BleedingHeart.html` dropped **`-65.3%`** (`133,845 -> 46,496` after Task 7 filament floor tuning); 5-flower `Bouquet.html` dropped **`-66.7%`** (`123,164 -> 41,043`); 8-plant `Garden.html` dropped **`-66.2%`** (`89,737 -> 30,321`).
- **Low GPU Buffer Memory Honesty:** `gl.bufferData` measurements across `Low`, `Medium`, and `Ultra` confirmed identical uploaded VBO sizes (`BleedingHeart`: `11,887,480 B`; `QueenOfTheNight`: `17,570,784 B`; `LilyBloom`: `36,901,040 B`), with `0 B` re-uploaded during `Low -> Ultra` live switching. Because WebGL1 `bufferSubData` cannot resize a smaller allocation without either permanent `+37 MB` duplicate JS arrays or synchronous `~0.9–2.8 s` rebuild stalls on `LilyBloom`, **Low saves vertex/fragment work and DPR backbuffer pixels (`1.0×` vs `2.0×`), NOT GPU VBO memory**.
- **Idle Low-Power Scheduler & Static Suspension:**
  - `Designer.html` (`Low`, `320×240`, un-CPU-bound): default active wind **`118.2 draws/s`** -> `idle-low-power` (`24 FPS` cap) **`95.8 draws/s`** -> `wind = 0` **`0.0 draws/s`** -> hidden tab **`0.0 draws/s`**.
  - `LilyBloom.html` (`Ultra`, `1280×800`, CPU rasterizer already below 24 FPS): active wind `13.0 draws/s`, `idle-low-power` `19.6 draws/s`, `wind = 0` **`0.0 draws/s`**, hidden tab **`0.0 draws/s`**.
- **Forced-GC 50-Cycle Memory Proof (`--js-flags=--expose-gc` + CDP `HeapProfiler.collectGarbage`):**
  - Multi-route Navigation (`cycles 10 -> 50`, landing on `LilyBloom.html`): **`2.227 MB -> 2.222 MB`** (**`-0.23%`**, OLS slope `-69.24 B/cycle`, $R^2 = 0.0024$), DOM nodes `381 -> 381 (0%)`, JS listeners `86 -> 86 (0%)`, active GL buffers `6 -> 6` (`Passed`).
  - In-page Palette Rebuilds (`cycles 10 -> 50` on `LilyBloom.html`): **`3.047 MB -> 3.114 MB`** (**`+2.17%`**, OLS slope `+1,653.5 B/cycle`), DOM nodes `411 -> 411 (0%)`, listeners `100 -> 100 (0%)`, active GL buffers `6 -> 6` (`Passed`).
- **`1920×1080` PNG Capture (`preserveDrawingBuffer: false`):** **`1,122.5 ms`** vs `3,330.8 ms` baseline (`2.97×` faster; canvas restored cleanly to `1280×800`).
- **Visual Contact Sheet (`docs/screenshots/low-vs-ultra-contact-sheet.png`):** All 17 species verified visually at fixed seed/bloom/camera, preserving **`90.8%–97.6%`** lit silhouette pixel coverage at `Low`, with tuned LOD floors (`spider-lily`, `bird-of-paradise`, `bleeding-heart`) and 5 representative visual regression tests (`tests/e2e/visual-regression.spec.js`).

---

## 4. Verification Matrix (Final Run Against v3.0.0)

| Suite / Engine | Command / Project | Renderer Used | Observed Result |
|---|---|---|---|
| **Integrity & Security Scan** | `npm run check` | Node.js | **`199 passed, 0 failed`** (`0` `innerHTML`, valid links, syntax, JSON-LD) |
| **Unit Tests** | `npm run test:unit` | Node.js (`1040.6 ms`) | **`45 passed, 0 failed`** (determinism, LOD, scheduler `idle-low-power`, resources, OLS regression, device report, exporters, recovery) |
| **Chromium Desktop E2E** | `--project=chromium` | `ANGLE Vulkan SwiftShader` (`isSoftwareRasterizer: true`) | **`81 passed, 0 failed` (`3.7m`)** (`axe-a11y` 10, `herbarium` 45, `cross-browser` 21, `visual-regression` 5) |
| **Mobile Chromium E2E** | `--project=mobile-chromium` (`Pixel 5`) | `ANGLE Vulkan SwiftShader` (`isSoftwareRasterizer: true`) | **`21 passed, 0 failed` (`44.7s`)** |
| **Playwright WebKit** | `--project=webkit` (`27.2`, Windows) | `Apple GPU` (Playwright Windows GL wrapper) | **`21 passed, 0 failed` (`25.0s`)** |
| **Playwright Firefox** | `--project=firefox` (`159.0`, Windows) | `ANGLE (Intel, ... D3D11), or similar` | **`21 passed, 0 failed` (`26.5s`)** (run outside Windows sandbox due to `%TEMP%` profile path) |
| **Microsoft Edge (`msedge`)** | — | — | **Not run** (`msedge.exe` exited on launch `Crashpad TransactNamedPipe 0x6D` in sandbox) |
| **macOS Safari / iOS Safari / Physical Phones** | — | — | **Not run** (no macOS/iOS host or physical mobile devices attached; use `#perfCopyDeviceBtn` via [`MOBILE_CHECKLIST.md`](MOBILE_CHECKLIST.md)) |

---

## 5. Known Limitations & Owner Release Steps

- **Not Run Environments:** Physical Android/iOS hardware thermals/touch, real macOS/iOS Safari WebGL/WebAudio policies, Microsoft Edge (`Crashpad` sandbox failure), and cross-platform (`linux` CI) pixel-exact baseline generation (CI uses structural RGB/lit verification on non-`win32` runners) remain **not run** locally.
- **Unchanged Architectural Bounds:**
  1. `Low` / `Battery Saver` trims vertex submission and DPR backbuffers, **not GPU VBO allocation** (`11.34–35.19 MB`).
  2. `.ply` downloads are unmeshed vertex+RGB point clouds (requires Poisson reconstruction before watertight 3D mesh printing).
  3. `#v=2&...` shared URLs and offline `.html` cards are client-side and **not encrypted**; static hosting cannot generate per-gift server Open Graph previews; `Ambient.html` is a browser fullscreen exhibition, not an OS desktop wallpaper engine; `Tour.html` renders via child iframes (`renderer: unavailable` in outer benchmark hooks).
- **Owner-Only GitHub Config:** Exact repository **About**, **Website URL**, and **Topics** commands are documented in [`docs/RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md) and must be run by the repository owner.
