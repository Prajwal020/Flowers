# Nocturne Herbarium — Mobile Touch, Viewport & Cross-Browser Verification Checklist

## 1. Automated Viewport & Touch Verification Status

| Viewport | Layout Check | Canvas Touch Action (`touch-action: none`) | Horizontal Overflow (`scrollWidth - innerWidth <= 1`) | Status |
|---:|---|---|---|---|
| **320 × 780** | Small portrait phone (`index.html`, `LilyBloom.html`, `Bouquet.html`, `Tour.html`, `Garden.html`, `Designer.html`, `Ambient.html`) | Enforced via CSS `canvas { touch-action: none }` | Verified `<= 1px` across all 7 core pages | **Automated Pass** (Headless Chrome) |
| **375 × 780** | Standard compact mobile | Single-finger orbit drag + 2-finger pinch zoom (`controller.js`) | Verified `<= 1px` across all 7 core pages | **Automated Pass** (Headless Chrome) |
| **430 × 780** | Large smartphone portrait | Scrollable bottom dock (`overflow-x: auto`, `24px × 24px` swatch hit targets) | Verified `<= 1px` across all 7 core pages | **Automated Pass** (Headless Chrome) |
| **768 × 900** | Tablet portrait | Responsive studio drawer & HUD centering (`env(safe-area-inset-*)`) | Verified `<= 1px` across all 7 core pages | **Automated Pass** (Headless Chrome) |
| **1024 × 900** | Tablet landscape / compact laptop | Full HUD + side studio panel clearance | Verified `<= 1px` across all 7 core pages | **Automated Pass** (Headless Chrome) |
| **1440 × 900** | Desktop display | Default desktop dock & expanded controls | Verified `<= 1px` across all 7 core pages | **Automated Pass** (Headless Chrome) |
| **1920 × 900** | Full HD desktop | Canvas DPR capping & centered framing | Verified `<= 1px` across all 7 core pages | **Automated Pass** (Headless Chrome) |

---

## 2. Automated Cross-Browser Execution Matrix

| Browser / Platform | WebGL Renderer Used in Run | Core Suite Result | Notes |
|---|---|---|---|
| **Chromium / Chrome `158` (Desktop `1280×800`)** | `ANGLE Vulkan SwiftShader` (`isSoftwareRasterizer: true`) | Full E2E (`54/54`) + `cross-browser.spec.js` (`21/21`) | Default desktop verification engine; zero CSP or console errors |
| **Mobile Chromium (`Pixel 5`, `393×851` Touch)** | `ANGLE Vulkan SwiftShader` (`isSoftwareRasterizer: true`) | `cross-browser.spec.js` (`21/21`) | Playwright mobile viewport & touch emulation; zero errors |
| **Mozilla Firefox `159.0` (`playwright v1572`, Windows)** | `ANGLE (Intel, Intel(R) HD Graphics Direct3D11 vs_5_0 ps_5_0), or similar` | `cross-browser.spec.js` (`21/21`) | Passed WebGL1, shaders, 17 species, storage, `#v=2` shares, reduced motion & context loss cleanly (requires host temp profile outside sandbox) |
| **Playwright WebKit `27.2` (`playwright v2388`, Windows)** | `Apple GPU` (Playwright Windows GL wrapper) | `cross-browser.spec.js` (`21/21`) | Passed all 21 smoke checks cleanly; does not replace native macOS/iOS Safari testing |
| **Microsoft Edge (Windows, `msedge` channel)** | — | **Not run (launch failure)** | Headless `msedge.exe` exited on launch (`Crashpad TransactNamedPipe 0x6D`) in this Windows environment |
| **Apple Safari (macOS) / iOS Safari** | — | **Not run** | Requires macOS/iOS hardware (Playwright Windows WebKit does not emulate iOS Safari WebAudio/touch GPU constraints) |
| **Android Chrome (Physical Hardware)** | — | **Not run** | No physical Android smartphone attached to test environment |

---

## 3. Manual Physical Device Testing Checklist (For Owner / QA Verification)

When testing directly on physical iOS and Android devices via `https://prajwal020.github.io/Flowers/`:

- [ ] **Single-Finger Orbit:** Drag slowly and briskly across the center canvas on a species page (`LilyBloom.html`) — camera orbits smoothly without triggering pull-to-refresh or rubber-band scrolling (`touch-action: none`).
- [ ] **Pinch-to-Zoom:** Two-finger pinch in/out zooms between `0.65×` and `2.3×` cleanly without triggering Safari page pinch-zoom.
- [ ] **Safe Areas (Notch & Home Indicator):** Top gallery back-link and bottom HUD dock clear dynamic island / notch and iOS home indicator (`env(safe-area-inset-top)`, `env(safe-area-inset-bottom)`).
- [ ] **Bouquet Studio on 375px Portrait:** Open `Bouquet.html`, collapse/expand composer, tap stems (`min-height: 24px` swatch targets), scroll inside composer sheet without dragging the background canvas, open gift envelope, and test `Sound On` unmute on tap (iOS Web Audio user-gesture unlock).
- [ ] **Landscape Phone (`~844 × 390`):** Flip device sideways — verify `.dock` stays horizontally scrollable inside safe area and `.settings-panel` fits `max-height: calc(100dvh - 104px)` cleanly.
- [ ] **Thermal & Battery Check:** Enable `Battery Saver` (`Settings → Battery Saver: On`) and confirm `30 FPS` cap + `1× DPR` keep frame pacing steady on entry-level mobile GPUs.

---

## 4. Real-Device Diagnostics Workflow (`Copy device report`)

Because headless SwiftShader benchmarks do not measure physical mobile GPUs or thermal behavior, Nocturne Herbarium includes a one-tap hardware telemetry reporter for manual phone evaluation:

1. Open any specimen on a real phone (`https://prajwal020.github.io/Flowers/LilyBloom.html`).
2. Tap **Settings (`⚙`) -> Perf (`On`)** (or press `P` on a keyboard) to open the Diagnostics Overlay.
3. Let the bloom settle for ~3–5 seconds so the 60-frame percentile window populates cleanly.
4. Tap **`Copy device report`** inside the Diagnostics Overlay header.
5. Paste the copied JSON back for real-hardware analysis (`renderer`, `gpuVendor`, `dpr`, `renderDpr`, `viewport`, `qualityTier`, `medianFrameMs`, `p95FrameMs`, `submittedVerts`, `drawCalls`, `schedulerState`, `userAgent`).
