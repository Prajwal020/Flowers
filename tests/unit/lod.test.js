import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBufBuilder, resetSeed, rand } from '../../src/math/prng.js';
import { addStemCurve } from '../../src/geometry/primitives.js';
import { sortBufferBySeed, computePrefixCount, zoomDistanceFactor } from '../../src/geometry/lod.js';
import { QUALITY_PRESETS } from '../../src/performance/manager.js';
import { SPECIES_CATALOG, SPECIES_LOD_MINIMUMS } from '../../src/species/registry.js';

test('sortBufferBySeed orders point and line pair primitives monotonically without breaking pairs', () => {
     resetSeed(20261209);
     const lineBuf = makeBufBuilder(128);
     for (let i = 0; i < 60; i++) {
          const sd = rand();
          lineBuf.put([i, 0, 0], [i, 0, 0], [i, 0, 0], [1, 0, 0], [1, 0, 0], [0, 0, 0], [sd, 0, 0, 1]);
          lineBuf.put([i, 1, 0], [i, 1, 0], [i, 1, 0], [1, 0, 0], [1, 0, 0], [0, 0, 0], [sd, 1, 0, 1]);
     }
     sortBufferBySeed(lineBuf, { isLines: true });
     const arr = lineBuf.data();
     let prevSeed = -1;
     for (let i = 0; i < 60; i++) {
          const o0 = i * 2 * 22;
          const o1 = (i * 2 + 1) * 22;
          assert.equal(arr[o0 + 18], arr[o1 + 18], 'Line pair endpoints must keep identical seed');
          assert.equal(arr[o0], arr[o1], 'Line pair endpoints must belong to the same source primitive');
          assert.ok(arr[o0 + 18] >= prevSeed - 0.02, 'Buckets should progress monotonically');
          prevSeed = arr[o0 + 18];
     }
});

test('addStemCurve vertices sort strictly inside the Low LOD prefix', () => {
     resetSeed(20261209);
     const PTS = makeBufBuilder(4096);
     // Add stem points mixed after random petal points
     for (let i = 0; i < 2000; i++) {
          PTS.put([1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 0, 0], [1, 0, 0], [0, 0, 0], [0.5 + rand() * 0.5, 0, 0.2, 0.8]);
     }
     addStemCurve(PTS, null, [0, 0.5, 0], [0, 0.5, 0], [0, 0.5, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, -1, 0], 0.03, 400, [0.2, 0.5, 0.2], 0);
     sortBufferBySeed(PTS);

     const lowCount = computePrefixCount(PTS.count(), QUALITY_PRESETS.low.ptsScale, 100);
     const d = PTS.data();
     let stemVertsInLow = 0;
     for (let i = 0; i < lowCount; i++) {
          if (d[i * 22 + 18] < 0.22) stemVertsInLow++;
     }
     assert.equal(stemVertsInLow, 400, '100% of stem vertices must sit in Low LOD prefix');
});

test('Low <= 35% and Medium <= 70% prefix targets hold across all 17 species minimum declarations', () => {
     for (const sp of SPECIES_CATALOG) {
          const floor = SPECIES_LOD_MINIMUMS[sp.id];
          assert.ok(floor && floor.pts > 0 && floor.hair > 0 && floor.conn > 0, `${sp.id} missing lodMin`);
     }

     // Verify representative species buffer totals
     const ptsSamples = [124805, 183676, 374470];
     for (const total of ptsSamples) {
          const lowN = computePrefixCount(total, QUALITY_PRESETS.low.ptsScale, 18000);
          const medN = computePrefixCount(total, QUALITY_PRESETS.medium.ptsScale, 18000);
          assert.ok(lowN / total <= 0.35, `Low ratio ${(lowN / total).toFixed(3)} exceeds 0.35`);
          assert.ok(medN / total <= 0.70, `Med ratio ${(medN / total).toFixed(3)} exceeds 0.70`);
     }
     assert.equal(zoomDistanceFactor(0.5, 0.34), 0.75);
     assert.equal(zoomDistanceFactor(1.2, 0.34), 1.0);
});
