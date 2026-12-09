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
     function posRaw(u, v, out) {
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
          out[0] = ca * rad - sa * tang;
          out[1] = sa * rad + ca * tang;
          out[2] = zloc;
     }
     function pos(u, v) {
          const out = [0, 0, 0];
          posRaw(u, v, out);
          return out;
     }
     function inner(u) {
          const i = Math.round(clamp(u, 0, 1) * N), ph = PH[i];
          return [-Math.cos(ph) * ca, -Math.cos(ph) * sa, Math.sin(ph)];
     }
     const _p = new Float64Array(3);
     const _pu = new Float64Array(3);
     const _pv = new Float64Array(3);
     function normalInto(u, v, outPos, outNl) {
          const e = 0.004;
          posRaw(u, v, _p);
          posRaw(u + e, v, _pu);
          posRaw(u, v + e, _pv);
          const dux = _pu[0] - _p[0], duy = _pu[1] - _p[1], duz = _pu[2] - _p[2];
          const dvx = _pv[0] - _p[0], dvy = _pv[1] - _p[1], dvz = _pv[2] - _p[2];
          let cx = duy * dvz - duz * dvy;
          let cy = duz * dvx - dux * dvz;
          let cz = dux * dvy - duy * dvx;
          const len = Math.hypot(cx, cy, cz) || 1;
          cx /= len; cy /= len; cz /= len;
          const idx = Math.round(clamp(u, 0, 1) * N), ph = PH[idx];
          const nix = -Math.cos(ph) * ca, niy = -Math.cos(ph) * sa, niz = Math.sin(ph);
          if (cx * nix + cy * niy + cz * niz < 0) { cx = -cx; cy = -cy; cz = -cz; }
          outPos[0] = _p[0]; outPos[1] = _p[1]; outPos[2] = _p[2];
          outNl[0] = cx; outNl[1] = cy; outNl[2] = cz;
     }
     function normalAt(u, v) {
          const P = [0, 0, 0];
          const nl = [0, 0, 0];
          normalInto(u, v, P, nl);
          return [P, nl];
     }
     return { pos, posInto: posRaw, width, inner, normalAt, normalInto };
}

/**
 * Populates cylindrical stem points along quadratic Bezier trajectories across morph stages 0, 1, and 2.
 */
export function addStemCurve(PTS, surfSamples, a0, a1, a2, c0, c1, c2, root, rad, nPts = 3600, colBase = [0.22, 0.42, 0.13], delay = 0.0) {
     const _p0 = new Float64Array(3), _p1 = new Float64Array(3), _p2 = new Float64Array(3);
     const _c0 = new Float64Array(3), _c1 = new Float64Array(3), _sf = new Float64Array(4);
     const _z3 = [0, 0, 0];
     const l0 = LIGHT[0], l2 = LIGHT[2];
     for (let i = 0; i < nPts; i++) {
          const t = rand(), th = rnd(0, TAU);
          const m = 1 - t, b0 = m * m, b1 = 2 * m * t, b2 = t * t;
          const nx = Math.cos(th), nz = Math.sin(th);
          const ox = nx * rad, oz = nz * rad;
          _p0[0] = b0 * a0[0] + b1 * c0[0] + b2 * root[0] + ox;
          _p0[1] = b0 * a0[1] + b1 * c0[1] + b2 * root[1];
          _p0[2] = b0 * a0[2] + b1 * c0[2] + b2 * root[2] + oz;
          _p1[0] = b0 * a1[0] + b1 * c1[0] + b2 * root[0] + ox;
          _p1[1] = b0 * a1[1] + b1 * c1[1] + b2 * root[1];
          _p1[2] = b0 * a1[2] + b1 * c1[2] + b2 * root[2] + oz;
          _p2[0] = b0 * a2[0] + b1 * c2[0] + b2 * root[0] + ox;
          _p2[1] = b0 * a2[1] + b1 * c2[1] + b2 * root[1];
          _p2[2] = b0 * a2[2] + b1 * c2[2] + b2 * root[2] + oz;
          const sh = (0.25 + 0.75 * Math.max(0, nx * l0 + Math.abs(nz) * l2)) * rnd(0.8, 1.15);
          _c1[0] = colBase[0] * sh; _c1[1] = colBase[1] * sh; _c1[2] = colBase[2] * sh;
          _c0[0] = _c1[0] * 0.75; _c0[1] = _c1[1] * 0.78; _c0[2] = _c1[2] * 0.75;
          // Tag stem vertices with seed in [0, 0.22) so prefix LOD sorting keeps stems intact even on Low
          _sf[0] = rand() * 0.22; _sf[1] = 0; _sf[2] = delay; _sf[3] = 1.0 - t;
          PTS.put(_p0, _p1, _p2, _c0, _c1, _z3, _sf);
          if (surfSamples && i % 40 === 0) {
               surfSamples.push({ p0: [_p0[0], _p0[1], _p0[2]], p1: [_p1[0], _p1[1], _p1[2]], p2: [_p2[0], _p2[1], _p2[2]], delay, u: 1.0 - t });
          }
     }
}
