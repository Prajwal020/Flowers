# Nocturne Herbarium v3.0 — Final Engineering & Release Report

**Repository:** `https://github.com/Prajwal020/Flowers`  
**Live Deployment:** `https://prajwal020.github.io/Flowers/`  
**Baseline Reference:** Tag `v2.0-baseline` (`896132a`)  
**Measurement Environment:** Windows 11 (`win32 10.0.26300`, 12 logical CPUs), `Chromium 158.0.8127.108` headless, Viewport `1280×800`, `DPR 1`, `WEBGL_debug_renderer_info` = `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` (`isSoftwareRasterizer: true`).

> [!IMPORTANT]
> **Measurement Transparency:** All FPS, median frame time, and p95 frame time figures below were recorded on the **SwiftShader CPU software rasterizer**, not a physical discrete/mobile GPU. They serve solely as deterministic comparative CPU rasterization baselines between `v2.0-baseline` and `v3.0`. Hardware GPU execution, `Firefox`, `Microsoft Edge`, `Safari/iOS`, and physical smartphone benchmarks were **not run** in this environment and are labeled honestly throughout.

---

## 1. Initial Audit & Baseline Diagnostics (`v2.0-baseline`)

Before modifying runtime code, [`docs/BASELINE.md`](BASELINE.md) tagged unmodified v2.0 (`896132a`), captured [`docs/baseline-benchmark.json`](baseline-benchmark.json), and audited 8 suspected technical weaknesses:
1. **Shader-Only LOD (Confirmed):** `LilyBloom.html` submitted all `418,890` vertices on `Low`, `Medium`, and `Ultra`, discarding filtered primitives only inside the vertex shader.
2. **Unconditional `rAF` Rendering Loop (Confirmed):** Paused stationary scenes still executed `28` full WebGL draws over `1,200 ms`, while paused bloom froze time uniform `uT`.
3. **Continuous `preserveDrawingBuffer: true` (Confirmed):** Retained the backbuffer every frame exclusively for snapshot reads.
4. **Monolithic Engine Orchestrator (Confirmed):** `src/engine/flowerEngine.js` (`877` lines) coupled GPU draw lifecycle, settings UI bindings, backup JSON I/O, export triggers, and diagnostics formatting.
5. **Partial PRNG Contamination (Confirmed):** `buildAtmosphere()` mutated global `_seed` prior to first species draw, while `Dandelion.html` mixed `Math.random()` in per-frame pappus seed dispersal.
6. **Per-Frame State & Matrix Allocations (Confirmed):** Vertex attrib arrays were re-enabled per draw call, 21 uniforms re-uploaded across multiple draws/frame, and `rotationMatrix()` allocated a fresh array each frame.
7. **Botanical Silk Scanline Artifacts & Framing (Confirmed in Phase 3):** `addGossamerWeb` binned threads into flat same-Z horizontal bars (`LilyBloom.html` duplicated the loop inline), `MorningGlory.html` overlapped lower leaf vertices inside a trumpet throat, and `Bouquet.html` heart/wreath compositions lacked woven garland stems.
8. **Documentation & Accessibility Gaps (Confirmed):** `README.md` duplicated `storage/` lines (`L102-111`), native focus trapping (`Tab`/`Escape`) was absent on modal popovers, corrupted `localStorage` lacked raw rescue download, HTML pages lacked static `Content-Security-Policy` headers, and touch/contrast checks had not been audited against automated `axe-core` WCAG 2.2 AA rules.

---

## 2. Final v3.0 Modular Architecture

All modules are native browser ES modules with **zero production dependencies** and static GitHub Pages compatibility:

