import test from 'node:test';
import assert from 'node:assert/strict';
import {
     DEFAULT_CUSTOM_FLOWER,
     MAX_DESIGNER_VERTS,
     sanitizeCustomFlower,
     explainFlowerMath,
     buildCustomFlowerScene,
     encodeCustomFlowerShare,
     decodeCustomFlowerShare
} from '../../src/designer/generator.js';
import {
     GARDEN_PRESETS,
     composeGardenScene,
     encodeGardenShare,
     decodeGardenShare
} from '../../src/garden/composer.js';
import {
     MAX_GARDEN_PLANTS,
     exportAllUserData,
     importAllUserData,
     loadCustomFlowers,
     saveCustomFlower,
     loadSavedGardens,
     saveGardenEntry,
     deleteAllLocalData
} from '../../src/storage/collections.js';
import { computeSafeExportDimensions, validateExportSize, exportPngSnapshot } from '../../src/export/mediaExporter.js';

function createMemoryStorage() {
     const map = new Map();
     return {
          getItem: k => (map.has(k) ? map.get(k) : null),
          setItem: (k, v) => map.set(k, String(v)),
          removeItem: k => map.delete(k)
     };
}

test('sanitizeCustomFlower clamps adversarial / out-of-range inputs', () => {
     const malicious = sanitizeCustomFlower({
          name: 'Test\n\x00Flower<script>',
          petalCount: 999999,
          layers: 99,
          leafCount: 1000,
          petalLength: -5,
          curvatureA2: 999,
          arrangementMode: 'hacked',
          bloomShape: 'invalid',
          colA: 'javascript:alert(1)',
          colB: '#ff4488'
     });
     assert.equal(malicious.petalCount, 64);
     assert.equal(malicious.layers, 5);
     assert.equal(malicious.leafCount, 10);
     assert.equal(malicious.petalLength, 0.30);
     assert.equal(malicious.curvatureA2, 2.6);
     assert.equal(malicious.arrangementMode, 'golden');
     assert.equal(malicious.bloomShape, 'star');
     assert.equal(malicious.colA, DEFAULT_CUSTOM_FLOWER.colA);
     assert.equal(malicious.colB, '#ff4488');
     assert.ok(!malicious.name.includes('\x00'));
});

test('buildCustomFlowerScene produces finite GPU buffers within vertex budget even at max sliders', () => {
     const heavy = sanitizeCustomFlower({
          ...DEFAULT_CUSTOM_FLOWER,
          petalCount: 64,
          layers: 5,
          particleDensity: 1.0,
          threadDensity: 1.0,
          leafCount: 10
     });
     const built = buildCustomFlowerScene(heavy);
     const verts = built.PTS.count() + built.HAIR.count() + built.CONN.count() + built.POLLEN.count();
     assert.ok(verts > 5000 && verts < MAX_DESIGNER_VERTS, `Expected bounded vertex count, got ${verts}`);

     const arr = built.PTS.data();
     for (let i = 0; i < Math.min(arr.length, 4400); i++) {
          assert.ok(Number.isFinite(arr[i]), `Found non-finite float in PTS buffer at ${i}`);
     }
     const math = explainFlowerMath(heavy);
     assert.ok(math.includes('137.508') || math.includes('symmetry') || math.includes('Archimedean'));
});

test('Custom flower share encode/decode roundtrips cleanly and rejects corrupted payloads', () => {
     const custom = sanitizeCustomFlower({ name: 'Astral Lotus', petalCount: 21, colB: '#33ddff', arrangementMode: 'spiral' });
     const hash = encodeCustomFlowerShare(custom);
     const res = decodeCustomFlowerShare(hash);
     assert.equal(res.ok, true);
     assert.equal(res.params.name, 'Astral Lotus');
     assert.equal(res.params.petalCount, 21);
     assert.equal(res.params.colB, '#33ddff');
     assert.equal(res.params.arrangementMode, 'spiral');

     const bad = decodeCustomFlowerShare('#v=2&cf={broken-json');
     assert.equal(bad.ok, false);
     assert.ok(bad.warning);
});

