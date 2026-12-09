/**
 * @fileoverview Multi-specimen interactive 3D Personal Botanical Garden composer, 7 presets, and URL fragment serializer.
 */

import { TAU, rand, rnd, mix3, norm, resetSeed, hashSeed, makeBufBuilder } from '../math/prng.js';
import { addStemCurve } from '../geometry/primitives.js';
import { addGossamerWeb } from '../particles/atmosphere.js';
import { BOUQUET_SPECIES } from '../species/registry.js';
import { MOODS, addSpecimenHead } from '../bouquet/composer.js';
import { addCustomFlowerGeometry, decodeCustomFlowerShare } from '../designer/generator.js';
import { MAX_GARDEN_PLANTS, sanitizeGardenEntry } from '../storage/collections.js';

export const GARDEN_PRESETS = {
     moonlit: {
          id: 'moonlit',
          label: 'Moonlit Garden',
          desc: 'Cool silver twilight with fireflies over quiet lilies and lotus.',
          moodKey: 'moonlight',
          atmoIdx: 1,
          themeIdx: 1,
          wind: 0.75,
          glow: 1.15,
          rain: 0.0,
          fireflies: 0.85,
          groundCol: [0.16, 0.24, 0.36],
          plants: [
               { uid: 'm-1', speciesId: 'lily', x: -0.92, z: 0.25, scale: 1.0, rotY: 18, colorIdx: 1 },
               { uid: 'm-2', speciesId: 'lotus', x: 0.05, z: -0.15, scale: 1.12, rotY: -8, colorIdx: 0 },
               { uid: 'm-3', speciesId: 'queen', x: 0.96, z: 0.18, scale: 0.96, rotY: -22, colorIdx: 0 },
               { uid: 'm-4', speciesId: 'fern', x: -0.46, z: -0.65, scale: 0.88, rotY: 32, colorIdx: 0 }
          ]
     },
     enchanted: {
          id: 'enchanted',
          label: 'Enchanted Forest',
          desc: 'Dense nocturnal canopy floor glowing with spores and cascading blossoms.',
          moodKey: 'nocturne',
          atmoIdx: 1,
          themeIdx: 0,
          wind: 0.95,
          glow: 1.28,
          rain: 0.0,
          fireflies: 1.0,
          groundCol: [0.12, 0.30, 0.22],
          plants: [
               { uid: 'e-1', speciesId: 'fern', x: -1.15, z: -0.30, scale: 1.05, rotY: 25, colorIdx: 0 },
               { uid: 'e-2', speciesId: 'bleeding', x: -0.35, z: 0.25, scale: 1.08, rotY: -12, colorIdx: 3 },
               { uid: 'e-3', speciesId: 'wisteria', x: 0.45, z: 0.10, scale: 1.10, rotY: 15, colorIdx: 0 },
               { uid: 'e-4', speciesId: 'passion', x: 1.05, z: -0.25, scale: 0.94, rotY: -28, colorIdx: 3 },
               { uid: 'e-5', speciesId: 'fern', x: 0.10, z: -0.78, scale: 0.92, rotY: 4, colorIdx: 0 }
          ]
     },
     'midnight-rose': {
          id: 'midnight-rose',
          label: 'Midnight Rose Garden',
          desc: 'Velvet spirals arranged through a hushed obsidian courtyard.',
          moodKey: 'natural',
          atmoIdx: 1,
          themeIdx: 0,
          wind: 0.65,
          glow: 1.12,
          rain: 0.0,
          fireflies: 0.65,
          groundCol: [0.22, 0.14, 0.20],
          plants: [
               { uid: 'r-1', speciesId: 'rose', x: -0.95, z: 0.15, scale: 1.04, rotY: 14, colorIdx: 0 },
               { uid: 'r-2', speciesId: 'rose', x: -0.25, z: -0.22, scale: 1.15, rotY: -6, colorIdx: 3 },
               { uid: 'r-3', speciesId: 'rose', x: 0.48, z: 0.22, scale: 1.02, rotY: -18, colorIdx: 1 },
               { uid: 'r-4', speciesId: 'hydrangea', x: 1.08, z: -0.28, scale: 0.95, rotY: 24, colorIdx: 3 }
          ]
     },
     celestial: {
          id: 'celestial',
          label: 'Celestial Meadow',
          desc: 'Starlit dandelions, morning glories, and dahlias swaying in breeze.',
          moodKey: 'moonlight',
          atmoIdx: 1,
          themeIdx: 1,
          wind: 1.35,
          glow: 1.22,
          rain: 0.0,
          fireflies: 0.92,
          groundCol: [0.16, 0.28, 0.34],
          plants: [
               { uid: 'c-1', speciesId: 'dandelion', x: -0.98, z: 0.18, scale: 1.02, rotY: 10, colorIdx: 1 },
               { uid: 'c-2', speciesId: 'morning', x: -0.28, z: -0.28, scale: 1.08, rotY: -12, colorIdx: 0 },
               { uid: 'c-3', speciesId: 'dahlia', x: 0.45, z: 0.24, scale: 1.05, rotY: 16, colorIdx: 3 },
               { uid: 'c-4', speciesId: 'sakura', x: 1.04, z: -0.18, scale: 0.95, rotY: -22, colorIdx: 0 }
          ]
     },
     spring: {
          id: 'spring',
          label: 'Spring Sanctuary',
          desc: 'Cherry blossoms, wisteria panicles, and sweet pastels unfolding together.',
          moodKey: 'natural',
          atmoIdx: 0,
          themeIdx: 1,
          wind: 0.90,
          glow: 1.05,
          rain: 0.0,
          fireflies: 0.45,
          groundCol: [0.22, 0.36, 0.24],
          plants: [
               { uid: 's-1', speciesId: 'sakura', x: -0.90, z: 0.20, scale: 1.06, rotY: 12, colorIdx: 0 },
               { uid: 's-2', speciesId: 'wisteria', x: -0.18, z: -0.20, scale: 1.04, rotY: -8, colorIdx: 0 },
               { uid: 's-3', speciesId: 'hydrangea', x: 0.55, z: 0.24, scale: 1.02, rotY: 18, colorIdx: 0 },
               { uid: 's-4', speciesId: 'lily', x: 1.05, z: -0.22, scale: 0.96, rotY: -16, colorIdx: 1 }
          ]
     },
     rainy: {
          id: 'rainy',
          label: 'Rainy Botanical Garden',
          desc: 'Quiet nocturnal rainfall cooling sacred lotus fronds and hydrangeas.',
          moodKey: 'moonlight',
          atmoIdx: 2,
          themeIdx: 1,
          wind: 1.25,
          glow: 0.95,
          rain: 1.0,
          fireflies: 0.15,
          groundCol: [0.14, 0.22, 0.34],
          plants: [
               { uid: 'rn-1', speciesId: 'lotus', x: -0.82, z: 0.22, scale: 1.08, rotY: 15, colorIdx: 0 },
               { uid: 'rn-2', speciesId: 'hydrangea', x: 0.02, z: -0.24, scale: 1.10, rotY: -5, colorIdx: 0 },
               { uid: 'rn-3', speciesId: 'fern', x: 0.85, z: 0.20, scale: 1.04, rotY: -20, colorIdx: 0 },
               { uid: 'rn-4', speciesId: 'lily', x: 0.06, z: 0.55, scale: 0.92, rotY: 8, colorIdx: 1 }
          ]
     },
     romantic: {
          id: 'romantic',
          label: 'Romantic Garden',
          desc: 'Warm golden light washing over roses, lilies, and bleeding hearts.',
          moodKey: 'golden',
          atmoIdx: 1,
          themeIdx: 0,
          wind: 0.55,
          glow: 1.25,
          rain: 0.0,
          fireflies: 0.88,
          groundCol: [0.28, 0.20, 0.14],
          plants: [
               { uid: 'rm-1', speciesId: 'bleeding', x: -0.92, z: 0.15, scale: 1.06, rotY: 20, colorIdx: 0 },
               { uid: 'rm-2', speciesId: 'rose', x: -0.18, z: -0.20, scale: 1.12, rotY: 0, colorIdx: 0 },
               { uid: 'rm-3', speciesId: 'lily', x: 0.54, z: 0.20, scale: 1.04, rotY: -16, colorIdx: 2 },
               { uid: 'rm-4', speciesId: 'sakura', x: 1.05, z: -0.22, scale: 0.96, rotY: -24, colorIdx: 1 }
          ]
     }
};