| Layer | Modules | Responsibility |
|---|---|---|
| **Core Engine & Scheduling** | [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js), [`src/engine/scheduler.js`](../src/engine/scheduler.js), [`src/engine/bloomController.js`](../src/engine/bloomController.js) | WebGL1 init/recovery, demand-driven `rAF` (suspending on hidden tab, off-screen `IntersectionObserver`, and static idle), decoupled ambient/bloom clocks. |
| **WebGL & Lifecycle** | [`src/webgl/shaders.js`](../src/webgl/shaders.js), [`src/webgl/resources.js`](../src/webgl/resources.js) | Pinned attributes (`0..6`), GLSL `q.z` subtle depth cueing, compile/link cleanup, unified handle/timer/URL disposal, `2`-entry bounded LRU CPU cache (`<= 12 MB`). |
| **Geometry & LOD** | [`src/math/prng.js`](../src/math/prng.js), [`src/geometry/primitives.js`](../src/geometry/primitives.js), [`src/geometry/lod.js`](../src/geometry/lod.js), [`src/particles/atmosphere.js`](../src/particles/atmosphere.js) | FNV-1a `hashSeed`, isolated `createRng()`, zero-alloc scalar `posInto`/`normalInto` & `addStemCurve`, in-place **American Flag Sort** (`< 1 KB` scratch), multi-angle 3D `addGossamerWeb`. |
| **Camera, Perf & Audio** | [`src/camera/controller.js`](../src/camera/controller.js), [`src/performance/manager.js`](../src/performance/manager.js), [`src/audio/engine.js`](../src/audio/engine.js) | Orbit/pinch touch, pointer-interruptible presets (`1/2/3`), `60`-sample circular frame ring (`medianMs`/`p95Ms`), `fpsCap` (`30`/`60`/Native), `batterySaver`, WebAudio chime/wind/rain. |
| **Botanical Studios** | [`src/species/registry.js`](../src/species/registry.js), [`src/bouquet/composer.js`](../src/bouquet/composer.js), [`src/bouquet/presets.js`](../src/bouquet/presets.js), [`src/garden/composer.js`](../src/garden/composer.js), [`src/designer/generator.js`](../src/designer/generator.js) | Canonical 17-species catalog, 8 bouquet layouts with woven garland stems, 9 occasions, 8-plant gardens, bounded parametric designer. |
| **UI & Accessibility** | [`src/ui/hud.js`](../src/ui/hud.js), [`src/ui/settingsWiring.js`](../src/ui/settingsWiring.js), [`src/ui/focusTrap.js`](../src/ui/focusTrap.js) | Extracted HUD/settings/export wiring, modal `Tab`/`Shift+Tab` focus trap & `Escape` restore, XSS-safe DOM builders (zero `innerHTML`). |
| **Export & Storage** | [`src/export/mediaExporter.js`](../src/export/mediaExporter.js), [`src/export/plyExporter.js`](../src/export/plyExporter.js), [`src/export/htmlGiftExporter.js`](../src/export/htmlGiftExporter.js), [`src/storage/prefs.js`](../src/storage/prefs.js), [`src/storage/collections.js`](../src/storage/collections.js), [`src/storage/share.js`](../src/storage/share.js), [`src/storage/recovery.js`](../src/storage/recovery.js), [`src/storage/pwa.js`](../src/storage/pwa.js) | `preserveDrawingBuffer: false` synchronous PNG/WebM export, binary little-endian `.ply` point clouds, self-contained offline `.html` gift cards, non-destructive `Raw Recovery` JSON export, strict `#v=2` validation, SW caching. |

---

## 3. Before & After Performance Comparison (`v2.0-baseline` vs. Final v3.0)

Source files: [`docs/baseline-benchmark.json`](baseline-benchmark.json) (`v2.0-baseline`) and [`docs/v3-final-benchmark.json`](v3-final-benchmark.json) (Final v3.0, Chromium `158` SwiftShader `1280×800`, `DPR 1`).

