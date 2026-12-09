import test from 'node:test';
import assert from 'node:assert/strict';
import { createBloomController } from '../../src/engine/bloomController.js';

test('bloomController starts at 100% under reducedMotion and handles loop cycles cleanly', () => {
     const rm = createBloomController({ reducedMotion: true });
     assert.equal(rm.getState().bloom, 1.0);

     let chimes = 0;
     let resets = 0;
     const bc = createBloomController({
          bloomDuration: 2.0,
          reducedMotion: false,
          onChime: () => { chimes++; },
          onLoopReset: () => { resets++; }
     });
     assert.equal(bc.getState().bloom, 0.0);

     for (let i = 0; i < 45; i++) bc.step(0.05);
     assert.equal(bc.getState().bloom, 1.0);
     assert.ok(chimes >= 3);

     // Cycle speed to 0.5x then Loop
     assert.equal(bc.cycleSpeed().label, '0.5×');
     assert.equal(bc.cycleSpeed().label, 'Loop');

     // Advance past 3.2s hold and full unwind (~2 / 0.72 = 2.78s)
     for (let i = 0; i < 140; i++) bc.step(0.05);
     assert.equal(resets, 1);

     bc.triggerBloom();
     assert.equal(bc.getState().bloom, 0.0);
});
