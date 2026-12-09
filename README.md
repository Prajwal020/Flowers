# Nocturne Herbarium — Living Point-Line Botanical Gallery

An interactive procedural WebGL botanical museum, digital art gallery, and personalized bouquet gifting studio where **17 mathematical flower species** bloom automatically from closed buds on opening or refresh.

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
- **Accessibility Features:** `:focus-visible` outlines, semantic ARIA buttons/dialogs/live status announcements, `prefers-reduced-motion` immediate bloom & damped particle drift, `DynamicsCompressorNode` audio limiting, and explicit graceful fallback when WebGL is unavailable.

---

## Architecture & Performance Engineering

Nocturne Herbarium uses native browser **ES Modules** under [`src/`](src/) with zero production runtime dependencies (see [architecture diagram & buffer specification](docs/ARCHITECTURE.md)):

```text
.
├── index.html, Garden.html, Designer.html
├── Bouquet.html, Tour.html, Ambient.html
├── LilyBloom.html ... Fern.html          # 17 procedural botanical pages
├── flower.css                            # Shared glass HUD, responsive & reduced-motion styles
├── src/
│   ├── math/prng.js                      # Deterministic PRNG, vectors & stride-22 Float32 buffer builder
│   ├── geometry/primitives.js            # Orthonormal frames, petalSurface integration, stem Bezier curves
│   ├── particles/atmosphere.js           # Gossamer thread spatial binner, fireflies & rain geometry
│   ├── webgl/shaders.js                  # Shared Bezier morph GLSL shaders & program linker
│   ├── engine/
│   │   ├── bloomController.js            # Frame-rate-independent bloom state & loop machine
│   │   └── flowerEngine.js               # Lifecycle orchestrator (context loss, visibility, export, disposal)
│   ├── designer/generator.js             # Parametric custom flower engine, bounds validator & math readout
│   ├── garden/composer.js                # Multi-plant 3D garden generator, 7 themes & hash serializer
│   ├── export/mediaExporter.js           # Safe 4K/Wallpaper PNG, transparent alpha PNG, cards & WebM recorder
│   ├── camera/controller.js              # Orbit, pinch zoom & keyboard camera controls
│   ├── performance/manager.js            # Adaptive presets (Low/Med/Ultra/Auto) with hysteresis
│   ├── audio/engine.js                   # Opt-in Web Audio chime, wind & rain synthesizer
│   ├── storage/
│   │   ├── prefs.js                      # Validated visual/audio preferences & favorites storage
│   │   ├── share.js                      # Fragment-based URL serialization & input sanitization
│   │   └── collections.js                # Saved gardens, custom flowers & unified JSON backup/restore
│   ├── bouquet/                          # Multi-stem 3D composer & 9 occasion presets
│   │   ├── composer.js                   # 8-layout multi-stem bouquet 3D generator
│   │   └── presets.js                    # 9 occasion suggestions & local saved bouquets
│   ├── species/registry.js               # Canonical 17-species catalog with botany & math lore
│   ├── storage/prefs.js                  # Versioned nh_prefs_v1 preferences & favorites
│   ├── storage/share.js                  # Validated #v=2 gift/bouquet serialization & legacy ?picks support
│   └── ui/hud.js                         # XSS-safe HUD, Field Notes, Atmosphere & WebGL fallback
├── assets/
│   ├── og-preview.png, icon-192.png, icon-512.png
│   └── screenshots/                      # Automated Chromium WebGL captures
├── manifest.webmanifest, sw.js           # Optional offline PWA shell & cache worker
├── robots.txt, sitemap.xml               # Search engine & static deployment metadata
├── scripts/
│   ├── dev-server.mjs                    # Local static ES module HTTP server
│   ├── check-integrity.mjs               # Syntax, link integrity, JSON-LD & zero-innerHTML scanner
│   ├── capture-assets.mjs                # Automated screenshot, OG image & icon renderer
│   ├── apply-seo-pwa.mjs                 # Consistent SEO & manifest meta injector
│   └── run-e2e.mjs                       # Ephemeral server test harness for Playwright
└── tests/
    ├── unit/*.test.js                    # Node.js built-in ES module unit tests
    └── e2e/herbarium.spec.js             # Playwright Chromium WebGL, PWA, a11y & responsive tests
```