| Metric / Scenario | `v2.0-baseline` | Final `v3.0` | Measured Delta |
|---|---:|---:|---|
| `LilyBloom.html` (**Low** submitted verts) | `418,890` | `139,533` | **`-66.7%` vs baseline** (`33.4%` of Ultra `418,090`) |
| `LilyBloom.html` (**Medium** submitted verts) | `418,890` | `279,940` | **`-33.2%` vs baseline** (`67.0%` of Ultra) |
| `LilyBloom.html` **Low** SwiftShader frame time | `133.3 ms` med (`233.3 ms` p95, `6.8 FPS`) | `83.3 ms` med (`83.4 ms` p95, `16.9 FPS`) | **`-37.5%` med, `-64.3%` p95, `2.49×` Low CPU FPS** |
| `QueenOfTheNight.html` **Low** submitted verts / time | `198,428` / `83.4 ms` (`12.5 FPS`) | `66,580` / `50.0 ms` (`22.8 FPS`) | **`-66.4%` verts**, `-40.0%` med, **`1.82×` CPU FPS** |
| `BleedingHeart.html` **Low** submitted verts / time | `133,845` / `66.6 ms` (`15.8 FPS`) | `45,038` / `41.7 ms` (`24.9 FPS`) | **`-66.3%` verts**, `-37.4%` med, **`1.58×` CPU FPS** |
| 5-Flower `Bouquet.html` **Low** verts / time | `123,164` / `91.6 ms` (`10.5 FPS`) | `41,043` / `75.0 ms` (`12.3 FPS`) | **`-66.7%` verts** (`33.7%` of Ultra `121,964`) |
| 8-Plant `Garden.html` **Low** verts / time | `89,737` / `74.9 ms` (`12.3 FPS`) | `30,321` / `58.3 ms` (`24.3 FPS`) | **`-66.2%` verts**, `-22.2%` med, **`1.98×` CPU FPS** |
| `Ambient.html` submitted verts (`Medium` default) | `33,733` | `22,258` | **`-34.0%` submitted verts** |
| `Designer.html` first draw / slider rebuild action | `333.1 ms` / `511.2 ms` | `181.1 ms` / `459.8 ms` | **`-45.6%` first draw**, `-10.1%` rebuild action |
| `LilyBloom.html` `1920×1080` PNG export | `3,330.8 ms` | `1,122.9 ms` | **`2.97×` faster** (canvas restored to `1280×800`) |
| Static scene paused (`wind = 0`, `1200ms` idle) | `28` draws | `0` draws | **100% idle draw elimination** |
| Ultra → Low live quality switch (`LilyBloom.html`) | `418,890 -> 418,890` | `418,090 -> 139,533` | **True `gl.drawArrays` prefix slice (`100%` bloom kept)** |
| 50-cycle navigation (`activeBuffers` / `activePrograms`) | `6 -> 6` / `2 -> 2` | `6 -> 6` / `2 -> 2` | **0 net WebGL handle leaks** (drops to `0/0` on `pagehide`) |

### Observed Tradeoffs & LOD GPU Memory Honesty
- **GPU VBO Memory (`gl.bufferData`) vs. Vertex Processing:** Measured directly via `gl.bufferData` interception across tiers: `Low`, `Medium`, and `Ultra` upload **identical** full buffer sizes (`BleedingHeart`: `11,887,480 B`; `QueenOfTheNight`: `17,570,784 B`; `LilyBloom`: `36,901,040 B`). Evaluating prefix-only `Low` upload + `bufferSubData` upgrade showed WebGL1 `bufferSubData` cannot grow a smaller VBO allocation—requiring either full pre-allocation (`0` GPU memory saved), permanent `+37 MB` duplicate JS heap retention, or a `~0.9–2.8 s` main-thread geometry rebuild stall on `LilyBloom` upgrade. We therefore kept full static GPU VBOs (`0 B` extra upload on live `Low -> Ultra` switches) and state plainly that **`Low` reduces vertex/fragment throughput and DPR framebuffer memory (`1.0×` vs `2.0×`), NOT GPU VBO memory**.
- **One-Time Sort vs Zero-Stall Runtime Switching:** Sorting up to `418,090` 88-byte vertices in-place via American Flag Sort (`< 1 KB` scratch) adds `~86–200 ms` to initial one-time `firstDrawMs` on dense species (`LilyBloom` `2,738.3 -> 2,824.5 ms` full page load profile; `QueenOfTheNight` improved `581.5 -> 491.1 ms`), in exchange for `0.0 ms` glitch-free runtime switching between `Low`, `Medium`, and `Ultra`.
- **Browser Heap Under Sequential Navigation:** Peak single-load heap on `LilyBloom.html` stayed level (`52.5 MB -> 54.6 MB`), while the `50`-cycle navigation harness measured Chromium heap `54,509 -> 108,787 KB` (`85,198 KB` in Phase 2) reflecting Chromium V8 garbage collection cadence between rapid reloads without forced GC, while live WebGL buffer/program counts remained strictly `6 -> 6` (dropping cleanly to `0/0` on `pagehide`).
- **`Tour.html` Telemetry Scope:** `Tour.html` renders individual species inside child `<iframe>` canvases; outer window telemetry reports `renderer: unavailable` (`avgFpsCpu` `7.1 FPS` compositor).

---

## 4. Visual, Botanical & Phase 5 Additions

