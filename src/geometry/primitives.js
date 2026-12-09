/**
 * @fileoverview Parametric botanical surface modeling and stem curve geometry helpers.
 */

import { TAU, rand, rnd, clamp, smooth, norm, cross, LIGHT } from '../math/prng.js';

/**
 * Builds an orthonormal local basis frame centered at `center` aligned along `axis`.
 * @param {number[]} center
 * @param {number[]} axis
 */
export function frame(center, axis) {
     const Z = norm(axis);
     let X = cross([0, 1, 0], Z);
     if (Math.hypot(...X) < 1e-3) X = [1, 0, 0];
     X = norm(X);
     const Y = cross(Z, X);
     return {
          pt: p => [
               center[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
               center[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
               center[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]
          ],
          dir: p => [
               X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
               X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
               X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]
          ]
     };
}

/**
 * Generates a parametric 3D petal/leaf surface using longitudinal curvature
 * integration, sinusoidal width tapering, cross-sectional cupping, edge ruffles,
 * optional center keel, and optional apical notch (e.g. Sakura).
 */
export function petalSurface(o) {
     const N = 140;
     const R = new Float32Array(N + 1);
     const Zt = new Float32Array(N + 1);
     const PH = new Float32Array(N + 1);
     const WD = new Float32Array(N + 1);
     let r = (o.r0 !== undefined ? o.r0 : 0.03) * o.L;
     let z = 0;
     const wPowA = o.wPowA !== undefined ? o.wPowA : 0.78;
     const wPowB = o.wPowB !== undefined ? o.wPowB : 0.72;
     for (let i = 0; i <= N; i++) {
          const u = i / N;
          const ph = o.phi0 + o.a1 * u + o.a2 * u * u * u;
          R[i] = r; Zt[i] = z; PH[i] = ph;
          WD[i] = o.W * Math.pow(Math.sin(Math.PI * Math.pow(u, wPowA)), wPowB);
          r += Math.sin(ph) * o.L / N;
          z += Math.cos(ph) * o.L / N;
     }
     const ca = Math.cos(o.az);
     const sa = Math.sin(o.az);
     const notch = o.tipNotch || 0;
     const keel = o.keel !== undefined ? o.keel : 0.10;
     const width = u => {
          const uc = clamp(u, 0, 1), f = uc * N, i = Math.min(N - 1, f | 0);
          return WD[i] + (WD[i + 1] - WD[i]) * (f - i);
     };
     function pos(u, v) {
          const uc = clamp(u, 0, 1), f = uc * N, i = Math.min(N - 1, f | 0), t = f - i;
          let rr = R[i] + (R[i + 1] - R[i]) * t;
          let zz = Zt[i] + (Zt[i + 1] - Zt[i]) * t;
          const ph = PH[i] + (PH[i + 1] - PH[i]) * t;
          const w = WD[i] + (WD[i + 1] - WD[i]) * t;
          if (notch > 0 && uc > 0.65) {
               const dip = notch * o.L * smooth(0.68, 1.0, uc) * Math.exp(-(v * v) / 0.09);
               rr -= Math.sin(ph) * dip;
               zz -= Math.cos(ph) * dip;
          }
          const nr = -Math.cos(ph), nz = Math.sin(ph);
          const tw = o.tw * uc, ct = Math.cos(tw), st = Math.sin(tw);
          const off = w * (-o.k * v * v
               + o.ruf * Math.sin(uc * o.fr + o.ph + v * 1.3) * v * v * smooth(0.15, 0.6, uc)
               + o.ruf * 0.5 * Math.sin(uc * o.fr * 2.3 + o.ph * 2 - v * 2.0) * Math.abs(v) * v * v * uc
               - keel * Math.exp(-(v * v) / 0.02));
          const sv = v * w;
          const sideAmt = sv * ct - off * st, nAmt = sv * st + off * ct;
          const rad = rr + nr * nAmt, zloc = zz + nz * nAmt, tang = sideAmt + o.bend * uc * uc * o.L;
          return [ca * rad - sa * tang, sa * rad + ca * tang, zloc];
     }
     function inner(u) {
          const i = Math.round(clamp(u, 0, 1) * N), ph = PH[i];
          return [-Math.cos(ph) * ca, -Math.cos(ph) * sa, Math.sin(ph)];
     }
     function normalAt(u, v) {
          const P = pos(u, v), e = 0.004;
          const Pu = pos(u + e, v), Pv = pos(u, v + e);
          let nl = norm(cross(
               [Pu[0] - P[0], Pu[1] - P[1], Pu[2] - P[2]],
               [Pv[0] - P[0], Pv[1] - P[1], Pv[2] - P[2]]
          ));
          const ni = inner(u);
          if (nl[0] * ni[0] + nl[1] * ni[1] + nl[2] * ni[2] < 0) nl = [-nl[0], -nl[1], -nl[2]];
          return [P, nl];
     }
     return { pos, width, inner, normalAt };
}

/**
 * Populates cylindrical stem points along quadratic Bezier trajectories across morph stages 0, 1, and 2.
 */
export function addStemCurve(PTS, surfSamples, a0, a1, a2, c0, c1, c2, root, rad, nPts = 3600, colBase = [0.22, 0.42, 0.13], delay = 0.0) {
     const bez = (pA, pC, pB, t) => {
          const m = 1 - t;
          return [0, 1, 2].map(q => m * m * pA[q] + 2 * m * t * pC[q] + t * t * pB[q]);
     };
     for (let i = 0; i < nPts; i++) {
          const t = rand(), th = rnd(0, TAU);
          const q0 = bez(a0, c0, root, t), q1 = bez(a1, c1, root, t), q2 = bez(a2, c2, root, t);
          const n = [Math.cos(th), 0, Math.sin(th)];
          const p0 = [q0[0] + n[0] * rad, q0[1], q0[2] + n[2] * rad];
          const p1 = [q1[0] + n[0] * rad, q1[1], q1[2] + n[2] * rad];
          const p2 = [q2[0] + n[0] * rad, q2[1], q2[2] + n[2] * rad];
          const sh = (0.25 + 0.75 * Math.max(0, n[0] * LIGHT[0] + Math.abs(n[2]) * LIGHT[2])) * rnd(0.8, 1.15);
          const col1 = [colBase[0] * sh, colBase[1] * sh, colBase[2] * sh];
          const col0 = [col1[0] * 0.75, col1[1] * 0.78, col1[2] * 0.75];
          // Tag stem vertices with seed in [0, 0.22) so prefix LOD sorting keeps stems intact even on Low
          PTS.put(p0, p1, p2, col0, col1, [0, 0, 0], [rand() * 0.22, 0, delay, 1.0 - t]);
          if (surfSamples && i % 40 === 0) surfSamples.push({ p0, p1, p2, delay, u: 1.0 - t });
     }
}
