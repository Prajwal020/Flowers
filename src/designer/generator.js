/**
 * @fileoverview Parametric procedural flower generator, strict bounds validator, math explainer, and fragment share serializer.
 */

import { TAU, clamp, rand, rnd, smooth, mix3, norm, resetSeed, hashSeed, makeBufBuilder } from '../math/prng.js';
import { frame, petalSurface, addStemCurve } from '../geometry/primitives.js';
import { addGossamerWeb } from '../particles/atmosphere.js';
import { sanitizeText } from '../storage/share.js';

export const GOLDEN_ANGLE_RAD = Math.PI * (3 - Math.sqrt(5));
export const MAX_DESIGNER_VERTS = 260000;

export const ARRANGEMENT_MODES = [
     { id: 'radial', label: 'Radial Symmetry' },
     { id: 'spiral', label: 'Spiral Overlap' },
     { id: 'golden', label: 'Golden Angle (137.5°)' }
];

export const BLOOM_SHAPES = [
     { id: 'cup', label: 'Soft Cup' },
     { id: 'star', label: 'Open Star' },
     { id: 'trumpet', label: 'Graceful Trumpet' },
     { id: 'reflexed', label: 'Reflexed Crown' },
     { id: 'lotus', label: 'Layered Lotus' }
];

export const PARAM_LIMITS = Object.freeze({
     petalCount: [3, 64, 1],
     petalLength: [0.30, 1.35, 0.01],
     petalWidth: [0.05, 0.68, 0.01],
     curvaturePhi0: [0.15, 1.75, 0.01],
     curvatureA1: [-1.1, 2.0, 0.01],
     curvatureA2: [-1.0, 2.6, 0.01],
     twist: [-1.4, 1.4, 0.02],
     layers: [1, 5, 1],
     ruffleAmp: [0.0, 0.42, 0.01],
     ruffleFreq: [2, 26, 1],
     stemHeight: [0.35, 1.85, 0.01],
     leafCount: [0, 10, 1],
     flowerRadius: [0.55, 1.45, 0.01],
     particleDensity: [0.3, 1.0, 0.01],
     threadDensity: [0.0, 1.0, 0.01],
     bloomSpeed: [0.5, 2.0, 0.05],
     glowIntensity: [0.5, 1.8, 0.05],
     windResponse: [0.0, 2.0, 0.05]
});

export const DEFAULT_CUSTOM_FLOWER = Object.freeze({
     id: 'custom-star',
     name: 'Nocturne Starbloom',
     petalCount: 12,
     petalLength: 0.84,
     petalWidth: 0.24,
     curvaturePhi0: 0.86,
     curvatureA1: 0.65,
     curvatureA2: 1.05,
     twist: 0.18,
     layers: 2,
     arrangementMode: 'golden',
     ruffleAmp: 0.14,
     ruffleFreq: 14,
     stemHeight: 1.05,
     leafCount: 3,
     flowerRadius: 1.0,
     particleDensity: 0.82,
     threadDensity: 0.68,
     bloomSpeed: 1.0,
     bloomShape: 'star',
     colA: '#2a0b5e',
     colB: '#d954f2',
     colC: '#fff2ff',
     colStem: '#2f6138',
     glowIntensity: 1.05,
     windResponse: 1.0
});

