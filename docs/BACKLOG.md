# Nocturne Herbarium v3.0 — Optional Feature Selection & Backlog

Per v3.0 Phase 5 constraints (max 2 high-ROI, architecture-clean additions from the optional feature menu), two capabilities were shipped in v3.0 and the remaining five were intentionally deferred here to keep the runtime dependency-free, lean, and maintainable.

---

## Shipped in v3.0 (Phase 5)

| Option | Module(s) | Summary & Technical Notes |
|---|---|---|
| **A. Offline Standalone HTML Gift Card** | [`src/export/htmlGiftExporter.js`](../src/export/htmlGiftExporter.js), [`Bouquet.html`](../Bouquet.html) | Serializes 14,000 quantized Int16/Uint8 full-bloom vertices (`17 bytes/pt`, Base64) + escaped metadata into a self-contained single-file `.html` card (`default-src 'none'` CSP, interactive WebGL + 2D fallback canvas, sealed envelope reveal, drag/pinch orbit, strictly text-node sanitized). |
| **E. Binary PLY 3D Point-Cloud Export** | [`src/export/plyExporter.js`](../src/export/plyExporter.js), [`src/ui/hud.js`](../src/ui/hud.js), [`src/engine/flowerEngine.js`](../src/engine/flowerEngine.js) | Exports full-bloom specimen geometry + anther pollen (`uCoord > -1.5`, excluding ambient floating spores) as a Stanford PLY `binary_little_endian 1.0` point cloud (`15 bytes/vertex`). Explicitly labeled in UI and docs as unmeshed vertices requiring Poisson surface reconstruction in MeshLab/Blender before 3D mesh printing. |

---

## Deferred Backlog (Options B, C, D, F, G)

| Option | Why Deferred from v3.0 | Recommended Future Path |
|---|---|---|
| **B. 2D Vector SVG Botanical Plate Export** | High vertex counts (`60k–400k` points) produce multi-megabyte `.svg` DOM trees that stall browser SVG rasterizers; PNG at `4K` / transparent mode already covers print and poster artwork cleanly. | Implement contour extraction / spline fitting along petal midribs & silhouettes rather than dumping point primitives as SVG `<circle>` nodes. |
| **C. Procedural Audio `.wav` / `.ogg` Ringtone Export** | Real-time `AudioWorklet` / `OfflineAudioContext` bounce works in Chromium, but WebAudio chime envelopes + pink-noise filters would duplicate synthesis graphs solely for offline rendering while live playback is primary. | Share an `AudioGraphBuilder` targeting both live `AudioContext` and `OfflineAudioContext` for crisp 16-bit PCM WAV export. |
| **D. Local Seed Vault & Morphology Explorer UI** | Users can already favorite species, save unlimited local Bouquets/Gardens/Custom Flowers, export JSON backups, and tweak seed/math parameters in `Designer.html`. Adding a separate seed-ledger view risks HUD clutter. | Add an optional "Seed History" drawer inside `Designer.html` only if user feedback requests seed diffing. |
| **F. Client-Side Multi-Resolution Sprite Sheet Batcher** | Exporting Ultra PNG snapshots at multiple presets sequentially is already supported via `exportPngSnapshot`; batching 20+ frames creates long synchronous GPU blocks without native WebCodecs hardware muxing across all browsers. | Revisit once `OffscreenCanvas` WebGL2 + WebCodecs `VideoEncoder` achieve universal mobile Safari/Firefox support. |
| **G. Dual-Canvas Botanical Split Comparison Mode** | Running two simultaneous WebGL scenes doubles active VBO/shader memory on 1 GB–2 GB budget phones unless serialized on a single context (`gl.scissor`), which adds shader pipeline complexity for marginal user benefit. | Prototype single-context split `gl.scissor` comparison inside `Tour.html` if curators request side-by-side morphology studies. |