/**
 * Generates multi-specimen 3D garden scene buffers with bounded adaptive vertex budgeting.
 */
export function composeGardenScene({ plants = [], preset = GARDEN_PRESETS.moonlit, selectedUid = null }) {
     const safePlants = plants.slice(0, MAX_GARDEN_PLANTS);
     const sig = `gd:${preset?.id || 'moonlit'}:${preset?.moodKey || ''}:${selectedUid || ''}:${safePlants.map(p => `${p.speciesId}:${p.x}:${p.z}:${p.scale}:${p.rotY}:${p.colorIdx}`).join(',')}`;
     resetSeed(hashSeed(sig));
     const count = Math.max(1, safePlants.length);
     const densityScale = count <= 2 ? 0.95 : Math.max(0.28, Math.min(0.82, 3.3 / count));

     const PTS = makeBufBuilder(300000);
     const HAIR = makeBufBuilder(24000);
     const CONN = makeBufBuilder(9000);
     const POLLEN = makeBufBuilder(2200);
     const surfSamples = [];
     const mood = MOODS[preset.moodKey] || MOODS.natural;
     const groundY = -1.18;

     // Bioluminescent garden bed terrain points + radial aura around selected specimen
     const bedPts = 4200;
     const bedColA = preset.groundCol || [0.16, 0.24, 0.36];
     const bedColB = mix3(bedColA, [0.55, 0.85, 0.72], 0.45);
     for (let i = 0; i < bedPts; i++) {
          const rad = Math.sqrt(rand()) * 2.55;
          const th = rnd(0, TAU);
          const x = Math.cos(th) * rad;
          const z = Math.sin(th) * rad * 0.72;
          const undulate = Math.sin(x * 1.9 + z * 1.4) * 0.04;
          const fade = Math.max(0.15, 1.0 - rad / 2.65);
          const col = mix3(bedColA, bedColB, rand() * 0.45 * fade).map(v => v * (0.5 + 0.55 * fade));
          const p = [x, groundY + undulate, z];
          PTS.put(p, p, p, col, col, [0, 0, 0], [rand(), 0, 0.0, 0.05]);
     }

     safePlants.forEach((pl, idx) => {
          const isCustom = pl.speciesId === 'custom' && pl.customParams;
          const sp = isCustom
               ? { id: 'custom', name: pl.customParams.name }
               : BOUQUET_SPECIES.find(s => s.id === pl.speciesId);
          if (!sp) return;

          const stemH = isCustom ? (0.85 + 0.35 * (pl.customParams.stemHeight || 1.0)) : 1.0;
          const headY = groundY + (0.68 + 0.28 * stemH) * pl.scale;
          const root = [pl.x, groundY, pl.z];
          const top = [pl.x + Math.sin(idx * 1.7) * 0.08, headY, pl.z + Math.cos(idx * 1.3) * 0.06];
          const ctrl = [pl.x + Math.sin(idx * 2.1) * 0.14, (groundY + headY) * 0.52, pl.z - 0.05];

          addStemCurve(
               PTS,
               surfSamples,
               top, top, top,
               ctrl, ctrl, ctrl,
               root,
               0.025 * pl.scale,
               Math.round(1400 * densityScale),
               [0.16, 0.38, 0.14],
               idx * 0.06
          );

          const rad = (pl.rotY || 0) * (Math.PI / 180);
          const axis = norm([Math.sin(rad) * 0.34, 0.82, Math.cos(rad) * 0.46]);
          const delay = 0.03 + idx * 0.07;

          if (isCustom) {
               addCustomFlowerGeometry(PTS, HAIR, surfSamples, POLLEN, pl.customParams, top, axis, pl.scale * 0.84, delay, mood, densityScale * 0.72);
          } else {
               addSpecimenHead(PTS, HAIR, surfSamples, POLLEN, sp, pl.colorIdx || 0, top, axis, pl.scale * 0.84, delay, mood, densityScale);
          }

          // Luminous marker ring beneath currently selected specimen
          if (selectedUid && pl.uid === selectedUid) {
               for (let r = 0; r < 42; r++) {
                    const a = (r / 42) * TAU;
                    const rx = pl.x + Math.cos(a) * 0.34 * pl.scale;
                    const rz = pl.z + Math.sin(a) * 0.34 * pl.scale;
                    POLLEN.put([rx, groundY + 0.04, rz], [0, 0.18, 0], [0.02, 0.05, 0.02], [1.0, 0.92, 0.65], [1.0, 0.92, 0.65], [0, 0, 0], [rand(), 0, 0, -2.0]);
               }
          }
     });

     addGossamerWeb(CONN, surfSamples, 2200, 0.30, 1.45);

     for (let i = 0; i < 300; i++) {
          POLLEN.put(
               [rnd(-2.4, 2.4), rnd(groundY + 0.1, 1.8), rnd(-1.8, 1.6)],
               [rnd(-0.18, 0.18), rnd(0.14, 0.42), rnd(-0.16, 0.16)],
               [rnd(0.06, 0.16), rnd(0.02, 0.08), rnd(0.06, 0.16)],
               mood.spore,
               mood.spore,
               [0, 0, 0],
               [rand(), 0, 0.0, -2.0]
          );
     }

     return { PTS, HAIR, CONN, POLLEN };
}