export const DESIGNER_PRESETS = [
     {
          key: 'starbloom',
          label: 'Starbloom',
          params: { ...DEFAULT_CUSTOM_FLOWER }
     },
     {
          key: 'fibonacci-lotus',
          label: 'Fibonacci Lotus',
          params: {
               ...DEFAULT_CUSTOM_FLOWER,
               id: 'preset-fibonacci-lotus',
               name: 'Fibonacci Lotus',
               petalCount: 34,
               petalLength: 0.68,
               petalWidth: 0.26,
               curvaturePhi0: 0.92,
               curvatureA1: -0.28,
               curvatureA2: 0.35,
               twist: 0.06,
               layers: 4,
               arrangementMode: 'golden',
               bloomShape: 'lotus',
               ruffleAmp: 0.05,
               ruffleFreq: 8,
               leafCount: 2,
               colA: '#6b0c3a',
               colB: '#ff70a8',
               colC: '#ffeaf5'
          }
     },
     {
          key: 'velvet-trumpet',
          label: 'Velvet Trumpet',
          params: {
               ...DEFAULT_CUSTOM_FLOWER,
               id: 'preset-velvet-trumpet',
               name: 'Velvet Trumpet',
               petalCount: 7,
               petalLength: 0.98,
               petalWidth: 0.38,
               curvaturePhi0: 0.56,
               curvatureA1: 0.98,
               curvatureA2: 1.55,
               twist: 0.12,
               layers: 1,
               arrangementMode: 'radial',
               bloomShape: 'trumpet',
               ruffleAmp: 0.22,
               ruffleFreq: 18,
               stemHeight: 1.22,
               leafCount: 4,
               colA: '#132459',
               colB: '#4f8bff',
               colC: '#e8f4ff'
          }
     },
     {
          key: 'solar-crown',
          label: 'Solar Crown',
          params: {
               ...DEFAULT_CUSTOM_FLOWER,
               id: 'preset-solar-crown',
               name: 'Solar Crown',
               petalCount: 24,
               petalLength: 0.78,
               petalWidth: 0.14,
               curvaturePhi0: 1.18,
               curvatureA1: 0.35,
               curvatureA2: 1.65,
               twist: 0.58,
               layers: 2,
               arrangementMode: 'spiral',
               bloomShape: 'reflexed',
               ruffleAmp: 0.26,
               ruffleFreq: 20,
               stemHeight: 1.15,
               leafCount: 4,
               colA: '#942806',
               colB: '#ffad21',
               colC: '#fff6b0'
          }
     },
     {
          key: 'celestial-chalice',
          label: 'Celestial Chalice',
          params: {
               ...DEFAULT_CUSTOM_FLOWER,
               id: 'preset-celestial-chalice',
               name: 'Celestial Chalice',
               petalCount: 16,
               petalLength: 0.62,
               petalWidth: 0.30,
               curvaturePhi0: 0.68,
               curvatureA1: -0.35,
               curvatureA2: 0.18,
               twist: 0.0,
               layers: 3,
               arrangementMode: 'golden',
               bloomShape: 'cup',
               ruffleAmp: 0.08,
               ruffleFreq: 10,
               stemHeight: 0.92,
               leafCount: 3,
               colA: '#08474c',
               colB: '#2ae3c4',
               colC: '#e6fffb'
          }
     }
];

function sanitizeHex(raw, fallback) {
     if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
          return raw.trim().toLowerCase();
     }
     return fallback;
}

export function hexToRgb01(hex) {
     const h = sanitizeHex(hex, '#ffffff').slice(1);
     return [
          parseInt(h.slice(0, 2), 16) / 255,
          parseInt(h.slice(2, 4), 16) / 255,
          parseInt(h.slice(4, 6), 16) / 255
     ];
}

/**
 * Strictly validates and bounds any raw parameter map (URL, JSON upload, localStorage, or slider edit).
 */
export function sanitizeCustomFlower(raw) {
     const src = raw && typeof raw === 'object' ? raw : {};
     const out = { ...DEFAULT_CUSTOM_FLOWER };
     out.id = typeof src.id === 'string' && /^[a-z0-9-]{2,40}$/.test(src.id)
          ? src.id
          : `custom-${Math.abs(Math.imul(Date.now(), 2654435761) % 999999)}`;
     out.name = sanitizeText(src.name || DEFAULT_CUSTOM_FLOWER.name, 32) || DEFAULT_CUSTOM_FLOWER.name;

     for (const [k, [minV, maxV, step]] of Object.entries(PARAM_LIMITS)) {
          const val = Number(src[k]);
          if (Number.isFinite(val)) {
               const clamped = clamp(val, minV, maxV);
               out[k] = step >= 1 ? Math.round(clamped) : Math.round(clamped * 100) / 100;
          }
     }

     out.arrangementMode = ARRANGEMENT_MODES.some(m => m.id === src.arrangementMode)
          ? src.arrangementMode
          : DEFAULT_CUSTOM_FLOWER.arrangementMode;
     out.bloomShape = BLOOM_SHAPES.some(b => b.id === src.bloomShape)
          ? src.bloomShape
          : DEFAULT_CUSTOM_FLOWER.bloomShape;

     out.colA = sanitizeHex(src.colA, DEFAULT_CUSTOM_FLOWER.colA);
     out.colB = sanitizeHex(src.colB, DEFAULT_CUSTOM_FLOWER.colB);
     out.colC = sanitizeHex(src.colC, DEFAULT_CUSTOM_FLOWER.colC);
     out.colStem = sanitizeHex(src.colStem, DEFAULT_CUSTOM_FLOWER.colStem);
     return out;
}