- **Botanical Refinement ([`docs/SPECIES_REVIEW.md`](SPECIES_REVIEW.md)):** All 17 species (at both Ultra `100%` and Low `34%` LOD) plus Bouquet and Garden were visually verified via rendered Chromium screenshots. Fixed flat scanlines (`addGossamerWeb`), removed `LilyBloom.html`'s duplicate inline loop & adjusted `yOff` vertical margin, cleared inner leaf overlap on `MorningGlory.html`, tagged Low LOD pad & spathe foundations (`Lotus.html`, `BirdOfParadise.html`), separated `QueenOfTheNight.html` stamens, and added woven botanical garlands + backdrop leaves to heart/wreath compositions (`src/bouquet/composer.js`).
- **Camera Presets:** Added `Front (1)`, `Side (2)`, and `Detail (3)` camera presets (`0` resets) inside Settings, keeping default loads static, canceling smoothly on pointer input, and disabled cleanly when `prefers-reduced-motion: reduce` is active.
- **Phase 5 Optional Exports (`A` & `E`) & Deferred Backlog ([`docs/BACKLOG.md`](BACKLOG.md)):**
  - **Binary Little-Endian `.ply` Point Cloud (`src/export/plyExporter.js`):** Exports bloomed geometry (`aPos2`) and anther pollen (`aPos0`, excluding ambient dust) at `15 bytes/vertex`. UI and docs explicitly warn that `.ply` contains unmeshed vertices requiring Screened Poisson reconstruction (MeshLab/Blender) prior to watertight mesh printing.
  - **Offline Standalone Interactive `.html` Gift Card (`src/export/htmlGiftExporter.js`, `Bouquet.html`):** Packs `14,000` compact `Int16/Uint8` vertices (`17 bytes/vertex` Base64) + escaped metadata into a self-contained single-file HTML gift card with sealed envelope unlock, WebGL + 2D fallback canvas, `default-src 'none'` CSP, and DOM `textContent`-only rendering (neutralizing `</script>` / XSS strings cleanly).

---

## 5. Automated Verification Results (Observed Only)

Executed immediately prior to release commit on Final v3.0:

| Check / Suite | Command | Outcome | Notes |
|---|---|---|---|
| Repository Integrity & Security | `npm run check` | **`198 passed, 0 failed`** | Link checks, ES module syntax across all files, JSON-LD check, **0 occurrences of `innerHTML`**. |
| Unit Test Suite | `npm run test:unit` | **`41 passed, 0 failed`** (`1033 ms`) | Math, PRNG determinism (`Buffer.compare === 0`), v2.0 fixture compat, American Flag LOD sort, demand scheduler, resource registry, storage recovery, PLY & HTML gift sanitization. |
| Accessibility (`axe-core` WCAG 2.2 AA) & CSP | `tests/e2e/axe-a11y.spec.js` (via `npm run test:e2e`) | **`10 passed, 0 failed`** | Scanned Gallery, `LilyBloom`, `Bouquet`, `Garden`, `Designer`, `Ambient`, `Tour`, open Settings dialog (`>= 4.5:1` contrast, `>= 24px` interactive targets, `<label>` associations), focus trapping & `Escape` restore, and non-destructive corrupted-storage `Raw Recovery`. Zero CSP/console errors. |
| Core E2E, WebGL, Export & Responsive Suite | `tests/e2e/herbarium.spec.js` (via `npm run test:e2e`) | **`44 passed, 0 failed`** (Total E2E: **`54 passed in 2.7m`**) | All 17 species WebGL render, Bouquet composition/sharing/XSS, Tour, Garden, Designer, Ambient, PNG/Transparent PNG & WebM UI, `.ply` binary header/byte verification, offline `.html` card routing (`route.abort()`), 50-cycle + `WEBGL_lose_context` + `pagehide` (`0` leaks), camera presets, reduced motion, SEO/PWA, and zero horizontal overflow across `320`, `375`, `430`, `768`, `1024`, `1440`, `1920px`. |

---

## 6. Cross-Browser & Hardware Matrix (Honest Status)

| Platform / Browser | Status in Final Run | Notes |
|---|---|---|
| **Chromium / Chrome `158` (Windows headless, SwiftShader)** | **Executed — Passed (`54/54`)** | Software WebGL rasterizer; zero CSP or runtime errors. |
| **Microsoft Edge (`msedge`, Windows)** | **Not run (launch error)** | `msedge.exe` exited during headless launch (`Crashpad TransactNamedPipe 0x6D`) in the sandbox environment. |
| **Mozilla Firefox (Desktop)** | **Not run** | Firefox browser binary is not installed on the verification host. |
| **Apple Safari / iOS Safari / Physical Mobile** | **Not run** | macOS/iOS hosts and physical mobile devices unavailable in headless Windows runner; manual verification checklist documented in [`docs/MOBILE_CHECKLIST.md`](MOBILE_CHECKLIST.md). |