/**
 * Serializes garden state safely into URL fragment (`#v=2&gd=...`).
 */
export function encodeGardenShare(gardenState) {
     const clean = sanitizeGardenEntry({
          id: gardenState.id || 'shared-garden',
          name: gardenState.name || 'My Botanical Garden',
          envId: gardenState.envId || 'moonlit',
          wind: gardenState.wind ?? 1.0,
          glow: gardenState.glow ?? 1.0,
          rain: gardenState.rain ?? 0,
          fireflies: gardenState.fireflies ?? 0.7,
          plants: gardenState.plants || []
     });
     if (!clean) return '#';
     const slim = {
          n: clean.name,
          e: clean.envId,
          w: clean.wind,
          g: clean.glow,
          r: clean.rain,
          f: clean.fireflies,
          p: clean.plants.map(pl => ({
               sp: pl.speciesId,
               x: Number(pl.x.toFixed(2)),
               z: Number(pl.z.toFixed(2)),
               s: Number(pl.scale.toFixed(2)),
               ry: pl.rotY,
               c: pl.colorIdx,
               cp: pl.speciesId === 'custom' ? pl.customParams : undefined
          }))
     };
     const qs = new URLSearchParams();
     qs.set('v', '2');
     qs.set('gd', JSON.stringify(slim));
     return `#${qs.toString()}`;
}