/**
 * Computes human-readable mathematical relationships driven by the active design parameters.
 */
export function explainFlowerMath(rawParams) {
     const p = sanitizeCustomFlower(rawParams);
     const phyllo = p.arrangementMode === 'golden'
          ? `Fibonacci golden divergence alpha = pi*(3 - sqrt(5)) ~= 137.508 deg across ${p.petalCount} petals prevents radial spokes from shadowing inner whorls.`
          : p.arrangementMode === 'spiral'
               ? `Archimedean helical offset stacks ${p.petalCount} petals over ${p.layers} continuous winding layer(s).`
               : `${Math.round(p.petalCount / Math.max(1, p.layers))}-fold dihedral symmetry with staggered layer phase shift.`;

     const totalTipTurnDeg = Math.round(((p.curvaturePhi0 + 0.5 * p.curvatureA1 + p.curvatureA2 / 3) * 180) / Math.PI);
     const aspect = (p.petalLength / Math.max(0.05, p.petalWidth)).toFixed(2);
     const curveTxt = `Integrated centerline kappa(u) = ${p.curvaturePhi0.toFixed(2)} + ${p.curvatureA1.toFixed(2)}u + ${p.curvatureA2.toFixed(2)}u^2 yields ~${totalTipTurnDeg} deg polar sweep (L/W ratio ${aspect}).`;
     const waveTxt = p.ruffleAmp > 0.01
          ? `Fourier edge ripple z_rim(u) = ${(p.ruffleAmp * 100).toFixed(0)}% * sin(${p.ruffleFreq}*pi*u) adds botanical undulation.`
          : `Smooth laminar lamina (zero high-frequency marginal Fourier harmonics).`;
     return `${phyllo} ${curveTxt} ${waveTxt}`;
}

/**
 * Generates deterministic stride-22 GPU point/hair/pollen geometry for a custom parametric flower.
 */
