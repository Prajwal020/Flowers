# Changelog

All notable engineering and experience changes to **Nocturne Herbarium** are documented in this file.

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