test('Garden scene composer caps 8-plant gardens cleanly and roundtrips share fragments', () => {
     const oversizedPlants = Array.from({ length: 12 }, (_, i) => ({
          uid: `p-${i}`,
          speciesId: i % 2 === 0 ? 'lily' : 'rose',
          x: (i - 4) * 0.4,
          z: 0.1,
          scale: 1.0,
          rotY: 15,
          colorIdx: i % 4
     }));
     const built = composeGardenScene({ plants: oversizedPlants, preset: GARDEN_PRESETS.enchanted });
     assert.ok(built.PTS.count() > 8000);
     assert.ok(built.PTS.count() < 260000);

     const hash = encodeGardenShare({ name: 'Test Haven', envId: 'enchanted', plants: oversizedPlants });
     const dec = decodeGardenShare(hash);
     assert.equal(dec.ok, true);
     assert.equal(dec.garden.plants.length, MAX_GARDEN_PLANTS);
     assert.equal(dec.garden.envId, 'enchanted');
});

test('Full local backup export/import validates schema and restores custom collections', () => {
     const storage = createMemoryStorage();
     saveCustomFlower({ id: 'cf-1', name: 'Midnight Star', petalCount: 18 }, storage);
     saveGardenEntry({
          id: 'g-1',
          name: 'My Sanctuary',
          envId: 'celestial',
          plants: [{ uid: 'x1', speciesId: 'lotus', x: 0, z: 0, scale: 1, rotY: 0, colorIdx: 0 }]
     }, storage);

     const bundle = exportAllUserData(storage);
     assert.equal(bundle.schema, 'nocturne-herbarium-backup');
     assert.equal(bundle.customFlowers.length, 1);
     assert.equal(bundle.savedGardens.length, 1);

     deleteAllLocalData(storage);
     assert.equal(loadCustomFlowers(storage).length, 0);
     assert.equal(loadSavedGardens(storage).length, 0);

     const badImport = importAllUserData('{"schema":"evil"}', storage);
     assert.equal(badImport.ok, false);

     const okImport = importAllUserData(JSON.stringify(bundle), storage);
     assert.equal(okImport.ok, true);
     assert.equal(okImport.counts.customFlowers, 1);
     assert.equal(okImport.counts.savedGardens, 1);
     assert.equal(loadCustomFlowers(storage)[0].name, 'Midnight Star');
     assert.equal(loadSavedGardens(storage)[0].name, 'My Sanctuary');
});

test('computeSafeExportDimensions preserves aspect ratio within GPU renderbuffer cap', () => {
     const uhdClamped = computeSafeExportDimensions(3840, 2160, 2048);
     assert.equal(uhdClamped.w, 2048);
     assert.equal(uhdClamped.h, 1152);
     assert.equal(uhdClamped.clamped, true);

     const exactPortrait = computeSafeExportDimensions(1080, 1920, 4096);
     assert.equal(exactPortrait.w, 1080);
     assert.equal(exactPortrait.h, 1920);
     assert.equal(exactPortrait.clamped, false);

     const rejected = validateExportSize(8192, 4320, 4096);
     assert.equal(rejected.ok, false);
     assert.equal(rejected.suggestedW, 4096);
     assert.equal(rejected.suggestedH, 2160);
     assert.ok(rejected.message.includes('4096px'));
});

test('exportPngSnapshot restores canvas size, quality mode, and paused animation state even on failure', async () => {
     let restored = false;
     let dirtyRequested = 0;
     let qualityMode = 'ultra';
     let paused = true;
     const fakeEngine = {
          getCanvas: () => ({ width: 800, height: 600, toDataURL: () => { throw new Error('Simulated GPU readback failure'); } }),
          getMaxRenderSize: () => 2048,
          getQualityMode: () => qualityMode,
          setQuality: q => { qualityMode = q; },
          bloomCtrl: { getState: () => ({ paused }), togglePause: () => { paused = !paused; } },
          renderForExport: () => { paused = false; },
          restoreCanvasSize: () => { restored = true; },
          requestDirtyFrame: () => { dirtyRequested++; }
     };

     await assert.rejects(() => exportPngSnapshot({ engine: fakeEngine, presetId: 'square' }), /Simulated GPU/);
     assert.equal(restored, true);
     assert.equal(paused, true);
     assert.equal(qualityMode, 'ultra');
     assert.equal(dirtyRequested, 1);

     await assert.rejects(() => exportPngSnapshot({ engine: fakeEngine, requestedWidth: 4096, requestedHeight: 4096 }), /exceeds GPU limit/);
});