export function addCustomFlowerGeometry(PTS, HAIR, surfSamples, POLLEN, rawParams, center, axis, extScale = 1.0, dly = 0.0, mood = null, densityScale = 1.0) {
     const p = sanitizeCustomFlower(rawParams);
     const fr = frame(center, axis);
     const cA = hexToRgb01(p.colA);
     const cB = hexToRgb01(p.colB);
     const cC = hexToRgb01(p.colC);
     const cStem = hexToRgb01(p.colStem);
     const tint = c => (mood && mood.tint && mood.mix > 0 ? mix3(c, mood.tint, mood.mix) : c);
     const bud = cStem.map(x => clamp(x * 0.95 + 0.08, 0, 1));

     const totalScale = extScale * p.flowerRadius;
     const putPt = (p0, p1, p2, c0, c1, u, delay = dly) => {
          PTS.put(p0, p1, p2, tint(c0), tint(c1), [0, 0, 0], [rand(), 0, delay, u]);
          if (rand() < 0.045) surfSamples.push({ p0, p1, p2, delay, u });
     };

     // Vertex budget safeguard: keep total flower head points well within GPU budget even at 64 petals x 5 layers
     const rawPetalBudget = 44000 * p.particleDensity * densityScale;
     const ptsPerPetal = Math.max(120, Math.min(2800, Math.round(rawPetalBudget / Math.max(3, p.petalCount))));
     const nPet = p.petalCount;
     const perLayer = Math.max(1, Math.ceil(nPet / p.layers));

     const shapeBias = p.bloomShape === 'cup'
          ? { p0: 0.72, a1: 0.70, a2: 0.72, k: -0.45 }
          : p.bloomShape === 'trumpet'
               ? { p0: 0.56, a1: 0.85, a2: 1.40, k: -0.28 }
               : p.bloomShape === 'reflexed'
                    ? { p0: 1.15, a1: 1.25, a2: 1.85, k: 0.18 }
                    : p.bloomShape === 'lotus'
                         ? { p0: 0.84, a1: 0.72, a2: 0.65, k: -0.35 }
                         : { p0: 1.0, a1: 1.0, a2: 1.0, k: 0.08 };

     for (let i = 0; i < nPet; i++) {
          const layer = Math.min(p.layers - 1, Math.floor(i / perLayer));
          const layerFrac = p.layers > 1 ? layer / (p.layers - 1) : 0.5;
          let az = 0;
          if (p.arrangementMode === 'golden') {
               az = i * GOLDEN_ANGLE_RAD;
          } else if (p.arrangementMode === 'spiral') {
               az = (i / nPet) * TAU * p.layers + i * 0.24;
          } else {
               const inLayerIdx = i % perLayer;
               az = (inLayerIdx / perLayer) * TAU + layer * (Math.PI / perLayer);
          }

          const ringScale = 0.76 + 0.34 * layerFrac;
          const L2 = p.petalLength * ringScale * totalScale;
          const W2 = p.petalWidth * (0.86 + 0.22 * layerFrac) * totalScale;
          const phi2 = clamp(p.curvaturePhi0 * shapeBias.p0 * (0.68 + 0.48 * layerFrac), 0.15, 2.2);

          const o2 = {
               L: L2,
               W: W2,
               az,
               r0: (0.024 + 0.045 * layerFrac) * totalScale,
               phi0: phi2,
               a1: p.curvatureA1 * shapeBias.a1,
               a2: p.curvatureA2 * shapeBias.a2,
               tw: p.twist * (i % 2 === 0 ? 1 : 0.65),
               bend: 0.08 * (layerFrac - 0.5),
               k: clamp(shapeBias.k + 0.28 * layerFrac, -0.75, 0.45),
               ruf: p.ruffleAmp,
               fr: p.ruffleFreq,
               ph: i * 1.15
          };

          const o0 = {
               ...o2,
               L: L2 * 0.68,
               W: W2 * 0.55,
               phi0: 0.20 + 0.14 * layerFrac,
               a1: -0.68,
               a2: 0.0,
               k: -0.62,
               ruf: 0.01
          };
          const o1 = {
               ...o2,
               L: L2 * 0.88,
               W: W2 * 0.84,
               phi0: (o0.phi0 + o2.phi0) * 0.52,
               a1: o2.a1 * 0.32,
               a2: o2.a2 * 0.38,
               k: (o0.k + o2.k) * 0.5
          };

          const S0 = petalSurface(o0);
          const S1 = petalSurface(o1);
          const S2 = petalSurface(o2);
          const petDelay = dly + (1 - layerFrac) * 0.16;

          for (let k = 0; k < ptsPerPetal; k++) {
               const u = Math.pow(rand(), 0.86);
               const v = rnd(-1, 1);
               const edge = Math.max(u, Math.abs(v));
               const colMix = mix3(cA, cB, smooth(0.12, 0.72, u));
               const colTip = mix3(colMix, cC, smooth(0.62, 1.0, edge));
               const sh = rnd(0.72, 1.14);
               putPt(
                    fr.pt(S0.pos(u, v)),
                    fr.pt(S1.pos(u, v)),
                    fr.pt(S2.pos(u, v)),
                    bud.map(x => clamp(x * sh, 0, 1)),
                    colTip.map(x => clamp(x * sh, 0, 1)),
                    u,
                    petDelay + u * 0.06
               );
          }
     }

     // Stamens / central filament crown
     const nStamens = Math.max(8, Math.min(28, Math.round(nPet * 0.85)));
     for (let s = 0; s < nStamens; s++) {
          const a = s * GOLDEN_ANGLE_RAD;
          const rTip = (0.12 + 0.10 * (s / nStamens)) * totalScale;
          const zTip = (0.24 + 0.12 * rand()) * totalScale;
          const p0 = fr.pt([Math.cos(a) * 0.02 * totalScale, Math.sin(a) * 0.02 * totalScale, 0.14 * totalScale]);
          const p2 = fr.pt([Math.cos(a) * rTip, Math.sin(a) * rTip, zTip]);
          const sd = rand();
          HAIR.put(fr.pt([0, 0, 0.02]), fr.pt([0, 0, 0.02]), fr.pt([0, 0, 0.02]), bud, tint(cC), [0, 0, 0], [sd, 0, dly + 0.18, 0.2]);
          HAIR.put(p0, p2, p2, bud, tint(cC), [0, 0, 0], [sd, 0, dly + 0.18, 1.0]);
          if (POLLEN) {
               const pCol = mix3(cB, cC, 0.65);
               POLLEN.put(p2, [rnd(-0.18, 0.18), rnd(0.18, 0.55), rnd(-0.18, 0.18)], [rnd(-0.08, 0.08), rnd(0.04, 0.14), rnd(-0.08, 0.08)], pCol, pCol, [0, 0, 0], [rand(), 0, dly + 0.25, -1.0]);
          }
     }
}

