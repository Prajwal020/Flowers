# Nocturne Herbarium Architecture

Nocturne Herbarium renders 17 procedural botanical species on the GPU using **WebGL1** point clouds and gossamer thread pairs driven by deterministic three-stage Bezier morph shaders, demand-driven scheduling, and in-place American Flag prefix Level-of-Detail sorting.

## Module Dependency Graph

```mermaid
flowchart TD
    HTML["23 HTML Pages (Gallery, 17 Species, Studios)"] --> Engine["src/engine/flowerEngine.js"]
    HTML --> Registry["src/species/registry.js"]
    Bouquet["Bouquet.html"] --> Composer["src/bouquet/composer.js"]
    Bouquet --> Share["src/storage/share.js"]
    Bouquet --> HtmlGift["src/export/htmlGiftExporter.js"]
    Garden["Garden.html"] --> GardenComp["src/garden/composer.js"]
    Designer["Designer.html"] --> CustomGen["src/designer/generator.js"]

    Engine --> Sched["src/engine/scheduler.js (Demand rAF)"]
    Engine --> Res["src/webgl/resources.js (Tracker + 2-Entry LRU)"]
    Engine --> LOD["src/geometry/lod.js (American Flag Sort)"]
    Engine --> Shaders["src/webgl/shaders.js (Pinned Attribs + Depth Cue)"]
    Engine --> Bloom["src/engine/bloomController.js"]
    Engine --> Camera["src/camera/controller.js"]
    Engine --> Perf["src/performance/manager.js"]
    Engine --> Audio["src/audio/engine.js"]
    Engine --> HUD["src/ui/hud.js + focusTrap.js + settingsWiring.js"]
    Engine --> MediaExp["src/export/mediaExporter.js + plyExporter.js"]
    Engine --> Storage["src/storage/ (prefs, collections, recovery, share, pwa)"]
```

## Interleaved GPU Vertex Layout (22 Floats / 88 Bytes)

Every procedural specimen populates interleaved `Float32Array` buffers (`PTS`, `HAIR`, `CONN`, `POLLEN`, and optional `EXTRA`) sharing a 22-float stride:

| Offset | Attribute (`gl.bindAttribLocation`) | Components | Purpose |
|---:|---|---|---|
| `0..2` | `aPos0` (`0`) | 3 floats | Tight closed-bud / initial stage coordinates (`POLLEN` anchor slot) |
| `3..5` | `aPos1` (`1`) | 3 floats | Intermediate unfurling control coordinates |
| `6..8` | `aPos2` (`2`) | 3 floats | Full-bloom terminal coordinates |
| `9..11` | `aCol0` (`3`) | 3 floats | Bud-stage linear RGB color |
| `12..14` | `aCol1` (`4`) | 3 floats | Full-bloom RGB color (or particle tint) |
| `15..17` | `aVec` (`5`) | 3 floats | Edge-hair displacement vector |
| `18..21` | `aSF` (`6`) | 4 floats | `[seed, tipFlag, bloomDelay, surfaceU]` |

### In-Place Prefix LOD Sorting (`src/geometry/lod.js`)

Rather than submitting 100% of GPU vertices on lower tiers and discarding in the vertex shader, Nocturne Herbarium runs an in-place 64-bucket **American Flag Sort** (`< 1 KB` temporary scratch) keyed on `aSF.x` (preserving paired line endpoints together and keeping `[0, 0.22)` stems in the lowest prefix) followed by exact `gl.drawArrays(mode, 0, prefixCount)` slicing (`Low ~33–34%`, `Medium ~67%`, `Ultra 100%`) with `0.0 ms` buffer rebuild stall on runtime quality switches.
