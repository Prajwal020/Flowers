/**
 * @fileoverview Gossamer spatial web threads and GPU firefly/rain atmospheric buffers.
 */

import { rand, rnd, mix3, makeBufBuilder, resetSeed } from '../math/prng.js';
import { sortBufferBySeed } from '../geometry/lod.js';

/**
 * Generates gossamer thread segments pairing horizontally proximate sample points in spatial Y-bins.
 */
export function addGossamerWeb(CONN, surfSamples, count = 4800, dxMin = 0.22, dxMax = 1.35) {
     if (!surfSamples.length) return;
     const bins = new Map();
     const bh = 0.024;
     surfSamples.forEach((s, i) => {
          const k = Math.floor(s.p2[1] / bh);
          if (!bins.has(k)) bins.set(k, []);
          bins.get(k).push(i);
     });
     let made = 0;
     let guard = 0;
     while (made < count && guard++ < count * 35) {
          const a = surfSamples[(rand() * surfSamples.length) | 0];
          const row = bins.get(Math.floor(a.p2[1] / bh) + ((rand() * 3) | 0) - 1);
          if (!row) continue;
          const b = surfSamples[row[(rand() * row.length) | 0]];
          const dx = Math.abs(a.p2[0] - b.p2[0]);
          if (dx < dxMin || dx > dxMax) continue;
          const dz = -rnd(0.18, 0.45);
          const g = rnd(0.3, 0.9);
          const col = [g, g * 0.95, g * 0.93];
          const col0 = [g * 0.3, g * 0.3, g * 0.3];
          const az0 = Math.min(a.p0[2], b.p0[2]) + dz;
          const az1 = Math.min(a.p1[2], b.p1[2]) + dz;
          const az2 = Math.min(a.p2[2], b.p2[2]) + dz;
          const sd = rand();
          CONN.put([a.p0[0], a.p0[1], az0], [a.p1[0], a.p1[1], az1], [a.p2[0], a.p2[1], az2], col0, col, [0, 0, 0], [sd, 0, a.delay, a.u]);
          CONN.put([b.p0[0], b.p0[1], az0], [b.p1[0], b.p1[1], az1], [b.p2[0], b.p2[1], az2], col0, col, [0, 0, 0], [sd, 0, b.delay, b.u]);
          made++;
     }
}

/**
 * Generates deterministic firefly points (`uCoord = -4.0`) and rain line pairs (`uCoord = -5.0`).
 */
export function buildAtmosphere(seed = 20261299) {
     resetSeed(seed);
     const FIRE = makeBufBuilder(340);
     const RAIN = makeBufBuilder(960);
     for (let i = 0; i < 320; i++) {
          const p0 = [rnd(-2.4, 2.4), rnd(-2.0, 2.0), rnd(-1.5, 1.5)];
          const drift = [rnd(-0.4, 0.4), rnd(-0.2, 0.5), rnd(-0.3, 0.3)];
          const amp = [rnd(0.12, 0.32), rnd(0.08, 0.22), rnd(0.12, 0.32)];
          const col = mix3([1.0, 0.86, 0.34], [0.76, 1.0, 0.42], rand());
          FIRE.put(p0, drift, amp, col, col, [0, 0, 0], [rand(), 0, rand(), -4.0]);
     }
     for (let i = 0; i < 460; i++) {
          const p0 = [rnd(-2.6, 2.8), rnd(1.9, 2.6), rnd(-1.6, 1.4)];
          const len = rnd(0.16, 0.34);
          const drop = [-0.045 * len, -len, 0.0];
          const col = [0.68, 0.80, 0.96];
          const sd = rand();
          const ph = rand();
          RAIN.put(p0, drop, [0, 0, 0], col, col, [0, 0, 0], [sd, 0, ph, -5.0]);
          RAIN.put(p0, drop, [0, 0, 0], col, col, [0, 0, 0], [sd, 1, ph, -5.0]);
     }
     sortBufferBySeed(FIRE);
     sortBufferBySeed(RAIN, { isLines: true });
     return { FIRE, RAIN };
}
