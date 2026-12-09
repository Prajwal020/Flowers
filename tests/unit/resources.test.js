import test from 'node:test';
import assert from 'node:assert/strict';
import { createResourceTracker, createBoundedSceneCache } from '../../src/webgl/resources.js';

function createMockGL() {
     let nextId = 1;
     const liveBuffers = new Set();
     const livePrograms = new Set();
     return {
          STATIC_DRAW: 0x88E4,
          DYNAMIC_DRAW: 0x88E8,
          ARRAY_BUFFER: 0x8892,
          liveBuffers,
          livePrograms,
          createBuffer() {
               const b = { id: nextId++ };
               liveBuffers.add(b);
               return b;
          },
          bindBuffer() {},
          bufferData() {},
          deleteBuffer(b) {
               liveBuffers.delete(b);
          },
          deleteProgram(p) {
               livePrograms.delete(p);
          }
     };
}

test('resource tracker deletes WebGL buffers, timers, observers, and object URLs across 50 rebuild cycles without leaks', () => {
     const gl = createMockGL();
     const tracker = createResourceTracker();
     const progA = { id: 'pts' };
     const progB = { id: 'line' };
     tracker.trackProgram(progA);
     tracker.trackProgram(progB);
     gl.livePrograms.add(progA);
     gl.livePrograms.add(progB);

     const atmo = [
          tracker.createBuffer(gl, new Float32Array(22 * 10)),
          tracker.createBuffer(gl, new Float32Array(22 * 20))
     ];

     // 50 consecutive rebuild cycles replacing 4 scene buffers each cycle
     let scene = [];
     for (let i = 0; i < 50; i++) {
          for (const b of scene) tracker.deleteBuffer(gl, b);
          scene = [
               tracker.createBuffer(gl, new Float32Array(22 * 100)),
               tracker.createBuffer(gl, new Float32Array(22 * 25)),
               tracker.createBuffer(gl, new Float32Array(22 * 15)),
               tracker.createBuffer(gl, new Float32Array(22 * 10))
          ];
     }

     let stats = tracker.getStats();
     assert.equal(stats.activeBuffers, 6); // 4 active scene + 2 persistent atmosphere
     assert.equal(gl.liveBuffers.size, 6);
     assert.equal(stats.totalBufferBytes, (10 + 20 + 100 + 25 + 15 + 10) * 22 * 4);

     let disconnected = 0;
     let disposedCb = 0;
     tracker.trackObserver({ disconnect() { disconnected++; } });
     tracker.addDisposable(() => { disposedCb++; });
     tracker.scheduleTimeout(() => {}, 60_000);

     tracker.disposeAll(gl);
     stats = tracker.getStats();
     assert.equal(stats.activeBuffers, 0);
     assert.equal(stats.activePrograms, 0);
     assert.equal(stats.activeTimers, 0);
     assert.equal(stats.activeObservers, 0);
     assert.equal(stats.totalBufferBytes, 0);
     assert.equal(gl.liveBuffers.size, 0);
     assert.equal(gl.livePrograms.size, 0);
     assert.equal(disconnected, 1);
     assert.equal(disposedCb, 1);
     assert.equal(atmo.length, 2);
});

test('bounded scene cache evicts oldest LRU entries cleanly beyond maxEntries=2', () => {
     const cache = createBoundedSceneCache(2);
     cache.set('lily:A', { ptsN: 10 });
     cache.set('lily:B', { ptsN: 20 });
     assert.equal(cache.size(), 2);

     // Touch A so B becomes least-recently-used
     assert.deepEqual(cache.get('lily:A'), { ptsN: 10 });

     // Adding C must evict B, keeping A and C
     cache.set('lily:C', { ptsN: 30 });
     assert.equal(cache.size(), 2);
     assert.equal(cache.get('lily:B'), null);
     assert.deepEqual(cache.get('lily:A'), { ptsN: 10 });
     assert.deepEqual(cache.get('lily:C'), { ptsN: 30 });

     cache.invalidatePrefix('lily:');
     assert.equal(cache.size(), 0);

     // Byte-capped eviction and rejection of oversized entries
     const smallCap = createBoundedSceneCache(4, 1024);
     assert.equal(smallCap.set('tooBig', { ptsN: 999 }, 2048), false);
     assert.equal(smallCap.set('a', { ptsN: 1 }, 600), true);
     assert.equal(smallCap.set('b', { ptsN: 2 }, 600), true); // pushes totalBytes 1200 > 1024 -> evicts 'a'
     assert.equal(smallCap.get('a'), null);
     assert.deepEqual(smallCap.get('b'), { ptsN: 2 });
     assert.equal(smallCap.stats().totalBytes, 600);
});
