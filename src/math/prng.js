/**
 * @fileoverview Deterministic PRNG, vector/interpolation helpers, and interleaved GPU vertex buffer builder.
 */

export const TAU = Math.PI * 2;
export const STRIDE_FLOATS = 22;

let _seed = 20261110;

/**
 * Computes a deterministic 32-bit FNV-1a integer seed from strings or numbers.
 * @param {string|number} key
 * @returns {number}
 */
export function hashSeed(key) {
     const str = String(key ?? 'nocturne');
     let h = 2166136261 >>> 0;
     for (let i = 0; i < str.length; i++) {
          h ^= str.charCodeAt(i);
          h = Math.imul(h, 16777619) >>> 0;
     }
     return (h || 20261110) >>> 0;
}

/**
 * Creates an isolated deterministic PRNG instance safe for runtime interactions without mutating geometry PRNG state.
 * @param {number} [initialSeed=20261110]
 */
export function createRng(initialSeed = 20261110) {
     let s = (initialSeed >>> 0) || 20261110;
     const next = () => {
          s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
          return s / 4294967296;
     };
     return {
          rand: next,
          rnd: (a, b) => a + next() * (b - a)
     };
}

/**
 * Resets the linear congruential generator used for reproducible botanical geometry.
 * @param {number} [s=20261110]
 */
export function resetSeed(s = 20261110) {
     _seed = (s >>> 0) || 20261110;
}

/**
 * Generates a deterministic pseudo-random float in [0, 1).
 * @returns {number}
 */
export function rand() {
     _seed = (_seed * 1664525 + 1013904223) >>> 0;
     return _seed / 4294967296;
}

export const rnd = (a, b) => a + rand() * (b - a);
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const smooth = (a, b, x) => {
     const t = clamp((x - a) / (b - a));
     return t * t * (3 - 2 * t);
};
export const mix3 = (a, b, t) => [
     a[0] + (b[0] - a[0]) * t,
     a[1] + (b[1] - a[1]) * t,
     a[2] + (b[2] - a[2]) * t
];
export const norm = v => {
     const l = Math.hypot(v[0], v[1], v[2]) || 1;
     return [v[0] / l, v[1] / l, v[2] / l];
};
export const cross = (a, b) => [
     a[1] * b[2] - a[2] * b[1],
     a[2] * b[0] - a[0] * b[2],
     a[0] * b[1] - a[1] * b[0]
];

export const LIGHT = norm([-0.35, 0.55, 0.78]);

/**
 * Creates a dynamically expanding interleaved Float32 vertex buffer (stride 22 floats).
 * Attributes per vertex: aPos0(3), aPos1(3), aPos2(3), aCol0(3), aCol1(3), aVec(3), aSF(4).
 * @param {number} [cap=16384]
 */
export function makeBufBuilder(cap = 16384) {
     let d = new Float32Array(cap * STRIDE_FLOATS);
     let n = 0;
     return {
          put(p0, p1, p2, c0, c1, v, sf) {
               if ((n + 1) * STRIDE_FLOATS > d.length) {
                    const nd = new Float32Array(d.length * 2);
                    nd.set(d);
                    d = nd;
               }
               const o = n * STRIDE_FLOATS;
               d[o] = p0[0]; d[o + 1] = p0[1]; d[o + 2] = p0[2];
               d[o + 3] = p1[0]; d[o + 4] = p1[1]; d[o + 5] = p1[2];
               d[o + 6] = p2[0]; d[o + 7] = p2[1]; d[o + 8] = p2[2];
               d[o + 9] = c0[0]; d[o + 10] = c0[1]; d[o + 11] = c0[2];
               d[o + 12] = c1[0]; d[o + 13] = c1[1]; d[o + 14] = c1[2];
               d[o + 15] = v[0]; d[o + 16] = v[1]; d[o + 17] = v[2];
               d[o + 18] = sf[0]; d[o + 19] = sf[1]; d[o + 20] = sf[2]; d[o + 21] = sf[3];
               n++;
          },
          data() { return d.subarray(0, n * STRIDE_FLOATS); },
          raw() { return d; },
          count() { return n; }
     };
}
