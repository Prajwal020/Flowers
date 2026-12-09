import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES_CATALOG } from '../../src/species/registry.js';
import { MOODS, VARIANTS } from '../../src/bouquet/composer.js';
import { sanitizePrefs, loadPrefs } from '../../src/storage/prefs.js';
import { decodeBouquetShare, encodeBouquetShare } from '../../src/storage/share.js';
import { decodeCustomFlowerShare } from '../../src/designer/generator.js';
import { decodeGardenShare } from '../../src/garden/composer.js';
import {
     CUSTOM_FLOWERS_KEY,
     SAVED_GARDENS_KEY,
     importAllUserData,
     exportAllUserData,
     loadCustomFlowers,
     loadSavedGardens
} from '../../src/storage/collections.js';
import { SAVED_BOUQUETS_KEY, loadSavedBouquets } from '../../src/bouquet/presets.js';

const VALID_IDS = SPECIES_CATALOG.map(s => s.bouquetId);
const VALID_MOODS = Object.keys(MOODS);

function makeStorage(seedObj = {}) {
     const map = new Map(Object.entries(seedObj).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
     return {
          getItem: k => (map.has(k) ? map.get(k) : null),
          setItem: (k, v) => map.set(k, String(v)),
          removeItem: k => map.delete(k)
     };
}

// Frozen v2.0 compatibility fixtures: must continue decoding identically throughout all v3.0 changes.
const FROZEN_GIFT_HASH =
     '#v=2&picks=rose%3A0%3A108%3A-8%2Clily%3A1%2Csakura%3A3%3A95%3A12&arr=heart&mood=moonlight&note=Still+blooming+brighter.&gift=1&to=Elena&from=Prajwal&occ=anniversary';
const FROZEN_BOUQUET_HASH =
     '#v=2&picks=sunflower%3A2%2Cdahlia%3A0%2Clotus%3A1&arr=vase&mood=golden&note=Hello';
const FROZEN_LEGACY_SEARCH =
     '?picks=lily:0,rose:1,wisteria:2&arr=wreath&mood=nocturne&note=LegacyGift';
const FROZEN_GARDEN_HASH =
     '#v=2&gd=%7B%22n%22%3A%22Moonlit+Sanctuary%22%2C%22e%22%3A%22moonlit%22%2C%22w%22%3A0.75%2C%22g%22%3A1.15%2C%22r%22%3A0%2C%22f%22%3A0.85%2C%22p%22%3A%5B%7B%22sp%22%3A%22lily%22%2C%22x%22%3A-0.9%2C%22z%22%3A0.2%2C%22s%22%3A1%2C%22ry%22%3A18%2C%22c%22%3A1%7D%2C%7B%22sp%22%3A%22lotus%22%2C%22x%22%3A0.2%2C%22z%22%3A-0.1%2C%22s%22%3A1.1%2C%22ry%22%3A-8%2C%22c%22%3A0%7D%5D%7D';
const FROZEN_CUSTOM_HASH =
     '#v=2&cf=%7B%22name%22%3A%22Astral+Lily%22%2C%22pc%22%3A14%2C%22pl%22%3A0.84%2C%22pw%22%3A0.24%2C%22p0%22%3A0.86%2C%22a1%22%3A0.65%2C%22a2%22%3A1.05%2C%22tw%22%3A0.18%2C%22ly%22%3A2%2C%22am%22%3A%22golden%22%2C%22ra%22%3A0.14%2C%22rf%22%3A14%2C%22sh%22%3A1.05%2C%22lc%22%3A3%2C%22fr%22%3A1%2C%22pd%22%3A0.82%2C%22td%22%3A0.68%2C%22bs%22%3A1%2C%22bm%22%3A%22star%22%2C%22ca%22%3A%22%232a0b5e%22%2C%22cb%22%3A%22%23d954f2%22%2C%22cc%22%3A%22%23fff2ff%22%2C%22cs%22%3A%22%232f6138%22%2C%22gl%22%3A1.05%2C%22wd%22%3A1%7D';

const FROZEN_BACKUP_V1 = {
     schema: 'nocturne-herbarium-backup',
     v: 1,
     exportedAt: '2026-12-09T08:00:00.000Z',
     prefs: {
          v: 1,
          quality: 'medium',
          ambientVol: 0.4,
          chimeVol: 0.65,
          perfOpen: false,
          windStrength: 1.2,
          atmoDensity: 0.85,
          glowIntensity: 1.1,
          bloomSpeed: 1.0,
          favorites: ['lily-bloom', 'sakura']
     },
     savedBouquets: [
          {
               id: 'bq-frozen-1',
               name: 'Anniversary Trio',
               stems: [{ id: 'rose', c: 0, scale: 1.05, rot: -6 }, { id: 'lily', c: 1, scale: 1.0, rot: 4 }],
               arrangement: 'heart',
               moodKey: 'moonlight',
               note: 'Frozen saved bouquet note'
          }
     ],
     customFlowers: [
          {
               id: 'cf-frozen-1',
               name: 'Astral Lily',
               petalCount: 14,
               layers: 2,
               colB: '#d954f2',
               arrangementMode: 'golden',
               bloomShape: 'star'
          }
     ],
     savedGardens: [
          {
               id: 'g-frozen-1',
               name: 'Moonlit Haven',
               envId: 'moonlit',
               wind: 0.75,
               glow: 1.15,
               rain: 0,
               fireflies: 0.85,
               plants: [{ uid: 'p1', speciesId: 'lotus', x: 0.1, z: -0.2, scale: 1.0, rotY: 12, colorIdx: 0 }]
          }
     ]
};

test('frozen v2.0 #v=2 gift, bouquet, garden, custom flower, and legacy ?picks links decode identically', () => {
     const gift = decodeBouquetShare(FROZEN_GIFT_HASH, '', VALID_IDS, VALID_MOODS, VARIANTS.length);
     assert.equal(gift.ok, true);
     assert.equal(gift.gift, true);
     assert.equal(gift.to, 'Elena');
     assert.equal(gift.from, 'Prajwal');
     assert.equal(gift.occasion, 'anniversary');
     assert.equal(gift.arr, 'heart');
     assert.equal(gift.mood, 'moonlight');
     assert.equal(gift.note, 'Still blooming brighter.');
     assert.equal(gift.stems.length, 3);
     assert.deepEqual(gift.stems[0], { id: 'rose', c: 0, scale: 1.08, rot: -8 });

     const bq = decodeBouquetShare(FROZEN_BOUQUET_HASH, '', VALID_IDS, VALID_MOODS, VARIANTS.length);
     assert.equal(bq.ok, true);
     assert.equal(bq.gift, false);
     assert.equal(bq.arr, 'vase');
     assert.equal(bq.mood, 'golden');
     assert.equal(bq.stems.map(s => s.id).join(','), 'sunflower,dahlia,lotus');

     const reencoded = encodeBouquetShare({
          stems: bq.stems, arrangement: bq.arr, moodKey: bq.mood, note: bq.note
     });
     assert.equal(decodeBouquetShare(reencoded, '', VALID_IDS, VALID_MOODS, VARIANTS.length).stems.length, 3);

     const leg = decodeBouquetShare('', FROZEN_LEGACY_SEARCH, VALID_IDS, VALID_MOODS, VARIANTS.length);
     assert.equal(leg.ok, true);
     assert.equal(leg.arr, 'wreath');
     assert.equal(leg.mood, 'nocturne');
     assert.equal(leg.note, 'LegacyGift');
     assert.equal(leg.stems.length, 3);

     const gd = decodeGardenShare(FROZEN_GARDEN_HASH);
     assert.equal(gd.ok, true);
     assert.equal(gd.garden.name, 'Moonlit Sanctuary');
     assert.equal(gd.garden.plants.length, 2);

     const cf = decodeCustomFlowerShare(FROZEN_CUSTOM_HASH);
     assert.equal(cf.ok, true);
     assert.equal(cf.params.name, 'Astral Lily');
     assert.equal(cf.params.petalCount, 14);
});

test('frozen v2.0 localStorage payloads and backup JSON restore cleanly without data loss', () => {
     const storage = makeStorage({
          nh_prefs_v1: FROZEN_BACKUP_V1.prefs,
          [SAVED_BOUQUETS_KEY]: FROZEN_BACKUP_V1.savedBouquets,
          [CUSTOM_FLOWERS_KEY]: FROZEN_BACKUP_V1.customFlowers,
          [SAVED_GARDENS_KEY]: FROZEN_BACKUP_V1.savedGardens
     });

     const prefs = loadPrefs(storage);
     assert.equal(prefs.quality, 'medium');
     assert.deepEqual(prefs.favorites, ['lily-bloom', 'sakura']);
     assert.equal(loadSavedBouquets(VALID_IDS, storage)[0].name, 'Anniversary Trio');
     assert.equal(loadCustomFlowers(storage)[0].name, 'Astral Lily');
     assert.equal(loadSavedGardens(storage)[0].name, 'Moonlit Haven');

     const emptyStorage = makeStorage();
     const imported = importAllUserData(JSON.stringify(FROZEN_BACKUP_V1), emptyStorage);
     assert.equal(imported.ok, true);
     assert.deepEqual(imported.counts, {
          favorites: 2,
          customFlowers: 1,
          savedGardens: 1,
          savedBouquets: 1
     });

     const reExported = exportAllUserData(emptyStorage);
     assert.equal(sanitizePrefs(reExported.prefs).quality, 'medium');
     assert.equal(reExported.savedBouquets[0].stems.length, 2);
     assert.equal(reExported.savedGardens[0].plants[0].speciesId, 'lotus');
});