---

## 7. Security, Privacy & Known Limitations

1. **Zero `innerHTML` & Strict Static CSP:** Enforced globally across all HTML/JS source by [`scripts/check-integrity.mjs`](../scripts/check-integrity.mjs) plus strict `<meta http-equiv="Content-Security-Policy">` on all 23 HTML pages and `default-src 'none'` on exported offline gift `.html` cards.
2. **Unencrypted Client-Side Sharing Disclosure:** `#v=2&...` fragment links and standalone offline HTML gift cards are **not encrypted** — anyone with the URL or HTML file can read the dedication message; UI hints on `Bouquet.html` communicate this explicitly. Static hosting also cannot synthesize dynamic per-gift Open Graph server previews for shared links.
3. **Storage Corruption Resilience:** Corrupted `localStorage` entries never trigger blind overwrites; valid array items are salvaged when possible, and unparseable raw values remain available via `Settings -> Raw Recovery` JSON export until the user explicitly deletes local data.
4. **Point-Cloud vs Watertight Mesh Export:** `.ply` exports contain point cloud vertices and RGB colors only (no triangle topology or watertight manifold mesh).
5. **Browser Ambient Mode Scope:** `Ambient.html` displays a distraction-free exhibition inside a browser tab/fullscreen window and is not a native OS wallpaper engine.

---

## 8. Key Files Created or Modified Across v3.0

- **New Modules:** `src/engine/scheduler.js`, `src/geometry/lod.js`, `src/webgl/resources.js`, `src/ui/settingsWiring.js`, `src/ui/focusTrap.js`, `src/storage/recovery.js`, `src/export/plyExporter.js`, `src/export/htmlGiftExporter.js`
- **Refactored Core Modules:** `src/engine/flowerEngine.js`, `src/engine/bloomController.js`, `src/geometry/primitives.js`, `src/particles/atmosphere.js`, `src/webgl/shaders.js`, `src/camera/controller.js`, `src/performance/manager.js`, `src/bouquet/composer.js`, `src/bouquet/presets.js`, `src/storage/prefs.js`, `src/storage/collections.js`, `src/export/mediaExporter.js`, `src/ui/hud.js`, `src/species/registry.js`
- **Pages & Styles:** All 23 `.html` files (strict CSP, accessibility labels, `LilyBloom.html` / `MorningGlory.html` / `Lotus.html` / `BirdOfParadise.html` / `QueenOfTheNight.html` / `Dandelion.html` / `Bouquet.html` / `Ambient.html` refinements) and `flower.css`
- **Tests, Scripts & Documentation:** `tests/unit/fixtures-compat.test.js`, `tests/unit/determinism.test.js`, `tests/unit/lod.test.js`, `tests/unit/scheduler.test.js`, `tests/unit/resources.test.js`, `tests/unit/optional-exporters.test.js`, `tests/e2e/axe-a11y.spec.js`, `tests/e2e/herbarium.spec.js`, `scripts/benchmark.mjs`, `docs/BASELINE.md`, `docs/BENCHMARKS.md`, `docs/SPECIES_REVIEW.md`, `docs/MOBILE_CHECKLIST.md`, `docs/BACKLOG.md`, `docs/V3_PROGRESS.md`, `docs/V3_REPORT.md`, `README.md`, `CHANGELOG.md`

---

## 9. Deployment Verification Checklist (`https://prajwal020.github.io/Flowers/`)

- [ ] Confirm GitHub Repository **About** description and **Topics**: `webgl`, `glsl`, `generative-art`, `procedural-generation`, `creative-coding`, `computational-art`, `computer-graphics`, `botanical-art`, `digital-gifting`, `javascript`, `interactive-art`.
- [ ] Confirm GitHub Pages builds from `main` / `/` cleanly with zero `404` ES module/asset loads in DevTools Network tab.
- [ ] Execute physical iOS/Android manual touch & thermal verification steps in [`docs/MOBILE_CHECKLIST.md`](MOBILE_CHECKLIST.md).
- [ ] Smoke-test `#v=2&...` shared gift opening, offline `.html` gift download, and `.ply` import on hardware desktop GPU (`Chrome`, `Edge`, `Firefox`, `Safari`).
