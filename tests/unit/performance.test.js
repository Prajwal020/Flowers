import test from 'node:test';
import assert from 'node:assert/strict';
import { QUALITY_PRESETS, recommendQuality, createPerformanceManager } from '../../src/performance/manager.js';

test('recommendQuality selects tier accurately across hardware profiles', () => {
     assert.equal(recommendQuality({ cores: 2, memory: 2, width: 375 }), 'low');
     assert.equal(recommendQuality({ cores: 8, memory: 8, width: 430 }), 'medium');
     assert.equal(recommendQuality({ cores: 4, memory: 4, width: 1280 }), 'medium');
     assert.equal(recommendQuality({ cores: 8, memory: 16, width: 1440 }), 'ultra');
});

test('performance manager uses hysteresis to avoid rapid oscillation', () => {
     const prefs = { quality: 'auto', perfOpen: true };
     const transitions = [];
     let now = 0;
     const pm = createPerformanceManager(prefs, {
          now,
          initialTier: 'ultra',
          onTierChange: tier => transitions.push(tier)
     });

     const pushWindow = (frames, dtMs, opts = {}) => {
          for (let i = 1; i <= frames; i++) {
               now += dtMs;
               pm.recordFrame(now, opts);
          }
     };

     // Two slow windows (< 40 FPS = 36 frames over ~1.25s => ~28.8 FPS) should NOT downgrade yet
     pushWindow(36, 35);
     pushWindow(36, 35);
     assert.equal(pm.getActiveTier(), 'ultra');

     // Paused frames must never downgrade
     pushWindow(36, 35, { paused: true });
     assert.equal(pm.getActiveTier(), 'ultra');

     // Third consecutive active slow window steps ultra -> medium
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
});

test('formatHUD computes scaled active vertex count', () => {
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
});
