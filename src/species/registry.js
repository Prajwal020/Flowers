/**
 * @fileoverview Canonical Botanical Species Registry — verified botanical traits,
 * artistic summaries, mathematical modeling notes, and Bouquet palette definitions.
 */

export const SPECIES_CATALOG = [
     {
          id: 'lily-bloom',
          bouquetId: 'lily',
          tourOrder: 1,
          file: 'LilyBloom.html',
          name: 'Stargazer Lily',
          bouquetName: 'Stargazer Lily',
          latin: 'Lilium orientalis',
          badge: 'Blooming',
          tags: ['radial'],
          glow: 'rgba(243, 91, 136, 0.24)',
          colors: ['#d11245', '#f25485', '#ffe0eb', '#e6d138'],
          bouquetCol: '#f25485',
          bouquetCols: { a: [0.82, 0.08, 0.28], b: [0.98, 0.42, 0.62], c: [1, 0.9, 0.94], n: [0.92, 0.84, 0.22] },
          desc: 'Choreographed three-stage unfolding from ribbed buds into spotted crimson lilies, complete with extending stamens and drifting golden pollen.',
          botany: {
               origin: 'Oriental hybrid bred from East Asian and Japanese mountain lilies (notably L. auratum and L. speciosum)',
               symbolism: 'Aspiration, devotion, warmth, and dramatic beauty',
               flowering: 'Upward-facing hexamerous blooms with three outer sepals, three inner nectar-grooved tepals, dark papillae spots, and six versatile anthers.',
               math: 'Arc-length numerical surface integration across 3 quadratic Bezier morph targets, Gaussian spots, and normal-mapped Lambertian shading.'
          }
     },
     {
          id: 'spider-lily',
          bouquetId: 'spider',
          tourOrder: 3,
          file: 'SpiderLily.html',
          name: 'Red Spider Lily',
          bouquetName: 'Spider Lily',
          latin: 'Lycoris radiata',
          badge: 'Recurve',
          tags: ['radial', 'exotic'],
          glow: 'rgba(255, 64, 64, 0.24)',
          colors: ['#eb0f24', '#ff5747', '#ffae8f', '#ffd142'],
          bouquetCol: '#ff4242',
          bouquetCols: { a: [0.92, 0.06, 0.14], b: [1, 0.42, 0.30], c: [1, 0.82, 0.40] },
          desc: 'A five-floret umbel bursting from a papery sheath with fiercely ruffled crimson straps and dramatic sweeping filaments.',
          botany: {
               origin: 'China, Korea, and Nepal; widely naturalized in Japan since antiquity',
               symbolism: 'Autumn equinox transition, parting memories, and sacred boundary thresholds (Higanbana)',
               flowering: 'Leafless scape bearing a terminal umbel of narrow strongly recurved tepals with undulating margins and long-exserted filaments.',
               math: 'Multi-harmonic sinusoidal ruffling applied to high-curvature cubic spline strap surfaces arranged in a spherical umbel.'
          }
     },
     {
          id: 'lotus',
          bouquetId: 'lotus',
          tourOrder: 4,
          file: 'Lotus.html',
          name: 'Sacred Lotus',
          bouquetName: 'Sacred Lotus',
          latin: 'Nelumbo nucifera',
          badge: 'Water & Ripples',
          tags: ['radial', 'special'],
          glow: 'rgba(255, 165, 200, 0.22)',
          colors: ['#fffaef', '#ffc7de', '#eb478a', '#d6c73d'],
          bouquetCol: '#ffc2dc',
          bouquetCols: { a: [1, 0.96, 0.92], b: [0.98, 0.70, 0.84], c: [0.92, 0.28, 0.56], n: [0.86, 0.80, 0.24] },
          desc: 'Three concentric tiers of spoon-cupped petals opening around a golden seed receptacle above floating pads and animated water ripples.',
          botany: {
               origin: 'Tropical and subtropical Asia through northern Australia',
               symbolism: 'Equanimity, clarity rising untouched from turbid water, and renewal',
               flowering: 'Thermogenic multi-whorl blossoms surrounding an obconical seed pod, accompanied by superhydrophobic circular peltate leaves.',
               math: 'Three-tier bowl cupping (negative transverse k), radial pad notches, and custom animated GPU concentric ripple rings (uCoord > 1.5).'
          }
     },
     {
          id: 'dandelion',
          bouquetId: 'dandelion',
          tourOrder: 15,
          file: 'Dandelion.html',
          name: 'Dandelion Clock',
          bouquetName: 'Dandelion',
          latin: 'Taraxacum officinale',
          badge: 'Swipe to Blow',
          tags: ['radial', 'special'],
          glow: 'rgba(255, 232, 130, 0.22)',
          colors: ['#f5a30a', '#ffe62e', '#ffffff', '#a37a3d'],
          bouquetCol: '#ffe847',
          bouquetCols: { a: [0.96, 0.64, 0.05], b: [1, 0.92, 0.22], c: [0.98, 0.98, 1] },
          desc: 'Two-act transformation: blooms into a golden ray flower before morphing into a white seed clock you can swipe away with your cursor.',
          botany: {
               origin: 'Temperate Eurasia; widely established across temperate meadows worldwide',
               symbolism: 'Wishes carried on wind, resilience, and cyclical transformation',
               flowering: 'Capitulum composed strictly of ligulate florets that closes after pollination and re-expands as a spherical pappus parachute clock.',
               math: 'Dual-stage golden capitulum-to-Fibonacci sphere morph paired with dynamic CPU-to-GPU sub-buffer parachute aerodynamics.'
          }
     },
     {
          id: 'wisteria',
          bouquetId: 'wisteria',
          tourOrder: 8,
          file: 'Wisteria.html',
          name: 'Wisteria Cascade',
          bouquetName: 'Wisteria',
          latin: 'Wisteria floribunda',
          badge: 'Top-Down Bloom',
          tags: ['branch'],
          glow: 'rgba(176, 114, 255, 0.24)',
          colors: ['#6b24c7', '#bd80f5', '#f5e6ff', '#f5e057'],
          bouquetCol: '#b882ff',
          bouquetCols: { a: [0.42, 0.16, 0.80], b: [0.76, 0.54, 0.98], c: [0.96, 0.90, 1] },
          desc: 'Five pendulous racemes blooming in a top-to-bottom waterfall from royal violet crowns to pale lilac tips along an arched vine.',
          botany: {
               origin: 'Native to Japanese woodland edges and mountain valleys',
               symbolism: 'Patience, enduring fondness, and poetic contemplation',
               flowering: 'Long pendulous papilionaceous racemes opening strictly acropetally from uppermost basal florets toward pendant buds.',
               math: 'Sequential bloom-delay gradient down hanging Bezier raceme spines with golden-angle rotated banner/wing/keel sub-florets.'
          }
     },
     {
          id: 'sakura',
          bouquetId: 'sakura',
          tourOrder: 6,
          file: 'Sakura.html',
          name: 'Sakura Branch',
          bouquetName: 'Sakura',
          latin: 'Prunus serrulata',
          badge: 'Falling Petals',
          tags: ['branch', 'special'],
          glow: 'rgba(255, 178, 210, 0.24)',
          colors: ['#f03d7a', '#ffc7e0', '#fff5fa', '#fac73d'],
          bouquetCol: '#ffb8d6',
          bouquetCols: { a: [0.94, 0.26, 0.52], b: [1, 0.78, 0.88], c: [1, 0.96, 0.98], n: [0.98, 0.80, 0.24] },
          desc: 'Gnarled branch carrying notched five-petal blossoms and golden stamen crowns that shed spinning petals into the night wind.',
          botany: {
               origin: 'East Asia (Japan, Korea, and temperate China)',
               symbolism: 'Fleeting spring ephemerality (mono no aware) and fresh beginnings',
               flowering: 'Corymb clusters of pentamerous blossoms exhibiting distinctive apical petal notches emerging on bare or early-leafing wood.',
               math: 'Gaussian apical notch integration (`tipNotch`) across branching gnarled spline scaffolds and rotating petal sprites.'
          }
     },
     {
          id: 'passionflower',
          bouquetId: 'passion',
          tourOrder: 7,
          file: 'Passionflower.html',
          name: 'Passionflower',
          bouquetName: 'Passionflower',
          latin: 'Passiflora caerulea',
          badge: 'Corona & Tendrils',
          tags: ['radial', 'exotic'],
          glow: 'rgba(98, 146, 255, 0.24)',
          colors: ['#3d0a70', '#ffffff', '#2e7aff', '#c2e047'],
          bouquetCol: '#4f7bff',
          bouquetCols: { a: [0.96, 0.98, 1], b: [0.24, 0.04, 0.46], c: [0.22, 0.52, 0.98], n: [0.78, 0.90, 0.30] },
          desc: 'Intricate radial geometry with ten tepals, eighty-four banded indigo-white corona filaments, five splayed anthers, and coiling tendrils.',
          botany: {
               origin: 'South America (southern Brazil, Argentina, Paraguay, and Uruguay)',
               symbolism: 'Intricate craftsmanship, curiosity, and steadfast devotion',
               flowering: 'Flat saucer perianth crowned by multicolored filamentous corona rings, a central elevated androgynophore column, and helical tendrils.',
               math: 'Layered radial harmonics partitioning 10 alternating tepals, 84 tri-banded corona threads, 5-fold androecium, and helical tendrils.'
          }
     },
     {
          id: 'dahlia',
          bouquetId: 'dahlia',
          tourOrder: 14,
          file: 'Dahlia.html',
          name: 'Dahlia Mandala',
          bouquetName: 'Dahlia',
          latin: 'Dahlia pinnata',
          badge: 'Fibonacci Spiral',
          tags: ['radial'],
          glow: 'rgba(224, 56, 108, 0.24)',
          colors: ['#5c0214', '#d61447', '#ffb8d1', '#ffd157'],
          bouquetCol: '#d9164d',
          bouquetCols: { a: [0.38, 0.02, 0.10], b: [0.86, 0.10, 0.32], c: [1, 0.74, 0.84] },
          desc: 'Seventy-eight fluted quill and ray petals arranged in golden-angle phyllotaxis, rippling open in an outer-to-inner mandala wave.',
          botany: {
               origin: 'Highland volcanic soils of Mexico and Central America',
               symbolism: 'Inner poise, geometric elegance, and creative complexity',
               flowering: 'Dense multi-whorl asterid capitulum transitioning from rolled inward tubular inner florets to broad outer ray florets.',
               math: 'Exact Vogel golden-angle phyllotaxis (`137.508°`) parameterizing 78 quill-to-ray petals with outer-to-inner delay wave.'
          }
     },
     {
          id: 'morning-glory',
          bouquetId: 'morning',
          tourOrder: 5,
          file: 'MorningGlory.html',
          name: 'Morning Glory',
          bouquetName: 'Morning Glory',
          latin: 'Ipomoea tricolor',
          badge: 'Spiral Unfurl',
          tags: ['branch'],
          glow: 'rgba(74, 136, 255, 0.24)',
          colors: ['#fff5b8', '#478fff', '#2957e0', '#ffffff'],
          bouquetCol: '#4a88ff',
          bouquetCols: { a: [1, 0.96, 0.74], b: [0.28, 0.56, 0.98], c: [0.16, 0.34, 0.88] },
          desc: 'Tightly twisted origami spiral buds that literally unscrew along a twining vine into luminous star-throated trumpets.',
          botany: {
               origin: 'Mesoamerica (native from southern Mexico through Central America)',
               symbolism: 'Fleeting affection, greeting the dawn, and quiet optimism',
               flowering: 'Contorted aestivation buds tightly pleated like umbrellas that uncoil rapidly in cool morning light into funnelform trumpets.',
               math: 'Torsional helix untwisting (`tw -> 0`) blended with fluted trumpet cross-sections along climbing cordate vine curves.'
          }
     },
     {
          id: 'sunflower',
          bouquetId: 'sunflower',
          tourOrder: 9,
          file: 'Sunflower.html',
          name: 'Sunflower',
          bouquetName: 'Sunflower',
          latin: 'Helianthus annuus',
          badge: 'Sun-Tracking',
          tags: ['radial', 'special'],
          glow: 'rgba(255, 194, 48, 0.24)',
          colors: ['#381a08', '#f58a05', '#ffe638', '#ffc433'],
          bouquetCol: '#ffb81c',
          bouquetCols: { a: [0.22, 0.10, 0.03], b: [0.96, 0.54, 0.02], c: [1, 0.90, 0.22] },
          desc: 'Fibonacci-spiral disc of 340 florets ringed by golden rays that smoothly pivot to track your cursor light.',
          botany: {
               origin: 'Central and Plains regions of North America',
               symbolism: 'Steadfast warmth, admiration, and heliotropic vitality',
               flowering: 'Young capitula exhibit circadian East-to-West heliotropism until anthesis fixes the giant parastichy disc facing east.',
               math: 'Vogel Fermat spiral (`r ~ sqrt(n)`) packing 340 central disc florets inside golden ray ligules with responsive light-tracking rotation (`trackMouse`).'
          }
     },
     {
          id: 'bird-of-paradise',
          bouquetId: 'bird',
          tourOrder: 10,
          file: 'BirdOfParadise.html',
          name: 'Bird of Paradise',
          bouquetName: 'Bird of Paradise',
          latin: 'Strelitzia reginae',
          badge: 'Asymmetric Crest',
          tags: ['exotic'],
          glow: 'rgba(255, 122, 34, 0.24)',
          colors: ['#29752e', '#c21a47', '#ff5205', '#2442f5'],
          bouquetCol: '#ff701c',
          bouquetCols: { a: [0.18, 0.48, 0.20], b: [0.98, 0.36, 0.04], c: [0.16, 0.32, 0.98] },
          desc: 'Horizontal canoe-shaped spathe cracking along its seam as blazing-orange sepals and cobalt-blue tongues rise like tropical plumage.',
          botany: {
               origin: 'Riverbanks and coastal bush of Eastern Cape & KwaZulu-Natal, South Africa',
               symbolism: 'Bold individuality, creative flight, and celebratory joy',
               flowering: 'Ornithophilous inflorescences emerging sequentially upward from a horizontal fibrous bract (spathe) toward visiting sunbirds.',
               math: 'Seam-splitting horizontal canoe bract releasing asymmetrical upright spear-sepals and fused arrow-shaped cobalt petals.'
          }
     },
     {
          id: 'bleeding-heart',
          bouquetId: 'bleeding',
          tourOrder: 11,
          file: 'BleedingHeart.html',
          name: 'Bleeding Heart',
          bouquetName: 'Bleeding Heart',
          latin: 'Lamprocapnos spectabilis',
          badge: 'Hanging Lockets',
          tags: ['branch'],
          glow: 'rgba(255, 108, 164, 0.24)',
          colors: ['#e01a5c', '#ff8fc2', '#fff5fa', '#e8598a'],
          bouquetCol: '#ff6ca4',
          bouquetCols: { a: [0.90, 0.12, 0.38], b: [1, 0.58, 0.78], c: [1, 0.96, 0.98] },
          desc: 'Graceful overarching stems strung with seven dangling heart lockets whose split rose pouches reveal glowing white teardrops.',
          botany: {
               origin: 'Moist deciduous woodlands of northeastern China, Korea, and Siberia',
               symbolism: 'Tenderness, empathetic vulnerability, and storybook grace',
               flowering: 'Nodding racemes of zygomorphic bilobed outer corolla pouches parting cleanly at maturity to expose protruding inner white crests.',
               math: 'Parametric cordate envelopes parameterized along overarching sinusoidal racemes with separable inner droplet buds.'
          }
     },
     {
          id: 'queen-of-the-night',
          bouquetId: 'queen',
          tourOrder: 12,
          file: 'QueenOfTheNight.html',
          name: 'Queen of the Night',
          bouquetName: 'Queen of Night',
          latin: 'Epiphyllum oxypetalum',
          badge: 'Midnight Bloom',
          tags: ['radial', 'exotic'],
          glow: 'rgba(218, 236, 255, 0.22)',
          colors: ['#d6b88f', '#f5faf7', '#ffffff', '#fff0ad'],
          bouquetCol: '#f2f7ff',
          bouquetCols: { a: [0.88, 0.80, 0.62], b: [0.98, 1, 0.98], c: [1, 0.94, 0.64] },
          desc: 'Translucent moon-white inner petals framed by narrow golden starburst rays and a cascade of 64 luminous cream stamens.',
          botany: {
               origin: 'Epiphytic rainforests of southern Mexico through Central America',
               symbolism: 'Rare ephemeral wonder that reveals itself only under darkness',
               flowering: 'Nocturnally fragrant epiphytic cactus flower opening after dusk and wilting before sunrise in a single midnight event.',
               math: 'Concentric inner cupped tepals nested inside radial linear sepal rays and 64 gravity-weighted trailing stamen filaments.'
          }
     },
     {
          id: 'hydrangea',
          bouquetId: 'hydrangea',
          tourOrder: 13,
          file: 'Hydrangea.html',
          name: 'Hydrangea Cloud',
          bouquetName: 'Hydrangea',
          latin: 'Hydrangea macrophylla',
          badge: 'Color Nebula',
          tags: ['radial'],
          glow: 'rgba(136, 158, 255, 0.24)',
          colors: ['#2e6bf5', '#a385fa', '#ffaddb', '#faf5e0'],
          bouquetCol: '#7da6ff',
          bouquetCols: { a: [0.20, 0.44, 0.98], b: [0.68, 0.56, 0.98], c: [1, 0.72, 0.88] },
          desc: 'Spherical cloud dome of forty-six four-petal florets shifting smoothly across a single cluster from cobalt blue to blush rose.',
          botany: {
               origin: 'Coastal mountains of Honshu, Japan',
               symbolism: 'Gratitude, emotional sensitivity, and shifting harmony',
               flowering: 'Mophead corymb of sterile four-sepaled showy bracts whose anthocyanin pigment responds to aluminum ion uptake and soil pH.',
               math: 'Fibonacci spherical dome lattice instantiating 46 local coordinate frames with spatially interpolated blue-to-rose sepal gradients.'
          }
     },
     {
          id: 'venus-flytrap',
          bouquetId: 'flytrap',
          tourOrder: 16,
          file: 'VenusFlytrap.html',
          name: 'Venus Flytrap',
          bouquetName: 'Venus Flytrap',
          latin: 'Dionaea muscipula',
          badge: 'Hover to Snap',
          tags: ['special', 'exotic'],
          glow: 'rgba(116, 224, 90, 0.22)',
          colors: ['#ad0824', '#f52947', '#3d8f29', '#c7e05c'],
          bouquetCol: '#69c94a',
          bouquetCols: { a: [0.76, 0.04, 0.18], b: [0.28, 0.60, 0.18], c: [0.82, 0.92, 0.36] },
          desc: 'Three crimson-lined jaw traps with interlocking marginal teeth and trigger hairs—linger your cursor inside an open mouth to make it snap shut.',
          botany: {
               origin: 'Nitrogen-poor coastal wet savannas of North and South Carolina, USA',
               symbolism: 'Precision reflexes, adaptation under scarcity, and hidden alertness',
               flowering: 'Carnivorous modified bilobed leaf traps featuring nectar rims and mechanosensitive trigger hairs firing an elastic snap inversion (~100ms).',
               math: 'Custom GLSL `TRAP_VS` blending piecewise jaw geometry via uniform trigger vector `uCustom.xyz` driven by cursor dwell projection or `B`.'
          }
     },
     {
          id: 'velvet-rose',
          bouquetId: 'rose',
          tourOrder: 2,
          file: 'Rose.html',
          name: 'Velvet Rose',
          bouquetName: 'Velvet Rose',
          latin: 'Rosa hybrida',
          badge: 'S-Curve Spiral',
          tags: ['radial'],
          glow: 'rgba(220, 24, 73, 0.24)',
          colors: ['#6b0217', '#db0f3d', '#ff7a9e', '#57852e'],
          bouquetCol: '#db1849',
          bouquetCols: { a: [0.38, 0.01, 0.08], b: [0.86, 0.08, 0.26], c: [1, 0.54, 0.68] },
          desc: 'Thirty-four golden-angle velvet petals peeling outward in soft S-curves around a deep crimson spiral heart atop thorny stems.',
          botany: {
               origin: 'Modern hybrids bred from Asian everblooming and European damask roses',
               symbolism: 'Enduring affection, classic romance, and sculptural warmth',
               flowering: 'Imbricate spiral corolla unfolding outward from a tightly coiled central heart alongside thorny stems and serrate compound leaves.',
               math: 'Fibonacci spiral sequence indexing progressive cubic inflection (`a2`) and outer lip reflex (`S-curve`) with golden-angle symmetry.'
          }
     },
     {
          id: 'fern-fungi',
          bouquetId: 'fern',
          tourOrder: 17,
          file: 'Fern.html',
          name: 'Fern & Night Fungi',
          bouquetName: 'Woodland Fern',
          latin: 'Athyrium & Mycena',
          badge: 'Uncoil & Glow',
          tags: ['branch', 'exotic'],
          glow: 'rgba(82, 238, 198, 0.22)',
          colors: ['#1a521a', '#5cb83d', '#38e0d6', '#c2fff0'],
          bouquetCol: '#5ee887',
          bouquetCols: { a: [0.10, 0.34, 0.12], b: [0.34, 0.76, 0.26], c: [0.30, 0.94, 0.88] },
          desc: 'Three watch-spring fern fiddleheads uncoiling into feathered fronds beside glowing bioluminescent Mycena mushroom caps.',
          botany: {
               origin: 'Temperate Northern Hemisphere lady ferns paired with subtropical Asian-Pacific Mycena mushrooms',
               symbolism: 'Quiet forest longevity, patience, and nocturnal symbiosis',
               flowering: 'Non-flowering vascular fronds expanding via circinate vernation alongside glowing luciferin-luciferase basidiomycete caps.',
               math: 'Euler/clothoid curl-unwinding integration for circinate fiddleheads paired with feathered pinnae and glowing gills.'
          }
     }
];

