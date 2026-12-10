import zlib from 'node:zlib';
import { test, expect } from '@playwright/test';
import { SPECIES_CATALOG } from '../../src/species/registry.js';

function decodePngNonZeroCount(pngBuf) {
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
          } else if (type === 'IDAT') {
               idats.push(data);
          } else if (type === 'IEND') {
               break;
          }
          off += 12 + len;
     }
     const bpp = colorType === 6 ? 4 : 3;
     const stride = w * bpp;
     const raw = zlib.inflateSync(Buffer.concat(idats));
     const prev = new Uint8Array(stride);
     const cur = new Uint8Array(stride);
     let lit = 0;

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
          for (let x = 0; x < stride; x += bpp) {
               if (cur[x] + cur[x + 1] + cur[x + 2] > 24) lit++;
          }
          prev.set(cur);
     }
     return lit;
}

function trackErrors(page) {
     const errors = [];
     page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
     page.on('console', msg => {
          if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
     });
     return errors;
}

test.describe('@smoke Cross-Browser Smoke Suite', () => {
     test('WebGL context initializes and all base + custom shaders compile without errors @smoke', async ({ page }) => {
          const errors = trackErrors(page);
          await page.addInitScript(() => {
               window.__CB_GL = { compiles: 0, compileFails: 0, links: 0, linkFails: 0, glReady: false };
               const orig = HTMLCanvasElement.prototype.getContext;
               HTMLCanvasElement.prototype.getContext = function (t, a) {
                    const gl = orig.call(this, t, a);
                    if (gl && !gl.__cb && (t === 'webgl' || t === 'experimental-webgl')) {
                         gl.__cb = true;
                         window.__CB_GL.glReady = true;
                         const cs = gl.compileShader.bind(gl);
                         gl.compileShader = s => {
                              cs(s);
                              window.__CB_GL.compiles++;
                              if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) window.__CB_GL.compileFails++;
                         };
                         const lp = gl.linkProgram.bind(gl);
                         gl.linkProgram = p => {
                              lp(p);
                              window.__CB_GL.links++;
                              if (!gl.getProgramParameter(p, gl.LINK_STATUS)) window.__CB_GL.linkFails++;
                         };
                    }
                    return gl;
               };
          });

          // Standard BASE_VS shaders + custom VenusFlytrap TRAP_VS shader
          for (const url of ['/LilyBloom.html', '/VenusFlytrap.html']) {
               await page.goto(url);
               await expect(page.locator('#gl')).toBeVisible();
               const info = await page.evaluate(() => window.__CB_GL);
               expect(info.glReady).toBe(true);
               expect(info.compiles).toBeGreaterThanOrEqual(4);
               expect(info.links).toBeGreaterThanOrEqual(2);
               expect(info.compileFails).toBe(0);
               expect(info.linkFails).toBe(0);
          }
          expect(errors).toEqual([]);
     });

     for (const sp of SPECIES_CATALOG) {
          test(`renders ${sp.file} non-empty bloom without console errors @smoke`, async ({ page }) => {
               const errors = trackErrors(page);
               await page.goto(`/${sp.file}`);
               await expect(page.locator('#gl')).toBeVisible();
               await page.locator('#bloomRange').evaluate(el => {
                    el.value = '1000';
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                    el.dispatchEvent(new Event('change', { bubbles: true }));
               });
               await page.waitForTimeout(180);

               const dims = await page.evaluate(() => {
                    const gl = document.getElementById('gl');
                    return { width: gl?.width || 0, height: gl?.height || 0, vw: window.innerWidth, vh: window.innerHeight };
               });
               expect(dims.width).toBeGreaterThan(0);
               expect(dims.height).toBeGreaterThan(0);

               const clipW = Math.min(220, Math.round(dims.vw * 0.45));
               const clipH = Math.min(220, Math.round(dims.vh * 0.45));
               const png = await page.screenshot({
                    clip: {
                         x: Math.max(0, Math.round((dims.vw - clipW) * 0.44)),
                         y: Math.max(0, Math.round((dims.vh - clipH) * 0.42)),
                         width: clipW,
                         height: clipH
                    }
               });
               expect(decodePngNonZeroCount(png)).toBeGreaterThan(15);
               expect(errors).toEqual([]);
          });
     }

     test('persists localStorage preferences & favorites across reload @smoke', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/Rose.html');
          await page.locator('#favBtn').click();
          await expect(page.locator('#favBtn')).toHaveAttribute('aria-pressed', 'true');
          await page.reload();
          await expect(page.locator('#favBtn')).toHaveAttribute('aria-pressed', 'true');
          await page.goto('/index.html');
          await expect(page.locator('.pill[data-filter="favorites"]')).toContainText('1');
          expect(errors).toEqual([]);
     });

     test('decodes shared bouquet #v=2 fragment link safely @smoke', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/Bouquet.html#v=2&picks=rose:0,lily:1&arr=vase&mood=natural&note=Smoke+Test+Bloom');
          await expect(page.locator('#dedicationBanner')).toContainText('Smoke Test Bloom');
          await expect(page.locator('#gl')).toBeVisible();
          expect(errors).toEqual([]);
     });

     test('honors prefers-reduced-motion and WebGL context loss recovery @smoke', async ({ page }) => {
          const errors = trackErrors(page);
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.goto('/Sakura.html');
          await expect(page.locator('#stageLabel')).toHaveText('100%');

          await page.evaluate(() => {
               const cv = document.getElementById('gl');
               cv.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
               cv.dispatchEvent(new Event('webglcontextrestored'));
          });
          await expect(page.locator('.toast')).toContainText('restored');
          expect(errors).toEqual([]);
     });

     test('renders shared WebGL fallback preview & readable gift without WebGL @smoke', async ({ page }) => {
          const errors = trackErrors(page);
          await page.addInitScript(() => {
               const orig = HTMLCanvasElement.prototype.getContext;
               HTMLCanvasElement.prototype.getContext = function (type, attrs) {
                    if (type === 'webgl' || type === 'experimental-webgl' || type === 'webgl2') return null;
                    return orig.call(this, type, attrs);
               };
          });

          await page.goto('/LilyBloom.html', { waitUntil: 'load' });
          const fb = page.locator('.webgl-fallback');
          await expect(fb).toBeVisible();
          await expect(fb).toHaveAttribute('data-preview-state', 'loaded');
          await expect(fb.locator('#fallbackStatusMessage')).toContainText(
               'This browser can’t show the interactive 3D scene. You’re viewing a still preview.'
          );
          await expect(fb.locator('.fallback-exit')).toHaveAttribute('href', 'index.html');

          await page.goto('about:blank');
          await page.goto('/Bouquet.html#v=2&picks=rose:0&gift=1&to=Aria&note=Gift+Smoke', { waitUntil: 'load' });
          await expect(fb).toBeVisible();
          await expect(fb).toHaveAttribute('data-preview-state', 'loaded');
          await expect(fb.locator('.fallback-note-card')).toContainText('Gift Smoke');
          await expect(fb.locator('.fallback-example-badge')).toContainText('Example preview');
          expect(errors).toEqual([]);
     });
});
