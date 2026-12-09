/**
 * @fileoverview Deterministic O(N) counting-sort LOD buffer ordering and prefix-draw count planner.
 * Orders primitives by per-primitive seed (`aSF.x`) so quality tiers become exact WebGL `drawArrays` prefix draws
 * without splitting line segments or losing essential stem/silhouette structure.
 */

import { STRIDE_FLOATS } from '../math/prng.js';

const BUCKETS = 64;
const SF_SEED_OFFSET = 18;

function bucketOf(seed) {
     if (!(seed > 0)) return 0;
     if (seed >= 1) return BUCKETS - 1;
     const b = (seed * BUCKETS) | 0;
     return b >= BUCKETS ? BUCKETS - 1 : b;
}

/**
 * Reorders a vertex builder strictly in-place using deterministic American Flag counting sort over `aSF.x`.
 * Uses < 1 KB temporary scratch (eliminating multi-megabyte heap copies on 400k+ vertex species) while ensuring
 * low-seed essential geometry (stems, silhouettes) sits cleanly inside the leading prefix without splitting line pairs.
 * @param {ReturnType<import('../math/prng.js').makeBufBuilder>} builder
 * @param {{ isLines?: boolean }} [opts]
 */
export function sortBufferBySeed(builder, { isLines = false } = {}) {
     if (!builder) return builder;
     const nVerts = builder.count();
     const unitVerts = isLines ? 2 : 1;
     const nPrims = Math.floor(nVerts / unitVerts);
     if (nPrims <= 1) return builder;

     const raw = builder.raw();
     const primFloats = STRIDE_FLOATS * unitVerts;
     const counts = new Int32Array(BUCKETS);

     for (let i = 0; i < nPrims; i++) {
          counts[bucketOf(raw[i * primFloats + SF_SEED_OFFSET])]++;
     }

     const ends = new Int32Array(BUCKETS);
     const cur = new Int32Array(BUCKETS);
     let acc = 0;
     for (let b = 0; b < BUCKETS; b++) {
          cur[b] = acc;
          acc += counts[b];
          ends[b] = acc;
     }

     const tmp = new Float32Array(primFloats);
     for (let b = 0; b < BUCKETS; b++) {
          while (cur[b] < ends[b]) {
               const srcOff = cur[b] * primFloats;
               const tb = bucketOf(raw[srcOff + SF_SEED_OFFSET]);
               if (tb === b) {
                    cur[b]++;
               } else {
                    const dstOff = (cur[tb]++) * primFloats;
                    for (let k = 0; k < primFloats; k++) tmp[k] = raw[dstOff + k];
                    for (let k = 0; k < primFloats; k++) raw[dstOff + k] = raw[srcOff + k];
                    for (let k = 0; k < primFloats; k++) raw[srcOff + k] = tmp[k];
               }
          }
     }
     return builder;
}

/**
 * Computes exact WebGL vertex prefix count for a quality tier ratio, enforcing species minimums and even line counts.
 * @param {number} totalVerts
 * @param {number} ratio
 * @param {number} [minVerts=0]
 * @param {{ isLines?: boolean, zoomLod?: number }} [opts]
 */
export function computePrefixCount(totalVerts, ratio, minVerts = 0, { isLines = false, zoomLod = 1.0 } = {}) {
     if (totalVerts <= 0) return 0;
     const effectiveRatio = Math.max(0.05, Math.min(1.0, ratio * zoomLod));
     let target = effectiveRatio >= 0.999
          ? totalVerts
          : Math.min(totalVerts, Math.max(minVerts, Math.round(totalVerts * effectiveRatio)));
     if (isLines) {
          target = target & ~1;
          if (target === 0 && totalVerts >= 2 && effectiveRatio > 0) target = 2;
     }
     return target;
}

/**
 * Computes gentle zoom-distance vertex factor only when camera zooms substantially out (`zoom < 0.85`).
 */
export function zoomDistanceFactor(zoom, scale = 1.0) {
     if (scale >= 0.999) return 1.0;
     if (zoom >= 0.85) return 1.0;
     return Math.max(0.75, zoom / 0.85);
}