export const SPECIES_LOD_MINIMUMS = Object.freeze({
     'lily-bloom': { pts: 38000, hair: 2200, conn: 1200, pollen: 160 },
     'spider-lily': { pts: 62500, hair: 9200, conn: 2200, pollen: 320 },
     lotus: { pts: 26000, hair: 1200, conn: 1000, pollen: 120 },
     dandelion: { pts: 22000, hair: 1000, conn: 500, pollen: 120 },
     wisteria: { pts: 36000, hair: 2400, conn: 1400, pollen: 140 },
     sakura: { pts: 26000, hair: 1400, conn: 1000, pollen: 120 },
     passionflower: { pts: 22000, hair: 1200, conn: 900, pollen: 120 },
     dahlia: { pts: 34000, hair: 1200, conn: 1000, pollen: 120 },
     'morning-glory': { pts: 22000, hair: 900, conn: 700, pollen: 120 },
     sunflower: { pts: 28000, hair: 1200, conn: 900, pollen: 120 },
     'bird-of-paradise': { pts: 45500, hair: 1400, conn: 1200, pollen: 150 },
     'bleeding-heart': { pts: 43000, hair: 1400, conn: 1200, pollen: 180 },
     'queen-of-the-night': { pts: 26000, hair: 1400, conn: 900, pollen: 120 },
     hydrangea: { pts: 30000, hair: 900, conn: 700, pollen: 120 },
     'venus-flytrap': { pts: 22000, hair: 700, conn: 500, pollen: 100 },
     'velvet-rose': { pts: 32000, hair: 1000, conn: 900, pollen: 120 },
     'fern-fungi': { pts: 24000, hair: 900, conn: 700, pollen: 120 },
     default: { pts: 10000, hair: 500, conn: 300, pollen: 60 }
});

export const TOUR_SLIDES = [...SPECIES_CATALOG]
     .sort((a, b) => a.tourOrder - b.tourOrder)
     .map(s => ({ id: s.id, file: s.file, name: s.name, latin: s.latin, botany: s.botany }));

export const BOUQUET_SPECIES = [
     'lily', 'rose', 'spider', 'lotus', 'dandelion', 'wisteria', 'sakura', 'passion',
     'dahlia', 'morning', 'sunflower', 'bird', 'bleeding', 'queen', 'hydrangea', 'flytrap', 'fern'
].map(bid => {
     const item = SPECIES_CATALOG.find(s => s.bouquetId === bid);
     return {
          id: item.bouquetId,
          catalogId: item.id,
          name: item.bouquetName,
          fullName: item.name,
          latin: item.latin,
          col: item.bouquetCol,
          cols: item.bouquetCols,
          file: item.file,
          botany: item.botany
     };
});
