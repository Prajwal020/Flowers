import test from 'node:test';
import assert from 'node:assert/strict';
import {
     hasActiveRenderReason,
     classifySchedulerMode,
     createRenderScheduler,
     DEFAULT_IDLE_LOW_POWER_MS
} from '../../src/engine/scheduler.js';
import { createPerformanceManager } from '../../src/performance/manager.js';

function withMockRaf(startNow, fn) {
     const origRaf = globalThis.requestAnimationFrame;
     const origCancel = globalThis.cancelAnimationFrame;
     const origPerf = globalThis.performance;

     let fakeNow = startNow;
     let nextId = 1;
     const queue = new Map();
     globalThis.performance = { now: () => fakeNow };
     globalThis.requestAnimationFrame = cb => {
          const id = nextId++;
          queue.set(id, cb);
          return id;
     };
     globalThis.cancelAnimationFrame = id => queue.delete(id);

     const stepAt = ts => {
          fakeNow = ts;
          const entries = [...queue.entries()];
          queue.clear();
          for (const [, cb] of entries) cb(fakeNow);
     };

     const stepBy = dtMs => stepAt(fakeNow + dtMs);

     try {
          return fn({
               getNow: () => fakeNow,
               setNow: ts => { fakeNow = ts; },
               stepAt,
               stepBy
          });
     } finally {
          globalThis.requestAnimationFrame = origRaf;
          globalThis.cancelAnimationFrame = origCancel;
          globalThis.performance = origPerf;
     }
}

function makeJitterGenerator(seed = 0x517cc1b7) {
     let s = seed >>> 0;
     return () => {
          s = (Math.imul(1664525, s) + 1013904223) >>> 0;
          return (s / 0x100000000) * 2 - 1; // [-1, 1)
     };
}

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

test('deadline-based limiter paces jittered 60, 90, 120, 144, and 165 Hz displays within +/-5% across caps 30, 60, and native', () => {
     const refreshRates = [60, 90, 120, 144, 165];
     const caps = [
          { label: '30', cap: 30, schedCap: 30 },
          { label: '60', cap: 60, schedCap: 60 },
          { label: 'native', cap: 0, schedCap: 1000 }
     ];
     const baseAct = {
          hidden: false, offscreen: false, paused: false, bloom: 0.25,
          speedIdx: 0, pulse: 0, cameraSettled: true, windStrength: 1.0,
          atmoIdx: 0, reducedMotion: false, recording: false, customActive: false
     };

     for (const refreshHz of refreshRates) {
          const vsyncMs = 1000 / refreshHz;
          const maxJitterMs = Math.min(1.5, vsyncMs * 0.2);

          for (const { label, cap, schedCap } of caps) {
               withMockRaf(1000, ({ stepAt }) => {
                    const rand = makeJitterGenerator((refreshHz * 131 + cap * 17) >>> 0);
                    const durationSec = 10;
                    const totalTicks = refreshHz * durationSec;
                    let rendered = 0;

                    const sched = createRenderScheduler({
                         onFrame: () => { rendered++; },
                         getActivityState: () => baseAct,
                         getFpsCap: () => schedCap
                    });
                    sched.start();

                    let prevTs = 1000;
                    for (let k = 1; k <= totalTicks; k++) {
                         const ideal = 1000 + k * vsyncMs;
                         const jittered = Math.max(prevTs + 1.0, ideal + rand() * maxJitterMs);
                         prevTs = jittered;
                         stepAt(jittered);
                    }

                    sched.dispose();
                    const achievedFps = rendered / ((prevTs - 1000) / 1000);
                    const expectedFps = cap === 0 ? refreshHz : Math.min(refreshHz, cap);
                    const relErr = Math.abs(achievedFps - expectedFps) / expectedFps;
                    assert.ok(
                         relErr <= 0.05,
                         `${refreshHz} Hz @ cap=${label}: expected ${expectedFps} FPS (+/-5%), got ${achievedFps.toFixed(2)} FPS`
                    );
               });
          }
     }
});

