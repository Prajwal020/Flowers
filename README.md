# Nocturne Herbarium — Living Point-Line Flowers

An interactive WebGL botanical art gallery where **17 procedural 3D flower species** crafted from luminous points and gossamer threads **bloom automatically from closed buds whenever you open or refresh the page**.

**Live Site:** [prajwal020.github.io/Flowers](https://prajwal020.github.io/Flowers/)

---

## Gallery & Special Modes

Open **[`index.html`](index.html)** in any modern browser to explore all 17 species, launch the auto-play tour, or compose and share a custom bouquet.

| Mode / Page | Description |
| :--- | :--- |
| **[`index.html`](index.html)** | Botanical gallery with live animated preview cards, category filters, and **Surprise Me** launcher |
| **[`Tour.html`](Tour.html)** | Auto-play screensaver tour that blooms through all 17 species sequentially with crossfades |
| **[`Bouquet.html`](Bouquet.html)** | Choose-first 3D bouquet composer—pick 1–5 stems (duplicates welcome), customize per-stem colors, add a dedication note, click **Create**, and share via link |

### The 17 Species

| File | Species | Botanical & Interactive Highlights | Palettes |
| :--- | :--- | :--- | :--- |
| [`LilyBloom.html`](LilyBloom.html) | **Stargazer Lily** (*Lilium orientalis*) | Self-contained 3-stage bud-to-bloom sequence, extending stamens, and floating anther pollen | Stargazer, Casablanca, Tiger Sunset, Nightshade |
| [`Rose.html`](Rose.html) | **Velvet Rose** (*Rosa hybrida*) | 34 golden-angle velvet petals peeling outward in soft S-curves atop thorny stems | Velvet Crimson, Juliet Peach, Moonlight Ivory, Black Baccara |
| [`SpiderLily.html`](SpiderLily.html) | **Red Spider Lily** (*Lycoris radiata*) | 5-floret umbel bursting from a sheath with fiercely ruffled recurved straps and sweeping stamens | Higanbana, Moon Spider, Golden Lycoris, Electric Orchid |
| [`Lotus.html`](Lotus.html) | **Sacred Lotus** (*Nelumbo nucifera*) | Three concentric spoon-cupped petal tiers around a golden seed pod above lily pads and water ripples | Sacred Rose, Moon Ivory, Blue Nile, Imperial Ruby |
| [`Dandelion.html`](Dandelion.html) | **Dandelion Clock** (*Taraxacum officinale*) | Two-act morph from golden flower to white seed clock—swipe across it to blow all 165 seeds away | Meadow Clock, Silver Frost, Amber Dusk, Twilight Wish |
| [`Wisteria.html`](Wisteria.html) | **Wisteria Cascade** (*Wisteria floribunda*) | Five pendulous racemes blooming in a top-to-bottom waterfall along an arched woody vine | Fuji Lavender, White Cascade, Rose Wisteria, Midnight Iris |
| [`Sakura.html`](Sakura.html) | **Sakura Branch** (*Prunus serrulata*) | Gnarled branch with V-notched 5-petal blossoms that shed spinning falling petals into the wind | Somei Yoshino, Yae Rose, Ukon Cream, Yozakura Mist |
| [`Passionflower.html`](Passionflower.html) | **Passionflower** (*Passiflora caerulea*) | 10 tepals, 84 banded indigo-white corona filaments, 5 splayed anthers, 3 stigmas, and tendrils | Blue Caerulea, Maypop Violet, Scarlet Passion, Cyan Nocturne |
| [`Dahlia.html`](Dahlia.html) | **Dahlia Mandala** (*Dahlia pinnata*) | 78 golden-angle fluted quill and ray petals opening in an outer-to-inner mandala wave | Velvet Ruby, Café au Lait, Apricot Fire, Frost Plum |
| [`MorningGlory.html`](MorningGlory.html) | **Morning Glory** (*Ipomoea tricolor*) | Tightly twisted origami spiral buds unscrewing along a twining vine into star-throated trumpets | Heavenly Blue, Imperial Plum, Crimson Star, Moon White |
| [`Sunflower.html`](Sunflower.html) | **Sunflower** (*Helianthus annuus*) | Fibonacci-spiral disc of 340 florets ringed by golden rays that pivot to track your cursor light | Golden Sol, Velvet Sun, Italian White, Eclipse Gold |
| [`BirdOfParadise.html`](BirdOfParadise.html) | **Bird of Paradise** (*Strelitzia reginae*) | Horizontal canoe spathe cracking open as orange sword sepals and cobalt tongues fan upward | Royal Strelitzia, Mandela Gold, Giant White, Firebird |
| [`BleedingHeart.html`](BleedingHeart.html) | **Bleeding Heart** (*Lamprocapnos spectabilis*) | Overarching stems strung with 7 dangling heart lockets whose split pouches reveal white teardrops | Rose Spectabilis, Alba Pearl, Valentine, Twilight Heart |
| [`QueenOfTheNight.html`](QueenOfTheNight.html) | **Queen of the Night** (*Epiphyllum oxypetalum*) | Moon-white inner petals framed by narrow starburst rays and 64 cascading cream stamens | Moonlight Cereus, Ivory Nocturne, Jade Glow, Gilded Dusk |
| [`Hydrangea.html`](Hydrangea.html) | **Hydrangea Cloud** (*Hydrangea macrophylla*) | Spherical cloud of 46 four-petal florets shifting smoothly across cobalt blue, lavender, and blush | Cobalt & Blush, Azure Mist, Antique Rose, Limelight Cloud |
| [`VenusFlytrap.html`](VenusFlytrap.html) | **Venus Flytrap** (*Dionaea muscipula*) | Three crimson jaw traps with interlocking teeth and trigger hairs—linger inside a mouth to snap it shut | Crimson Trap, Akai Ryu, B52 Emerald, Venom Violet |
| [`Fern.html`](Fern.html) | **Fern & Night Fungi** (*Athyrium & Mycena*) | Three watch-spring fern fiddleheads uncoiling beside glowing bioluminescent mushroom caps | Woodland Moss, Abyssal Cyan, Autumn Bracken, Ghost Fungi |

---

## Controls & Interactive Upgrades

- **Auto-Bloom:** Opening or refreshing any page plays the full bloom choreography from closed buds.
- **Drag / Scroll / Pinch / Double-Click:** Smooth 3D orbit, desktop scroll & mobile two-finger pinch zoom (`0.65×`–`2.3×`), and double-click camera reset.
- **Cursor Breeze & Special Physics:** Move across petals for wind ripples; swipe over `Dandelion.html` to blow seeds; linger inside `VenusFlytrap.html` jaws to trigger a snap; guide light on `Sunflower.html`.
- **Click / Tap:** Sends a radial shimmer pulse across the bloom.
- **Bottom Dock & Keyboard Shortcuts:**
  - `R` — **Re-bloom** from bud
  - `Space` — **Pause / Resume**
  - `L` — **Speed / Loop:** cycle **1×** → **0.5×** slow-motion → continuous breathing **Loop**
  - **Slider** — Scrub smoothly through any stage (`0%`–`100%`)
  - **Swatches** — Switch between 4 curated palettes
  - `A` — **Atmosphere:** cycle **Still** → **Fireflies** (attracted to your cursor like a lantern) → **Rain**
  - `T` — **Theme:** cycle **Night** (`#000`) → **Twilight** (deep indigo) → **Sumi-e** (warm ink-wash parchment)
  - `M` — **Sound:** toggle opt-in generative pentatonic chimes & wind shimmer
  - `S` — **Save** PNG snapshot
  - `H` — Toggle HUD visibility

---

## Running Locally

No build step or dependencies required:

1. Clone the repository:
   ```bash
   git clone https://github.com/Prajwal020/Flowers.git
   ```
2. Open `index.html` directly in your browser (or visit [prajwal020.github.io/Flowers](https://prajwal020.github.io/Flowers/)).
