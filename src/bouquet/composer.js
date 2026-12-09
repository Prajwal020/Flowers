/**
 * @fileoverview Multi-stem 3D bouquet procedural composition engine.
 */

import { TAU, rand, rnd, smooth, mix3, norm, resetSeed, hashSeed, makeBufBuilder } from '../math/prng.js';
import { frame, petalSurface, addStemCurve } from '../geometry/primitives.js';
import { addGossamerWeb } from '../particles/atmosphere.js';
import { BOUQUET_SPECIES } from '../species/registry.js';
import { addCustomFlowerGeometry } from '../designer/generator.js';

export const VARIANTS = [
     { name: 'Default', dot: null, remap: c => c },
     { name: 'Ivory', dot: '#fff8ee', remap: c => ({ ...c, a: [0.88, 0.84, 0.76], b: [0.98, 0.98, 0.96], c: [1.0, 1.0, 1.0] }) },
     { name: 'Golden', dot: '#ffd147', remap: c => ({ ...c, a: [0.92, 0.44, 0.04], b: [1.0, 0.76, 0.14], c: [1.0, 0.94, 0.46] }) },
     { name: 'Orchid', dot: '#d07aff', remap: c => ({ ...c, a: [0.44, 0.08, 0.62], b: [0.80, 0.44, 0.98], c: [0.98, 0.86, 1.0] }) }
];

export const MOODS = {
     natural: { name: 'Natural Hues', swatch: 'radial-gradient(circle at 35% 35%, #ffc4de, #5a8f49)', tint: null, mix: 0.0, spore: [0.98, 0.82, 0.90] },
     moonlight: { name: 'Moonlight', swatch: 'radial-gradient(circle at 35% 35%, #ffffff, #5e7fa8)', tint: [0.74, 0.86, 1.0], mix: 0.45, spore: [0.74, 0.90, 1.0] },
     golden: { name: 'Golden Hour', swatch: 'radial-gradient(circle at 35% 35%, #ffe58a, #cc5214)', tint: [1.0, 0.78, 0.42], mix: 0.40, spore: [1.0, 0.86, 0.46] },
     nocturne: { name: 'Neon Twilight', swatch: 'radial-gradient(circle at 35% 35%, #ff82e8, #2b1882)', tint: [0.82, 0.46, 1.0], mix: 0.42, spore: [0.88, 0.64, 1.0] }
};

export function tintColor(col, mood) {
     if (!mood || !mood.tint || mood.mix <= 0) return col;
     return mix3(col, mood.tint, mood.mix);
}

