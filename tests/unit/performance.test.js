import test from 'node:test';
import assert from 'node:assert/strict';
import {
     QUALITY_PRESETS, recommendQuality, createPerformanceManager, generateBenchmarkReport, generateDeviceReport, computeLinearRegression
} from '../../src/performance/manager.js';
import { createRenderScheduler } from '../../src/engine/scheduler.js';

test('recommendQuality selects tier accurately across hardware profiles', () => {
     assert.equal(recommendQuality({ cores: 2, memory: 2, width: 375 }), 'low');
     assert.equal(recommendQuality({ cores: 8, memory: 8, width: 430 }), 'medium');
     assert.equal(recommendQuality({ cores: 4, memory: 4, width: 1280 }), 'medium');
     assert.equal(recommendQuality({ cores: 8, memory: 16, width: 1440 }), 'ultra');
});

test('performance manager uses hysteresis, startup grace, and pause immunity', () => {
     const prefs = { quality: 'auto', fpsCap: 60, batterySaver: false, perfOpen: true };
     const transitions = [];
     let now = 0;
     const pm = createPerformanceManager(prefs, {
          now,
          initialTier: 'ultra',
          graceMs: 1500,
          onTierChange: tier => transitions.push(tier)
     });

     const pushWindow = (frames, dtMs, opts = {}) => {
          for (let i = 1; i <= frames; i++) {
               now += dtMs;
               pm.recordFrame(now, opts);
          }
     };

     // First window ends inside startup grace (<1500ms) so it must not downgrade prematurely
     pushWindow(36, 35); // +1260ms (< 1500ms grace)
     // Two slow windows past grace (< 40 FPS) => still holds before 3rd slow window
     pushWindow(36, 35);
     pushWindow(36, 35);
     assert.equal(pm.getActiveTier(), 'ultra');

     // Paused frames must never trigger downgrade
     pushWindow(36, 35, { paused: true });
     assert.equal(pm.getActiveTier(), 'ultra');

     // Third active slow window past grace steps ultra -> medium
     pushWindow(36, 35);
     assert.equal(pm.getActiveTier(), 'medium');
     assert.deepEqual(transitions, ['medium']);

     // Fast windows during 4.5s cooldown must NOT increment toward upgrade
     for (let w = 0; w < 3; w++) pushWindow(80, 16); // +3.84s (< 4.5s cooldown)
     assert.equal(pm.getActiveTier(), 'medium');

     // Push past cooldown then sustain 5 consecutive fast windows (>= 56 FPS)
     pushWindow(80, 16); // +1.28s (past 4.5s cooldown, window 1)
     for (let w = 0; w < 4; w++) pushWindow(80, 16); // windows 2..5
     assert.equal(pm.getActiveTier(), 'ultra');
     assert.deepEqual(transitions, ['medium', 'ultra']);

     const m = pm.getMetrics();
     assert.ok(m.medianMs > 0 && m.p95Ms >= m.medianMs);
});

test('battery saver and fpsCap modify effective render target and scaling', () => {
     const prefs = { quality: 'ultra', fpsCap: 0, batterySaver: false };
     const pm = createPerformanceManager(prefs, { now: 0 });
     assert.equal(pm.getTargetFps(), 1000);
     assert.equal(pm.getSpec().dprCap, 2.0);

     prefs.fpsCap = 30;
     assert.equal(pm.getTargetFps(), 30);

     prefs.batterySaver = true;
     prefs.fpsCap = 60;
     assert.equal(pm.getTargetFps(), 30);
     assert.equal(pm.getSpec().dprCap, 1.0);
     assert.ok(pm.getSpec().atmoScale <= 0.45);
});

test('formatHUD and generateBenchmarkReport preserve measured vs estimated vs unavailable boundaries', () => {
     const pm = createPerformanceManager({ quality: 'low', perfOpen: true });
     const m = pm.formatHUD({
          pts: { n: 10000 },
          hair: { n: 2000 },
          conn: { n: 1000 },
          pollen: { n: 500 },
          extra: null
     }, 1280, 720, 1);
     const low = QUALITY_PRESETS.low;
     assert.equal(m.totalVerts, 13500);
     assert.equal(m.activeVerts, Math.round(10500 * low.ptsScale + 3000 * low.lineScale));

     const rep = generateBenchmarkReport({
          ...m,
          species: 'lily',
          renderer: 'SwiftShader',
          gpuTimerStatus: 'Unavailable (no WebGL timer ext)',
          drawCalls: 5,
          gpuBufferBytes: 123456
     });
     const parsed = JSON.parse(rep.json);
     assert.equal(parsed.measured.drawCalls, 5);
     assert.equal(parsed.unavailable.gpuTimerMs, null);
     assert.match(rep.csv, /^capturedAt,species,renderer,/);
});

