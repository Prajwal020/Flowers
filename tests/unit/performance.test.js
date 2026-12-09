import test from 'node:test';
import assert from 'node:assert/strict';
import {
     QUALITY_PRESETS, recommendQuality, createPerformanceManager, generateBenchmarkReport, generateDeviceReport, computeLinearRegression
} from '../../src/performance/manager.js';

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
