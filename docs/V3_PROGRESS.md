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
