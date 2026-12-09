import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resetSeed } from '../../src/math/prng.js';
import { SPECIES_CATALOG, TOUR_SLIDES, BOUQUET_SPECIES } from '../../src/species/registry.js';
import { MOODS, composeBouquetScene } from '../../src/bouquet/composer.js';

test('SPECIES_CATALOG has all 17 species with unique ids and valid files', () => {
     assert.equal(SPECIES_CATALOG.length, 17);
     assert.equal(TOUR_SLIDES.length, 17);
     assert.equal(BOUQUET_SPECIES.length, 17);
     const ids = new Set(SPECIES_CATALOG.map(s => s.id));
     assert.equal(ids.size, 17);
     for (const sp of SPECIES_CATALOG) {
          assert.ok(fs.existsSync(sp.file), `Missing HTML page ${sp.file}`);
     }
});

test('composeBouquetScene builds idle spores and all 3 arrangement geometries without NaNs', () => {
     resetSeed(2026);
     const idle = composeBouquetScene({ stems: [], arrangement: 'vase', hasCreated: false, mood: MOODS.natural });
     assert.equal(idle.PTS.count(), 0);
     assert.equal(idle.POLLEN.count(), 340);

     for (const arrangement of ['vase', 'crescent', 'wreath']) {
          resetSeed(2026);
          const scene = composeBouquetScene({
               stems: [{ id: 'lily', c: 0 }, { id: 'rose', c: 1 }, { id: 'flytrap', c: 2 }],
               arrangement,
               hasCreated: true,
               mood: MOODS.moonlight
          });
          assert.ok(scene.PTS.count() > 50000);
          const pts = scene.PTS.data();
          for (let i = 0; i < pts.length; i += 22) {
               assert.ok(Number.isFinite(pts[i]) && Number.isFinite(pts[i + 1]) && Number.isFinite(pts[i + 2]));
          }
     }
});
