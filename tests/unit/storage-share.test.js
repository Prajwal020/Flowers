import test from 'node:test';
import assert from 'node:assert/strict';
import {
     PREFS_KEY, DEFAULT_PREFS, ATMOS_PRESETS,
     loadPrefs, savePrefs, toggleFavoriteSpecies
} from '../../src/storage/prefs.js';
import {
     hasCorruptStorage, getCorruptStorageReports, exportCorruptedRawBundle, clearCorruptStorageReport
} from '../../src/storage/recovery.js';
import {
     CUSTOM_FLOWERS_KEY, SAVED_GARDENS_KEY, loadCustomFlowers, loadSavedGardens
} from '../../src/storage/collections.js';
import {
     MAX_NOTE_LENGTH, VALID_ARRANGEMENTS, sanitizeNote,
     encodeBouquetShare, decodeBouquetShare
} from '../../src/storage/share.js';

function createMockStorage(initial = {}) {
     const data = { ...initial };
     return {
          getItem: k => (k in data ? data[k] : null),
          setItem: (k, v) => { data[k] = String(v); }
     };
}

test('loadPrefs recovers safely from corrupted JSON, clamps atmospheric sliders, and manages favorites', () => {
     const corrupt = createMockStorage({ [PREFS_KEY]: '{not valid json!!' });
     assert.deepEqual(loadPrefs(corrupt), { ...DEFAULT_PREFS, favorites: [] });

     const weird = createMockStorage({
          [PREFS_KEY]: JSON.stringify({
               quality: 'bogus', ambientVol: 9, chimeVol: -3, perfOpen: 1,
               windStrength: 99, atmoDensity: 0, glowIntensity: 5, bloomSpeed: -1,
               favorites: ['lily-bloom', '<bad>', 'rose', 'rose']
          })
     });
     const loaded = loadPrefs(weird);
     assert.equal(loaded.quality, 'auto');
     assert.equal(loaded.ambientVol, 1);
     assert.equal(loaded.chimeVol, 0);
     assert.equal(loaded.windStrength, 2);
     assert.equal(loaded.atmoDensity, 0.2);
     assert.equal(loaded.glowIntensity, 1.8);
     assert.equal(loaded.bloomSpeed, 0.5);
     assert.deepEqual(loaded.favorites, ['lily-bloom', 'rose']);
     assert.ok(ATMOS_PRESETS.breezy.windStrength > 1);

     const toggled = toggleFavoriteSpecies('lily-bloom', weird);
     assert.equal(toggled.saved, false);
     assert.deepEqual(toggled.favorites, ['rose']);

     savePrefs({ quality: 'low', ambientVol: 0.25, chimeVol: 0.8, perfOpen: true }, weird);
     assert.equal(loadPrefs(weird).quality, 'low');
});

test('encodeBouquetShare and decodeBouquetShare round-trip #v=2 gifts, stem transforms, and legacy ?picks', () => {
     const species = ['lily', 'rose', 'sakura', 'lotus', 'dahlia', 'fern'];
     const moods = ['natural', 'moonlight', 'golden'];

     const hash = encodeBouquetShare({
          stems: [{ id: 'lily', c: 0, scale: 1.15, rot: -15 }, { id: 'rose', c: 2, scale: 1.0, rot: 0 }],
          arrangement: 'heart',
          moodKey: 'moonlight',
          note: '  Happy Anniversary! \n\x07 ',
          gift: true,
          to: 'Maya',
          from: 'Arjun',
          occasion: 'anniversary',
          fx: true
     });
     assert.ok(hash.startsWith('#v=2&'));

     const d = decodeBouquetShare(hash, '', species, moods, 4);
     assert.equal(d.ok, true);
     assert.deepEqual(d.stems, [
          { id: 'lily', c: 0, scale: 1.15, rot: -15 },
          { id: 'rose', c: 2, scale: 1.0, rot: 0 }
     ]);
     assert.equal(d.arr, 'heart');
     assert.equal(d.mood, 'moonlight');
     assert.equal(d.note, 'Happy Anniversary!');
     assert.equal(d.gift, true);
     assert.equal(d.to, 'Maya');
     assert.equal(d.from, 'Arjun');
     assert.equal(d.occasion, 'anniversary');
     assert.equal(d.fx, true);
     assert.equal(d.warnings.length, 0);

     // Legacy query link backward compatibility
     const legacy = decodeBouquetShare('', '?picks=sakura:1&arr=wreath&mood=golden&note=Legacy', species, moods, 4);
     assert.equal(legacy.ok, true);
     assert.equal(legacy.stems[0].id, 'sakura');
     assert.equal(legacy.stems[0].scale, 1.0);
     assert.equal(legacy.arr, 'wreath');
     assert.equal(legacy.mood, 'golden');
});

