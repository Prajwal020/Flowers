# Nocturne Herbarium — Living Point-Line Flowers

An interactive WebGL botanical art gallery where procedural 3D flowers crafted from hundreds of thousands of luminous points and gossamer threads **bloom automatically from closed buds whenever you open or refresh the page**.

---

## Gallery

Open **[`index.html`](index.html)** in any modern browser to browse and launch all eight species, filter by bloom style, or hit **Surprise Me**.

| File | Species | Botanical & Interactive Highlights | Palettes |
| :--- | :--- | :--- | :--- |
| [`LilyBloom.html`](LilyBloom.html) | **Stargazer Lily** (*Lilium orientalis*) | Self-contained 3-stage bud-to-bloom sequence, extending stamens, and floating anther pollen | Stargazer, Casablanca, Tiger Sunset, Nightshade |
| [`SpiderLily.html`](SpiderLily.html) | **Red Spider Lily** (*Lycoris radiata*) | 5-floret umbel bursting from a sheath with fiercely ruffled recurved straps and sweeping stamens | Higanbana, Moon Spider, Golden Lycoris, Electric Orchid |
| [`Lotus.html`](Lotus.html) | **Sacred Lotus** (*Nelumbo nucifera*) | Three concentric spoon-cupped petal tiers around a golden seed pod above lily pads and animated water ripples | Sacred Rose, Moon Ivory, Blue Nile, Imperial Ruby |
| [`Dandelion.html`](Dandelion.html) | **Dandelion Clock** (*Taraxacum officinale*) | Two-act morph from golden ray flower to white seed clock—swipe your cursor across it to blow all 165 seeds away | Meadow Clock, Silver Frost, Amber Dusk, Twilight Wish |
| [`Wisteria.html`](Wisteria.html) | **Wisteria Cascade** (*Wisteria floribunda*) | Five pendulous racemes blooming in a top-to-bottom waterfall along an arched woody vine | Fuji Lavender, White Cascade, Rose Wisteria, Midnight Iris |
| [`Sakura.html`](Sakura.html) | **Sakura Branch** (*Prunus serrulata*) | Gnarled branch with V-notched 5-petal blossoms that shed spinning falling petals into the wind | Somei Yoshino, Yae Rose, Ukon Cream, Yozakura Mist |
| [`Passionflower.html`](Passionflower.html) | **Passionflower** (*Passiflora caerulea*) | 10 tepals, 84 banded indigo-white corona filaments, 5 splayed anthers, 3 stigmas, and coiling tendrils | Blue Caerulea, Maypop Violet, Scarlet Passion, Cyan Nocturne |
| [`Dahlia.html`](Dahlia.html) | **Dahlia Mandala** (*Dahlia pinnata*) | 78 golden-angle fluted quill and ray petals opening in an outer-to-inner mandala wave | Velvet Ruby, Café au Lait, Apricot Fire, Frost Plum |

---

## Controls & Interactions

- **Auto-Bloom:** Opening or refreshing any page triggers the full choreographed bloom sequence from tight buds.
- **Drag:** Smooth 3D camera orbit (`yaw` / `pitch`).
- **Scroll:** Zoom in to inspect speckles, anthers, and edge cilia (`0.65×`–`2.3×`).
- **Double-Click:** Reset camera angle and zoom.
- **Hover / Sweep Cursor:** Gentle screen-aligned breeze through petals, edge hairs, and pollen motes (detaches parachute seeds in `Dandelion.html`).
- **Click / Tap:** Sends a radial shimmer pulse across the petals.
- **Bottom Dock & Shortcuts:**
  - `R` — **Re-bloom** from closed bud
  - `Space` — **Pause / Resume** animation
  - **Slider** — Scrub forward/backward through every stage of the bloom (`0%`–`100%`)
  - **Swatches** — Switch botanical color palettes and re-bloom
  - `S` — **Save** a PNG snapshot
  - `H` — Hide / show the HUD

---

## Architecture

- **[`flower-core.js`](flower-core.js)** & **[`flower.css`](flower.css):** Shared WebGL1 engine using a 22-float (`88`-byte) interleaved vertex layout storing three 3D keyframe poses (`aPos0` bud, `aPos1` mid-open, `aPos2` bloom), bud-to-bloom colors (`aCol0` → `aCol1`), edge hair vectors (`aVec`), and per-vertex choreography metadata (`aSF`). The vertex shader interpolates along an arc-preserving quadratic curve (`bloomPos`), layered with procedural `flow()` wind, cursor repulsion, and additive pollen/petal shaders (`FS_PTS`, `FS_LINE`).
- **[`LilyBloom.html`](LilyBloom.html):** Standalone self-contained HTML build with all shaders and geometry inlined.

---

## Running Locally

No build step or bundler required:

1. Clone the repository:
   ```bash
   git clone https://github.com/Prajwal020/Flowers.git
   ```
2. Open `index.html` directly in your browser (or serve the folder with any static HTTP server).
