import test from 'node:test';
import assert from 'node:assert/strict';
import { resetSeed, hashSeed, createRng } from '../../src/math/prng.js';
import { buildAtmosphere } from '../../src/particles/atmosphere.js';
import { MOODS, composeBouquetScene } from '../../src/bouquet/composer.js';
import { GARDEN_PRESETS, composeGardenScene } from '../../src/garden/composer.js';
import { DEFAULT_CUSTOM_FLOWER, buildCustomFlowerScene } from '../../src/designer/generator.js';

function assertBuffersByteIdentical(a, b, label) {
     for (const key of ['PTS', 'HAIR', 'CONN', 'POLLEN']) {
          const ba = a[key].data();
          const bb = b[key].data();
          assert.equal(ba.length, bb.length, `${label}.${key} float length mismatch`);
          const bufA = Buffer.from(ba.buffer, ba.byteOffset, ba.byteLength);
          const bufB = Buffer.from(bb.buffer, bb.byteOffset, bb.byteLength);
          assert.equal(Buffer.compare(bufA, bufB), 0, `${label}.${key} bytes differed across repeated build`);
     }
}

test('hashSeed and createRng are strictly deterministic and isolate PRNG state cleanly', () => {
     assert.equal(hashSeed('lily-bloom:Stargazer'), hashSeed('lily-bloom:Stargazer'));
     assert.notEqual(hashSeed('lily-bloom:Stargazer'), hashSeed('lily-bloom:Nightshade'));

     const rA = createRng(99123);
     const rB = createRng(99123);
     for (let i = 0; i < 16; i++) assert.equal(rA.rand(), rB.rand());
});

test('two independent builds of atmosphere, custom flower, bouquet, and garden produce byte-identical GPU buffers', () => {
     // Corrupt global PRNG intentionally between runs to prove internal deterministic seeding
     resetSeed(111111);
     const atmo1 = buildAtmosphere();
     resetSeed(987654);
     const atmo2 = buildAtmosphere();
     for (const key of ['FIRE', 'RAIN']) {
          const d1 = Buffer.from(atmo1[key].data().buffer, atmo1[key].data().byteOffset, atmo1[key].data().byteLength);
          const d2 = Buffer.from(atmo2[key].data().buffer, atmo2[key].data().byteOffset, atmo2[key].data().byteLength);
          assert.equal(Buffer.compare(d1, d2), 0, `Atmosphere ${key} not byte-identical`);
     }

     resetSeed(123);
     const custom1 = buildCustomFlowerScene(DEFAULT_CUSTOM_FLOWER);
     resetSeed(456789);
     const custom2 = buildCustomFlowerScene(DEFAULT_CUSTOM_FLOWER);
     assertBuffersByteIdentical(custom1, custom2, 'CustomFlower');

     const stems = [{ id: 'rose', c: 0, scale: 1.05, rot: -10 }, { id: 'lily', c: 1, scale: 1.0, rot: 0 }, { id: 'sakura', c: 0, scale: 0.95, rot: 10 }];
     resetSeed(42);
     const bq1 = composeBouquetScene({ stems, arrangement: 'heart', hasCreated: true, mood: MOODS.moonlight });
     resetSeed(999999);
     const bq2 = composeBouquetScene({ stems, arrangement: 'heart', hasCreated: true, mood: MOODS.moonlight });
     assertBuffersByteIdentical(bq1, bq2, 'Bouquet');

     resetSeed(7);
     const gd1 = composeGardenScene({ plants: GARDEN_PRESETS.enchanted.plants, preset: GARDEN_PRESETS.enchanted });
     resetSeed(888888);
     const gd2 = composeGardenScene({ plants: GARDEN_PRESETS.enchanted.plants, preset: GARDEN_PRESETS.enchanted });
     assertBuffersByteIdentical(gd1, gd2, 'Garden');
});