```mermaid
flowchart LR
    Gallery["Gallery / Studios (23 HTML Pages)"] --> Engine["flowerEngine.js (WebGL Lifecycle)"]
    Engine --> Geometry["primitives.js & composer.js"]
    Engine --> Shaders["shaders.js (3-Stage Bezier Morph)"]
    Engine --> Perf["performance/manager.js (Low/Med/Ultra/Auto)"]
    Engine --> Exporter["export/mediaExporter.js (4K PNG / Alpha / WebM)"]
    Engine --> Storage["storage/ (Prefs, Backup JSON, URL #v=2, PWA)"]
```

### Adaptive Quality Scaling

Instead of truncating vertex draw counts sequentially (which would drop whole petals), vertices carry a uniform per-primitive seed (`aSF.x`) filtered on the GPU via `uPtsKeep` and `uLineKeep` uniforms:

| Quality Tier | Target FPS | Point Density | Thread Density | Atmosphere | Max DPR |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Low** | 30 | 40% | 30% | 35% | 1.0× |
| **Medium** | 60 | 70% | 60% | 65% | 1.5× |
| **Ultra** | 60 | 100% | 100% | 100% | 2.0× |
| **Auto** | Adaptive | Steps down after 3 × 1.2s `<40 FPS` | Steps up after 5 × 1.2s `>=56 FPS` (+4.5s cooldown) | Adaptive | Adaptive |

Across the 17 specimens, scene geometry scales cleanly from `133,845` vertices (*Bleeding Heart*) to `418,890` vertices (*Stargazer Lily*).

---

## Local Development & Automated Testing

Because modern browsers block native ES module imports over raw `file://` URLs, run the lightweight Node static server locally:

```bash
git clone https://github.com/Prajwal020/Flowers.git
cd Flowers
npm run dev
# Visit http://127.0.0.1:4173/
```

To run the full verification suite (`devDependencies` include only `@playwright/test`):

```bash
npm install
npm run check       # Syntax, link resolution, JSON-LD, and zero-innerHTML enforcement
npm run test:unit   # Node.js unit tests across math, geometry, bloom, perf, storage, garden & designer
npm run test:e2e    # Playwright Chromium WebGL, gifting, a11y, SEO/PWA & 320px-1920px viewport suite
```

### Deployment

This project is 100% static ES Modules and runs directly on **GitHub Pages** (`Settings -> Pages -> Deploy from main / root`) or any static CDN without a build step or server runtime.

---

## Browser Compatibility, Limitations & Roadmap

- **Supported Browsers:** Modern Chromium (Chrome/Edge), Firefox, and Safari with WebGL1 enabled. If hardware WebGL is disabled or lost cleanly via GPU reset, pages display a clean recovery notice or fallback screen.
- **PWA & Offline Support:** Installs via [`manifest.webmanifest`](manifest.webmanifest) with [`sw.js`](sw.js) using network-first caching for HTML/JS/CSS (preventing stale ES modules online while caching visited scenes for offline viewing).
- **WebM Video Export:** Uses browser-native `MediaRecorder` + `canvas.captureStream` where supported, automatically clamping capture bounds and restoring full viewport state on finish or abort; browsers lacking native `captureStream` gracefully disable WebM recording while retaining high-resolution and transparent PNG exports.
- **Static Hosting & Ambient Scope:** Personalized gift and garden URL fragments (`#v=2&...`) remain client-side and unencrypted; static hosting cannot synthesize server-rendered per-gift Open Graph previews, and Ambient Mode renders inside an open browser tab/fullscreen window (it does not replace operating-system desktop wallpapers).
- **Suggested GitHub Topics:** `webgl`, `glsl`, `generative-art`, `procedural-generation`, `creative-coding`, `computational-art`, `computer-graphics`, `botanical-art`, `digital-gifting`, `javascript`, `interactive-art`.
- **Future Roadmap:** Interactive WebAudio Spatial Mixer per Garden Zone, GLTF point-cloud mesh exporter, and downloadable standalone single-file gift cards.

---

## Documentation & Governance

- [Architecture Overview](docs/ARCHITECTURE.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)
- [Changelog](CHANGELOG.md)
- [MIT License](LICENSE)
