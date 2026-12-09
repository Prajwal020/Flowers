# Nocturne Herbarium v3.0 — Baseline Audit (`v2.0-baseline`)

**Baseline Tag:** `v2.0-baseline` (commit `896132a`)  
**Measurement Date:** `2026-12-09T11:48:19Z`  
**Environment:** Windows (`win32 10.0.26300`, 12 logical CPUs), `Chromium 158.0.8127.108` headless, Viewport `1280×800`, `DPR 1`  
**WebGL Renderer (`WEBGL_debug_renderer_info`):** `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` — **Software Rasterizer (CPU timing only; NOT hardware GPU performance)**.

> [!NOTE]
> Under SwiftShader software rasterization, FPS and frame time values reflect CPU rasterization throughput for comparative diagnostics across builds and MUST NOT be represented as physical GPU performance. Submitted vertex counts, draw calls, active WebGL resource counts, and GPU buffer bytes are deterministic hardware-independent metrics.

---

## 1. Baseline Test & Verification Status (`v2.0-baseline`)

| Suite | Status | Counts | Notes |
|---|---|---|---|
| `npm run check` (`scripts/check-integrity.mjs`) | Passed | `190 passed, 0 failed` | Links, JS syntax, JSON-LD, zero `innerHTML` |
| `npm run test:unit` (`node --test tests/unit/*.test.js`) | Passed | `26 passed, 0 failed` | Includes new frozen v2.0 compatibility suite ([`fixtures-compat.test.js`](../tests/unit/fixtures-compat.test.js)) |
| `npm run test:e2e` (`Chromium` + SwiftShader) | Passed | `37 passed, 0 failed` | Full 17-species WebGL render, Bouquet, Gift, Garden, Designer, Ambient, Export, SEO/PWA, Responsive |
| Cross-browser (`Firefox`, `WebKit`) | **Not run (v2.0)** | — | Evaluated & extended in Phase 4 once cross-browser Playwright binaries/capability paths are added |
| Physical mobile hardware | **Not run** | — | Automated desktop/headless emulation cannot validate real hardware thermals/touch; documented for manual check |

---

## 2. Audit of Suspected Weaknesses