test('computeLinearRegression computes exact slope and R2 for trend detection', () => {
     const flat = computeLinearRegression([
          { x: 10, y: 100 }, { x: 20, y: 102 }, { x: 30, y: 101 }, { x: 40, y: 100 }, { x: 50, y: 101 }
     ]);
     assert.ok(Math.abs(flat.slope) <= 0.1, `expected near-zero flat slope, got ${flat.slope}`);
     const rising = computeLinearRegression([
          { x: 10, y: 1000 }, { x: 20, y: 2000 }, { x: 30, y: 3000 }, { x: 40, y: 4000 }, { x: 50, y: 5000 }
     ]);
     assert.equal(rising.slope, 100);
     assert.equal(rising.r2, 1);
});

test('generateDeviceReport outputs required GPU, DPR, viewport, tier, percentile, and UA fields', () => {
     const { payload, json } = generateDeviceReport({
          species: 'lily',
          renderer: 'Apple GPU',
          gpuVendor: 'Apple Inc.',
          rawDpr: 3,
          dpr: 1.5,
          viewport: { width: 390, height: 844, canvasWidth: 585, canvasHeight: 1266 },
          qualityMode: 'auto',
          activeTier: 'medium',
          batterySaver: false,
          fpsCap: 60,
          medianMs: 16.6,
          p95Ms: 21.4,
          activeVerts: 120000,
          drawCalls: 4,
          schedulerState: 'Active',
          userAgent: 'TestPhone/1.0'
     });
     assert.equal(payload.schema, 'nocturne-herbarium-device-report');
     assert.equal(payload.gpuVendor, 'Apple Inc.');
     assert.equal(payload.dpr, 3);
     assert.equal(payload.viewport.width, 390);
     assert.equal(payload.qualityTier.active, 'medium');
     assert.equal(payload.medianFrameMs, 16.6);
     assert.equal(payload.p95FrameMs, 21.4);
     assert.equal(payload.submittedVerts, 120000);
     assert.equal(payload.drawCalls, 4);
     assert.equal(payload.schedulerState, 'Active');
     assert.equal(payload.userAgent, 'TestPhone/1.0');
     assert.equal(JSON.parse(json).renderer, 'Apple GPU');
});

function pushWindows(pm, getNow, setNow, fps, windows) {
     const dt = 1000 / fps;
     let completed = 0;
     let guard = 0;
     while (completed < windows && guard++ < 50000) {
          setNow(getNow() + dt);
          if (pm.recordFrame(getNow(), {})) completed++;
     }
     assert.equal(completed, windows, `Expected ${windows} completed windows at ${fps} FPS`);
}

function pushIdleFrames(pm, getNow, setNow, fps, seconds) {
     const dt = 1000 / fps;
     const total = Math.ceil(fps * seconds);
     for (let i = 0; i < total; i++) {
          setNow(getNow() + dt);
          assert.equal(pm.recordFrame(getNow(), { idle: true }), false);
     }
}

