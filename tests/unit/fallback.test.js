import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SPECIES_CATALOG } from '../../src/species/registry.js';
import {
     FALLBACK_PREVIEWS,
     resolveFallbackId,
     getFallbackPreviewEntry
} from '../../src/ui/webglFallback.js';

const EXPECTED_MODE_IDS = ['garden', 'bouquet', 'custom-flower', 'ambient'];

test('FALLBACK_PREVIEWS defines valid metadata and existing WebP previews for all 17 species and 4 modes', () => {
     const allIds = [...SPECIES_CATALOG.map(sp => sp.id), ...EXPECTED_MODE_IDS];
     assert.equal(Object.keys(FALLBACK_PREVIEWS).length, 21);

     for (const id of allIds) {
          const entry = FALLBACK_PREVIEWS[id];
          assert.ok(entry, `Missing FALLBACK_PREVIEWS entry for "${id}"`);
          assert.equal(entry.id, id);
          assert.ok(entry.heading && entry.heading.length >= 4, `Missing heading for "${id}"`);
          assert.ok(entry.description && entry.description.length >= 20, `Missing description for "${id}"`);
          assert.ok(entry.alt && entry.alt.length >= 30, `Missing descriptive alt text for "${id}"`);
          assert.match(entry.image, /^assets\/previews\/[a-z0-9-]+\.webp$/);

          const fullPath = path.resolve(process.cwd(), entry.image);
          assert.ok(fs.existsSync(fullPath), `Missing WebP preview file: ${entry.image}`);
          const buf = fs.readFileSync(fullPath);
          assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${entry.image} must be valid RIFF`);
          assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `${entry.image} must be valid WEBP`);
     }
});

test('all 17 flower HTML slugs and mode IDs resolve unambiguously via getFallbackPreviewEntry', () => {
     for (const sp of SPECIES_CATALOG) {
          const html = fs.readFileSync(path.resolve(process.cwd(), sp.file), 'utf8');
          const m = html.match(/\bslug:\s*'([^']+)'/);
          assert.ok(m, `Expected slug in ${sp.file}`);
          const resolvedId = resolveFallbackId(m[1], `/${sp.file}`);
          assert.equal(resolvedId, sp.id, `${sp.file} slug '${m[1]}' should resolve to '${sp.id}'`);

          const entry = getFallbackPreviewEntry(m[1], `/${sp.file}`);
          assert.equal(entry.image, `assets/previews/${sp.id}.webp`);
          assert.equal(entry.examplePreview, false);
     }

     for (const modeId of EXPECTED_MODE_IDS) {
          const entry = getFallbackPreviewEntry(modeId);
          assert.equal(entry.id, modeId);
          assert.equal(entry.examplePreview, true, `Customizable/composite mode "${modeId}" must set examplePreview: true`);
          assert.match(entry.exampleLabel, /example preview/i);
     }

     // Unknown ID gracefully degrades to text metadata without broken image path
     const unknown = getFallbackPreviewEntry('non-existent-specimen');
     assert.equal(unknown.image, '');
     assert.ok(unknown.heading);
     assert.ok(unknown.description);
});