| # | Suspected Issue | Verdict | Verified Code & Telemetry Evidence |
|---|---|---|---|
| 1 | **LOD only filters in the shader; full `drawArrays` counts unchanged across tiers.** | **Confirmed** | [`shaders.js`](../src/webgl/shaders.js#L80-L125) discards vertices in `main()` via `aSF.x > uPtsKeep` / `uLineKeep`, while [`flowerEngine.js`](../src/engine/flowerEngine.js#L677-L737) submits full `B.pts.n` / `B.conn.n` / `B.hair.n`. Benchmark confirms `LilyBloom.html` submits **`418,890` vertices** on both `Low` and `Ultra` (`0%` reduction). |
| 2 | **Render loop keeps running when bloom is paused or scene is static.** | **Confirmed** | [`flowerEngine.js`](../src/engine/flowerEngine.js#L784) reschedules `requestAnimationFrame(frameLoop)` unconditionally while visible (`document.hidden` does suspend at lines `577–585`). Paused `LilyBloom.html` over `1200ms` still executed **`28` unnecessary draw calls**. Additionally, [`bloomController.js`](../src/engine/bloomController.js#L55) gates uniform time `t += dt` on `!paused`, freezing ambient wind/particles when paused. |
| 3 | **`preserveDrawingBuffer: true` is in use.** | **Confirmed** | [`flowerEngine.js`](../src/engine/flowerEngine.js#L38) initializes WebGL with `{ antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true }`, retaining the backbuffer continuously for `#snapBtn` reads. |
| 4 | **`flowerEngine.js` mixes too many responsibilities.** | **Confirmed** | [`flowerEngine.js`](../src/engine/flowerEngine.js) is `877` lines combining WebGL initialization/context loss, buffer lifecycle, shader uniform setup, HUD wiring, settings/backup JSON I/O, export click flows, keyboard shortcuts, Tour messaging, resizing, and rAF loop. |
| 5 | **Geometry generation may not be deterministic (unseeded `rand()`/`rnd()`).** | **Partial** | `rebuildBuffers()` calls `resetSeed(cfg.seed \|\| 20261110)` ([`flowerEngine.js`](../src/engine/flowerEngine.js#L106)), and `Ambient.html` resets per slide (`L137`). **However**: `initGPU()` calls `buildAtmosphere()` BEFORE the first `resetSeed` (mutating shared PRNG prior to first scene), `buildScene()` alone on standalone species lacks an intrinsic per-species+palette seed if invoked outside `flowerEngine`, `Dandelion.html` / `Bouquet.html` / `Designer.html` / `Garden.html` / `index.html` mix `Math.random()`, and buffer byte equality across double builds had no dedicated automated test. |
| 6 | **Uncached uniform/attribute locations, redundant bindings/state changes, per-frame allocations.** | **Partial** | Uniform & attribute locations **are** cached once per linked program in [`shaders.js`](../src/webgl/shaders.js#L243-L246). **However**, `bind()` re-enables/rebinds all 7 vertex attributes per draw call ([`flowerEngine.js`](../src/engine/flowerEngine.js#L130-L145)), `setUniforms()` re-uploads ~21 uniforms 3× per frame + allocates `[0, 0, 0, 0]` (`L634`), and `rotationMatrix()` allocates a fresh 9-float JS array every frame (`L648`). |
| 7 | **Species pages duplicate SEO/OG head block & palette boilerplate; unexplained magic numbers.** | **Confirmed** | All 23 `.html` pages embed ~22 lines of identical SEO/PWA `<meta>` tags, individual species embed `PALETTES` & procedural loop constants inline (`0.72`, `-0.62`, etc.), and [`VenusFlytrap.html`](../VenusFlytrap.html#L70-L167) duplicates the `BASE_VS` shader preamble inline. |
| 8 | **README duplicated `storage/` entries & unverified claims; GitHub metadata missing.** | **Confirmed** | [`README.md`](../README.md#L102-L111) listed `storage/` twice in its file tree (`L102-105` & `L110-111`), claimed `test:unit` / perf behavior generically without measured environment labels, and local files cannot confirm GitHub remote description/topics without API auth (documented in deliverables to set remotely). |

---

## 3. Baseline Telemetry (`docs/baseline-benchmark.json`)

### 3.1 All 17 Botanical Species Profile (Ultra Tier, 1280×800, DPR 1, SwiftShader CPU)

Ranked by submitted vertices per frame (primary GPU bottleneck metric):

| Rank | Specimen | File | Submitted Verts / Frame | Points | Lines | Draw Calls | Live GPU Buffer (MB) | First Draw (ms, CPU) | Median Frame (ms, SwiftShader CPU) | Estimated Heap (MB) |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | **Stargazer Lily** | `LilyBloom.html` | `418,890` | `374,470` | `44,420` | `4` | `35.26` | `2,738.3` | `166.7` | `51.3` |
| 2 | **Wisteria Cascade** | `Wisteria.html` | `367,807` | `319,727` | `48,080` | `4` | `30.97` | `682.3` | `141.7` | `41.2` |
| 3 | **Dahlia Mandala** | `Dahlia.html` | `300,080` | `286,000` | `14,080` | `4` | `25.29` | `582.5` | `116.7` | `32.5` |
| 4 | **Velvet Rose** | `Rose.html` | `284,230` | `273,430` | `10,800` | `4` | `23.96` | `726.1` | `124.9` | `32.0` |
| 5 | **Hydrangea Cloud** | `Hydrangea.html` | `255,792` | `248,900` | `6,892` | `4` | `21.57` | `545.8` | `124.9` | `29.7` |
| 6 | **Sunflower** | `Sunflower.html` | `226,060` | `211,340` | `14,720` | `4` | `19.08` | `393.8` | `116.7` | `30.6` |
| 7 | **Sakura Branch** | `Sakura.html` | `215,860` | `196,560` | `19,300` | `4` | `18.22` | `610.7` | `108.4` | `32.3` |
| 8 | **Red Spider Lily** | `SpiderLily.html` | `211,810` | `181,850` | `29,960` | `4` | `17.88` | `599.4` | `108.3` | `34.6` |
| 9 | **Queen of the Night** | `QueenOfTheNight.html` | `198,428` | `183,676` | `14,752` | `4` | `16.76` | `581.5` | `99.9` | `31.1` |
| 10 | **Sacred Lotus** | `Lotus.html` | `188,105` | `173,665` | `14,440` | `4` | `15.89` | `545.0` | `108.4` | `28.7` |
| 11 | **Fern & Night Fungi** | `Fern.html` | `181,144` | `169,976` | `11,168` | `4` | `15.31` | `250.5` | `91.7` | `31.1` |
| 12 | **Passionflower** | `Passionflower.html` | `165,941` | `154,965` | `10,976` | `4` | `14.03` | `343.1` | `91.7` | `31.8` |
| 13 | **Morning Glory** | `MorningGlory.html` | `162,800` | `153,480` | `9,320` | `4` | `13.77` | `248.9` | `91.6` | `25.8` |
| 14 | **Venus Flytrap** | `VenusFlytrap.html` | `156,844` | `151,840` | `5,004` | `4` | `13.27` | `245.9` | `75.0` | `25.5` |
| 15 | **Dandelion Clock** | `Dandelion.html` | `154,690` | `147,460` | `7,230` | `4` | `13.09` | `216.7` | `83.3` | `25.7` |
| 16 | **Bird of Paradise** | `BirdOfParadise.html` | `138,680` | `131,240` | `7,440` | `4` | `11.74` | `305.6` | `75.0` | `24.5` |
| 17 | **Bleeding Heart** | `BleedingHeart.html` | `133,845` | `124,805` | `9,040` | `4` | `11.34` | `242.8` | `75.0` | `26.6` |

### 3.2 Benchmark Scenarios Across Quality Tiers (`Low`, `Medium`, `Ultra`)

| Scenario | Low Verts / Draws | Medium Verts / Draws | Ultra Verts / Draws | Ultra Live Bytes | Observation |
|---|---|---|---|---:|---|
| 1. Lightest flower (`BleedingHeart.html`) | `133,845` / `4` | `133,845` / `4` | `133,845` / `4` | `11,887,480` | **0% vertex reduction on Low** |
| 2. Medium flower (`QueenOfTheNight.html`) | `198,428` / `4` | `198,428` / `4` | `198,428` / `4` | `17,570,784` | **0% vertex reduction on Low** |
| 3. Heaviest flower (`LilyBloom.html`) | `418,890` / `4` | `418,890` / `4` | `418,890` / `4` | `36,971,440` | **0% vertex reduction on Low** |
| 4. 5-flower Bouquet (`Bouquet.html`) | `123,164` / `4` | `123,164` / `4` | `123,164` / `4` | `10,947,552` | **0% vertex reduction on Low** |
| 5. 8-plant Garden (`Garden.html`) | `89,737` / `5` | `89,737` / `5` | `89,737` / `5` | `7,977,816` | **0% vertex reduction on Low** |
| 6. Designer interaction (`Designer.html`) | — | — | `44,175` / `4` | `3,996,520` | Randomize rebuild elapsed `511.2 ms` (incl. `260 ms` debounce/wait), `6` active buffers |
| 7. Tour mode (`Tour.html`) | — | Nested iframe GL | — | — | Main window delegates WebGL to child `<iframe>` (page-level spy sees 0 outer draws) |
| 8. Ambient mode (`Ambient.html`) | — | `33,733` / `5` | — | `3,049,464` | `cumulativeUploadBytes: 5,989,808` (uploads initial + applied theme) |
| 9. High-res PNG export (`1920×1080`) | — | — | — | — | Export duration `3,330.8 ms` on SwiftShader; restored `1280×800` canvas cleanly |
| 10. Repeated navigation (`50 cycles`) | — | — | — | — | `activeBuffers: 6 -> 6`, `activePrograms: 2 -> 2`; `jsHeapKB: 51,542 -> 94,561` (+83% across 50 loads) |
| 11. Static-scene suspension (`1200ms` paused) | — | — | `28` draws (`1200ms`) | — | Keeps redrawing continuously when paused & stationary |
| 12. Quality switch (`Ultra -> Low` on Lily) | `418,890` / `4` | — | `418,890` / `4` | — | Bloom preserved (`100%`), submitted geometry unreduced |

---

## 4. Phase 1 Gate Checklist

- [x] Existing checks & tests executed (`190` integrity, `26` unit, `37` E2E — all passing).
- [x] Frozen v2.0 compatibility fixtures added permanently ([`fixtures-compat.test.js`](../tests/unit/fixtures-compat.test.js)).
- [x] All 8 suspected weaknesses audited and verified with file/line/metric proof.
- [x] Reproducible benchmark script implemented ([`scripts/benchmark.mjs`](../scripts/benchmark.mjs)) & JSON emitted ([`docs/baseline-benchmark.json`](../docs/baseline-benchmark.json)).
- [x] Git tag `v2.0-baseline` created at unmodified v2.0 commit `896132a`.
- [x] `docs/BASELINE.md` written -> **Cleared to begin Phase 2.**