test('Auto quality adapts relative to fpsCap 30, 60, and native while ignoring idle windows', () => {
     // 1. fpsCap = 30: target = 30 -> downshift < 24 FPS (3 windows), upshift >= 27.9 FPS (5 windows)
     {
          const prefs = { quality: 'auto', fpsCap: 30, batterySaver: false };
          let now = 0;
          const pm = createPerformanceManager(prefs, { now, initialTier: 'ultra', graceMs: 1200 });
          assert.equal(pm.getEffectiveTargetFps(), 30);

          // Warm past grace at steady 30 FPS -> must NOT drop to Low!
          pushWindows(pm, () => now, v => { now = v; }, 30, 5);
          assert.equal(pm.getActiveTier(), 'ultra');

          // Idle-low-power 24 FPS spans (with idle: true) must NOT count as slow or downshift
          pushIdleFrames(pm, () => now, v => { now = v; }, 24, 10);
          assert.equal(pm.getActiveTier(), 'ultra');

          // Active slowdown < 24 FPS (0.8 * 30 = 24) for 3 windows -> ultra -> medium -> low
          pushWindows(pm, () => now, v => { now = v; }, 20, 3);
          assert.equal(pm.getActiveTier(), 'medium');
          pushWindows(pm, () => now, v => { now = v; }, 20, 3);
          assert.equal(pm.getActiveTier(), 'low');

          // Wait cooldown (>4.5s) in hysteresis band (25 FPS is between 24 and 27.9 -> holds Low cleanly)
          pushWindows(pm, () => now, v => { now = v; }, 25, 4);
          assert.equal(pm.getActiveTier(), 'low');

          // Idle frames while already Low must not break subsequent recovery
          pushIdleFrames(pm, () => now, v => { now = v; }, 24, 5);
          assert.equal(pm.getActiveTier(), 'low');

          // Steady capped 29 FPS (>= 0.93 * 30 = 27.9) for 5 windows -> recovers cleanly low -> medium -> ultra
          pushWindows(pm, () => now, v => { now = v; }, 29, 5);
          assert.equal(pm.getActiveTier(), 'medium');
          pushWindows(pm, () => now, v => { now = v; }, 29, 8); // 3 cooldown windows + 5 fast windows
          assert.equal(pm.getActiveTier(), 'ultra');
     }

     // 2. fpsCap = 60: target = 60 -> downshift < 48 FPS, upshift >= 55.8 FPS (Auto must NOT clamp Low to 30 FPS)
     {
          const prefs = { quality: 'auto', fpsCap: 60, batterySaver: false };
          let now = 0;
          const pm = createPerformanceManager(prefs, { now, initialTier: 'ultra', graceMs: 1200 });
          assert.equal(pm.getEffectiveTargetFps(), 60);

          pushWindows(pm, () => now, v => { now = v; }, 60, 2);
          // Idle windows at 24 FPS under 60 FPS cap must never count as slow
          pushIdleFrames(pm, () => now, v => { now = v; }, 24, 10);
          assert.equal(pm.getActiveTier(), 'ultra');

          // 45 FPS (< 0.8 * 60 = 48) for 3 windows -> downshifts to medium, then low
          pushWindows(pm, () => now, v => { now = v; }, 45, 3);
          assert.equal(pm.getActiveTier(), 'medium');
          pushWindows(pm, () => now, v => { now = v; }, 45, 3);
          assert.equal(pm.getActiveTier(), 'low');
          assert.equal(pm.getTargetFps(), 60, 'Auto must keep target 60 FPS on Low so recovery can measure >55.8 FPS');

          // Cooldown + 5 fast windows at 57 FPS (>= 0.93 * 60 = 55.8) -> upshifts to medium
          pushWindows(pm, () => now, v => { now = v; }, 57, 8);
          assert.equal(pm.getActiveTier(), 'medium');
     }

     // 3. Native (fpsCap = 0) on 60 Hz display: target stays 60 (NOT 1000), holds at 60 FPS, downshifts < 48, upshifts >= 55.8
     {
          const prefs = { quality: 'auto', fpsCap: 0, batterySaver: false };
          let now = 0;
          const pm = createPerformanceManager(prefs, { now, initialTier: 'medium', graceMs: 1200 });
          assert.equal(pm.getTargetFps(), 1000);
          assert.equal(pm.getEffectiveTargetFps(), 60);

          // 58 FPS (>= 55.8) over warmup + cooldown + 5 windows recovers medium -> ultra cleanly
          pushWindows(pm, () => now, v => { now = v; }, 58, 9);
          assert.equal(pm.getActiveTier(), 'ultra');

          // 45 FPS (< 48) drops ultra -> medium cleanly
          pushWindows(pm, () => now, v => { now = v; }, 45, 3);
          assert.equal(pm.getActiveTier(), 'medium');
     }
});

