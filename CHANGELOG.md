# Changelog

All notable engineering and experience changes to **Nocturne Herbarium** are documented in this file.

## [3.0.0] — True Prefix LOD, Demand Scheduling, Botanical Refinements, WCAG 2.2 AA & Offline Exporters

### Added & Optimized
- **Deterministic Seeds & True Prefix LOD (`src/math/prng.js`, `src/geometry/lod.js`, `src/geometry/primitives.js`):** Added FNV-1a `hashSeed()`, isolated `createRng()`, zero-alloc scalar `petalSurface` / `addStemCurve` builders, and an in-place 64-bucket **American Flag Sort** (`< 1 KB` temporary scratch) slicing `gl.drawArrays()` directly (`-66.2%` to `-66.7%` vertices on Low vs Ultra with `0 ms` tier-switch stalls and stems prioritized in `[0, 0.22)`).
- **Demand-Driven Render Scheduler & WebGL Lifecycle (`src/engine/scheduler.js`, `src/webgl/resources.js`, `src/webgl/shaders.js`, `src/ui/settingsWiring.js`):** Suspends rendering at `0 FPS` (`0` draws over `1,200 ms`) when hidden, off-screen via `IntersectionObserver`, or stationary with `wind = 0`; pins attributes `0..6`, caches VBOs & per-frame uniforms, bounds CPU scene caching (`<= 12 MB`, `<= 2` LRU slots), extracts HUD settings/export listeners cleanly from `flowerEngine.js`, and switches to `preserveDrawingBuffer: false` with synchronous `gl.finish()` capture (`2.97×` faster `1920×1080` PNG export).
- **FPS Caps, Battery Saver & Diagnostics HUD (`src/performance/manager.js`, `src/storage/prefs.js`):** Added configurable `30 FPS` / `60 FPS` / Native caps, `Battery Saver` mode, 60-frame rolling `medianMs`/`p95Ms` telemetry, and JSON/CSV diagnostics export separating measured, estimated, and unavailable fields cleanly.
- **Botanical & Visual Refinements (`src/particles/atmosphere.js`, `src/bouquet/composer.js`, `LilyBloom.html`, `MorningGlory.html`, `Lotus.html`, `BirdOfParadise.html`, `QueenOfTheNight.html`):** Replaced horizontal scanlines with multi-angle 3D silk threads, added subtle `q.z` depth shading, woven heart/wreath bouquet garland stems with framed outer leaves, and optional `Front (1)` / `Side (2)` / `Detail (3)` camera presets (`disabled` under reduced motion).
- **Accessibility, Security & Storage Recovery (`src/ui/focusTrap.js`, `src/storage/recovery.js`, `flower.css`, all 23 `.html` files):** Added modal `Tab`/`Shift+Tab` focus traps and `Escape` restore, non-destructive `Raw Recovery` JSON export, strict static `<meta http-equiv="Content-Security-Policy">` across all 23 HTML pages, `>= 24px` interactive controls, and `>= 4.5:1` UI text contrast validated via `@axe-core/playwright` (`10/10` passing).
- **Optional Phase 5 Exporters (`src/export/plyExporter.js`, `src/export/htmlGiftExporter.js`, `Bouquet.html`, `src/ui/hud.js`):** Added binary little-endian `.ply` 3D vertex/RGB point-cloud downloads (with explicit surface meshing caveat) and self-contained offline interactive `.html` gift cards (`default-src 'none'` CSP, WebGL + 2D fallback canvas).

## [2.0.0] — Phase 5: Production Polish, SEO, PWA, Visual Regression & Release

