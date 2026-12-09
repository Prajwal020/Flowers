/**
 * @fileoverview Deterministic O(N) counting-sort LOD buffer ordering and prefix-draw count planner.
 * Orders primitives by per-primitive seed (`aSF.x`) so quality tiers become exact WebGL `drawArrays` prefix draws
 * without splitting line segments or losing essential stem/silhouette structure.
 */

import { STRIDE_FLOATS } from '../math/prng.js';

const BUCKETS = 64;
const SF_SEED_OFFSET = 18;

/**
 * Reorders a vertex builder in place using a deterministic 64-bucket counting sort over `aSF.x`.
 * Ensures essential low-seed geometry (such as stems) sits strictly in the leading prefix and line pairs remain intact.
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
          const seed = raw[i * primFloats + SF_SEED_OFFSET];
          const b = Math.max(0, Math.min(BUCKETS - 1, Math.floor(seed * BUCKETS)));
          counts[b]++;
     }

     const offsets = new Int32Array(BUCKETS);
     for (let b = 1; b < BUCKETS; b++) {
          offsets[b] = offsets[b - 1] + counts[b - 1];
     }

     const scratch = new Float32Array(nPrims * primFloats);
     for (let i = 0; i < nPrims; i++) {
          const srcOff = i * primFloats;
          const seed = raw[srcOff + SF_SEED_OFFSET];
          const b = Math.max(0, Math.min(BUCKETS - 1, Math.floor(seed * BUCKETS)));
          const dstPrim = offsets[b]++;
          scratch.set(raw.subarray(srcOff, srcOff + primFloats), dstPrim * primFloats);
     }

     raw.set(scratch, 0);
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
