/**
 * @fileoverview Captures optimized WebP fallback preview assets for all 17 flower species
 * and the 4 interactive modes (Bouquet, Garden, Designer, Ambient) from live WebGL renders.
 */

import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createStaticServer } from './dev-server.mjs';
import { SPECIES_CATALOG } from '../src/species/registry.js';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'assets', 'previews');
const WIDTH = 960;
const HEIGHT = 600;
const WEBP_QUALITY = 0.86;

const TARGETS = [
     ...SPECIES_CATALOG.map(sp => ({ id: sp.id, url: `/${sp.file}` })),
     { id: 'bouquet', url: '/Bouquet.html#v=2&picks=rose:0,lily:1,sakura:0,wisteria:1&arr=vase&mood=natural' },
     { id: 'garden', url: '/Garden.html' },
     { id: 'custom-flower', url: '/Designer.html' },
     { id: 'ambient', url: '/Ambient.html' }
];

async function captureWebpForTarget(browser, baseUrl, target) {
     const ctx = await browser.newContext({
          viewport: { width: WIDTH, height: HEIGHT },
          deviceScaleFactor: 1
     });
     const page = await ctx.newPage();

     await page.addInitScript(() => {
          localStorage.setItem('nh_prefs_v1', JSON.stringify({
               v: 1,
               quality: 'ultra',
               fpsCap: 60,
               batterySaver: false,
               windStrength: 0,
               atmoDensity: 0.45,
               glowIntensity: 1.0,
               bloomSpeed: 1.0,
               ambientVol: 0,
               chimeVol: 0,
               favorites: []
          }));
     });

     await page.goto(`${baseUrl}${target.url}`, { waitUntil: 'load' });
     await page.waitForSelector('#gl', { state: 'visible' });

     await page.evaluate(() => {
          for (const sel of [
               '#hud', '#composer', '#topRightPills', '#giftEnvelopeOverlay',
               '#dedicationBanner', '#gardenPanel', '#toggleGardenBtn',
               '#designerPanel', '#toggleStudioBtn', '#ambientPanel', '.ambient-wake-pill'
          ]) {
               document.querySelectorAll(sel).forEach(el => {
                    el.style.display = 'none';
               });
          }
          const rng = document.getElementById('bloomRange');
          if (rng) {
               rng.value = '1000';
               rng.dispatchEvent(new Event('input', { bubbles: true }));
               rng.dispatchEvent(new Event('change', { bubbles: true }));
          }
          window.dispatchEvent(new KeyboardEvent('keydown', { key: '0' }));
     });

     // Wait briefly so bloom=100% settles on GPU before screenshot capture
     await page.waitForTimeout(420);
     const pngBuf = await page.screenshot({ type: 'png' });

     const encoded = await page.evaluate(async ({ pngB64, q }) => {
          const img = new Image();
          await new Promise((resolve, reject) => {
               img.onload = resolve;
               img.onerror = reject;
               img.src = `data:image/png;base64,${pngB64}`;
          });
          const cv = document.createElement('canvas');
          cv.width = img.naturalWidth;
          cv.height = img.naturalHeight;
          const cx = cv.getContext('2d');
          cx.drawImage(img, 0, 0);
          const pixels = cx.getImageData(0, 0, cv.width, cv.height).data;
          let lit = 0;
          for (let i = 0; i < pixels.length; i += 4) {
               if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 28) lit++;
          }
          const webpUrl = cv.toDataURL('image/webp', q);
          return {
               w: cv.width,
               h: cv.height,
               lit,
               webpB64: webpUrl.split(',')[1] || ''
          };
     }, { pngB64: pngBuf.toString('base64'), q: WEBP_QUALITY });

     await ctx.close();

     const webpBuf = Buffer.from(encoded.webpB64, 'base64');
     const riff = webpBuf.subarray(0, 4).toString('ascii');
     const webp = webpBuf.subarray(8, 12).toString('ascii');
     if (riff !== 'RIFF' || webp !== 'WEBP') {
          throw new Error(`Invalid WebP container generated for ${target.id} (${riff}/${webp})`);
     }
     if (encoded.lit < 2000) {
          throw new Error(`Captured blank/near-empty preview for ${target.id} (lit=${encoded.lit})`);
     }

     const outPath = path.join(OUT_DIR, `${target.id}.webp`);
     fs.writeFileSync(outPath, webpBuf);
     return {
          id: target.id,
          bytes: webpBuf.length,
          lit: encoded.lit,
          dims: `${encoded.w}x${encoded.h}`
     };
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const srv = createStaticServer(ROOT);
await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
const baseUrl = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch({
     channel: process.env.CI ? undefined : 'chrome',
     headless: true,
     args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
});

try {
     const summary = [];
     let totalBytes = 0;
     for (const target of TARGETS) {
          const info = await captureWebpForTarget(browser, baseUrl, target);
          totalBytes += info.bytes;
          summary.push(info);
          console.log(`Captured ${info.id}.webp (${(info.bytes / 1024).toFixed(1)} KB, ${info.dims}, lit=${info.lit})`);
     }
     console.log(`Total: ${summary.length} WebP previews saved to assets/previews/ (${(totalBytes / 1024).toFixed(1)} KB).`);
} finally {
     await browser.close();
     srv.closeAllConnections?.();
     srv.close();
}
