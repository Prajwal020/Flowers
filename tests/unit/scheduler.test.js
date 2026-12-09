import test from 'node:test';
import assert from 'node:assert/strict';
import {
     hasActiveRenderReason,
     classifySchedulerMode,
     createRenderScheduler,
     DEFAULT_IDLE_LOW_POWER_MS
} from '../../src/engine/scheduler.js';

test('hasActiveRenderReason suspends when hidden or offscreen and idles when static with no effects', () => {
     const staticBase = {
          hidden: false,
          offscreen: false,
          paused: true,
          bloom: 1.0,
          speedIdx: 0,
          pulse: 0,
          cameraSettled: true,
          windStrength: 0,
          atmoIdx: 0,
          reducedMotion: false,
          recording: false,
          customActive: false
     };
     assert.equal(hasActiveRenderReason(staticBase), false, 'Static paused scene with no wind/atmo must idle');
     assert.equal(hasActiveRenderReason({ ...staticBase, windStrength: 0.8 }), true, 'Wind stays alive when bloom paused');
     assert.equal(hasActiveRenderReason({ ...staticBase, atmoIdx: 2 }), true, 'Rain stays alive when bloom paused');
     assert.equal(hasActiveRenderReason({ ...staticBase, cameraSettled: false }), true, 'Camera damping renders smoothly when paused');
     assert.equal(hasActiveRenderReason({ ...staticBase, paused: false, bloom: 0.4 }), true, 'Active bloom keeps rendering');
     assert.equal(hasActiveRenderReason({ ...staticBase, paused: false, bloom: 0.4, hidden: true }), false, 'Hidden tab suspends');
     assert.equal(hasActiveRenderReason({ ...staticBase, paused: false, bloom: 0.4, offscreen: true }), false, 'Offscreen canvas suspends');
     assert.equal(hasActiveRenderReason({ ...staticBase, windStrength: 1.0, atmoIdx: 1, reducedMotion: true }), false, 'Reduced motion settles cleanly once static');
});

test('classifySchedulerMode transitions settled wind into idle-low-power after inactivity and respects active overrides', () => {
     const settledWind = {
          hidden: false,
          offscreen: false,
          paused: false,
          bloom: 1.0,
          speedIdx: 0,
          pulse: 0,
          cameraSettled: true,
          windStrength: 1.0,
          atmoIdx: 0,
          reducedMotion: false,
          recording: false,
          customActive: false
     };
     assert.equal(DEFAULT_IDLE_LOW_POWER_MS, 10_000);
     assert.equal(classifySchedulerMode(settledWind, { now: 5_000, lastInteractionTs: 1_000 }), 'active');
     assert.equal(classifySchedulerMode(settledWind, { now: 11_000, lastInteractionTs: 1_000 }), 'idle-low-power');
     assert.equal(classifySchedulerMode({ ...settledWind, bloom: 0.5 }, { now: 20_000, lastInteractionTs: 0 }), 'active');
     assert.equal(classifySchedulerMode({ ...settledWind, paused: true, bloom: 0.5 }, { now: 20_000, lastInteractionTs: 0 }), 'idle-low-power');
     assert.equal(classifySchedulerMode({ ...settledWind, recording: true }, { now: 20_000, lastInteractionTs: 0 }), 'active');
     assert.equal(classifySchedulerMode({ ...settledWind, reducedMotion: true }, { now: 20_000, lastInteractionTs: 0 }), 'idle');
     assert.equal(classifySchedulerMode({ ...settledWind, hidden: true }, { now: 20_000, lastInteractionTs: 0 }), 'suspended');
});

test('createRenderScheduler throttles settled wind in idle-low-power and wakes instantaneously on input', () => {
     const origRaf = globalThis.requestAnimationFrame;
     const origCancel = globalThis.cancelAnimationFrame;
     const origPerf = globalThis.performance;

     let fakeNow = 1000;
     let nextId = 1;
     const queue = new Map();
     globalThis.performance = { now: () => fakeNow };
     globalThis.requestAnimationFrame = cb => {
          const id = nextId++;
          queue.set(id, cb);
          return id;
     };
     globalThis.cancelAnimationFrame = id => queue.delete(id);

     const stepRaf = dtMs => {
          fakeNow += dtMs;
          const entries = [...queue.entries()];
          queue.clear();
          for (const [, cb] of entries) cb(fakeNow);
     };

     try {
          let draws = 0;
          let fpsCap = 60;
          const dts = [];
          const act = {
               hidden: false, offscreen: false, paused: true, bloom: 1.0,
               speedIdx: 0, pulse: 0, cameraSettled: true, windStrength: 1.0,
               atmoIdx: 0, reducedMotion: false, recording: false, customActive: false
          };

          const sched = createRenderScheduler({
               onFrame: dt => { draws++; dts.push(dt); },
               getActivityState: () => act,
               getFpsCap: () => fpsCap,
               idleLowPowerMs: 500,
               idleLowPowerFps: 24
          });

          sched.start();
          // Active window (< 500ms since start): renders every 16ms frame
          for (let i = 0; i < 10; i++) stepRaf(16);
          assert.equal(sched.getMode(), 'active');
          const activeDraws = draws;
          assert.ok(activeDraws >= 9, `expected ~10 active draws, got ${activeDraws}`);

          // Advance past idle threshold (500ms) -> throttles to 24 FPS (~41.7ms interval)
          draws = 0;
          stepRaf(600);
          assert.equal(sched.getMode(), 'idle-low-power');
          assert.equal(sched.getStateLabel(), 'Idle Low-Power (24 FPS)');

          draws = 0;
          for (let i = 0; i < 60; i++) stepRaf(16.67); // ~1 second at 60Hz VSync
          assert.ok(draws >= 20 && draws <= 28, `expected ~24 low-power draws/sec, got ${draws}`);

          // User FPS cap of 15 must be respected even in idle-low-power
          fpsCap = 15;
          draws = 0;
          for (let i = 0; i < 60; i++) stepRaf(16.67);
          assert.ok(draws >= 12 && draws <= 18, `expected <=15 draws under 15 FPS cap, got ${draws}`);
          fpsCap = 60;

          // Wake instantaneously on user activity -> resumes full ~60 FPS cadence immediately
          sched.noteActivity(fakeNow);
          assert.equal(sched.getMode(), 'active');
          draws = 0;
          for (let i = 0; i < 10; i++) stepRaf(16);
          assert.ok(draws >= 9, `expected instant full-rate wakeup after noteActivity, got ${draws}`);

          sched.dispose();
     } finally {
          globalThis.requestAnimationFrame = origRaf;
          globalThis.cancelAnimationFrame = origCancel;
          globalThis.performance = origPerf;
     }
});