test('deadline-based limiter resyncs after multi-frame stalls without catch-up burst or Auto downshift on 90 Hz / cap 60', () => {
     // 1. Light 90 Hz scene under cap 60 stays pinned at ~60 FPS and Auto never downshifts below ultra
     withMockRaf(1000, ({ stepAt }) => {
          const rand = makeJitterGenerator(0x9060beef);
          const vsyncMs = 1000 / 90;
          const prefs = { quality: 'auto', fpsCap: 60, batterySaver: false };
          let tierDrops = 0;
          const pm = createPerformanceManager(prefs, {
               now: 1000,
               initialTier: 'ultra',
               graceMs: 1200,
               onTierChange: () => { tierDrops++; }
          });

          let rendered = 0;
          const sched = createRenderScheduler({
               onFrame: (_dt, nowTs, meta) => {
                    rendered++;
                    pm.recordFrame(nowTs, { idle: meta.lowPower });
               },
               getFpsCap: () => pm.getTargetFps(),
               getActivityState: () => ({
                    hidden: false, offscreen: false, paused: false, bloom: 0.25,
                    speedIdx: 0, pulse: 0, cameraSettled: true, windStrength: 1.0,
                    atmoIdx: 0, reducedMotion: false, recording: false, customActive: false
               })
          });

          sched.start();
          let prevTs = 1000;
          const totalTicks = 90 * 15; // 15 seconds at jittered 90 Hz
          for (let k = 1; k <= totalTicks; k++) {
               const ts = Math.max(prevTs + 1.0, 1000 + k * vsyncMs + rand() * 1.4);
               prevTs = ts;
               stepAt(ts);
          }

          const achievedFps = rendered / ((prevTs - 1000) / 1000);
          assert.ok(Math.abs(achievedFps - 60) <= 3, `90 Hz @ cap 60 expected ~60 FPS, got ${achievedFps.toFixed(2)}`);
          assert.equal(pm.getEffectiveTargetFps(), 60);
          assert.equal(pm.getActiveTier(), 'ultra', 'Auto must stay ultra on 90 Hz / cap 60');
          assert.equal(tierDrops, 0, 'Expected zero tier changes during 90 Hz / cap 60 light scene');
          sched.dispose();
     });

     // 2. Resync after a 250ms stall (> 2 * minMs) on 144 Hz / cap 60 must not burst missed frames
     withMockRaf(1000, ({ stepAt }) => {
          const vsyncMs = 1000 / 144;
          let rendered = 0;
          const sched = createRenderScheduler({
               onFrame: () => { rendered++; },
               getFpsCap: () => 60,
               getActivityState: () => ({
                    hidden: false, offscreen: false, paused: false, bloom: 0.25,
                    speedIdx: 0, pulse: 0, cameraSettled: true, windStrength: 1.0,
                    atmoIdx: 0, reducedMotion: false, recording: false, customActive: false
               })
          });
          sched.start();
          let ts = 1000;
          for (let k = 0; k < 144; k++) {
               ts += vsyncMs;
               stepAt(ts);
          }
          // Simulate 250ms browser stall (> 2 * 16.67ms)
          ts += 250;
          rendered = 0;
          stepAt(ts);
          assert.equal(rendered, 1, 'Post-stall wake frame renders once');
          // Next 2 seconds at 144 Hz must pace cleanly at ~60 FPS without discharging burst debt from the stall
          rendered = 0;
          const resumeStart = ts;
          for (let k = 0; k < 288; k++) {
               ts += vsyncMs;
               stepAt(ts);
          }
          const postFps = rendered / ((ts - resumeStart) / 1000);
          assert.ok(Math.abs(postFps - 60) <= 3, `Expected clean ~60 FPS after stall resync, got ${postFps.toFixed(2)}`);
          sched.dispose();
     });
});