test('Auto quality and render scheduler adapt accurately on a 120 Hz display across Native, 60, and 30 caps', () => {
     // Part A: Auto quality on 120 Hz Native (fpsCap: 0) detects 120 Hz ceiling and uses 96 / 111.6 FPS thresholds
     {
          const prefs = { quality: 'auto', fpsCap: 0, batterySaver: false };
          let now = 0;
          const pm = createPerformanceManager(prefs, { now, initialTier: 'ultra', graceMs: 1200 });

          // Warmup on 120 Hz display -> auto-calibrates effective target to 120 FPS
          pushWindows(pm, () => now, v => { now = v; }, 120, 2);
          assert.equal(pm.getEffectiveTargetFps(), 120);
          assert.equal(pm.getActiveTier(), 'ultra');

          // Idle-low-power windows (24 FPS) ignored completely on 120 Hz Native
          pushIdleFrames(pm, () => now, v => { now = v; }, 24, 10);
          assert.equal(pm.getActiveTier(), 'ultra');

          // Drop to 90 FPS (< 0.8 * 120 = 96) -> downshifts Ultra -> Medium after 3 windows
          pushWindows(pm, () => now, v => { now = v; }, 90, 3);
          assert.equal(pm.getActiveTier(), 'medium');

          // Hysteresis band (102 FPS sits between 96 and 111.6) holds Medium steadily across cooldown
          pushWindows(pm, () => now, v => { now = v; }, 102, 5);
          assert.equal(pm.getActiveTier(), 'medium');

          // Recover to 114 FPS (>= 0.93 * 120 = 111.6) for 5 windows -> upshifts Medium -> Ultra
          pushWindows(pm, () => now, v => { now = v; }, 114, 5);
          assert.equal(pm.getActiveTier(), 'ultra');
     }

     // Part B: 120 Hz rAF VSync (8.333ms ticks) paired with scheduler + Auto under fpsCap 60, 30, and Native (0)
     const origRaf = globalThis.requestAnimationFrame;
     const origCancel = globalThis.cancelAnimationFrame;
     const origPerf = globalThis.performance;
     let fakeNow = 0;
     let nextId = 1;
     const queue = new Map();
     globalThis.performance = { now: () => fakeNow };
     globalThis.requestAnimationFrame = cb => { const id = nextId++; queue.set(id, cb); return id; };
     globalThis.cancelAnimationFrame = id => queue.delete(id);

     try {
          for (const [cap, expectedFps] of [[60, 60], [30, 30], [0, 120]]) {
               fakeNow = 1000;
               queue.clear();
               const prefs = { quality: 'auto', fpsCap: cap, batterySaver: false };
               const pm = createPerformanceManager(prefs, { now: fakeNow, initialTier: 'low', graceMs: 1200 });
               let rendered = 0;
               const sched = createRenderScheduler({
                    onFrame: (_dt, nowTs, meta) => {
                         rendered++;
                         pm.recordFrame(nowTs, { idle: meta.lowPower });
                    },
                    getFpsCap: () => pm.getTargetFps(),
                    getActivityState: () => ({
                         hidden: false, offscreen: false, paused: false, bloom: 0.2,
                         speedIdx: 0, pulse: 0, cameraSettled: true, windStrength: 1,
                         atmoIdx: 0, reducedMotion: false, recording: false, customActive: false
                    })
               });
               sched.start();
               // Drive 24 seconds (2,880 ticks @ 120 Hz) -> enough for warmup + two 4.5s cooldowns + upshift windows (low -> medium -> ultra)
               for (let tick = 0; tick < 2880; tick++) {
                    fakeNow += 1000 / 120;
                    const entries = [...queue.entries()];
                    queue.clear();
                    for (const [, cb] of entries) cb(fakeNow);
               }
               const measuredFps = rendered / 24;
               assert.ok(Math.abs(measuredFps - expectedFps) <= 2, `120 Hz @ cap=${cap}: expected ~${expectedFps} FPS, got ${measuredFps}`);
               // Because actual FPS cleanly meets the user cap, Auto must recover Low -> Medium -> Ultra without dropping back!
               assert.equal(pm.getEffectiveTargetFps(), expectedFps);
               assert.equal(pm.getActiveTier(), 'ultra', `120 Hz @ cap=${cap} must recover cleanly to ultra`);
               sched.dispose();
          }
     } finally {
          globalThis.requestAnimationFrame = origRaf;
          globalThis.cancelAnimationFrame = origCancel;
          globalThis.performance = origPerf;
     }
});
