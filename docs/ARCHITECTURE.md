# Nocturne Herbarium Architecture

Nocturne Herbarium renders 17 procedural botanical species on the GPU using **WebGL1** point clouds and gossamer thread pairs driven by deterministic Bezier three-stage morph shaders.

## Module Dependency Graph

```mermaid
flowchart TD
    HTML["17 Flower Pages / Garden / Designer / Bouquet / Tour / Ambient / index.html"] --> Engine["src/engine/flowerEngine.js"]
    HTML --> Registry["src/species/registry.js"]
    Bouquet["Bouquet.html"] --> Composer["src/bouquet/composer.js"]
    Bouquet --> Share["src/storage/share.js"]
    Garden["Garden.html"] --> GardenComp["src/garden/composer.js"]
    Designer["Designer.html"] --> CustomGen["src/designer/generator.js"]

    Engine --> Math["src/math/prng.js"]
    Engine --> Geom["src/geometry/primitives.js"]
    Engine --> Atmo["src/particles/atmosphere.js"]
    Engine --> Shaders["src/webgl/shaders.js"]
    Engine --> Bloom["src/engine/bloomController.js"]
    Engine --> Camera["src/camera/controller.js"]
    Engine --> Perf["src/performance/manager.js"]
    Engine --> Audio["src/audio/engine.js"]
    Engine --> HUD["src/ui/hud.js"]
    Engine --> Exporter["src/export/mediaExporter.js"]
    Engine --> Prefs["src/storage/prefs.js"]
    Engine --> Collections["src/storage/collections.js"]
    HUD --> PWA["src/storage/pwa.js -> sw.js"]

    GardenComp --> Composer
    GardenComp --> CustomGen
    Composer --> CustomGen
    Composer --> Math
    Composer --> Geom
    Composer --> Atmo
    Composer --> Registry
```

## Interleaved GPU Vertex Layout (22 Floats / 88 Bytes)

Every procedural flower fills up to five interleaved `Float32Array` buffers (`PTS`, `HAIR`, `CONN`, `POLLEN`, and optional `EXTRA`) sharing a uniform 22-float vertex stride:

| Offset | Attribute | Components | Purpose |
|---:|---|---|---|
| `0..2` | `aPos0` | 3 floats | Tight closed-bud / initial stage coordinates |
| `3..5` | `aPos1` | 3 floats | Intermediate unfurling control coordinates |
| `6..8` | `aPos2` | 3 floats | Full-bloom terminal coordinates (or dynamic position slot) |
| `9..11` | `aCol0` | 3 floats | Bud-stage linear RGB color |
| `12..14` | `aCol1` | 3 floats | Full-bloom RGB color (or particle tint) |
| `15..17` | `aVec` | 3 floats | Edge-hair displacement vector |
| `18..21` | `aSF` | 4 floats | `[seed, tipFlag, bloomDelay, surfaceU]` |

### Uniform GPU Density Thinning
Instead of truncating `gl.drawArrays()` counts (which drops sequentially added petals), `BASE_VS` and `TRAP_VS` filter vertices against `aSF.x` (the uniform per-primitive random seed shared across paired line endpoints) using `uPtsKeep` and `uLineKeep`. Quality tiers switch instantaneously between `Low`, `Medium`, and `Ultra` without re-uploading GPU vertex buffers.