export function addSpecimenHead(PTS, HAIR, surfSamples, POLLEN, sp, colorIdx, center, axis, scale, dly, mood, densityScale = 1.0) {
     const ds = Math.max(0.18, Math.min(1.0, Number(densityScale) || 1.0));
     const nScale = n => Math.max(12, Math.round(n * ds));
     const fr = frame(center, axis);
     const C = (VARIANTS[colorIdx || 0] || VARIANTS[0]).remap(sp.cols);
     const colTint = c => tintColor(c, mood);
     const putPt = (p0, p1, p2, c0, c1, u, d = dly) => {
          PTS.put(p0, p1, p2, colTint(c0), colTint(c1), [0, 0, 0], [rand(), 0, d, u]);
          if (rand() < 0.04) surfSamples.push({ p0, p1, p2, delay: d, u });
     };
     const bud = [0.36, 0.56, 0.22];

     if (sp.id === 'lily' || sp.id === 'queen' || sp.id === 'sakura' || sp.id === 'lotus') {
          const nPet = sp.id === 'sakura' ? 5 : sp.id === 'lotus' ? 14 : sp.id === 'queen' ? 12 : 6;
          const notch = sp.id === 'sakura' ? 0.14 : 0.0;
          for (let i = 0; i < nPet; i++) {
               const az = (i / nPet) * TAU + rnd(-0.08, 0.08);
               const ring = sp.id === 'lotus' ? (i % 2) : (i >= 3 ? 1 : 0);
               const L2 = (sp.id === 'sakura' ? 0.52 : 0.72) * scale;
               const W2 = L2 * (sp.id === 'sakura' ? 0.44 : sp.id === 'lotus' ? 0.32 : 0.23);
               const o2 = {
                    L: L2, W: W2, az, r0: 0.03,
                    phi0: sp.id === 'lotus' ? (ring ? 0.72 : 1.15) : sp.id === 'sakura' ? 1.18 : 0.82,
                    a1: sp.id === 'lotus' ? -0.35 : sp.id === 'sakura' ? 0.25 : 1.05,
                    a2: sp.id === 'lily' ? 1.55 : 0.25,
                    tw: rnd(-0.3, 0.3), bend: 0, k: sp.id === 'lotus' ? -0.35 : 0.22,
                    ruf: sp.id === 'lily' ? 0.22 : 0.06, fr: 18, ph: i, tipNotch: notch
               };
               const o0 = { ...o2, L: L2 * 0.8, W: W2 * 0.65, phi0: 0.36, a1: -0.74, a2: 0, k: -0.5, ruf: 0.01 };
               const o1 = { ...o2, L: L2 * 0.92, W: W2 * 0.86, phi0: (o0.phi0 + o2.phi0) * 0.5, a1: 0.15, a2: 0.4, k: -0.1 };
               const S0 = petalSurface(o0), S1 = petalSurface(o1), S2 = petalSurface(o2);
               const ptsPer = nScale(Math.round(24000 / nPet));
               for (let k = 0; k < ptsPer; k++) {
                    const u = Math.pow(rand(), 0.85), v = rnd(-1, 1);
                    const c1 = mix3(C.a, C.b, smooth(0.15, 0.75, u));
                    const cFinal = mix3(c1, C.c, smooth(0.65, 1.0, Math.max(u, Math.abs(v))));
                    const sh = rnd(0.65, 1.15);
                    putPt(fr.pt(S0.pos(u, v)), fr.pt(S1.pos(u, v)), fr.pt(S2.pos(u, v)), bud.map(x => x * sh), cFinal.map(x => Math.min(1, x * sh)), u, dly + ring * 0.07 + u * 0.04);
               }
          }
          for (let s = 0; s < 14; s++) {
               const a = (s / 14) * TAU;
               const p2 = fr.pt([Math.cos(a) * 0.22 * scale, Math.sin(a) * 0.22 * scale, 0.34 * scale]);
               const p0 = fr.pt([Math.cos(a) * 0.03 * scale, Math.sin(a) * 0.03 * scale, 0.18 * scale]);
               const sd = rand();
               HAIR.put(fr.pt([0, 0, 0.02]), fr.pt([0, 0, 0.02]), fr.pt([0, 0, 0.02]), bud, C.n || C.c, [0, 0, 0], [sd, 0, dly + 0.14, 0.2]);
               HAIR.put(p0, p2, p2, bud, C.n || C.c, [0, 0, 0], [sd, 0, dly + 0.14, 1.0]);
          }
     } else if (sp.id === 'rose') {
          const nP = 24, gA = Math.PI * (3 - Math.sqrt(5));
          for (let i = 0; i < nP; i++) {
               const frac = i / (nP - 1);
               const az = i * gA;
               const L2 = (0.38 + 0.34 * frac) * scale, W2 = L2 * (0.42 + 0.24 * frac);
               const o2 = { L: L2, W: W2, az, r0: (0.015 + 0.06 * frac) / L2, phi0: 0.24 + 0.92 * frac, a1: -0.18 + 0.3 * frac, a2: 0.3 + 1.1 * frac, tw: 0.1, bend: 0, k: -0.62 + 0.32 * frac, ruf: 0.04 * frac, fr: 12, ph: i };
               const o0 = { ...o2, L: L2 * 0.72, W: W2 * 0.64, phi0: 0.16, a1: -0.45, a2: 0, k: -0.65 };
               const o1 = { ...o2, L: L2 * 0.88, phi0: (o0.phi0 + o2.phi0) * 0.5, a1: 0, a2: o2.a2 * 0.4, k: -0.4 };
               const S0 = petalSurface(o0), S1 = petalSurface(o1), S2 = petalSurface(o2);
               for (let k = 0; k < nScale(950); k++) {
                    const u = rand(), v = rnd(-1, 1);
                    const c1 = mix3(mix3(C.a, C.b, frac), C.c, smooth(0.75, 1.0, u)).map(x => x * rnd(0.72, 1.15));
                    putPt(fr.pt(S0.pos(u, v)), fr.pt(S1.pos(u, v)), fr.pt(S2.pos(u, v)), bud, c1, u, dly + (1 - frac) * 0.22);
               }
          }
     } else if (sp.id === 'spider') {
          for (let p = 0; p < 8; p++) {
               const az = (p / 8) * TAU;
               const o2 = { L: 0.76 * scale, W: 0.06 * scale, az, r0: 0.02, phi0: 1.05, a1: 1.2, a2: 2.1, tw: 0.4, bend: 0, k: 0.2, ruf: 0.45, fr: 26, ph: p };
               const o0 = { ...o2, L: 0.5 * scale, phi0: 0.28, a1: -0.58, a2: 0, k: -0.45, ruf: 0.02 };
               const o1 = { ...o2, L: 0.65 * scale, phi0: 0.7, a1: 0.4, a2: 0.6, k: 0 };
               const S0 = petalSurface(o0), S1 = petalSurface(o1), S2 = petalSurface(o2);
               for (let k = 0; k < nScale(2400); k++) {
                    const u = rand(), v = rnd(-1, 1);
                    const c1 = mix3(C.a, C.b, u).map(x => x * rnd(0.7, 1.15));
                    putPt(fr.pt(S0.pos(u, v)), fr.pt(S1.pos(u, v)), fr.pt(S2.pos(u, v)), bud, c1, u);
               }
               const aS = az + 0.2;
               const p2 = fr.pt([Math.cos(aS) * 0.65 * scale, Math.sin(aS) * 0.65 * scale, 0.85 * scale]);
               const p0 = fr.pt([Math.cos(aS) * 0.04, Math.sin(aS) * 0.04, 0.24 * scale]);
               const sd = rand();
               HAIR.put(fr.pt([0, 0, 0]), fr.pt([0, 0, 0]), fr.pt([0, 0, 0]), bud, C.a, [0, 0, 0], [sd, 0, dly + 0.14, 0.1]);
               HAIR.put(p0, p2, p2, bud, C.c, [0, 0, 0], [sd, 0, dly + 0.14, 1.0]);
          }
     } else if (sp.id === 'sunflower' || sp.id === 'dahlia' || sp.id === 'dandelion') {
          const nP = sp.id === 'dahlia' ? 42 : sp.id === 'dandelion' ? 38 : 24;
          const gA = Math.PI * (3 - Math.sqrt(5));
          for (let i = 0; i < nP; i++) {
               const frac = i / nP;
               const az = sp.id === 'sunflower' ? (i / nP) * TAU : i * gA;
               const L2 = (sp.id === 'dahlia' ? 0.28 + 0.42 * frac : sp.id === 'dandelion' ? 0.46 : 0.56) * scale;
               const W2 = L2 * (sp.id === 'dandelion' ? 0.11 : 0.22);
               const o2 = { L: L2, W: W2, az, r0: (sp.id === 'sunflower' ? 0.26 : 0.04 + 0.10 * frac) / L2, phi0: sp.id === 'dahlia' ? 0.25 + 1.15 * frac : 1.45, a1: 0.18, a2: 0.15, tw: 0, bend: 0, k: sp.id === 'dahlia' ? -0.6 + 0.35 * frac : 0.08, ruf: 0.04, fr: 14, ph: i };
               const o0 = { ...o2, L: L2 * 0.72, phi0: 0.26, a1: -0.56, k: -0.5 };
               const o1 = { ...o2, L: L2 * 0.88, phi0: 0.85, a1: -0.1, k: -0.2 };
               const S0 = petalSurface(o0), S1 = petalSurface(o1), S2 = petalSurface(o2);
               const pts = nScale(Math.round(22000 / nP));
               for (let k = 0; k < pts; k++) {
                    const u = rand(), v = rnd(-1, 1);
                    const c1 = mix3(C.b, C.c, u).map(x => x * rnd(0.72, 1.15));
                    putPt(fr.pt(S0.pos(u, v)), fr.pt(S1.pos(u, v)), fr.pt(S2.pos(u, v)), bud, c1, u, dly + (1 - frac) * 0.16);
               }
          }
          if (sp.id === 'sunflower') {
               for (let k = 0; k < nScale(4200); k++) {
                    const rr = Math.sqrt(rand()) * 0.28 * scale, th = rnd(0, TAU);
                    const p2 = fr.pt([rr * Math.cos(th), rr * Math.sin(th), 0.05 * scale]);
                    putPt(fr.pt([0, 0, 0]), p2, p2, bud, C.a, 0.5);
               }
          }
     } else if (sp.id === 'morning') {
          for (let i = 0; i < nScale(20000); i++) {
               const u = Math.pow(rand(), 0.78), th = rnd(0, TAU);
               const r0 = (0.02 + 0.10 * Math.sin(Math.PI * u)) * scale, tw0 = 3.2 * u;
               const r2 = (0.04 + 0.12 * u + 0.42 * Math.pow(u, 2.3)) * scale;
               const p0 = fr.pt([r0 * Math.cos(th + tw0), r0 * Math.sin(th + tw0), u * 0.72 * scale]);
               const p1 = fr.pt([r2 * 0.65 * Math.cos(th + u), r2 * 0.65 * Math.sin(th + u), u * 0.65 * scale]);
               const p2 = fr.pt([r2 * Math.cos(th), r2 * Math.sin(th), (0.62 * u - 0.14 * u * u) * scale]);
               const c1 = mix3(C.a, mix3(C.b, C.c, smooth(0.4, 1.0, u)), smooth(0.1, 0.6, u)).map(x => x * rnd(0.72, 1.15));
               putPt(p0, p1, p2, bud, c1, u);
          }
     } else if (sp.id === 'passion') {
          for (let i = 0; i < 10; i++) {
               const az = (i / 10) * TAU;
               const o2 = { L: 0.68 * scale, W: 0.16 * scale, az, r0: 0.03, phi0: 1.48, a1: 0.2, a2: 0.2, tw: 0, bend: 0, k: 0.1, ruf: 0.05, fr: 12, ph: i };
               const o0 = { ...o2, L: 0.5 * scale, phi0: 0.38, a1: -0.78, k: -0.45 };
               const S0 = petalSurface(o0), S2 = petalSurface(o2);
               for (let k = 0; k < nScale(1400); k++) {
                    const u = rand(), v = rnd(-1, 1);
                    putPt(fr.pt(S0.pos(u, v)), fr.pt(S2.pos(u, v)), fr.pt(S2.pos(u, v)), bud, C.a, u);
               }
          }
          for (let f = 0; f < 48; f++) {
               const a = (f / 48) * TAU;
               const p0 = fr.pt([Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.28 * scale]);
               const p2 = fr.pt([Math.cos(a) * 0.56 * scale, Math.sin(a) * 0.56 * scale, 0.10 * scale]);
               const sd = rand();
               HAIR.put(fr.pt([0, 0, 0.05]), fr.pt([0, 0, 0.05]), fr.pt([0, 0, 0.05]), bud, C.b, [0, 0, 0], [sd, 0, dly + 0.15, 0.2]);
               HAIR.put(p0, p2, p2, bud, C.c, [0, 0, 0], [sd, 0, dly + 0.15, 1.0]);
          }
     } else if (sp.id === 'hydrangea') {
          const gA = Math.PI * (3 - Math.sqrt(5));
          for (let i = 0; i < 26; i++) {
               const y = 1 - (i / 25) * 1.3;
               const rY = Math.sqrt(Math.max(0, 1 - y * y));
               const th = i * gA;
               const dir = norm([rY * Math.cos(th), y * 0.85, rY * Math.sin(th) + 0.2]);
               const fc = fr.pt([dir[0] * 0.38 * scale, dir[1] * 0.38 * scale, dir[2] * 0.38 * scale]);
               const ff = frame(fc, fr.dir(dir));
               const cFl = mix3(C.a, C.c, i / 25);
               for (let p = 0; p < 4; p++) {
                    const az = (p / 4) * TAU;
                    const S2 = petalSurface({ L: 0.14 * scale, W: 0.11 * scale, az, r0: 0.02, phi0: 1.32, a1: 0.15, a2: 0.05, tw: 0, bend: 0, k: -0.2, ruf: 0.02, fr: 10, ph: p });
                    for (let k = 0; k < nScale(220); k++) {
                         const u = rand(), v = rnd(-1, 1);
                         const pt2 = ff.pt(S2.pos(u, v));
                         putPt(center, pt2, pt2, bud, cFl.map(x => x * rnd(0.8, 1.15)), u, dly + (i / 26) * 0.2);
                    }
               }
          }
     } else if (sp.id === 'wisteria' || sp.id === 'bleeding') {
          const nB = 14;
          for (let b = 0; b < nB; b++) {
               const t = b / (nB - 1);
               const pt = [center[0] + Math.sin(b * 2.1) * 0.09 * scale, center[1] - t * 0.95 * scale, center[2] + Math.cos(b * 2.1) * 0.09 * scale];
               const cFl = mix3(C.a, C.c, t);
               for (let k = 0; k < nScale(1200); k++) {
                    const u = rand(), th = rnd(0, TAU), r = 0.11 * (1 - t * 0.45) * scale * Math.sin(Math.PI * u);
                    const p2 = [pt[0] + Math.cos(th) * r, pt[1] - u * 0.20 * scale, pt[2] + Math.sin(th) * r];
                    const p0 = [pt[0] + Math.cos(th) * r * 0.35, pt[1] - u * 0.12 * scale, pt[2] + Math.sin(th) * r * 0.35];
                    putPt(p0, p2, p2, bud, cFl.map(x => x * rnd(0.75, 1.15)), u, dly + t * 0.24);
               }
          }
     } else if (sp.id === 'bird') {
          for (let b = 0; b < 4; b++) {
               const bf = frame(center, norm([b * 0.25 - 0.3, 0.9, 0.3]));
               const S2 = petalSurface({ L: 0.68 * scale, W: 0.09 * scale, az: 0, r0: 0.01, phi0: 0.08, a1: 0.15, a2: 0.1, tw: 0, bend: 0, k: -0.4, ruf: 0.02, fr: 10, ph: b });
               const cFl = b === 1 ? C.c : C.b;
               for (let k = 0; k < nScale(4200); k++) {
                    const u = rand(), v = rnd(-1, 1);
                    putPt(center, bf.pt(S2.pos(u, v)), bf.pt(S2.pos(u, v)), C.a, cFl.map(x => x * rnd(0.75, 1.15)), u, dly + b * 0.07);
               }
          }
     } else if (sp.id === 'flytrap') {
          for (let side = -1; side <= 1; side += 2) {
               for (let k = 0; k < nScale(8500); k++) {
                    const u = rand(), v = rand();
                    const th = side * 1.1 * v, w = 0.32 * scale * Math.sin(Math.PI * u);
                    const p2 = fr.pt([(u - 0.5) * 0.72 * scale, Math.sin(th) * w * v, Math.cos(th) * w * v]);
                    const p0 = fr.pt([(u - 0.5) * 0.5 * scale, side * 0.05, Math.cos(0.2 * v) * w * v]);
                    const col = v > 0.8 ? C.c : mix3(C.a, C.b, v * 0.7);
                    putPt(p0, p2, p2, C.b, col.map(x => x * rnd(0.8, 1.15)), u);
               }
          }
     } else if (sp.id === 'fern') {
          for (let p = 0; p < 16; p++) {
               const t = p / 15;
               const pt = fr.pt([0, (t - 0.2) * 0.9 * scale, Math.sin(t * 1.4) * 0.25 * scale]);
               for (let side = -1; side <= 1; side += 2) {
                    for (let k = 0; k < nScale(480); k++) {
                         const u = rand(), len = 0.38 * scale * (1 - t * 0.6);
                         const p2 = [pt[0] + side * u * len, pt[1] + rnd(-0.02, 0.02), pt[2] + u * 0.06];
                         const p0 = [center[0], center[1] + t * 0.12, center[2]];
                         const col = mix3(C.a, C.b, u).map(x => x * rnd(0.8, 1.15));
                         putPt(p0, p2, p2, C.c, col, u, dly + t * 0.2);
                    }
               }
          }
     }

     for (let m = 0; m < 65; m++) {
          POLLEN.put([center[0] + rnd(-0.15, 0.15), center[1] + rnd(-0.15, 0.15), center[2] + rnd(-0.1, 0.2)],
               [rnd(-0.2, 0.2), rnd(0.22, 0.65), rnd(-0.12, 0.12)], [rnd(0.05, 0.14), rnd(0.02, 0.07), rnd(0.05, 0.14)],
               mood.spore, mood.spore, [0, 0, 0], [rand(), 0, dly + 0.25, -1.0]);
     }
}

