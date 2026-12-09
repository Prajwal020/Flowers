/**
 * @fileoverview Renders all 17 botanical species at fixed seed, camera, and bloom=100% (wind=0)
 * on both Ultra and Low quality tiers, computes perceptual pixel comparison metrics,
 * and composites a labeled Ultra vs Low contact sheet (`docs/screenshots/low-vs-ultra-contact-sheet.png`).
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { chromium } from '@playwright/test';
import { createStaticServer } from './dev-server.mjs';
import { SPECIES_CATALOG } from '../src/species/registry.js';

const ROOT = process.cwd();
const WRITE_BASELINES = process.argv.includes('--baselines');
const SHEET_PATH = path.join(ROOT, 'docs', 'screenshots', 'low-vs-ultra-contact-sheet.png');
const BASELINE_DIR = path.join(ROOT, 'tests', 'e2e', 'baselines', process.platform);

export function decodePngRgba(pngBuf) {
     let off = 8;
     let w = 0, h = 0, colorType = 6;
     const idats = [];
     while (off < pngBuf.length) {
          const len = pngBuf.readUInt32BE(off);
          const type = pngBuf.toString('ascii', off + 4, off + 8);
          const data = pngBuf.subarray(off + 8, off + 8 + len);
          if (type === 'IHDR') {
               w = data.readUInt32BE(0);
               h = data.readUInt32BE(4);
               colorType = data[9];
          } else if (type === 'IDAT') idats.push(data);
          else if (type === 'IEND') break;
          off += 12 + len;
     }
     const bpp = colorType === 6 ? 4 : 3;
     const stride = w * bpp;
     const raw = zlib.inflateSync(Buffer.concat(idats));
     const prev = new Uint8Array(stride);
     const cur = new Uint8Array(stride);
     const rgba = new Uint8Array(w * h * 4);
     const paeth = (a, b, c) => {
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
     };
     for (let y = 0; y < h; y++) {
          const rowStart = y * (stride + 1);
          const filter = raw[rowStart];
          for (let x = 0; x < stride; x++) {
               const v = raw[rowStart + 1 + x];
               const left = x >= bpp ? cur[x - bpp] : 0;
               const up = prev[x];
               const upLeft = x >= bpp ? prev[x - bpp] : 0;
               cur[x] = (filter === 0 ? v
                    : filter === 1 ? (v + left)
                    : filter === 2 ? (v + up)
                    : filter === 3 ? (v + ((left + up) >> 1))
                    : (v + paeth(left, up, upLeft))) & 0xff;
          }
          for (let px = 0; px < w; px++) {
               const s = px * bpp;
               const d = (y * w + px) * 4;
               rgba[d] = cur[s];
               rgba[d + 1] = cur[s + 1];
               rgba[d + 2] = cur[s + 2];
               rgba[d + 3] = bpp === 4 ? cur[s + 3] : 255;
          }
          prev.set(cur);
     }
     return { w, h, rgba };
}

export function compareImagesPerceptual(bufA, bufB, { pixelThreshold = 26 } = {}) {
     const a = decodePngRgba(bufA);
     const b = decodePngRgba(bufB);
     if (a.w !== b.w || a.h !== b.h) {
          throw new Error(`Dimension mismatch: ${a.w}x${a.h} vs ${b.w}x${b.h}`);
     }
     const total = a.w * a.h;
     let diffCount = 0;
     let sqSum = 0;
     let litA = 0, litB = 0, lumaSumA = 0, lumaSumB = 0;
     for (let i = 0; i < total; i++) {
          const o = i * 4;
          const r1 = a.rgba[o], g1 = a.rgba[o + 1], b1 = a.rgba[o + 2];
          const r2 = b.rgba[o], g2 = b.rgba[o + 1], b2 = b.rgba[o + 2];
          const y1 = 0.299 * r1 + 0.587 * g1 + 0.114 * b1;
          const y2 = 0.299 * r2 + 0.587 * g2 + 0.114 * b2;
          lumaSumA += y1;
          lumaSumB += y2;
          if (r1 + g1 + b1 > 26) litA++;
          if (r2 + g2 + b2 > 26) litB++;
          const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
          const yiq = Math.abs(y1 - y2) * 0.72 + (Math.abs(dr - db) + Math.abs(dg - 0.5 * (dr + db))) * 0.14;
          if (yiq > pixelThreshold) diffCount++;
          sqSum += (dr * dr + dg * dg + db * db) / 3;
     }
     return {
          width: a.w,
          height: a.h,
          diffRatio: Number((diffCount / total).toFixed(4)),
          rmsDelta: Number(Math.sqrt(sqSum / total).toFixed(2)),
          litA,
          litB,
          silhouetteRetention: Number((litB / Math.max(1, litA)).toFixed(3)),
          lumaMeanA: Number((lumaSumA / total).toFixed(2)),
          lumaMeanB: Number((lumaSumB / total).toFixed(2))
     };
}

export { renderFixedSpecimen };

const STRUCTURAL_PATH = path.join(ROOT, 'tests', 'e2e', 'baselines', 'structural-signatures.json');

export function computeImageSignature(pngBuf) {
     const { w, h, rgba } = decodePngRgba(pngBuf);
     const total = w * h;
     let lit = 0, rSum = 0, gSum = 0, bSum = 0;
     for (let i = 0; i < total; i++) {
          const o = i * 4;
          const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
          if (r + g + b > 26) {
               lit++;
               rSum += r;
               gSum += g;
               bSum += b;
          }
     }
     return {
          w,
          h,
          lit,
          rMean: Number((rSum / Math.max(1, lit)).toFixed(1)),
          gMean: Number((gSum / Math.max(1, lit)).toFixed(1)),
          bMean: Number((bSum / Math.max(1, lit)).toFixed(1))
     };
}

async function renderFixedSpecimen(page, baseUrl, file, quality) {
     await page.addInitScript(q => {
          localStorage.setItem('nh_prefs_v1', JSON.stringify({
               v: 1,
               quality: q,
               fpsCap: 60,
               batterySaver: false,
               windStrength: 0,
               atmoDensity: 0.2,
               glowIntensity: 1.0,
               bloomSpeed: 1.0,
               ambientVol: 0,
               chimeVol: 0,
               favorites: []
          }));
     }, quality);
     await page.goto(`${baseUrl}/${file}`);
     await page.evaluate(() => {
          const h = document.getElementById('hud');
          if (h) h.style.display = 'none';
          const rng = document.getElementById('bloomRange');
          if (rng) {
               rng.value = '1000';
               rng.dispatchEvent(new Event('input', { bubbles: true }));
               rng.dispatchEvent(new Event('change', { bubbles: true }));
          }
          window.dispatchEvent(new KeyboardEvent('keydown', { key: '0' }));
     });
     await page.waitForTimeout(260);
     return page.screenshot({ type: 'png' });
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('contact-sheet.mjs')) {
     fs.mkdirSync(path.dirname(SHEET_PATH), { recursive: true });
     if (WRITE_BASELINES) fs.mkdirSync(BASELINE_DIR, { recursive: true });

     const srv = createStaticServer(ROOT);
     await new Promise(r => srv.listen(0, '127.0.0.1', r));
     const baseUrl = `http://127.0.0.1:${srv.address().port}`;
     const browser = await chromium.launch({
          channel: process.env.CI ? undefined : 'chrome',
          headless: true,
          args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
     });

     const pairs = [];
     try {
          for (const sp of SPECIES_CATALOG) {
               const ctxU = await browser.newContext({ viewport: { width: 420, height: 320 }, deviceScaleFactor: 1 });
               const pageU = await ctxU.newPage();
               const pngU = await renderFixedSpecimen(pageU, baseUrl, sp.file, 'ultra');
               await ctxU.close();

               const ctxL = await browser.newContext({ viewport: { width: 420, height: 320 }, deviceScaleFactor: 1 });
               const pageL = await ctxL.newPage();
               const pngL = await renderFixedSpecimen(pageL, baseUrl, sp.file, 'low');
               await ctxL.close();

               const cmp = compareImagesPerceptual(pngU, pngL);
               pairs.push({
                    id: sp.id,
                    name: sp.name,
                    file: sp.file,
                    metrics: cmp,
                    ultraB64: `data:image/png;base64,${pngU.toString('base64')}`,
                    lowB64: `data:image/png;base64,${pngL.toString('base64')}`
               });

               if (WRITE_BASELINES) {
                    fs.writeFileSync(path.join(BASELINE_DIR, `${sp.id}-ultra.png`), pngU);
                    fs.writeFileSync(path.join(BASELINE_DIR, `${sp.id}-low.png`), pngL);
               }
          }

          // Composite 17-species Ultra vs Low contact sheet via 2D Canvas inside Chromium
          const ctxC = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
          const pageC = await ctxC.newPage();
          const dataUrl = await pageC.evaluate(async items => {
               const tileW = 240, tileH = 182, gap = 8, pairGap = 24, labelH = 24, pad = 20;
               const cols = 2; // 2 pairs (4 tiles) per row -> 9 rows x 2 pairs
               const rows = Math.ceil(items.length / cols);
               const colW = tileW * 2 + gap;
               const cv = document.createElement('canvas');
               cv.width = pad * 2 + cols * colW + (cols - 1) * pairGap;
               cv.height = pad * 2 + 46 + rows * (tileH + labelH + 14);
               const cx = cv.getContext('2d');
               cx.fillStyle = '#07070c';
               cx.fillRect(0, 0, cv.width, cv.height);

               cx.fillStyle = '#f2ecdf';
               cx.font = 'bold 18px Georgia, serif';
               cx.fillText('Nocturne Herbarium v3.0 — 17-Species Deterministic Visual Verification (Ultra vs Low LOD)', pad, pad + 18);
               cx.fillStyle = '#a9a29a';
               cx.font = '12px system-ui, sans-serif';
               cx.fillText('Fixed seed · Bloom 100% · Wind 0 · Camera reset · Pair order: Ultra (Left) | Low (Right)', pad, pad + 36);

               const loadImg = src => new Promise((res, rej) => {
                    const img = new Image();
                    img.onload = () => res(img);
                    img.onerror = rej;
                    img.src = src;
               });

               for (let i = 0; i < items.length; i++) {
                    const it = items[i];
                    const r = Math.floor(i / cols);
                    const c = i % cols;
                    const x0 = pad + c * (colW + pairGap);
                    const y0 = pad + 48 + r * (tileH + labelH + 14);
                    const [imgU, imgL] = await Promise.all([loadImg(it.ultraB64), loadImg(it.lowB64)]);
                    cx.fillStyle = '#11121c';
                    cx.fillRect(x0 - 2, y0 - 2, colW + 4, tileH + labelH + 4);
                    cx.drawImage(imgU, x0, y0 + labelH, tileW, tileH);
                    cx.drawImage(imgL, x0 + tileW + gap, y0 + labelH, tileW, tileH);
                    cx.strokeStyle = 'rgba(242,236,223,0.18)';
                    cx.strokeRect(x0, y0 + labelH, tileW, tileH);
                    cx.strokeRect(x0 + tileW + gap, y0 + labelH, tileW, tileH);
                    cx.fillStyle = '#f3c87b';
                    cx.font = 'bold 12px system-ui, sans-serif';
                    cx.fillText(`${i + 1}. ${it.name}`, x0 + 4, y0 + 15);
                    cx.fillStyle = '#b9b4b0';
                    cx.font = '11px system-ui, sans-serif';
                    cx.fillText(`Ultra | Low cov: ${Math.round(it.metrics.silhouetteRetention * 100)}%`, x0 + tileW + 8, y0 + 15);
               }
               return cv.toDataURL('image/png');
          }, pairs);
          await ctxC.close();

          const b64 = dataUrl.replace(/^data:image\/png;base64,/, '');
          fs.writeFileSync(SHEET_PATH, Buffer.from(b64, 'base64'));
          console.log(`Saved contact sheet to ${SHEET_PATH}`);
          const sigs = {};
          for (const p of pairs) {
               const sigU = computeImageSignature(Buffer.from(p.ultraB64.replace(/^data:image\/png;base64,/, ''), 'base64'));
               const sigL = computeImageSignature(Buffer.from(p.lowB64.replace(/^data:image\/png;base64,/, ''), 'base64'));
               sigs[p.id] = { ultra: sigU, low: sigL, metrics: p.metrics };
               console.log(`${p.id.padEnd(20)} | litU=${String(p.metrics.litA).padStart(6)} | litL=${String(p.metrics.litB).padStart(6)} | retention=${p.metrics.silhouetteRetention.toFixed(3)} | diffRatio=${p.metrics.diffRatio}`);
          }
          if (WRITE_BASELINES) {
               fs.mkdirSync(path.dirname(STRUCTURAL_PATH), { recursive: true });
               fs.writeFileSync(STRUCTURAL_PATH, JSON.stringify({ generatedAt: new Date().toISOString(), platform: process.platform, species: sigs }, null, 2), 'utf8');
          }
     } finally {
          await browser.close();
          srv.closeAllConnections?.();
          srv.close();
     }
}
