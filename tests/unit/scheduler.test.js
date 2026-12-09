import test from 'node:test';
import assert from 'node:assert/strict';
import { hasActiveRenderReason } from '../../src/engine/scheduler.js';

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
