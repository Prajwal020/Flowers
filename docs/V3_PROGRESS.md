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
