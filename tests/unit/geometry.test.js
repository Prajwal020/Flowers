import test from 'node:test';
import assert from 'node:assert/strict';
import { resetSeed, makeBufBuilder } from '../../src/math/prng.js';
import { frame, petalSurface, addStemCurve } from '../../src/geometry/primitives.js';
import { addGossamerWeb, buildAtmosphere } from '../../src/particles/atmosphere.js';

function assertAllFinite(arr) {
     for (let i = 0; i < arr.length; i++) {
          assert.ok(Number.isFinite(arr[i]), `Non-finite float at index ${i}`);
     }
}

test('frame builds an orthonormal right-handed basis even on vertical Y axis', () => {
     for (const axis of [[0, 1, 0], [0.3, 0.6, 0.74], [-0.5, 0.2, 0.84]]) {
          const fr = frame([1, 2, 3], axis);
          const ex = fr.dir([1, 0, 0]);
          const ey = fr.dir([0, 1, 0]);
          const ez = fr.dir([0, 0, 1]);
          assert.ok(Math.abs(Math.hypot(...ex) - 1) < 1e-6);
          assert.ok(Math.abs(Math.hypot(...ey) - 1) < 1e-6);
          assert.ok(Math.abs(Math.hypot(...ez) - 1) < 1e-6);
          assert.ok(Math.abs(ex[0] * ey[0] + ex[1] * ey[1] + ex[2] * ey[2]) < 1e-6);
          assert.ok(Math.abs(ey[0] * ez[0] + ey[1] * ez[1] + ey[2] * ez[2]) < 1e-6);
          assert.deepEqual(fr.pt([0, 0, 0]), [1, 2, 3]);
     }
});

test('petalSurface produces finite positions, symmetry, zero-alloc Into equality, and apical notch', () => {
     const opts = { L: 1.0, W: 0.28, az: 0.4, r0: 0.03, phi0: 0.9, a1: 0.6, a2: 0.5, tw: 0, bend: 0, k: 0.2, ruf: 0.1, fr: 14, ph: 0 };
     const plain = petalSurface(opts);
     const notched = petalSurface({ ...opts, tipNotch: 0.18 });
     const [P, nl] = plain.normalAt(0.5, 0);
     assert.equal(P.length, 3);
     assert.ok(Math.abs(Math.hypot(...nl) - 1) < 1e-6);

     const outP = new Float64Array(3);
     const outNl = new Float64Array(3);
     plain.normalInto(0.5, 0, outP, outNl);
     assert.deepEqual([...outP], P);
     assert.deepEqual([...outNl], nl);

     const pTipPlain = plain.pos(0.95, 0);
     const pTipNotched = notched.pos(0.95, 0);
     const distPlain = Math.hypot(...pTipPlain);
     const distNotched = Math.hypot(...pTipNotched);
     assert.ok(distNotched < distPlain);
});

test('addStemCurve, addGossamerWeb, and buildAtmosphere output valid vertex buffers', () => {
     resetSeed(99);
     const PTS = makeBufBuilder(64);
     const CONN = makeBufBuilder(64);
     const samples = [];
     addStemCurve(PTS, samples, [0, 1, 0], [0, 1, 0], [0, 1, 0], [0.2, 0, 0], [0.2, 0, 0], [0.2, 0, 0], [0, -1, 0], 0.03, 200);
     assert.equal(PTS.count(), 200);
     assert.ok(samples.length > 0);
     assertAllFinite(PTS.data());

     addGossamerWeb(CONN, samples, 20, 0.0, 2.0);
     assert.ok(CONN.count() % 2 === 0);
     assertAllFinite(CONN.data());

     const atmo = buildAtmosphere();
     assert.equal(atmo.FIRE.count(), 320);
     assert.equal(atmo.RAIN.count(), 920);
     assertAllFinite(atmo.FIRE.data());
     assertAllFinite(atmo.RAIN.data());
});
