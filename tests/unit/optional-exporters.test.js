/**
 * Unit tests for Phase 5 optional exporters:
 * - Binary little-endian PLY point-cloud serialization & anther-pollen / spore filtering
 * - Offline standalone interactive HTML gift card packing & XSS/script-escape hygiene
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { makeBufBuilder, STRIDE_FLOATS } from '../../src/math/prng.js';
import { buildBinaryPlyPointCloud } from '../../src/export/plyExporter.js';
import {
     escapeHtmlText,
     escapeJsonForScript,
     packCompactBloomGeometry,
     buildStandaloneGiftHtml
} from '../../src/export/htmlGiftExporter.js';

function createSampleScene() {
     const PTS = makeBufBuilder(16);
     PTS.put([0.1, 0.2, 0.3], [0.2, 0.4, 0.1], [0.5, 1.25, -0.75], [0.2, 0.4, 0.6], [1.0, 0.5, 0.0], [0, 1, 0], [0.1, 0, 0.3, 0.8]);
     PTS.put([-0.2, 0.0, 0.1], [0.0, 0.2, 0.0], [-0.4, 0.8, 0.6], [0.1, 0.2, 0.3], [0.2, 1.2, -0.5], [0, 1, 0], [0.5, 0, 0.4, 0.9]);

     const POLLEN = makeBufBuilder(16);
     // Anther pollen (uCoord === -1.0 -> exported at aPos0)
     POLLEN.put([0.12, 0.88, -0.25], [0.02, 0.3, 0.0], [0.05, 0.05, 0.05], [1, 0.9, 0.2], [1, 0.9, 0.2], [0, 0, 0], [0.2, 0, 0.6, -1.0]);
     // Ambient floating dust/spores (uCoord === -2.0 -> excluded from specimen PLY)
     POLLEN.put([2.1, 1.7, -1.2], [0.1, 0.2, 0.1], [0.08, 0.08, 0.08], [0.8, 0.8, 0.9], [0.8, 0.8, 0.9], [0, 0, 0], [0.7, 0, 0.0, -2.0]);

     return { PTS, POLLEN };
}

test('buildBinaryPlyPointCloud produces valid little-endian binary PLY omitting background spores', () => {
     const scene = createSampleScene();
     const { buffer, vertexCount } = buildBinaryPlyPointCloud(scene);

     // 2 PTS + 1 anther pollen (-1.0), excluding ambient spore (-2.0)
     assert.equal(vertexCount, 3);

     const marker = 'end_header\n';
     const decodedHead = new TextDecoder().decode(new Uint8Array(buffer));
     const endIdx = decodedHead.indexOf(marker);
     assert.ok(endIdx > 0, 'Missing end_header newline terminator');

     const headerByteLen = endIdx + marker.length;
     const header = decodedHead.slice(0, headerByteLen);
     assert.match(header, /^ply\nformat binary_little_endian 1\.0\n/);
     assert.match(header, /element vertex 3\n/);
     assert.match(header, /property float x\nproperty float y\nproperty float z\n/);
     assert.match(header, /property uchar red\nproperty uchar green\nproperty uchar blue\n/);

     assert.equal(buffer.byteLength, headerByteLen + vertexCount * 15);

     const dv = new DataView(buffer, headerByteLen);
     // Vertex 0: aPos2 = [0.5, 1.25, -0.75], aCol1 = [1.0, 0.5, 0.0]
     assert.ok(Math.abs(dv.getFloat32(0, true) - 0.5) < 1e-5);
     assert.ok(Math.abs(dv.getFloat32(4, true) - 1.25) < 1e-5);
     assert.ok(Math.abs(dv.getFloat32(8, true) - (-0.75)) < 1e-5);
     assert.equal(dv.getUint8(12), 255);
     assert.equal(dv.getUint8(13), 128);
     assert.equal(dv.getUint8(14), 0);

     // Vertex 1 checks clamping: RGB [0.2, 1.2, -0.5] -> [51, 255, 0]
     assert.equal(dv.getUint8(15 + 12), 51);
     assert.equal(dv.getUint8(15 + 13), 255);
     assert.equal(dv.getUint8(15 + 14), 0);

     // Vertex 2 (anther pollen): reads aPos0 = [0.12, 0.88, -0.25]
     assert.ok(Math.abs(dv.getFloat32(30, true) - 0.12) < 1e-5);
     assert.ok(Math.abs(dv.getFloat32(34, true) - 0.88) < 1e-5);
     assert.ok(Math.abs(dv.getFloat32(38, true) - (-0.25)) < 1e-5);
});

test('buildBinaryPlyPointCloud throws cleanly on empty geometry and respects maxPoints', () => {
     const empty = { PTS: makeBufBuilder(4), POLLEN: makeBufBuilder(4) };
     assert.throws(() => buildBinaryPlyPointCloud(empty), /No botanical vertices/);

     const dense = makeBufBuilder(1500);
     for (let i = 0; i < 1500; i++) {
          dense.put([0, 0, 0], [0, 0, 0], [i * 0.001, 0, 0], [1, 1, 1], [1, 1, 1], [0, 1, 0], [i / 1500, 0, 0.5, 0.5]);
     }
     const res = buildBinaryPlyPointCloud({ PTS: dense }, { maxPoints: 1000 });
     assert.ok(res.vertexCount <= 1000 && res.vertexCount >= 500);
});

test('buildStandaloneGiftHtml neutralizes hostile script/HTML injection and generates self-contained card', () => {
     const scene = createSampleScene();
     const xss = '<img src=x onerror=alert(1)></script><script>alert(2)</script>';
     const { html, pointCount } = buildStandaloneGiftHtml({
          built: scene,
          title: `Test ${xss}`,
          toName: xss,
          fromName: 'A & B "Friends"',
          note: `Blessings ${xss}`,
          speciesNames: ['Lily', 'Rose'],
          giftWrap: true
     });

     assert.equal(pointCount, 4);
     assert.match(html, /^<!DOCTYPE html>/);
     assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
     assert.equal(html.includes('innerHTML'), false, 'Generated gift card must never use innerHTML');
     assert.equal(html.includes('https://'), false, 'Offline gift card must not link external URLs');
     assert.equal(html.includes('http://'), false, 'Offline gift card must not link external HTTP URLs');
     assert.equal(html.includes('<img src=x'), false, 'Unescaped XSS tag leaked into HTML');
     assert.equal(html.includes('alert(2)</script>'), false, 'Script breakout tag leaked into HTML');
     assert.ok(html.includes('\\u003c/script\\u003e'), 'JSON script tag should escape < as \\u003c');
     assert.equal(escapeHtmlText('<a>"x"</a>'), '&lt;a&gt;&quot;x&quot;&lt;/a&gt;');
     assert.equal(escapeJsonForScript({ s: '</script>' }), '{"s":"\\u003c/script\\u003e"}');
});

test('packCompactBloomGeometry preserves bounded world positions accurately within int16 quantization', () => {
     const scene = createSampleScene();
     const packed = packCompactBloomGeometry(scene, 500);
     assert.equal(packed.count, 4);
     const raw = Buffer.from(packed.b64, 'base64');
     assert.equal(raw.byteLength, 4 * 17);
     const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
     const invScale = packed.scale / 32767;
     const x2 = dv.getInt16(6, true) * invScale;
     const y2 = dv.getInt16(8, true) * invScale;
     const z2 = dv.getInt16(10, true) * invScale;
     assert.ok(Math.abs(x2 - 0.5) < 0.002);
     assert.ok(Math.abs(y2 - 1.25) < 0.002);
     assert.ok(Math.abs(z2 - (-0.75)) < 0.002);
});