test('decodeBouquetShare enforces strict bounds, stem limits, 8 arrangements, and warnings', () => {
     assert.equal(VALID_ARRANGEMENTS.length, 8);
     const species = ['lily', 'rose', 'sakura', 'lotus', 'dahlia', 'fern'];
     const moods = ['natural', 'moonlight'];
     const xss = encodeURIComponent('<img src=x onerror=alert(1)>\x07') + 'Z'.repeat(160);
     const d = decodeBouquetShare(
          `#v=9&picks=unknown:0,lily:99:200:90,rose:-4:50:-90,sakura:1,lotus:2,dahlia:3,fern:1&arr=evil&mood=xss&note=${xss}&gift=1&occ=invalid`,
          '',
          species,
          moods,
          4
     );
     assert.equal(d.ok, true);
     assert.equal(d.stems.length, 5);
     assert.equal(d.stems[0].c, 3);
     assert.equal(d.stems[0].scale, 1.3);
     assert.equal(d.stems[0].rot, 45);
     assert.equal(d.stems[1].c, 0);
     assert.equal(d.stems[1].scale, 0.75);
     assert.equal(d.stems[1].rot, -45);
     assert.equal(d.arr, null);
     assert.equal(d.mood, null);
     assert.equal(d.occasion, '');
     assert.equal(d.note.length, MAX_NOTE_LENGTH);
     assert.ok(!/[\x00-\x1F\x7F]/.test(d.note));
     assert.ok(d.warnings.length >= 4);

     const invalid = decodeBouquetShare('#v=2&picks=bogus:0', '', species, moods, 4);
     assert.equal(invalid.ok, false);
     assert.ok(invalid.warnings.length > 0);
     assert.equal(sanitizeNote(null), '');
});

test('non-destructive storage recovery preserves unparseable raw strings and salvages partial arrays', () => {
     clearCorruptStorageReport();
     const badRaw = '{corrupt_garden_payload:[1,2,';
     const mixedCustom = JSON.stringify([
          null,
          'bad-item',
          { name: 'Recovered Petals', petalCount: 12, colB: '#ff6699' }
     ]);
     const storage = createMockStorage({
          [SAVED_GARDENS_KEY]: badRaw,
          [CUSTOM_FLOWERS_KEY]: mixedCustom
     });

     // Must return safe empty array for corrupt garden while NOT overwriting storage[SAVED_GARDENS_KEY]
     assert.deepEqual(loadSavedGardens(storage), []);
     assert.equal(storage.getItem(SAVED_GARDENS_KEY), badRaw);
     assert.equal(hasCorruptStorage(), true);
     const reports = getCorruptStorageReports();
     assert.equal(reports.length, 1);
     assert.equal(reports[0].key, SAVED_GARDENS_KEY);
     assert.equal(reports[0].raw, badRaw);

     const bundle = exportCorruptedRawBundle();
     assert.equal(bundle.schema, 'nocturne-herbarium-corrupt-backup');
     assert.equal(bundle.entries[0].raw, badRaw);

     // Partial valid array items must still be salvaged cleanly
     const flowers = loadCustomFlowers(storage);
     assert.equal(flowers.length, 1);
     assert.equal(flowers[0].name, 'Recovered Petals');

     clearCorruptStorageReport();
     assert.equal(hasCorruptStorage(), false);
});
