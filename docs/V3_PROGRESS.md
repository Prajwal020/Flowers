# Nocturne Herbarium v3.0 — Progress Log

Running engineering log tracking decisions, benchmark measurements, commits, and open issues across v3.0 Phases 1–6.

---

## Phase 1 — Baseline Audit (`2026-12-09`)

### Decisions
1. Tagged unmodified commit `896132a` as `v2.0-baseline` so all v3.0 deltas compare cleanly against true v2.0.
2. Preserved all existing `#v=2` fragment formats, legacy `?picks=` links, `nh_prefs_v1`, saved collections, and `nocturne-herbarium-backup` v1 schema in [`tests/unit/fixtures-compat.test.js`](../tests/unit/fixtures-compat.test.js) before touching production code.
3. Built [`scripts/benchmark.mjs`](../scripts/benchmark.mjs) hooking WebGL context creation to record `WEBGL_debug_renderer_info`, submitted vertex counts, draw calls, active buffers/programs/shaders/textures/FBOs/RBOs, GPU buffer bytes, heap, and CPU frame timing.

### Baseline Findings Summary
- Largest optimization lever: **True Geometry LOD (`Section 2.2`)** — `LilyBloom.html` (`418,890` verts, `35.3 MB`), `Wisteria.html` (`367,807` verts, `48,080` lines), and `Dahlia.html` (`300,080` verts) submit 100% of vertices on `Low` because `uPtsKeep`/`uLineKeep` only discard inside the vertex shader.
- Second highest lever: **Demand-Driven Render Scheduler (`Section 2.3`)** — paused idle scenes execute 28+ full draws/sec continuously; paused bloom freezes uniform time `uT` too.
- Third lever: **Draw-path & Memory Cleanups (`Section 2.4 / 2.5 / 2.8`)** — `preserveDrawingBuffer: true` stays enabled continuously; `flowerEngine.js` (`877` lines) couples WebGL lifecycle, export, HUD wiring, and backup JSON; repeated frame allocations (`rotationMatrix()` array per frame, 21 uniform uploads × 3 draws).

### Open Issues Entering Phase 2
- Cross-browser Playwright (`Firefox` & `WebKit`) not yet configured/installed locally; scheduled for Phase 4.
- `@axe-core/playwright` not yet added to devDependencies; scheduled for Phase 4.
- Tour iframe (`Tour.html`) WebGL metrics need child-frame inspection in `benchmark.mjs` to track inner resource disposal across slide transitions.

---

## Phase 2 — Graphics Performance & Resource Lifecycle

### 2.1 Determinism First
- **Changes:** Added FNV-1a `hashSeed()` and isolated `createRng()` in [`src/math/prng.js`](../src/math/prng.js); seeded [`buildAtmosphere()`](../src/particles/atmosphere.js) cleanly (`20261299`); derived deterministic configuration hashes inside [`composeBouquetScene()`](../src/bouquet/composer.js), [`composeGardenScene()`](../src/garden/composer.js), [`buildCustomFlowerScene()`](../src/designer/generator.js), and [`flowerEngine.js`](../src/engine/flowerEngine.js) (`cfg.seed || hashSeed(slug + ':' + palKey)`). Replaced `Math.random()` and unisolated global `rnd()` inside [`Dandelion.html`](../Dandelion.html) `onFrame` with isolated `createRng(20261209)`.
- **Verification:** Added [`tests/unit/determinism.test.js`](../tests/unit/determinism.test.js) asserting `Buffer.compare === 0` (byte-identical GPU vertex buffers) across double builds even after corrupting global PRNG state. (`28` unit tests passing).