/**
 * Builds a complete standalone custom flower scene compatible with `initFlower`.
 */
export function buildCustomFlowerScene(rawParams) {
     const p = sanitizeCustomFlower(rawParams);
     resetSeed(hashSeed(JSON.stringify(p)));

     const PTS = makeBufBuilder();
     const HAIR = makeBufBuilder();
     const CONN = makeBufBuilder();
     const POLLEN = makeBufBuilder();
     const surfSamples = [];

     const stemBot = [0, -0.58 - (p.stemHeight - 1.0) * 0.85, -0.18];
     const stemMid = [0.06, -0.04, -0.09];
     const stemTop = [0, 0.34 * p.stemHeight, 0.04];
     const cStemBase = hexToRgb01(p.colStem);
     const cStemTip = mix3(cStemBase, [0.46, 0.72, 0.36], 0.35);

     addStemCurve(
          PTS,
          surfSamples,
          stemTop, stemTop, stemTop,
          stemMid, stemMid, stemMid,
          stemBot,
          0.032,
          Math.round(3200 * p.particleDensity),
          cStemBase,
          0.0
     );

     // Botanical leaves along the stem
     const leafCount = Math.max(0, Math.min(10, p.leafCount));
     for (let l = 0; l < leafCount; l++) {
          const frac = (l + 1) / (leafCount + 1);
          const rootPt = [
               stemBot[0] + (stemTop[0] - stemBot[0]) * frac + Math.sin(frac * 2) * 0.03,
               stemBot[1] + (stemTop[1] - stemBot[1]) * frac,
               stemBot[2] + (stemTop[2] - stemBot[2]) * frac
          ];
          const sideAz = l * GOLDEN_ANGLE_RAD + 0.6;
          const lfFr = frame(rootPt, [Math.cos(sideAz) * 0.68, 0.28, Math.sin(sideAz) * 0.68]);
          const lfS = petalSurface({
               L: (0.48 + 0.14 * (1 - frac)) * Math.max(0.8, p.flowerRadius * 0.85),
               W: 0.11,
               az: 0,
               r0: 0.015,
               phi0: 1.05,
               a1: 0.35,
               a2: 0.55,
               tw: (l % 2 ? 0.15 : -0.15),
               bend: 0,
               k: 0.12,
               ruf: 0.04,
               fr: 6,
               ph: l
          });
          const lfPts = Math.round(550 * p.particleDensity);
          for (let i = 0; i < lfPts; i++) {
               const u = rand(), v = rnd(-1, 1);
               const col = mix3(cStemBase, cStemTip, smooth(0.1, 0.9, u)).map(x => clamp(x * rnd(0.8, 1.12), 0, 1));
               const q = lfFr.pt(lfS.pos(u, v));
               PTS.put(q, q, q, col, col, [0, 0, 0], [rand(), 0, 0.05, u]);
          }
     }

     const headAxis = norm([0.04, 0.82, 0.46]);
     addCustomFlowerGeometry(PTS, HAIR, surfSamples, POLLEN, p, stemTop, headAxis, 1.0, 0.0, null, 1.0);

     if (p.threadDensity > 0.02 && surfSamples.length > 2) {
          addGossamerWeb(CONN, surfSamples, Math.round(4600 * p.threadDensity), 0.22, 1.4);
     }

     // Ambient pollen + spores
     const sporeCount = Math.round(380 * p.particleDensity);
     const cSpore = mix3(hexToRgb01(p.colB), hexToRgb01(p.colC), 0.5);
     for (let i = 0; i < sporeCount; i++) {
          const p0 = [rnd(-1.6, 1.6), rnd(-0.9, 1.5), rnd(-1.4, 1.4)];
          POLLEN.put(p0, [rnd(-0.18, 0.18), rnd(0.08, 0.35), rnd(-0.18, 0.18)], [rnd(-0.1, 0.1), rnd(-0.08, 0.08), rnd(-0.1, 0.1)], cSpore, cSpore, [0, 0, 0], [rand(), 0, 0.1, -2.0]);
     }

     return { PTS, HAIR, CONN, POLLEN, customParams: p };
}

