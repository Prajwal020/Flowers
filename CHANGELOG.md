# Changelog

All notable engineering and experience changes to **Nocturne Herbarium** are documented in this file.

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