### Added
- **SEO & Discoverability (`robots.txt`, `sitemap.xml`, `scripts/apply-seo-pwa.mjs`):** Canonical URLs, unique descriptions, Open Graph metadata (`assets/og-preview.png` `1200×630`), Twitter/X summary cards, rasterized `192×192` & `512×512` icons across all 23 HTML pages, and `Schema.org/WebApplication` JSON-LD structured data on `index.html`.
- **Optional Progressive Web App (`manifest.webmanifest`, `sw.js`, `src/storage/pwa.js`):** Versioned cache (`nocturne-herbarium-v2.0.0`) using network-first fetches for HTML/JS/CSS to avoid stale modules while offering offline fallback for visited scenes and crisp fragment-link safety.
- **Visual & Accessibility Verification (`tests/e2e/herbarium.spec.js`, `scripts/capture-assets.mjs`):** Added automated Playwright visual showcase captures under `assets/screenshots/`, keyboard focus outline & ARIA dialog checks, deterministic cross-OS WebGL chromatic/coverage verification, and resolved top-right/bottom-dock overlap edge cases across Studio and Bouquet layouts.

## [2.0.0-alpha.4] — Phase 4: Personal Garden, Custom Flower Studio, Ambient Mode & Export Studio

### Added
- **My Botanical Garden ([`Garden.html`](Garden.html), [`src/garden/composer.js`](src/garden/composer.js)):** Multi-specimen 3D sanctuary planting up to 8 botanical or user-created custom flowers simultaneously with adaptive per-specimen vertex scaling, XYZ placement/rotation/scale controls, 7 sanctuary themes (*Moonlit Garden*, *Enchanted Forest*, *Midnight Rose Garden*, *Celestial Meadow*, *Spring Sanctuary*, *Rainy Botanical Garden*, *Romantic Garden*), local persistence (`nh_gardens_v1`), and `#v=2&gd=...` fragment link sharing.
- **Custom Flower Studio ([`Designer.html`](Designer.html), [`src/designer/generator.js`](src/designer/generator.js)):** Live parametric botanical studio adjusting petal count, layers, length, width, arc curvature (`phi0`, `a1`, `a2`), twist, radial/spiral/golden-angle (`137.508°`) phyllotaxis, Fourier ruffle harmonics, stem height, leaves, density, colors, and live physics with `140ms` debounced rebuilds, live mathematical formula readouts, bounded JSON import/export, `#v=2&cf=...` URL sharing, and direct transfer into Bouquets and Gardens.
- **Browser Ambient Display Mode ([`Ambient.html`](Ambient.html)):** Distraction-free fullscreen exhibition mode across 6 twilight/rainfall themes with rotating 17-species collection, Single Specimen, Garden Sanctuary, or Bouquet views, auto-orbit, configurable dwell timer, auto-hiding UI controls, keyboard/touch wake & exit, and transparent disclosure distinguishing browser tabs from OS desktop wallpapers.
- **Export Studio ([`src/export/mediaExporter.js`](src/export/mediaExporter.js)):** High-resolution PNG presets (`1080×1920`, `1920×1080`, `2560×1440`, `3840×2160`, `1080×1080`) clamped safely to GPU max renderbuffer dimensions, **Transparent PNG** alpha export pass, framed Greeting Card PNG rendering, native `MediaRecorder` WebM loop recording where supported (with clear fallback notices), and automatic viewport restoration afterwards.
- **Unified Personal Data Backup ([`src/storage/collections.js`](src/storage/collections.js)):** Schema-validated `nocturne-herbarium-backup` JSON bundle export/import, preference reset, and double-tap-confirmed local data wipe inside Settings.

## [2.0.0-alpha.3] — Phase 3: Botanical Lore, Bouquet Studio v2, Digital Gifting & Enhanced Tour