/**
 * Encodes a custom flower parameter config into a URL fragment (`#v=2&cf=...`).
 */
export function encodeCustomFlowerShare(rawParams) {
     const p = sanitizeCustomFlower(rawParams);
     const compact = {
          name: p.name,
          pc: p.petalCount,
          pl: p.petalLength,
          pw: p.petalWidth,
          p0: p.curvaturePhi0,
          a1: p.curvatureA1,
          a2: p.curvatureA2,
          tw: p.twist,
          ly: p.layers,
          am: p.arrangementMode,
          ra: p.ruffleAmp,
          rf: p.ruffleFreq,
          sh: p.stemHeight,
          lc: p.leafCount,
          fr: p.flowerRadius,
          pd: p.particleDensity,
          td: p.threadDensity,
          bs: p.bloomSpeed,
          bm: p.bloomShape,
          ca: p.colA,
          cb: p.colB,
          cc: p.colC,
          cs: p.colStem,
          gl: p.glowIntensity,
          wd: p.windResponse
     };
     const qs = new URLSearchParams();
     qs.set('v', '2');
     qs.set('cf', JSON.stringify(compact));
     return `#${qs.toString()}`;
}

/**
 * Decodes and strictly validates a custom flower URL fragment (`#v=2&cf=...`).
 */
export function decodeCustomFlowerShare(rawHash) {
     if (!rawHash || rawHash.length < 4 || rawHash.length > 1800) {
          return { ok: false, params: null, warning: null };
     }
     try {
          const qs = new URLSearchParams(rawHash.startsWith('#') ? rawHash.slice(1) : rawHash);
          const rawCf = qs.get('cf');
          if (!rawCf) return { ok: false, params: null, warning: null };
          const c = JSON.parse(rawCf);
          if (!c || typeof c !== 'object') throw new Error('Invalid shape');
          const expanded = {
               name: c.name,
               petalCount: c.pc,
               petalLength: c.pl,
               petalWidth: c.pw,
               curvaturePhi0: c.p0,
               curvatureA1: c.a1,
               curvatureA2: c.a2,
               twist: c.tw,
               layers: c.ly,
               arrangementMode: c.am,
               ruffleAmp: c.ra,
               ruffleFreq: c.rf,
               stemHeight: c.sh,
               leafCount: c.lc,
               flowerRadius: c.fr,
               particleDensity: c.pd,
               threadDensity: c.td,
               bloomSpeed: c.bs,
               bloomShape: c.bm,
               colA: c.ca,
               colB: c.cb,
               colC: c.cc,
               colStem: c.cs,
               glowIntensity: c.gl,
               windResponse: c.wd
          };
          return { ok: true, params: sanitizeCustomFlower(expanded), warning: null };
     } catch (_) {
          return { ok: false, params: null, warning: 'Custom flower link was malformed or corrupted.' };
     }
}