/**
 * Decodes garden `#v=2&gd=...` or custom flower transfer `#v=2&cf=...` hash safely.
 */
export function decodeGardenShare(rawHash) {
     if (!rawHash || rawHash.length < 4 || rawHash.length > 2600) {
          return { ok: false, garden: null, importedCustom: null, warning: null };
     }
     const customAttempt = decodeCustomFlowerShare(rawHash);
     if (customAttempt.ok && customAttempt.params) {
          return { ok: false, garden: null, importedCustom: customAttempt.params, warning: null };
     }
     try {
          const qs = new URLSearchParams(rawHash.startsWith('#') ? rawHash.slice(1) : rawHash);
          const rawGd = qs.get('gd');
          if (!rawGd) return { ok: false, garden: null, importedCustom: null, warning: null };
          const obj = JSON.parse(rawGd);
          if (!obj || typeof obj !== 'object' || !Array.isArray(obj.p)) throw new Error('Invalid garden payload');
          const clean = sanitizeGardenEntry({
               id: 'shared-garden',
               name: obj.n,
               envId: obj.e,
               wind: obj.w,
               glow: obj.g,
               rain: obj.r,
               fireflies: obj.f,
               plants: obj.p.map((it, idx) => ({
                    uid: `sh-${idx}`,
                    speciesId: it.sp,
                    customParams: it.cp,
                    x: it.x,
                    z: it.z,
                    scale: it.s,
                    rotY: it.ry,
                    colorIdx: it.c
               }))
          });
          if (!clean) throw new Error('Empty valid plants');
          return { ok: true, garden: clean, importedCustom: null, warning: null };
     } catch (_) {
          return { ok: false, garden: null, importedCustom: null, warning: 'Shared garden URL could not be verified cleanly.' };
     }
}