export function composeBouquetScene({ stems, arrangement, hasCreated, mood }) {
     const cfgSeed = hashSeed(`bq:${arrangement}:${mood?.name || 'natural'}:${Boolean(hasCreated)}:${(stems || []).map(s => `${s.id}:${s.c || 0}:${s.scale || 1}:${s.rot || 0}`).join(',')}`);
     resetSeed(cfgSeed);
     const PTS = makeBufBuilder(hasCreated ? 320000 : 16);
     const HAIR = makeBufBuilder(hasCreated ? 20000 : 16);
     const CONN = makeBufBuilder(hasCreated ? 8000 : 16);
     const POLLEN = makeBufBuilder(1800);
     const surfSamples = [];

     if (!hasCreated || !stems.length) {
          for (let i = 0; i < 340; i++) {
               POLLEN.put([rnd(-2.2, 2.2), rnd(-1.9, 1.8), rnd(-1.3, 1.2)], [rnd(-0.16, 0.16), rnd(0.18, 0.48), rnd(-0.12, 0.12)],
                    [rnd(0.05, 0.16), rnd(0.02, 0.08), rnd(0.05, 0.16)], mood.spore, mood.spore, [0, 0, 0], [rand(), 0, 0.0, -2.0]);
          }
          return { PTS, HAIR, CONN, POLLEN };
     }

     const picks = stems.map(st => ({
          sp: st.id === 'custom' && st.customParams ? { id: 'custom', name: st.customParams.name } : BOUQUET_SPECIES.find(s => s.id === st.id),
          customParams: st.id === 'custom' ? st.customParams : null,
          cIdx: st.c || 0,
          scaleMod: Number.isFinite(st.scale) ? Math.max(0.75, Math.min(1.3, st.scale)) : 1.0,
          rotRad: (Number.isFinite(st.rot) ? Math.max(-45, Math.min(45, st.rot)) : 0) * Math.PI / 180
     })).filter(x => x.sp);
     const densityScale = picks.length > 3 ? Math.max(0.55, 3.4 / picks.length) : 1.0;
     const n = picks.length || 1;
     const root = [0.0, -2.05, -0.15];

     if (arrangement === 'vase') {
          for (let i = 0; i < 6500; i++) {
               const u = rand(), th = rnd(0, TAU);
               const r = 0.28 + 0.24 * Math.sin(Math.PI * Math.pow(u, 0.65)) - 0.12 * u;
               const p = [Math.cos(th) * r, -2.18 + u * 1.15, Math.sin(th) * r - 0.15];
               const rim = smooth(0.92, 1.0, u);
               const col = mix3([0.24, 0.34, 0.46], [0.76, 0.88, 1.0], rim * 0.7 + 0.25 * Math.max(0, Math.sin(th)));
               PTS.put(p, p, p, col, col, [0, 0, 0], [rand(), 0, 0.0, u]);
          }
     } else if (arrangement === 'wreath' || arrangement === 'heart') {
          const isHeart = arrangement === 'heart';
          const nGarland = 3600;
          for (let i = 0; i < nGarland; i++) {
               const th = rnd(-Math.PI, Math.PI);
               const aTube = rnd(0, TAU), rTube = 0.028 * Math.sqrt(rand());
               let cx, cy;
               if (isHeart) {
                    cx = 0.76 * Math.pow(Math.sin(th), 3);
                    cy = 0.56 * Math.cos(th) - 0.22 * Math.cos(2 * th) + 0.16;
               } else {
                    cx = Math.cos(th) * 0.78;
                    cy = Math.sin(th) * 0.72 + 0.12;
               }
               const p = [cx + Math.cos(aTube) * rTube, cy + Math.sin(aTube) * rTube * 0.7, 0.04 + Math.sin(aTube) * rTube];
               const cStem = mix3([0.16, 0.34, 0.12], [0.26, 0.48, 0.18], 0.5 + 0.5 * Math.sin(th * 3));
               PTS.put(p, p, p, cStem.map(v => v * 0.75), cStem, [0, 0, 0], [rand() * 0.22, 0, 0.0, 0.5]);
               if (i % 60 === 0) surfSamples.push({ p0: p, p1: p, p2: p, delay: 0.0, u: 0.5 });
          }
     }

     const heartSlots = [
          { t: -1.75, sc: 0.76 },
          { t: -0.95, sc: 0.84 },
          { t: 0.0, sc: 0.90 },
          { t: 0.95, sc: 0.84 },
          { t: 1.75, sc: 0.76 }
     ];

     picks.forEach((item, i) => {
          const frac = n === 1 ? 0.5 : i / (n - 1);
          let pos, ax, sc = 0.88;
          if (arrangement === 'vase') {
               const ang = (frac - 0.5) * 1.9;
               const rowY = 0.35 + (i % 2) * 0.42 - Math.abs(frac - 0.5) * 0.25;
               pos = [Math.sin(ang) * 0.78, rowY, Math.cos(ang) * 0.32 - 0.08];
               ax = norm([Math.sin(ang) * 0.48, 0.32, 0.82]);
               sc = 0.85 - Math.abs(frac - 0.5) * 0.14;
          } else if (arrangement === 'crescent') {
               const ang = (frac - 0.5) * 2.2;
               pos = [Math.sin(ang) * 1.05, 0.65 - Math.abs(ang) * 0.55, Math.cos(ang) * 0.25];
               ax = norm([Math.sin(ang) * 0.55, 0.18, 0.82]);
          } else if (arrangement === 'heart') {
               const slot = n === 1 ? heartSlots[2] : (n <= 3 ? heartSlots[1 + i] : heartSlots[Math.min(4, i)]);
               const th = slot ? slot.t : (frac - 0.5) * 3.4;
               const hx = 0.76 * Math.pow(Math.sin(th), 3);
               const hy = 0.56 * Math.cos(th) - 0.22 * Math.cos(2 * th) + 0.16;
               pos = [hx, hy, 0.14 - Math.abs(th) * 0.04];
               ax = norm([hx * 0.35, 0.24 + hy * 0.18, 0.88]);
               sc = slot ? slot.sc : 0.80;
          } else if (arrangement === 'minimalist') {
               const offsets = [[0, 0.38, 0.18], [-0.52, -0.05, 0.08], [0.58, 0.15, 0.04], [-0.28, 0.68, 0.0], [0.34, -0.32, 0.12]];
               const p = offsets[i] || [0, 0.22, 0.12];
               pos = n === 1 ? [0, 0.28, 0.14] : p;
               ax = norm([pos[0] * 0.38, 0.26, 0.90]);
               sc = i === 0 ? 0.98 : 0.78;
          } else if (arrangement === 'cascade') {
               const t = n === 1 ? 0.5 : frac;
               pos = [(t - 0.5) * 1.38, 0.72 - t * 1.18, 0.18 - Math.abs(t - 0.5) * 0.2];
               ax = norm([(t - 0.5) * 0.45 + 0.15, 0.12 - t * 0.22, 0.85]);
               sc = 0.90 - t * 0.18;
          } else if (arrangement === 'wildflower') {
               const ang = (frac - 0.5) * 2.1 + Math.sin(i * 2.7) * 0.22;
               const rowY = 0.18 + Math.sin(i * 1.9) * 0.42 + (i % 2) * 0.28;
               pos = [Math.sin(ang) * 0.88, rowY, Math.cos(ang) * 0.34 - 0.08];
               ax = norm([Math.sin(ang) * 0.54, 0.28 + Math.cos(i * 2.1) * 0.16, 0.80]);
               sc = 0.84 + Math.cos(i * 1.4) * 0.10;
          } else if (arrangement === 'symmetrical') {
               const spread = (frac - 0.5) * 2.0;
               pos = [spread * 0.92, 0.55 - Math.abs(spread) * 0.42, 0.18 - Math.abs(spread) * 0.16];
               ax = norm([spread * 0.42, 0.25, 0.88]);
               sc = 0.96 - Math.abs(spread) * 0.18;
          } else if (n === 1) {
               pos = [0, 0.22, 0.12];
               ax = norm([0, 0.28, 0.96]);
          } else {
               const ang = (i / n) * TAU - Math.PI / 2;
               pos = [Math.cos(ang) * 0.78, Math.sin(ang) * 0.72 + 0.12, 0.12];
               ax = norm([Math.cos(ang) * 0.36, Math.sin(ang) * 0.36, 0.86]);
               sc = 0.78;
          }

          if (item.rotRad !== 0) {
               const cR = Math.cos(item.rotRad), sR = Math.sin(item.rotRad);
               ax = norm([ax[0] * cR + ax[2] * sR, ax[1], -ax[0] * sR + ax[2] * cR]);
          }
          const finalScale = sc * item.scaleMod;
          const dly = 0.04 + i * 0.06;
          if (arrangement !== 'wreath' && arrangement !== 'heart') {
               const ctrl = [pos[0] * 0.45, -1.0, pos[2] * 0.4 - 0.1];
               addStemCurve(PTS, surfSamples, pos, pos, pos, ctrl, ctrl, ctrl, root, 0.028, 2800, [0.18, 0.40, 0.14], 0.0);
          }
          if (item.sp.id === 'custom' && item.customParams) {
               addCustomFlowerGeometry(PTS, HAIR, surfSamples, POLLEN, item.customParams, pos, ax, finalScale, dly, mood, densityScale * 0.72);
          } else {
               addSpecimenHead(PTS, HAIR, surfSamples, POLLEN, item.sp, item.cIdx, pos, ax, finalScale, dly, mood, densityScale);
          }
     });

     for (let l = 0; l < 6; l++) {
          let orig, dirVec;
          if (arrangement === 'heart') {
               const th = ((l / 6) - 0.5) * Math.PI * 1.65;
               const gx = 0.76 * Math.pow(Math.sin(th), 3);
               const gy = 0.56 * Math.cos(th) - 0.22 * Math.cos(2 * th) + 0.16;
               orig = [gx * 1.06, gy, -0.14];
               dirVec = norm([Math.sin(th) * 0.92, Math.cos(th) * 0.52 - 0.15, -0.24]);
          } else if (arrangement === 'wreath') {
               const a = (l / 6) * TAU + 0.26;
               orig = [Math.cos(a) * 0.82, Math.sin(a) * 0.76 + 0.12, -0.14];
               dirVec = norm([Math.cos(a) * 0.88, Math.sin(a) * 0.88, -0.22]);
          } else {
               const a = (l / 6) * TAU;
               orig = [Math.cos(a) * 0.22, -0.82, Math.sin(a) * 0.2 - 0.12];
               dirVec = norm([Math.cos(a) * 0.75, 0.55, Math.sin(a) * 0.5 + 0.3]);
          }
          const frL = frame(orig, dirVec);
          const SL = petalSurface({ L: 0.68, W: 0.14, az: 0, r0: 0.02, phi0: 1.0, a1: 0.3, a2: 0.15, tw: 0.1, bend: 0, k: 0.25, ruf: 0.06, fr: 12, ph: l });
          for (let i = 0; i < 2200; i++) {
               const u = rand(), v = rnd(-1, 1);
               const p2 = frL.pt(SL.pos(u, v));
               const col = mix3([0.10, 0.28, 0.08], [0.28, 0.52, 0.18], u * 0.7).map(x => x * rnd(0.8, 1.15));
               PTS.put(p2, p2, p2, col, col, [0, 0, 0], [rand() * 0.25, 0, 0.0, u]);
          }
     }

     // Subtle falling gift petals & twilight pollen motes
     for (let i = 0; i < 95; i++) {
          POLLEN.put([rnd(-1.6, 1.6), rnd(0.8, 2.2), rnd(-0.8, 0.8)],
               [rnd(-0.22, 0.22), rnd(-0.85, -0.35), rnd(-0.18, 0.18)],
               [rnd(0.10, 0.26), rnd(0.03, 0.08), rnd(0.10, 0.26)],
               mood.spore, mood.spore, [0, 0, 0], [rand(), 0, rnd(0.05, 0.55), -3.0]);
     }

     addGossamerWeb(CONN, surfSamples, 4000, 0.25, 1.45);

     for (let i = 0; i < 340; i++) {
          POLLEN.put([rnd(-2.2, 2.2), rnd(-1.9, 1.8), rnd(-1.3, 1.2)], [rnd(-0.16, 0.16), rnd(0.18, 0.48), rnd(-0.12, 0.12)],
               [rnd(0.05, 0.16), rnd(0.02, 0.08), rnd(0.05, 0.16)], mood.spore, mood.spore, [0, 0, 0], [rand(), 0, 0.0, -2.0]);
     }

     return { PTS, HAIR, CONN, POLLEN };
}
