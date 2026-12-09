import test from 'node:test';
import assert from 'node:assert/strict';
import { PREFS_KEY, DEFAULT_PREFS, loadPrefs, savePrefs } from '../../src/storage/prefs.js';
import { sanitizeNote, encodeBouquetShare, decodeBouquetShare } from '../../src/storage/share.js';

function createMockStorage(initial = {}) {
     const data = { ...initial };
     return {
          getItem: k => (k in data ? data[k] : null),
          setItem: (k, v) => { data[k] = String(v); }
     };
}

test('loadPrefs recovers safely from corrupted JSON and clamps values', () => {
     const corrupt = createMockStorage({ [PREFS_KEY]: '{not valid json!!' });
     assert.deepEqual(loadPrefs(corrupt), DEFAULT_PREFS);

     const weird = createMockStorage({ [PREFS_KEY]: JSON.stringify({ quality: 'bogus', ambientVol: 9, chimeVol: -3, perfOpen: 1 }) });
     assert.deepEqual(loadPrefs(weird), { v: 1, quality: 'auto', ambientVol: 1, chimeVol: 0, perfOpen: true });

     savePrefs({ quality: 'low', ambientVol: 0.25, chimeVol: 0.8, perfOpen: true }, weird);
     assert.equal(loadPrefs(weird).quality, 'low');
});

test('encodeBouquetShare and decodeBouquetShare round-trip #v=2 and legacy ?picks', () => {
     const species = ['lily', 'rose', 'sakura', 'lotus', 'dahlia', 'fern'];
     const moods = ['natural', 'moonlight', 'golden'];

     const hash = encodeBouquetShare({
          stems: [{ id: 'lily', c: 0 }, { id: 'rose', c: 2 }],
          arrangement: 'crescent',
          moodKey: 'moonlight',
          note: '  Happy Anniversary! \n\x07 '
     });
     assert.ok(hash.startsWith('#v=2&'));

     const d = decodeBouquetShare(hash, '', species, moods, 4);
     assert.equal(d.ok, true);
     assert.deepEqual(d.stems, [{ id: 'lily', c: 0 }, { id: 'rose', c: 2 }]);
     assert.equal(d.arr, 'crescent');
     assert.equal(d.mood, 'moonlight');
     assert.equal(d.note, 'Happy Anniversary!');
     assert.equal(d.warnings.length, 0);

     // Legacy query link compatibility
     const legacy = decodeBouquetShare('', '?picks=sakura:1&arr=wreath&mood=golden&note=Legacy', species, moods, 4);
     assert.equal(legacy.ok, true);
     assert.equal(legacy.stems[0].id, 'sakura');
     assert.equal(legacy.arr, 'wreath');
     assert.equal(legacy.mood, 'golden');
});

test('decodeBouquetShare enforces strict bounds, stem limits, and warning messages', () => {
     const species = ['lily', 'rose', 'sakura', 'lotus', 'dahlia', 'fern'];
     const moods = ['natural', 'moonlight'];
     const xss = encodeURIComponent('<img src=x onerror=alert(1)>\x07') + 'Z'.repeat(80);
     const d = decodeBouquetShare(
          `#v=9&picks=unknown:0,lily:99,rose:-4,sakura:1,lotus:2,dahlia:3,fern:1&arr=evil&mood=xss&note=${xss}`,
          '',
          species,
          moods,
          4
     );
     assert.equal(d.ok, true);
     assert.equal(d.stems.length, 5);
     assert.equal(d.stems[0].c, 3);
     assert.equal(d.stems[1].c, 0);
     assert.equal(d.arr, null);
     assert.equal(d.mood, null);
     assert.equal(d.note.length, 64);
     assert.ok(!/[\x00-\x1F\x7F]/.test(d.note));
     assert.ok(d.warnings.length >= 4);

     const invalid = decodeBouquetShare('#v=2&picks=bogus:0', '', species, moods, 4);
     assert.equal(invalid.ok, false);
     assert.ok(invalid.warnings.length > 0);
     assert.equal(sanitizeNote(null), '');
});