### Added
- Botanical field notes dialog (`Info` / `I` shortcut) across all 17 species (`src/species/registry.js`) detailing native origin, symbolism, flowering traits, and procedural mathematics.
- Favorites toggling (`♡` / `♥`) synced via `nh_prefs_v1` across specimen HUDs, gallery filter pills (`♥ Favorites`), and `Tour.html` playback modes.
- Independent atmospheric & display controls (`Wind Flow`, `Atmo Density`, `Petal Glow`, `Bloom Speed`, `Wind Vol`, `Chime Vol`) plus 4 curated presets (`Balanced`, `Calm Mist`, `Breezy Glade`, `Radiant`) driving shader uniforms `uWind`, `uGlow`, and `uAtmoKeep`.
- Procedural rain-whisper audio synthesis synced smoothly when Atmosphere is set to `Rain`.
- Advanced Bouquet Studio v2 in `Bouquet.html` & `src/bouquet/composer.js` / `presets.js`: Undo/Redo history, individual stem size/tilt sliders, clone & reorder controls, 8 arrangements (`vase`, `crescent`, `wreath`, `heart`, `minimalist`, `cascade`, `wildflower`, `symmetrical`), 9 occasion presets, local saved bouquets (`nh_saved_bouquets_v1`), and falling gift petal particles.
- Closed wax-sealed **Envelope Gift Reveal** flow for personalized `#v=2&...&gift=1` recipient links with user-controlled chime/firefly toggles before audio starts.
- Enhanced `Tour.html` with `Sequential` / `Shuffle` / `Favorites` order modes, synchronized atmosphere toggles (`postMessage` + query params), botanical lore caption bar (`Notes` / `I`), and fullscreen (`F`).

## [2.0.0-alpha.2] — Phase 2: Engineering Quality & Modularization

### Added
- Native ES module architecture under `src/` (`math`, `geometry`, `particles`, `webgl`, `performance`, `audio`, `camera`, `engine`, `bouquet`, `species`, `ui`, `storage`).
- Canonical botanical species registry in `src/species/registry.js` shared by Gallery, Tour, and Bouquet Composer.
- Zero-dependency local HTTP dev server (`scripts/dev-server.mjs`) and repository integrity script (`scripts/check-integrity.mjs`).
- Node.js unit test suite (`tests/unit/*.test.js`) and Playwright browser E2E, WebGL rendering, security, accessibility, and responsive sweep tests (`tests/e2e/herbarium.spec.js`).
- GitHub Actions CI workflow (`.github/workflows/ci.yml`) executing integrity checks, unit tests, and Playwright Chromium E2E tests on push and PR.
- Open-source documentation (`LICENSE`, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, `docs/ARCHITECTURE.md`, updated `README.md`).

### Changed
- Migrated all 17 flower pages, `Bouquet.html`, `Tour.html`, and `index.html` to import ES modules directly from `src/`, eliminating duplicated engine code (including folding standalone `LilyBloom.html` rendering into `src/engine/flowerEngine.js`).

### Removed
- Monolithic classic script `flower-core.js` (superseded by modular `src/engine/flowerEngine.js` and its focused submodules).

## [2.0.0-alpha.1] — Phase 1: Audit, Stability, Performance & Security

### Added
- Adaptive WebGL performance manager (`Low`, `Medium`, `Ultra`, `Auto`) with hysteresis FPS window stabilization and Performance HUD (`P`).
- Uniform GPU point and thread thinning (`uPtsKeep`, `uLineKeep`) without dropping whole petals.
- Display & Audio popover (`⚙`), independent Wind/Chime volume sliders, and `DynamicsCompressorNode` limiting with a 6-voice cap.
- WebGL unavailable fallback UI and automatic `webglcontextlost` / `webglcontextrestored` recovery.
- Background tab suspension (`visibilitychange`), `pagehide` buffer/program/audio disposal, and `prefers-reduced-motion` compliance.
- Keyboard camera orbit/zoom (`Arrows`, `+`, `-`, `0`) and specimen action triggers (`B`) for Venus Flytrap, Dandelion, and Sunflower.
- Viewport intersection culling (`IntersectionObserver`) and reduced-motion static previews on `index.html`.
- Secure `#v=2&...` URL fragment sharing in `Bouquet.html` with `?picks=` legacy fallback and native `navigator.share` support.

### Fixed
- Replaced `innerHTML` insertions across `Bouquet.html`, `index.html`, and HUD builders with XSS-safe `textContent` DOM nodes.
- Prevented horizontal overflow down to `320px` viewports and tightened `:focus-visible` keyboard focus rings.
