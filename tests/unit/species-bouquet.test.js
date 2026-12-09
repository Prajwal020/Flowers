import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resetSeed } from '../../src/math/prng.js';
import { SPECIES_CATALOG, TOUR_SLIDES, BOUQUET_SPECIES } from '../../src/species/registry.js';
import { MOODS, composeBouquetScene } from '../../src/bouquet/composer.js';
import {
     ARRANGEMENT_OPTIONS, OCCASION_PRESETS,
     loadSavedBouquets, saveBouquetEntry, deleteSavedBouquet
} from '../../src/bouquet/presets.js';

function createMockStorage() {
     const data = {};
     return { getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); } };
}

test('SPECIES_CATALOG has all 17 species with verified botany notes and valid files', () => {
     assert.equal(SPECIES_CATALOG.length, 17);
     assert.equal(TOUR_SLIDES.length, 17);
     assert.equal(BOUQUET_SPECIES.length, 17);
     const ids = new Set(SPECIES_CATALOG.map(s => s.id));
     assert.equal(ids.size, 17);
     for (const sp of SPECIES_CATALOG) {
          assert.ok(fs.existsSync(sp.file), `Missing HTML page ${sp.file}`);
          assert.ok(sp.botany && sp.botany.origin && sp.botany.symbolism && sp.botany.flowering && sp.botany.math, `Missing botanical notes for ${sp.id}`);
     }
});

test('composeBouquetScene builds idle spores and all 8 arrangement geometries without NaNs', () => {
     assert.equal(ARRANGEMENT_OPTIONS.length, 8);
     assert.equal(Object.keys(OCCASION_PRESETS).length, 9);

     resetSeed(2026);
     const idle = composeBouquetScene({ stems: [], arrangement: 'vase', hasCreated: false, mood: MOODS.natural });
     assert.equal(idle.PTS.count(), 0);
     assert.equal(idle.POLLEN.count(), 340);

     for (const arr of ARRANGEMENT_OPTIONS.map(a => a.id)) {
          resetSeed(2026);
          const scene = composeBouquetScene({
               stems: [{ id: 'lily', c: 0, scale: 1.1, rot: -15 }, { id: 'rose', c: 1, scale: 0.9, rot: 12 }, { id: 'flytrap', c: 2 }],
               arrangement: arr,
               hasCreated: true,
               mood: MOODS.moonlight
          });
          assert.ok(scene.PTS.count() > 50000, `${arr} points populated`);
          assert.ok(scene.POLLEN.count() > 400, `${arr} includes falling gift petals`);
          const pts = scene.PTS.data();
          for (let i = 0; i < pts.length; i += 22) {
               assert.ok(Number.isFinite(pts[i]) && Number.isFinite(pts[i + 1]) && Number.isFinite(pts[i + 2]));
          }
     }
});

test('saved bouquets persist, sanitize, and delete cleanly', () => {
     const st = createMockStorage();
     const ids = ['lily', 'rose'];
     saveBouquetEntry({ id: 'b1', name: 'Midnight Study\x07', stems: [{ id: 'lily', c: 1, scale: 1.1, rot: 5 }], arrangement: 'heart', moodKey: 'moonlight', note: 'Hi' }, ids, st);
     const list = loadSavedBouquets(ids, st);
     assert.equal(list.length, 1);
     assert.equal(list[0].name, 'Midnight Study');
     const afterDel = deleteSavedBouquet('b1', ids, st);
     assert.equal(afterDel.length, 0);
});
