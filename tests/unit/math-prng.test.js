import test from 'node:test';
import assert from 'node:assert/strict';
import {
     TAU, STRIDE_FLOATS, LIGHT, resetSeed, rand, rnd,
     clamp, smooth, mix3, norm, cross, makeBufBuilder
} from '../../src/math/prng.js';

test('deterministic PRNG reproduces identical sequence across resets', () => {
     resetSeed(123456);
     const a = Array.from({ length: 12 }, () => rand());
     resetSeed(123456);
     const b = Array.from({ length: 12 }, () => rand());
     assert.deepEqual(a, b);
     for (const v of a) {
          assert.ok(v >= 0 && v < 1);
     }
});

test('rnd stays within requested [min, max]', () => {
     resetSeed(2026);
     for (let i = 0; i < 200; i++) {
          const v = rnd(-3.5, 7.25);
          assert.ok(v >= -3.5 && v <= 7.25);
     }
});

test('clamp, smooth, and mix3 handle boundaries cleanly', () => {
     assert.equal(clamp(-2, 0, 1), 0);
     assert.equal(clamp(5, 0, 1), 1);
     assert.equal(smooth(0, 10, -5), 0);
     assert.equal(smooth(0, 10, 5), 0.5);
     assert.equal(smooth(0, 10, 15), 1);
     assert.deepEqual(mix3([0, 2, 4], [10, 6, 8], 0.5), [5, 4, 6]);
});

test('norm and cross preserve vector geometry invariants', () => {
     assert.ok(Math.abs(TAU - Math.PI * 2) < 1e-12);
     assert.ok(Math.abs(Math.hypot(...LIGHT) - 1) < 1e-6);
     assert.deepEqual(norm([0, 0, 0]), [0, 0, 0]);
     const c = cross([1, 0, 0], [0, 1, 0]);
     assert.deepEqual(c, [0, 0, 1]);
});

test('makeBufBuilder dynamically grows beyond initial capacity with stride 22', () => {
     const b = makeBufBuilder(4);
     for (let i = 0; i < 15; i++) {
          b.put([i, 1, 2], [3, 4, 5], [6, 7, 8], [0.1, 0.2, 0.3], [0.4, 0.5, 0.6], [0, 1, 0], [0.5, 0, 0.1, 1]);
     }
     assert.equal(b.count(), 15);
     const data = b.data();
     assert.equal(data.length, 15 * STRIDE_FLOATS);
     assert.equal(data[14 * STRIDE_FLOATS], 14);
});
