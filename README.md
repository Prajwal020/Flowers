# Nocturne Herbarium — Living Point-Line Botanical Gallery (v3.0)

An interactive procedural WebGL botanical museum, digital art gallery, offline card studio, and personalized bouquet gifting experience where **17 mathematical flower species** bloom automatically from closed buds on load.

**Live Website:** [prajwal020.github.io/Flowers](https://prajwal020.github.io/Flowers/)

---

## Visual Showcase

![Nocturne Herbarium Gallery Showcase](assets/screenshots/gallery.png)

| Specimen Unfurling (*Lily*) | My Botanical Garden | Custom Flower Studio | Bouquet Composer |
| :---: | :---: | :---: | :---: |
| ![Stargazer Lily](assets/screenshots/lily.png) | ![Botanical Garden](assets/screenshots/garden.png) | ![Custom Flower Designer](assets/screenshots/designer.png) | ![Bouquet Studio](assets/screenshots/bouquet.png) |

---

## Core Experiences

| Page | Purpose |
| :--- | :--- |
| **[`index.html`](index.html)** | Botanical specimen gallery with viewport-culled live canvas previews, category + favorites filters, and **Surprise Me** launcher |
| **[`Garden.html`](Garden.html)** | Personal Botanical Garden sanctuary planting up to 8 blooming 3D flora (including custom designs), 7 presets, local persistence & sharing |
| **[`Designer.html`](Designer.html)** | Live Custom Flower Studio manipulating golden-angle phyllotaxis, curvature curves, Fourier ruffles, colors, and mathematical explanations |
| **[`Bouquet.html`](Bouquet.html)** | Interactive bouquet studio (1–5 stems, per-stem size/tilt/reorder, undo/redo, 8 arrangements, 9 occasions, saved mixes) & sealed-envelope **Digital Gifting** reveal |
| **[`Tour.html`](Tour.html)** | Guided botanical tour blooming sequentially, randomly, or across Favorites with live botanical lore captions & atmosphere sync |
| **[`Ambient.html`](Ambient.html)** | Distraction-free browser Ambient Mode with 6 twilight/rain themes, auto-orbit, configurable dwell intervals & auto-hiding HUD |

---

## The 17 Botanical Species

| File | Common Name | Botanical Name | Key Mathematical & Interactive Traits | Palettes |
| :--- | :--- | :--- | :--- | :--- |
| [`LilyBloom.html`](LilyBloom.html) | **Stargazer Lily** | *Lilium orientalis* | 3-stage Bezier bud-to-bloom unfurl, nectar guides, spots, stamens & pollen | Stargazer, Casablanca, Tiger Sunset, Nightshade |
| [`Rose.html`](Rose.html) | **Velvet Rose** | *Rosa hybrida* | 34 golden-angle (`137.5°`) S-curve petals atop thorny parabolic stems | Velvet Crimson, Juliet Peach, Moonlight Ivory, Black Baccara |
| [`SpiderLily.html`](SpiderLily.html) | **Red Spider Lily** | *Lycoris radiata* | 5-floret umbel with ruffled recurved straps and sweeping long filaments | Higanbana, Moon Spider, Golden Lycoris, Electric Orchid |
| [`Lotus.html`](Lotus.html) | **Sacred Lotus** | *Nelumbo nucifera* | 3 concentric spoon-cupped petal whorls over concentric water ripple shader | Sacred Rose, Moon Ivory, Blue Nile, Imperial Ruby |
| [`Dandelion.html`](Dandelion.html) | **Dandelion Clock** | *Taraxacum officinale* | Dual-act bloom into dynamic 165-seed pappus clock interactive via cursor or `B` | Meadow Clock, Silver Frost, Amber Dusk, Twilight Wish |
| [`Wisteria.html`](Wisteria.html) | **Wisteria Cascade** | *Wisteria floribunda* | 5 pendulous racemes cascading top-to-bottom along woody Bezier vines | Fuji Lavender, White Cascade, Rose Wisteria, Midnight Iris |
| [`Sakura.html`](Sakura.html) | **Sakura Branch** | *Prunus serrulata* | Gnarled woody bough with apically notched 5-petal blossoms shedding drifting petals | Somei Yoshino, Yae Rose, Ukon Cream, Yozakura Mist |
| [`Passionflower.html`](Passionflower.html) | **Passionflower** | *Passiflora caerulea* | 10 tepals, 84 radially banded corona filaments, 5 anthers & coiling tendrils | Blue Caerulea, Maypop Violet, Scarlet Passion, Cyan Nocturne |
| [`Dahlia.html`](Dahlia.html) | **Dahlia Mandala** | *Dahlia pinnata* | 78 phyllotactic fluted quill/ray petals unfolding outward-in | Velvet Ruby, Café au Lait, Apricot Fire, Frost Plum |
| [`MorningGlory.html`](MorningGlory.html) | **Morning Glory** | *Ipomoea tricolor* | Helical origami bud twist uncoiling into star-throated trumpet blossoms | Heavenly Blue, Imperial Plum, Crimson Star, Moon White |
| [`Sunflower.html`](Sunflower.html) | **Sunflower** | *Helianthus annuus* | 340 Fibonacci disc florets + golden rays tracking cursor light or `B` angle presets | Golden Sol, Velvet Sun, Italian White, Eclipse Gold |
| [`BirdOfParadise.html`](BirdOfParadise.html) | **Bird of Paradise** | *Strelitzia reginae* | Boat spathe seam split revealing asymmetric orange sepals and cobalt tongues | Royal Strelitzia, Mandela Gold, Giant White, Firebird |
| [`BleedingHeart.html`](BleedingHeart.html) | **Bleeding Heart** | *Lamprocapnos spectabilis* | Arching raceme carrying 7 bilobed heart lockets opening to inner white drops | Rose Spectabilis, Alba Pearl, Valentine, Twilight Heart |
| [`QueenOfTheNight.html`](QueenOfTheNight.html) | **Queen of the Night** | *Epiphyllum oxypetalum* | Translucent cup petals framed by starburst sepal rays & 64 trailing stamens | Moonlight Cereus, Ivory Nocturne, Jade Glow, Gilded Dusk |
| [`Hydrangea.html`](Hydrangea.html) | **Hydrangea Cloud** | *Hydrangea macrophylla* | 46 four-petal florets packed over spherical Fibonacci dome gradients | Cobalt & Blush, Azure Mist, Antique Rose, Limelight Cloud |
| [`VenusFlytrap.html`](VenusFlytrap.html) | **Venus Flytrap** | *Dionaea muscipula* | 3 triggered toothed jaw traps reacting to dwell proximity or `B` jaw snap | Crimson Trap, Akai Ryu, B52 Emerald, Venom Violet |
| [`Fern.html`](Fern.html) | **Fern & Night Fungi** | *Athyrium & Mycena* | 3 logarithmic-spiral fiddleheads uncoiling beside bioluminescent Mycena caps | Woodland Moss, Abyssal Cyan, Autumn Bracken, Ghost Fungi |

---

## Controls & Accessibility

- **Mouse / Touch:** Drag or single-finger swipe to orbit; scroll wheel or two-finger pinch to zoom (`0.65×`–`2.3×`); double-click/tap resets camera; click/tap sends a shimmer wave across petals.
- **Keyboard Navigation:**
  - `ArrowLeft` / `ArrowRight` / `ArrowUp` / `ArrowDown` — Orbit camera
  - `+` / `-` / `0` — Zoom in, zoom out, reset camera
  - `Space` — Pause / Resume bloom
  - `R` — Re-bloom from closed bud
  - `L` — Cycle speed (`1×` → `0.5×` → `Loop`)
  - `B` — Trigger specimen-specific physics (`Snap Traps`, `Blow Seeds`, or `Turn Light`)
  - `A` — Cycle atmosphere (`Still` → `Fireflies` → `Rain`)
  - `T` — Cycle surface theme (`Night` → `Twilight` → `Sumi-e`)
  - `I` — Open Botanical & Math Field Notes card
  - `M` — Toggle procedural pentatonic chime, wind & rain synthesis
  - `P` — Toggle live GPU/FPS performance HUD
  - `F` — Toggle fullscreen mode
  - `S` — Export PNG snapshot
  - `H` — Hide / show HUD
  - `1` / `2` / `3` — Optional Front, Side, and Detail camera framing presets (`0` resets; disabled under reduced motion)
- **Accessibility & Security (WCAG 2.2 AA Audited via Chromium `axe-core`):** Strict static `Content-Security-Policy` headers across all 23 HTML pages, zero `innerHTML` usage (`textContent`-only DOM builders), modal `Tab`/`Shift+Tab` focus trapping and `Escape` focus restoration, `>= 24px` mobile hit targets, `>= 4.5:1` UI text contrast, semantic ARIA dialogs/announcements, `prefers-reduced-motion` immediate bloom, `DynamicsCompressorNode` audio limiting, non-destructive corrupted-storage raw JSON recovery, and WebGL-unavailable fallback UI.

---

## Architecture & Performance Engineering

Nocturne Herbarium v3.0 uses native browser **ES Modules** under [`src/`](src/) with zero production runtime dependencies (see [architecture diagram & buffer specification](docs/ARCHITECTURE.md) and [v3.0 Engineering Report](docs/V3_REPORT.md)):

```text
.
├── index.html, Garden.html, Designer.html
├── Bouquet.html, Tour.html, Ambient.html
├── LilyBloom.html ... Fern.html          # 17 procedural botanical pages (strict CSP + SEO)
├── flower.css                            # Shared glass HUD, responsive safe-areas & reduced-motion styles
├── src/
│   ├── math/prng.js                      # FNV-1a seeds, isolated PRNG, stride-22 Float32 buffer builder
│   ├── geometry/
│   │   ├── primitives.js                 # Zero-alloc frames, petalSurface & Bezier stem curves
│   │   └── lod.js                        # In-place 64-bucket American Flag LOD sorter & prefix slicer
│   ├── particles/atmosphere.js           # 3D multi-angle gossamer web threads, fireflies & rain geometry
│   ├── webgl/
│   │   ├── renderer.js                   # WebGL1 buffer uploads, LRU cache hooks & multi-pass draw orchestration
│   │   ├── shaders.js                    # Pinned-attrib GLSL Bezier morph shaders & depth cueing
│   │   └── resources.js                  # Unified GL/timer/URL disposal registry & 2-entry bounded LRU cache
│   ├── engine/
│   │   ├── bloomController.js            # Decoupled bloom stage machine & ambient time tracker
│   │   ├── scheduler.js                  # Demand-driven rAF (idle 0 FPS, 10s idle-low-power 24 FPS, instant wake)
│   │   └── flowerEngine.js               # Lifecycle orchestrator (637 lines: context loss, capture, export)
│   ├── designer/generator.js             # Parametric custom flower engine, bounds validator & math readout
│   ├── garden/composer.js                # Multi-plant 3D garden generator, 7 themes & hash serializer
│   ├── export/
│   │   ├── mediaExporter.js              # Safe 4K/Wallpaper PNG, transparent alpha PNG, cards & WebM recorder
│   │   ├── plyExporter.js                # Binary little-endian .ply 3D vertex/RGB point-cloud exporter
│   │   └── htmlGiftExporter.js           # Self-contained offline interactive 3D .html gift card exporter
│   ├── camera/controller.js              # Orbit, pinch zoom, keyboard controls & 1/2/3 camera presets
│   ├── performance/manager.js            # Low/Med/Ultra/Auto, FPS caps, Battery Saver, OLS slope & Copy device report
│   ├── audio/engine.js                   # Opt-in Web Audio chime, wind & rain synthesizer
│   ├── species/registry.js               # Canonical 17-species catalog, LOD minimums (<=35%), botany & math lore
│   ├── bouquet/                          # Multi-stem 3D composer & 9 occasion presets
│   │   ├── composer.js                   # 8-layout multi-stem bouquet generator with woven garlands
│   │   └── presets.js                    # 9 occasion suggestions & local saved bouquets
│   ├── storage/
│   │   ├── prefs.js                      # Versioned nh_prefs_v1 preferences, FPS cap & favorites
│   │   ├── collections.js                # Saved gardens, custom flowers & unified JSON backup/restore
│   │   ├── recovery.js                   # Non-destructive storage corruption detector & Raw Recovery JSON export
│   │   ├── share.js                      # Fragment-based #v=2 gift serialization & legacy ?picks support
│   │   └── pwa.js                        # Service worker registration & safe update lifecycle
│   └── ui/
│       ├── hud.js                        # XSS-safe HUD, Field Notes, Export Studio, Copy device report & fallback
│       ├── focusTrap.js                  # Accessible modal focus trapping & trigger restoration
│       └── settingsWiring.js             # Settings, diagnostics/device copy, keyboard shortcuts & export handlers
├── assets/
│   ├── og-preview.png, icon-192.png, icon-512.png
│   └── screenshots/                      # Automated Chromium WebGL captures
├── docs/                                 # Baseline, benchmarks, leak evidence, contact sheet, backlog & v3.0 report
├── manifest.webmanifest, sw.js           # Optional offline PWA shell & cache worker (v3.0.0)
├── robots.txt, sitemap.xml               # Search engine & static deployment metadata
├── scripts/
│   ├── dev-server.mjs                    # Local static ES module HTTP server
│   ├── check-integrity.mjs               # Syntax, link resolution, JSON-LD & zero-innerHTML scanner
│   ├── benchmark.mjs                     # Automated 17-species / 12-scenario WebGL & memory benchmark harness
│   ├── memory-leak-check.mjs             # Forced-GC (--expose-gc + CDP) 50-cycle regression verifier
│   ├── contact-sheet.mjs                 # 17-species Ultra vs Low fixed-seed perceptual contact sheet tool
│   ├── capture-assets.mjs                # Automated screenshot, OG image & icon renderer
│   ├── apply-seo-pwa.mjs                 # Consistent SEO, CSP & manifest meta injector
│   └── run-e2e.mjs                       # Ephemeral server test harness for Playwright
└── tests/
    ├── unit/*.test.js                    # Node.js built-in ES module unit tests (45 tests)
    ├── e2e/herbarium.spec.js             # Playwright Chromium WebGL, gifting, exporters & viewport sweep
    ├── e2e/axe-a11y.spec.js              # Playwright @axe-core/playwright WCAG 2.2 AA & recovery tests
    ├── e2e/cross-browser.spec.js         # 21-test @smoke suite across Chromium, Firefox, WebKit & Mobile Chromium
    └── e2e/visual-regression.spec.js     # Fixed-seed perceptual baseline tests with platform snapshots
```

```mermaid
flowchart LR
    Gallery["23 HTML Pages (Gallery & Studios)"] --> Engine["flowerEngine.js (637 lines) + scheduler.js"]
    Engine --> Renderer["webgl/renderer.js + shaders.js + resources.js"]
    Engine --> Geometry["primitives.js + lod.js (American Flag Sort)"]
    Engine --> Perf["performance/manager.js + Copy device report"]
    Engine --> Exporters["export/ (4K PNG, WebM, Binary .ply, Offline .html Card)"]
    Engine --> Storage["storage/ (Prefs, Backup, Raw Recovery, URL #v=2, PWA)"]
```

### Adaptive Quality, Prefix LOD & Measured Benchmark Deltas

Vertices are sorted in-place on load using a 64-bucket **American Flag Sort** (`src/geometry/lod.js`, `< 1 KB` temporary scratch) keeping stems prioritized inside low buckets and cutting submitted `gl.drawArrays()` vertices directly without losing petals or triggering runtime buffer rebuild stalls.

> [!NOTE]
> **GPU Buffer Memory Honesty:** `Low` and `Battery Saver` cut **submitted vertex count (`drawArrays` `-65%` to `-67%`)**, fragment work, and backbuffer resolution (`1.0×` vs `2.0×` DPR), **but do NOT reduce GPU VBO allocation or `gl.bufferData` upload bytes**. Full sorted buffers (`11.34 MB`–`35.19 MB`) remain resident in WebGL memory (`0` extra bytes uploaded during `Low -> Ultra` switches) so quality changes preserve bloom/camera state without synchronous geometry-rebuild stalls.

| Quality Tier | Target FPS | Point Prefix Ratio | Thread Ratio | Atmosphere | Max DPR |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Low** | 30 | `34%` (with tuned species floor `<=35%`) | `28%` | `35%` | `1.0×` (or `Battery Saver`) |
| **Medium** | 60 | `68%` | `58%` | `65%` | `1.5×` |
| **Ultra** | 60 | `100%` | `100%` | `100%` | `2.0×` |
| **Auto / Idle Low-Power** | Adaptive | Steps down/up cleanly (`10s` idle wind capped `24 FPS`) | Adaptive | Adaptive | Instant wake-on-input |

Across all 17 species, Ultra scene density spans `133,845` vertices (*Bleeding Heart*) to `418,090` vertices (*Stargazer Lily*). Key **v2.0 baseline (`896132a`) vs. v3.0** measurements captured on **Windows Chromium `158` headless (`1280×800`, `ANGLE Vulkan SwiftShader` CPU software rasterizer — comparative diagnostics only, not hardware GPU timings)**:

- **Low LOD Vertex Reduction & Visual Retention:** `LilyBloom.html` submitted vertices drop `-66.7%` (`418,890 -> 139,533`); `Bouquet.html` drops `-66.7%` (`123,164 -> 41,043`); `Garden.html` drops `-66.2%` (`89,737 -> 30,321`); all 17 species retain `90.8%–97.6%` lit pixel silhouette coverage (`docs/screenshots/low-vs-ultra-contact-sheet.png`).
- **Scheduler Idle Savings:** With `wind = 0` static or hidden tab, redraws drop from `28` draws (`1200ms`) to **`0.0 draws/s`**. After `10 s` inactivity with active wind, `idle-low-power` caps rendering at `24 FPS` (`Designer.html` `Low` `320×240`: `118.2 -> 95.8 draws/s`, waking instantaneously on pointer/keyboard input).
- **Forced-GC 50-Cycle Memory Verification:** Under `--js-flags=--expose-gc` + CDP `HeapProfiler.collectGarbage`, post-GC JS heap across `50` route navigations moved `2.227 MB -> 2.222 MB` (`-0.23%`, OLS slope `-69.24 B/cycle`, `0%` DOM nodes/listeners, `6 -> 6` GL buffers).
- **`1920×1080` PNG Capture (`preserveDrawingBuffer: false`):** Reduced export duration from `3,330.8 ms` to **`1,122.5 ms` (`2.97×` faster)** while restoring viewport cleanly.
- **Full Verified Results & Raw JSON:** See [`docs/V3_REPORT.md`](docs/V3_REPORT.md), [`docs/BENCHMARKS.md`](docs/BENCHMARKS.md), [`docs/memory-leak-evidence.json`](docs/memory-leak-evidence.json), and [`docs/v3-final-benchmark.json`](docs/v3-final-benchmark.json).

---

## Local Development & Automated Testing

Because modern browsers block native ES module imports over raw `file://` URLs, run the lightweight Node static server locally:

```bash
git clone https://github.com/Prajwal020/Flowers.git
cd Flowers
npm run dev
# Visit http://127.0.0.1:4173/
```

To run the full verification suite (`devDependencies` include `@playwright/test` and `@axe-core/playwright`):

```bash
npm install
npm run check       # Syntax, link resolution, JSON-LD, and zero-innerHTML enforcement (199 checks)
npm run test:unit   # Node.js ES module unit tests (45 tests)
node scripts/run-e2e.mjs --project=chromium         # 81 Chromium tests (WebGL, axe, exporters, visual baselines)
node scripts/run-e2e.mjs --project=firefox          # 21 cross-browser WebGL smoke tests on Firefox
node scripts/run-e2e.mjs --project=webkit           # 21 cross-browser WebGL smoke tests on WebKit
node scripts/run-e2e.mjs --project=mobile-chromium  # 21 mobile touch/viewport smoke tests (Pixel 5)
node scripts/benchmark.mjs --out docs/v3-final-benchmark.json   # 17-species / 12-scenario + forced-GC leak suite
```

### Deployment

This project is 100% static ES Modules and runs directly on **GitHub Pages** (`Settings -> Pages -> Deploy from main / root`) or any static CDN without a build step or server runtime.

---

## Browser Compatibility, Limitations & Roadmap

- **Browser Support & Testing Scope:**
  - **Chromium `158` (`81/81` passing) & Mobile Chromium `Pixel 5` (`21/21` passing):** Verified across full WCAG 2.2 AA (`@axe-core/playwright`), exporters, forced-GC leak, visual baselines, and `320px–1920px` layouts (`ANGLE Vulkan SwiftShader` software rasterizer; not hardware GPU telemetry).
  - **Mozilla Firefox `159.0` (`playwright v1572`, Windows): `21/21` passing** (`cross-browser.spec.js` `@smoke`; generalized `ANGLE (Intel, ... D3D11)` renderer string; run outside sandbox due to `%TEMP%` profile path restrictions).
  - **Playwright WebKit `27.2` (`playwright v2388`, Windows): `21/21` passing** (`cross-browser.spec.js` `@smoke`; Windows GL wrapper reporting `Apple GPU` — does **not** replace macOS/iOS Safari testing).
  - **Known Limitations / Not Run Environments:**
    - **Not Run:** **Microsoft Edge** (headless launch failed in Windows sandbox with `Crashpad TransactNamedPipe 0x6D`), **macOS Apple Safari**, **iOS Mobile Safari**, and **physical mobile devices** (use HUD **Perf -> `Copy device report`** per [`docs/MOBILE_CHECKLIST.md`](docs/MOBILE_CHECKLIST.md)).
    - **GPU VBO Memory:** `Low` cuts submitted vertices (`-65%` to `-67%`) and framebuffer DPR (`1.0×`), **not** WebGL VBO allocation (`11.34–35.19 MB`).
    - **Exports & Static Constraints:** Binary `.ply` exports contain unmeshed vertex+RGB point clouds (requires surface reconstruction for watertight 3D mesh printing). Strict `Content-Security-Policy` headers harden all 23 HTML pages against XSS, while `#v=2&...` fragment links and offline `.html` cards are **not encrypted**. Ambient Mode renders inside a browser tab rather than replacing OS desktop wallpapers.
- **PWA & Offline Support:** Installs via [`manifest.webmanifest`](manifest.webmanifest) with [`sw.js`](sw.js) (`nocturne-herbarium-v3.0.0`) using network-first caching for HTML/JS/CSS while caching visited scenes offline; [`Bouquet.html`](Bouquet.html) also exports standalone zero-network `.html` cards.
- **Suggested GitHub Topics (see [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md)):** `webgl`, `glsl`, `generative-art`, `procedural-generation`, `creative-coding`, `computational-art`, `computer-graphics`, `botanical-art`, `digital-gifting`, `javascript`, `interactive-art`.
- **Deferred Roadmap:** Recorded in [`docs/BACKLOG.md`](docs/BACKLOG.md).

---

## Documentation & Governance

- [v3.0 Final Engineering Report](docs/V3_REPORT.md) & [Release Checklist](docs/RELEASE_CHECKLIST.md)
- [Architecture Overview](docs/ARCHITECTURE.md)
- [Benchmark & Forced-GC Leak Report](docs/BENCHMARKS.md) & [Mobile/Cross-Browser Checklist](docs/MOBILE_CHECKLIST.md)
- [17-Species Low vs. Ultra Contact Sheet](docs/screenshots/low-vs-ultra-contact-sheet.png) & [Species Visual Review](docs/SPECIES_REVIEW.md)
- [Optional Feature Backlog](docs/BACKLOG.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)
- [Changelog](CHANGELOG.md)
- [MIT License](LICENSE)