### 2.2 True Geometry LOD
- **Strategy Selection:** Chose **Strategy A** (`64`-bucket linear counting sort `O(N)` over `aSF.x` + exact `gl.drawArrays` prefix slice) paired with bounded scene density budgets in Garden/Bouquet and subtle zoom distance scaling (`zoomDistanceFactor`).
  - *Trade-off vs Strategy B:* Generating buffers once and prefix-drawing eliminates quality-switch stalls (`0.0 ms` switch latency, avoiding re-running `petalSurface` loops like Stargazer Lily's `~800ms–2700ms` init during `Auto` transitions) while cutting actual WebGL submitted vertices to **`<= 34%` on `Low`** and **`<= 68%` on `Medium`** (preserving the exact `4` draw calls, keeping `100%` of `[0, 0.22)` stems and enforcing [`SPECIES_LOD_MINIMUMS`](../src/species/registry.js) without altering bloom progress or camera position).
- **Changes:** Added [`src/geometry/lod.js`](../src/geometry/lod.js), stem seed prioritization in [`src/geometry/primitives.js`](../src/geometry/primitives.js), per-species floors in [`src/species/registry.js`](../src/species/registry.js), `low` (`0.34/0.28`) & `medium` (`0.68/0.58`) ratios in [`src/performance/manager.js`](../src/performance/manager.js), prefix draw + uniform skip in [`src/particles/atmosphere.js`](../src/particles/atmosphere.js) and [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js).
- **Verification:** [`tests/unit/lod.test.js`](../tests/unit/lod.test.js) (`31/31` unit passing) + real WebGL E2E `drawArrays` spy confirming `Low <= 35%` and `Medium <= 70%` on `LilyBloom.html` with bloom unchanged at `100%`.

### 2.3 Demand-Driven Render Scheduler
- **Changes:** Added [`src/engine/scheduler.js`](../src/engine/scheduler.js) (`createRenderScheduler`, `hasActiveRenderReason`) replacing the unconditional rAF loop in [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js). Separated bloom pause from ambient clock `t` in [`src/engine/bloomController.js`](../src/engine/bloomController.js) so paused bloom leaves wind sway, rain, and camera inertia responsive. Wired `IntersectionObserver` off-screen suspension, `visibilitychange` suspension, `isSettled()` in [`src/camera/controller.js`](../src/camera/controller.js), monotonic frame delta clamping (`<= 50 ms`), target FPS pacing (`getFpsCap`), and `hasActiveMotion` hooks in [`Dandelion.html`](../Dandelion.html) and [`Ambient.html`](../Ambient.html).
- **Verification:** Added [`tests/unit/scheduler.test.js`](../tests/unit/scheduler.test.js) (`32/32` unit passing) and Playwright E2E test confirming zero continuous draws while static idle (`paused + wind=0 + Still`) and immediate on-demand wakeup on theme/interaction (`3/3` E2E passing).

### 2.4 Draw-Path Audit & Elimination of Redundant GL Calls
- **Changes:** Pinned vertex attribute indices (`0..6`) via explicit `gl.bindAttribLocation` prior to linking in [`src/webgl/shaders.js`](../src/webgl/shaders.js) so `gl.enableVertexAttribArray(0..6)` runs once per GPU init rather than per draw. Added VBO tracking (`lastBoundBuf`) to skip redundant `bindBuffer`/`vertexAttribPointer` work, cached per-program `frameTag` so `progPts` global uniforms (`uR..uCustom`) upload once per frame instead of twice, eliminated per-frame matrix & zero-vector allocations via preallocated `rotMat` (`Float32Array(9)`) and `rotationMatrixInto()` in [`src/camera/controller.js`](../src/camera/controller.js), and debounced window resize events (`60 ms`). Kept interleaved stride-22 single-pass draws without `ANGLE_instanced_arrays` (no benefit at `4–5` draws/frame).
- **Verification:** Verified via `npm run check`, `npm run test:unit`, and Chromium WebGL draw/LOD/scheduler E2E specs (`LilyBloom`, `Rose`, `VenusFlytrap`).

### 2.5 Capture & Export Without `preserveDrawingBuffer: true`
- **Changes:** Switched WebGL initialization in [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js) to `{ preserveDrawingBuffer: false }`. Updated `#snapBtn` to invoke explicit synchronous `renderScene({ transparent: false }); gl.finish();` right prior to `toDataURL('image/png')`. Updated `getMaxRenderSize()` to clamp strictly by `MAX_TEXTURE_SIZE`, `MAX_RENDERBUFFER_SIZE`, and `MAX_VIEWPORT_DIMS`. Added `validateExportSize()` in [`src/export/mediaExporter.js`](../src/export/mediaExporter.js) rejecting oversized exports with exact largest-supported aspect suggestions and restoring canvas dimensions, quality tier, animation paused state, stream tracks, and object URLs cleanly in `finally` (including after failure/abort). Updated test pixel inspection in [`tests/e2e/herbarium.spec.js`](../tests/e2e/herbarium.spec.js) to verify actual browser compositor screenshots (`zlib.inflateSync`) instead of non-preserved backbuffer reads.
- **Verification:** Added failure/restore/oversized-limit tests in [`tests/unit/designer-garden.test.js`](../tests/unit/designer-garden.test.js) (`33/33` unit passing) and verified 10 targeted Chromium WebGL + Export Studio specs (`10 passed` cleanly).

### 2.6 & 2.7 Adaptive Quality Manager v2, Frame Caps, Battery Saver & Diagnostics HUD
- **Changes:** Added persistent `fpsCap` (`30` / `60` / `0` Native) and `batterySaver` (`boolean`) options to [`src/storage/prefs.js`](../src/storage/prefs.js). Upgraded [`src/performance/manager.js`](../src/performance/manager.js) with a 60-sample circular delta ring computing rolling `medianMs` and `p95Ms` frame times, `1500ms` startup grace window + pause/idle/hidden gap filtering (`resetWindow()`), battery-saver DPR/scale modifiers (`30 FPS`, `dprCap <= 1.0`, `atmoScale <= 0.45`), and `generateBenchmarkReport()` exporting structured JSON/CSV telemetry cleanly separated into `measured`, `estimated` (`performance.memory`), and `unavailable` (`gpuTimerMs`, never fabricated). Extended [`src/ui/hud.js`](../src/ui/hud.js), [`flower.css`](../flower.css), and [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js) with Settings controls, renderer identification (`WEBGL_debug_renderer_info` when present), buffer/program/draw telemetry, and JSON/CSV download actions inside `.perf-overlay`.
- **Verification:** Extended [`tests/unit/performance.test.js`](../tests/unit/performance.test.js) and [`tests/e2e/herbarium.spec.js`](../tests/e2e/herbarium.spec.js); verified `npm run check` (`192 passed`), `npm run test:unit` (`34 passed`), and targeted Chromium Playwright specs (`supports palette switching` + `diagnostics HUD`, both passing cleanly with zero console errors).

### 2.8 Resource Lifecycle Registry, Bounded Geometry Cache, Modular Split & 50-Cycle Leak Verification
- **Changes:** Extracted [`src/webgl/resources.js`](../src/webgl/resources.js) (`createResourceTracker` tracking every WebGL buffer/program/shader/texture/FBO/RBO plus timers, observers, and object URLs, paired with `createBoundedSceneCache(2)` LRU geometry cache). Released static scene temporary CPU `builder` instances cleanly after GPU upload (retaining `.builder` only on dynamic `EXTRA` buffers such as `Dandelion.html`), hardened shader failure cleanup in [`src/webgl/shaders.js`](../src/webgl/shaders.js), and extracted HUD settings/export/backup listeners out of `flowerEngine.js` into [`src/ui/settingsWiring.js`](../src/ui/settingsWiring.js).
- **Verification:** Added [`tests/unit/resources.test.js`](../tests/unit/resources.test.js) and 50-rebuild + `WEBGL_lose_context` recovery + `pagehide` leak test in [`tests/e2e/herbarium.spec.js`](../tests/e2e/herbarium.spec.js); verified `npm run check` (`194 passed`), `npm run test:unit` (`36 passed`), and `50 rebuild cycles` Chromium WebGL leak test (0 net leaked buffers or programs, 0 console errors).

### 2.9 Geometry Hot-Path Optimization & Phase 2 Benchmark Gate (`docs/BENCHMARKS.md`)
- **Changes:** Eliminated transient array allocations inside `petalSurface` (`posInto`, `normalInto` scalar scratch) and `addStemCurve` (inline Bezier + reused `Float64Array` vectors) in [`src/geometry/primitives.js`](../src/geometry/primitives.js) while keeping RNG call order 100% bit-exact. Replaced the 37 MB out-of-place scratch copy in [`src/geometry/lod.js`](../src/geometry/lod.js) with in-place **American Flag Sort** (`< 1 KB` temporary scratch) and added a `12 MB` CPU byte cap + trimmed `.slice()` storage in [`src/webgl/resources.js`](../src/webgl/resources.js) and [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js), resolving the temporary heap spike caught in early benchmark profiling. Updated Scenario 11 in [`scripts/benchmark.mjs`](../scripts/benchmark.mjs) to test static paused (`wind=0`) scheduler suspension (`0` draws).
- **Benchmark Verification:** Executed [`scripts/benchmark.mjs`](../scripts/benchmark.mjs) across all 17 species & 12 scenarios under Chromium SwiftShader (`docs/v3-phase2-benchmark.json`), published full before/after report in [`docs/BENCHMARKS.md`](BENCHMARKS.md) (Low vertex reductions `66.2%–66.6%`, `3.53×` faster `1920×1080` PNG export, `0` idle static draws, `6 -> 6` buffers over 50 navigations), and verified `npm run check` (`194 passed`) + `npm run test:unit` (`36 passed`).
- **Phase 2 Gate:** Passed cleanly! Advancing to Phase 3 (Botanical Artistic Refinement).

---

## Phase 3 — Botanical & Artistic Refinement (Completed)

### 3.1 Multi-Angle Gossamer Silk Threads, Depth Cueing & Low LOD Point Fill
- **Changes:** Redesigned `addGossamerWeb` in [`src/particles/atmosphere.js`](../src/particles/atmosphere.js) to weave 3D multi-angle diagonal silk threads instead of flat same-Z horizontal scanlines, and replaced the inline duplicate loop in [`LilyBloom.html`](../LilyBloom.html). Added subtle `q.z` nocturnal depth shading (`1.0 - uInk`) in [`src/webgl/shaders.js`](../src/webgl/shaders.js) and refined Low-tier point size scaling in [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js) (`1 + (1 - ptsScale) * 0.58`).

### 3.2 Optional Interruptible Camera Presets & Species-Specific Fixes (`docs/SPECIES_REVIEW.md`)
- **Changes:** Added **Front (`1`)**, **Side (`2`)**, and **Detail (`3`)** camera presets in [`src/camera/controller.js`](../src/camera/controller.js), [`src/ui/hud.js`](../src/ui/hud.js), [`src/ui/settingsWiring.js`](../src/ui/settingsWiring.js), and [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js) (static on initial load, pointer-interruptible, disabled under `prefers-reduced-motion`). Audited all 17 species on Ultra & Low plus Bouquet & Garden visually (`read_file` screenshot review), fixing leaf-in-throat overlap & Low LOD vine density in [`MorningGlory.html`](../MorningGlory.html), vertical bud clearance in [`LilyBloom.html`](../LilyBloom.html), stamen/cup separation in [`QueenOfTheNight.html`](../QueenOfTheNight.html), Low LOD lily pad density & soft grain in [`Lotus.html`](../Lotus.html), neck spathe continuity in [`BirdOfParadise.html`](../BirdOfParadise.html), and woven heart/wreath garland stems + outer leaf framing in [`src/bouquet/composer.js`](../src/bouquet/composer.js).
- **Verification:** Documented all 17 species + composite findings in [`docs/SPECIES_REVIEW.md`](SPECIES_REVIEW.md), confirmed updated PNG screenshots visually, verified `npm run check`, `npm run test:unit`, and targeted Playwright E2E camera/determinism checks cleanly.

---

## Phase 4 — Reliability, UX, Accessibility, Mobile & Security (Completed)

### 4.1 WCAG 2.2 AA Compliance (`@axe-core/playwright`), Modal Focus Trap & Recovery
- **Changes:** Added [`src/ui/focusTrap.js`](../src/ui/focusTrap.js) and wired `aria-modal="true"`, `Tab`/`Shift+Tab` trapping, and `Escape`/close focus restoration across Settings, Export Studio, and Field Notes dialogs in [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js), [`src/ui/hud.js`](../src/ui/hud.js), and the gift invitation dialog in [`Bouquet.html`](../Bouquet.html). Added non-destructive storage recovery [`src/storage/recovery.js`](../src/storage/recovery.js) wired into [`src/storage/prefs.js`](../src/storage/prefs.js), [`src/storage/collections.js`](../src/storage/collections.js), and [`src/bouquet/presets.js`](../src/bouquet/presets.js) with startup scan, partial valid-item salvage, and a `Raw Recovery` JSON export button (`src/ui/settingsWiring.js`). Remediated all `axe-core` WCAG 2.2 AA findings cleanly: raised muted text contrast (`index.html` `--dim`/`--muted` >= `4.5:1`), expanded `input[type="range"]`, `.swatch`, and `.seg-btn` interactive target boxes to `>= 24px` (`flower.css`), added `role="group"` to labeled containers (`Bouquet.html`), and associated `<label for="ambDwellRange">` (`Ambient.html`). Added a strict static Content Security Policy (`<meta http-equiv="Content-Security-Policy">`) across all 23 HTML pages.
- **Verification:** Verified `npm run check` (`196 passed`), `npm run test:unit` (`37 passed`), `@axe-core/playwright` E2E suite (`tests/e2e/axe-a11y.spec.js` `10/10` passed with zero WCAG 2.2 AA violations and zero CSP/console errors on Chrome), and Responsive Viewport Sweep (`320px–1920px`). Documented browser and mobile physical-device verification matrix honestly in [`docs/MOBILE_CHECKLIST.md`](MOBILE_CHECKLIST.md) (`Chrome 158` passed; `Edge` launch failed in sandbox / not run; `Firefox`, `Safari`, and physical hardware marked `not run`).

---

## Phase 5 — Selective Optional Additions & Backlog (Completed)

- **Selected Feature E (`src/export/plyExporter.js`, `src/ui/hud.js`, `src/engine/flowerEngine.js`, `src/ui/settingsWiring.js`):** Added binary little-endian Stanford `.ply` point-cloud export (`15 bytes/vertex` `x/y/z + RGB`) from full-bloom specimen + anther pollen vertices (excluding ambient dust spores), cleanly labeled as unmeshed point geometry requiring surface reconstruction before 3D printing.
- **Selected Feature A (`src/export/htmlGiftExporter.js`, `Bouquet.html`):** Added self-contained single-file interactive 3D `.html` gift card download (`17 bytes/vertex` Base64 quantized bloom geometry + interactive WebGL/2D fallback renderer, envelope unlock, orbit/pinch camera, strict `default-src 'none'` CSP, and DOM `textContent`-only rendering neutralizing `</script>` injection).
- **Deferred Options Logged:** Recorded `B, C, D, F, G` rationale cleanly in [`docs/BACKLOG.md`](BACKLOG.md).
- **Verification:** Verified via [`tests/unit/optional-exporters.test.js`](../tests/unit/optional-exporters.test.js) and Phase 5 Playwright download & offline-card tests in [`tests/e2e/herbarium.spec.js`](../tests/e2e/herbarium.spec.js).

---

## Phase 6 — Final Gate, Final Benchmark & Release Documentation (Completed)

- **Full Verification Gate:** Executed `npm run check` (`198 passed, 0 failed`), `npm run test:unit` (`41 passed, 0 failed`), full `npm run test:e2e` (`54 passed, 0 failed` across `axe-a11y.spec.js` and `herbarium.spec.js` on Chrome 158 SwiftShader), and [`scripts/benchmark.mjs`](../scripts/benchmark.mjs) outputting [`docs/v3-final-benchmark.json`](v3-final-benchmark.json).
- **Release Docs:** Published final before/after report in [`docs/V3_REPORT.md`](V3_REPORT.md), updated [`docs/ARCHITECTURE.md`](ARCHITECTURE.md), repaired duplicate `storage/` entries in [`README.md`](../README.md), and published `3.0.0` release notes in [`CHANGELOG.md`](../CHANGELOG.md).

---

## v3.0 Release Hardening Follow-up

### Task 1 — Release Hygiene (`docs/RELEASE_CHECKLIST.md`)
- Verified `v2.0-baseline` points to `896132a` and pushed `v2.0-baseline` tag cleanly to `origin` (`git push origin v2.0-baseline`).
- Kept `package.json` at `2.0.0` until Tasks 2–6 pass.
- Created [`docs/RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md) documenting exact repository About description, website URL, 11 topics, `gh repo edit` commands, and explicit owner verification notes.

### Task 2 — Default-Scene Idle Low-Power Scheduler (`src/engine/scheduler.js`, `src/camera/controller.js`, `src/engine/flowerEngine.js`)
- Added `DEFAULT_IDLE_LOW_POWER_MS` (`10,000 ms`), `DEFAULT_IDLE_LOW_POWER_FPS` (`24 FPS`), `classifySchedulerMode()`, and `noteActivity()` in [`src/engine/scheduler.js`](../src/engine/scheduler.js). When bloom is settled/paused and user input pauses for 10 s while wind/atmosphere remain enabled, the scheduler caps redraws to `min(userFpsCap, 24) FPS` (`dt <= 0.1 s` so wind sways in real time), wakes back to full rate instantaneously on pointer/keyboard/HUD input, stays `0 FPS` when static (`wind = 0` or `reducedMotion: true`) or hidden.
- Measured on Chromium `158` (`ANGLE Vulkan SwiftShader`): `Designer.html` (`Low`, `320×240`) Active Wind `116.9 draws/s` (`30.6 FPS`) -> `idle-low-power` `90.0 draws/s` (`22.5 FPS`) -> `wind = 0` `0.0 draws/s` -> `Hidden tab` `0.0 draws/s`. At `1280×800` on `LilyBloom.html` (`Ultra`), CPU fillrate sits below 24 FPS (`34.0 -> 23.6 draws/s`, `0.0 draws/s` when `wind = 0` or hidden).
- Verified via `npm run check` (`198 passed`), [`tests/unit/scheduler.test.js`](../tests/unit/scheduler.test.js) (`43 passed`), and [`tests/e2e/herbarium.spec.js`](../tests/e2e/herbarium.spec.js) (`2/2` scheduler + wake-on-input E2E passed).

### Task 3 — Forced-GC 50-Cycle Memory Leak Proof (`scripts/memory-leak-check.mjs`, `docs/memory-leak-evidence.json`)
- Updated leak harness to launch Chromium (`--js-flags=--expose-gc`) and invoke CDP `HeapProfiler.collectGarbage` + `Memory.getDOMCounters` + `Runtime.getHeapUsage` at cycles `0, 10, 20, 30, 40, 50` across both multi-route navigation (landing on `LilyBloom.html` at every checkpoint) and same-document palette rebuilds.
- **Navigation 50-cycle results (`docs/memory-leak-evidence.json`):** Post-GC JS heap moved `1.725 MB` (cycle 10) -> `1.730 MB` (cycle 50) (`+0.27%`, OLS slope `+113.9 bytes/cycle`, $R^2 = 0.0626$), DOM nodes `379 -> 379` (`0%`), JS listeners `72 -> 72` (`0%`), WebGL buffers/programs `6 -> 6` / `2 -> 2` (**Passed**). This proves the earlier unforced `54 -> 108 MB` delta was V8 deferred GC headroom, not a retained leak.
- **In-page Rebuild 50-cycle results:** Post-GC heap moved `2.583 MB` (cycle 10) -> `2.708 MB` (cycle 50) (`+4.83%`, within `<10%`), DOM nodes `411 -> 409` (`-0.49%`), listeners `86 -> 86` (`0%`), WebGL buffers `6 -> 6` (**Passed**).

### Task 4 — LOD Memory Honesty Evaluation (`gl.bufferData` Measurement)
- Measured actual WebGL1 `gl.bufferData` uploads and `gl.drawArrays` vertex submissions across `Low`, `Medium`, and `Ultra` in Chromium `158` (`ANGLE Vulkan SwiftShader`):
  - `BleedingHeart.html`: `11,887,480 B` uploaded (`6` calls) on `Low` / `Med` / `Ultra`; vertices `45,038` / `90,109` / `133,845`.
  - `QueenOfTheNight.html`: `17,570,784 B` uploaded on `Low` / `Med` / `Ultra`; vertices `66,580` / `133,455` / `198,428`.
  - `LilyBloom.html`: `36,901,040 B` uploaded on `Low` / `Med` / `Ultra`; vertices `139,533` / `279,940` / `418,090`; live `Low -> Ultra` upgrade emitted `0` extra `bufferData` bytes.
- **Architectural Decision:** Kept full-size sorted VBOs because WebGL1 `bufferSubData` cannot resize a smaller allocation (`bufferData` realloc on upgrade would force keeping `37 MB` duplicate CPU arrays on JS heap or hitting `~0.9–2.8 s` rebuild stalls on `LilyBloom`). Updated `README.md` and `docs/V3_REPORT.md` to state plainly that `Low` cuts vertex/fragment work and DPR backbuffer size (`1.0×` vs `2.0×`), **not** GPU VBO allocation.

### Task 5 — Modularize `flowerEngine.js` Below 700 Lines (`src/webgl/renderer.js`, `src/performance/manager.js`, `src/ui/settingsWiring.js`)
- Extracted WebGL shader compilation, static LRU buffer uploads/deletions, attribute binding, uniform caching, and multi-pass drawing into [`src/webgl/renderer.js`](../src/webgl/renderer.js) (`createWebGLRenderer`).
- Moved `formatPerfHudText()` into [`src/performance/manager.js`](../src/performance/manager.js) and keyboard shortcut + Tour `postMessage` bindings into [`src/ui/settingsWiring.js`](../src/ui/settingsWiring.js).
- Reduced [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js) from `1,007` lines down to **`637` lines** with zero circular imports and zero behavior changes.
- Verified `npm run check` (`199 passed`), `npm run test:unit` (`44 passed`), and `10/10` WebGL/lifecycle/export E2E checks cleanly.

### Task 6 — Cross-Browser Playwright Projects (`firefox`, `webkit`, `mobile-chromium`) & CI Matrix
- Added `chromium`, `firefox`, `webkit`, and `mobile-chromium` (`Pixel 5`) projects cleanly in [`playwright.config.mjs`](../playwright.config.mjs), isolating Chromium-specific SwiftShader flags so Firefox and WebKit launch cleanly.
- Created [`tests/e2e/cross-browser.spec.js`](../tests/e2e/cross-browser.spec.js) (`21` `@smoke` checks: WebGL1 init, `BASE_VS` & `TRAP_VS` shader compiles, all 17 species renders, `localStorage`, `#v=2` sharing, reduced motion, and context loss recovery) and added a 3-engine matrix (`chromium` + `mobile-chromium`, `firefox`, `webkit`) in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).
- Installed Playwright `firefox` (`159.0` / `v1572`) and `webkit` (`27.2` / `v2388`) cleanly and executed all 4 projects: `chromium` (`21/21` smoke + `54` core E2E), `mobile-chromium` (`21/21`), `webkit` (`21/21` in sandbox), and `firefox` (`21/21` outside sandbox; sandboxed run blocked by Windows `%TEMP%` profile directory write). Marked macOS/iOS Safari, Microsoft Edge, and physical devices `'not run'` honestly in `README.md` and `docs/MOBILE_CHECKLIST.md`.

### Task 7 — Contact Sheet Visual Verification & Fixed-Seed Perceptual Regression (`scripts/contact-sheet.mjs`, `tests/e2e/visual-regression.spec.js`)
- Generated 17-species Ultra vs. Low fixed-seed contact sheet ([`docs/screenshots/low-vs-ultra-contact-sheet.png`](screenshots/low-vs-ultra-contact-sheet.png)) plus per-platform PNG baselines (`tests/e2e/baselines/win32/`) and cross-platform structural signatures (`tests/e2e/baselines/structural-signatures.json`).
- Visually inspected all 17 pairs: all species preserve `90.8%–97.6%` lit silhouette coverage at `Low`. Tuned [`SPECIES_LOD_MINIMUMS`](../src/species/registry.js) floors for the three lowest/finest silhouettes while staying `<= 35%` of total points: `spider-lily` (`pts: 62500, hair: 9200, conn: 2200, pollen: 320`), `bird-of-paradise` (`pts: 45500, hair: 1400, conn: 1200, pollen: 150`), and `bleeding-heart` (`pts: 43000, hair: 1400, conn: 1200, pollen: 180`).
- Added fixed-seed perceptual visual regression suite ([`tests/e2e/visual-regression.spec.js`](../tests/e2e/visual-regression.spec.js), `5/5` passing cleanly alongside `npm run check` `199` and `npm run test:unit` `44`).

### Task 8 — One-Tap HUD `Copy device report` (`generateDeviceReport`, `hud.js`, `settingsWiring.js`)
- Exposed `gpuVendor`, `viewport`, `rawDpr`, and `userAgent` in [`src/webgl/renderer.js`](../src/webgl/renderer.js) and [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js).
- Added [`generateDeviceReport()`](../src/performance/manager.js) and `#perfCopyDeviceBtn` (`Copy device report`) inside the HUD Diagnostics Overlay (`src/ui/hud.js`, `src/ui/settingsWiring.js`, responsive wrap in `flower.css`) with clipboard write + textarea fallback + toast confirmation.
- Documented real-phone capture workflow in [`docs/MOBILE_CHECKLIST.md`](MOBILE_CHECKLIST.md) and verified with unit + Playwright E2E tests.

### Final Hardening Gate (`v3.0.0` Bump, Re-benchmark & Multi-Engine E2E)
- Bumped `package.json` `"version"` and `sw.js` `CACHE_NAME` (`nocturne-herbarium-v3.0.0`) after Tasks 1–8 passed cleanly.
- Re-executed `npm run check` (`199 passed`), `npm run test:unit` (`45 passed`), [`scripts/benchmark.mjs`](../scripts/benchmark.mjs) (`docs/v3-final-benchmark.json` + `docs/memory-leak-evidence.json`, forced-GC nav `-0.23%` / rebuild `+2.17%`), Chromium Desktop (`81/81`), Mobile Chromium (`21/21`), Playwright WebKit (`21/21`), and Playwright Firefox (`21/21` outside sandbox).
- Updated `docs/V3_REPORT.md`, `docs/BENCHMARKS.md`, `README.md`, and `CHANGELOG.md` strictly with observed measurements and explicit Known Limitations / Not Run disclosures.

### Post-Release Fix — FPS-Cap Relative `Auto` Thresholds & `120 Hz` Scheduler Calibration
- Updated [`createPerformanceManager`](../src/performance/manager.js) so `Auto` quality no longer compares every device against fixed 60 FPS thresholds (`< 40` / `>= 56`) or clamps `Low` tier to 30 FPS when `fpsCap = 60`:
  - Introduced `getEffectiveTargetFps()` combining explicit `fpsCap` (`30`, `60`), `batterySaver` (`30`), and auto-calibrated `nativeRefreshHz` (`60` default, stepping up cleanly on `>= 68 FPS` displays such as `120 Hz`).
  - Converted hysteresis window thresholds relative to effective target: downshift at `FPS < 0.8 * effTarget` for `3` active windows, upshift at `FPS >= 0.93 * effTarget` for `5` active windows past the `4.5 s` cooldown, and reset streak counters on target-cap changes.
  - Ignored `idle` (`idle-low-power`), `paused`, and `hidden` frames so `24 FPS` settled-wind windows never accumulate slow-window strikes or pollute active frame metrics.
- Fixed [`createRenderScheduler`](../src/engine/scheduler.js) (`effCap < 500`, `0.82` frame-interval tolerance) so `fpsCap = 60` actively throttles `120 Hz` `rAF` callbacks (`60 FPS`) while preserving VSync smoothness at `60 Hz`.
- Verified via `npm run check` (`199 passed, 0 failed`), `npm run test:unit` (`47/47` passing including new `fpsCap: 30`, `60`, `Native`, idle immunity, and `120 Hz` scheduler tests in [`tests/unit/performance.test.js`](../tests/unit/performance.test.js)), and `3/3` Chromium scheduler/HUD E2E specs.

### Post-Release Fix — Deadline-Based Frame Limiter for Non-Integer Refresh/Cap Ratios
- Replaced the elapsed-time guard (`now - lastFrameTs < 0.82 * minMs`) in [`createRenderScheduler`](../src/engine/scheduler.js) with a remainder-preserving deadline limiter:
  - Estimates live VSync interval (`vsyncMs`) from the median of the last `15` `rAF` deltas (`1–100 ms`), renders when `now >= nextDue - vsyncMs * 0.5`, advances `nextDue += minMs` to preserve phase across non-integer ratios (`90/60`, `144/60`, `165/60`), and resyncs `nextDue = now` whenever `now - nextDue > 2 * minMs` (and cleanly resets pacing across `idle`, `suspended`, `start`, and `resume`).
- Added jittered multi-refresh unit tests in [`tests/unit/scheduler.test.js`](../tests/unit/scheduler.test.js) covering `60`, `90`, `120`, `144`, and `165 Hz` across caps `30`, `60`, and `Native` (all within `+/-5%`), multi-frame stall resync on `144 Hz / cap 60`, and verifying `Auto` stays on `ultra` in a `90 Hz / cap 60` light scene.
