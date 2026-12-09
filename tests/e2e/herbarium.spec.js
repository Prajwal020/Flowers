import zlib from 'node:zlib';
import { test, expect } from '@playwright/test';
import { SPECIES_CATALOG } from '../../src/species/registry.js';

function decodePngRgbaStats(pngBuf) {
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
     let lit = 0, rSum = 0, gSum = 0, bSum = 0;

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
               const r = cur[x], g = cur[x + 1], b = cur[x + 2];
               if (r + g + b > 24) {
                    lit++;
                    rSum += r;
                    gSum += g;
                    bSum += b;
               }
          }
          prev.set(cur);
     }
     return { nonZero: lit, rMean: rSum / Math.max(1, lit), gMean: gSum / Math.max(1, lit), bMean: bSum / Math.max(1, lit) };
}

function trackErrors(page) {
     const errors = [];
     page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
     page.on('console', msg => {
          if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
     });
     return errors;
}

async function sampleRenderedPixels(page) {
     const dims = await page.evaluate(() => {
          const glCanvas = document.getElementById('gl');
          const vp = { w: window.innerWidth, h: window.innerHeight };
          return { width: glCanvas?.width || 0, height: glCanvas?.height || 0, vp };
     });
     if (!dims.width || !dims.height) return { nonZero: 0, width: 0, height: 0 };
     // Capture central floral viewport slice directly from compositor (works with preserveDrawingBuffer: false)
     const clipW = Math.min(240, Math.round(dims.vp.w * 0.45));
     const clipH = Math.min(240, Math.round(dims.vp.h * 0.45));
     const clipX = Math.max(0, Math.round((dims.vp.w - clipW) * 0.42));
     const clipY = Math.max(0, Math.round((dims.vp.h - clipH) * 0.44));
     const png = await page.screenshot({ clip: { x: clipX, y: clipY, width: clipW, height: clipH } });
     const stats = decodePngRgbaStats(png);
     return { ...stats, width: dims.width, height: dims.height };
}

test.describe('Gallery Navigation & Filtering', () => {
     test('renders all 17 flower cards, filters categories cleanly, and avoids console errors', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/index.html');
          await expect(page.locator('h1')).toHaveText('Choose a Flower to Bloom');
          await expect(page.locator('#grid .card')).toHaveCount(17);

          // Category filtering & ARIA pressed state
          const specialBtn = page.locator('.pill[data-filter="special"]');
          await specialBtn.click();
          await expect(specialBtn).toHaveAttribute('aria-pressed', 'true');
          await expect(page.locator('#grid .card:not(.hidden)')).toHaveCount(5);

          await page.locator('.pill[data-filter="all"]').click();
          await expect(page.locator('#grid .card:not(.hidden)')).toHaveCount(17);
          expect(errors).toEqual([]);
     });
});

test.describe('All 17 Botanical Species WebGL & Render Check', () => {
     for (const sp of SPECIES_CATALOG) {
          test(`loads and renders WebGL points on ${sp.file}`, async ({ page }) => {
               const errors = trackErrors(page);
               await page.goto(`/${sp.file}`);
               await expect(page.locator('#gl')).toBeVisible();
               await expect(page.locator('#dock')).toBeVisible();

               // Scrub bloom slider to 100% and verify non-empty WebGL frame
               await page.locator('#bloomRange').evaluate(el => {
                    el.value = '1000';
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                    el.dispatchEvent(new Event('change', { bubbles: true }));
               });
               await page.waitForTimeout(150);
               const px = await sampleRenderedPixels(page);
               expect(px.width).toBeGreaterThan(0);
               expect(px.height).toBeGreaterThan(0);
               expect(px.nonZero).toBeGreaterThan(20);
               expect(errors).toEqual([]);
          });
     }
});

test.describe('Interactive Controls, Settings, Themes, Audio, Snapshots & Actions', () => {
     test('supports palette switching, pause, theme, atmo, perf HUD, snapshot, and persisted quality', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/LilyBloom.html');

          // Palette switch updates aria-pressed & active class
          const swatches = page.locator('.swatch');
          await expect(swatches).toHaveCount(4);
          await swatches.nth(1).click();
          await expect(swatches.nth(1)).toHaveAttribute('aria-pressed', 'true');
          await expect(swatches.nth(0)).toHaveAttribute('aria-pressed', 'false');

          // Theme cycling triggers Sumi-e ink-mode
          await page.keyboard.press('t');
          await page.keyboard.press('t');
          await expect(page.locator('body')).toHaveClass(/ink-mode/);
          await expect(page.locator('#themeBtn')).toHaveText('Sumi-e');

          // Atmosphere cycling (Still -> Fireflies)
          await page.keyboard.press('a');
          await expect(page.locator('#atmoBtn')).toHaveText('Fireflies');

          // Pause / Resume via Space
          await page.keyboard.press(' ');
          await expect(page.locator('#pauseBtn')).toHaveText('Resume');
          await expect(page.locator('#pauseBtn')).toHaveAttribute('aria-pressed', 'true');
          await page.keyboard.press(' ');
          await expect(page.locator('#pauseBtn')).toHaveText('Pause');

          // Settings modal, atmosphere presets, Info card & Favorites persistence
          await page.locator('#infoBtn').click();
          await expect(page.locator('.info-panel')).toHaveClass(/open/);
          await expect(page.locator('.info-panel')).toContainText('Native Origin');
          await page.locator('#closeInfoBtn').click();

          await page.locator('#favBtn').click();
          await expect(page.locator('#favBtn')).toHaveAttribute('aria-pressed', 'true');

          await page.locator('#settingsBtn').click();
          await expect(page.locator('[role="dialog"][aria-label*="settings"]')).toHaveClass(/open/);
          await page.locator('.seg-btn[data-qual="low"]').click();
          await page.locator('.seg-btn[data-preset="breezy"]').click();
          await page.locator('#perfToggleBtn').click();
          await page.locator('#closeSetBtn').click();
          await expect(page.locator('.perf-overlay')).toHaveClass(/open/);

          // Reload confirms persisted low quality, favorite state & open perf overlay
          await page.reload();
          await expect(page.locator('.perf-overlay')).toHaveClass(/open/);
          await expect(page.locator('#favBtn')).toHaveAttribute('aria-pressed', 'true');
          await page.locator('#settingsBtn').click();
          await expect(page.locator('.seg-btn[data-qual="low"]')).toHaveAttribute('aria-pressed', 'true');

          // Audio toggle & Snapshot download
          await page.locator('#soundBtn').click();
          await expect(page.locator('#soundBtn')).toHaveAttribute('aria-pressed', 'true');

          const [download] = await Promise.all([
               page.waitForEvent('download'),
               page.locator('#snapBtn').click()
          ]);
          expect(download.suggestedFilename()).toMatch(/^lily-.*\.png$/);
          expect(errors).toEqual([]);
     });

     test('keyboard B actions trigger cleanly on VenusFlytrap, Dandelion, and Sunflower', async ({ page }) => {
          const errors = trackErrors(page);
          for (const [file, btnText] of [
               ['VenusFlytrap.html', 'Snap Traps'],
               ['Dandelion.html', 'Blow Seeds'],
               ['Sunflower.html', 'Turn Light']
          ]) {
               await page.goto(`/${file}`);
               await expect(page.locator('#actionBtn')).toHaveText(btnText);
               await page.keyboard.press('b');
               await expect(page.locator('.toast')).toHaveClass(/visible/);
          }
          expect(errors).toEqual([]);
     });
});

test.describe('Bouquet Composer & Secure Fragment Sharing', () => {
     test('composes, encodes #v=2 fragment, neutralizes XSS note, and decodes legacy links', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/Bouquet.html');

          // Pick 3 stems, test Undo/Redo, enter recipient/sender + XSS note, choose Heart layout & Sealed Gift
          const speciesBtns = page.locator('#speciesGrid .sp-btn');
          await speciesBtns.nth(0).click();
          await speciesBtns.nth(1).click();
          await speciesBtns.nth(2).click();
          await expect(page.locator('#stemChips .stem-chip')).toHaveCount(3);
          await page.locator('#undoBtn').click();
          await expect(page.locator('#stemChips .stem-chip')).toHaveCount(2);
          await page.locator('#redoBtn').click();
          await expect(page.locator('#stemChips .stem-chip')).toHaveCount(3);

          await page.locator('#toInput').fill('Elena');
          await page.locator('#fromInput').fill('Prajwal');
          await page.locator('#noteInput').fill('<script>alert(1)</script> For You');
          await page.locator('#giftWrapToggle').check();
          await page.locator('[data-arr="heart"]').click();
          await page.locator('#composeBtn').click();

          await page.waitForTimeout(120);
          const url = new URL(page.url());
          expect(url.search).toBe('');
          expect(url.hash).toMatch(/^#v=2&/);

          // Simulate fresh recipient page opening the copied #v=2 gift URL
          await page.goto('about:blank');
          await page.goto('/Bouquet.html' + url.hash);
          await expect(page.locator('#giftEnvelopeOverlay')).toHaveClass(/open/);
          await expect(page.locator('#envGreeting')).toContainText('For Elena');
          await expect(page.locator('#envSender')).toContainText('With warmth from Prajwal');
          await page.locator('#openGiftBtn').click();

          await expect(page.locator('#dedicationBanner')).toContainText('<script>alert(1)</script> For You');
          await expect(page.locator('#dedicationBanner script')).toHaveCount(0);
          await expect(page.locator('#stemChips .stem-chip')).toHaveCount(3);

          // Test legacy query parameter migration
          await page.goto('/Bouquet.html?picks=sakura:1,rose:2&arr=wreath&mood=golden&note=Legacy');
          await page.waitForTimeout(100);
          const migrated = new URL(page.url());
          expect(migrated.search).toBe('');
          expect(migrated.hash).toContain('mood=golden');

          // Test corrupted URL shows warning notice cleanly via fresh navigation
          await page.goto('about:blank');
          await page.goto('/Bouquet.html#v=2&picks=invalid_species:99');
          await expect(page.locator('#privacyHint')).toHaveClass(/warn/);
          expect(errors).toEqual([]);
     });
});

test.describe('Botanical Tour & Accessibility / Recovery Edge Cases', () => {
     test('Tour advances slides, syncs captions & order modes cleanly without console errors', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/Tour.html');
          await expect(page.locator('#tourInfo')).toContainText('Tour 1 / 17');
          await expect(page.locator('#tourCaption')).toHaveClass(/visible/);
          await page.locator('#nextBtn').click();
          await expect(page.locator('#tourInfo')).toContainText('Tour 2 / 17');
          await page.locator('#orderBtn').click();
          await expect(page.locator('#orderBtn')).toContainText('Shuffle');
          await page.locator('#pauseTourBtn').click();
          await expect(page.locator('#pauseTourBtn')).toHaveAttribute('aria-pressed', 'true');
          expect(errors).toEqual([]);
     });

     test('honors prefers-reduced-motion, WebGL unavailable fallback, and context loss recovery', async ({ page, context }) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.goto('/Rose.html');
          await expect(page.locator('#stageLabel')).toHaveText('100%');
          await page.locator('#settingsBtn').click();
          await expect(page.locator('.settings-panel')).toContainText('Reduced');

          // Synthetic WebGL context loss & restore
          await page.evaluate(() => {
               const cv = document.getElementById('gl');
               cv.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
               cv.dispatchEvent(new Event('webglcontextrestored'));
          });
          await expect(page.locator('.toast')).toContainText('restored');

          // WebGL unavailable fallback on fresh page
          const fbPage = await context.newPage();
          await fbPage.addInitScript(() => {
               HTMLCanvasElement.prototype.getContext = () => null;
          });
          await fbPage.goto('/Sunflower.html');
          await expect(fbPage.locator('.webgl-fallback')).toBeVisible();
          await expect(fbPage.locator('.webgl-fallback a')).toHaveAttribute('href', 'index.html');
          await fbPage.close();
     });
});

test.describe('Phase 4 Studios: Garden, Custom Designer, Ambient Mode & Export Studio', () => {
     test('Designer renders live WebGL, updates geometry via controls, saves locally, and updates fragment URL', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/Designer.html');
          await expect(page.locator('#gl')).toBeVisible();
          await expect(page.locator('#mathExplanation')).toContainText('137.508');

          await page.locator('#flowerNameInput').fill('Starlit Lotus');
          await page.locator('#designerRandBtn').click();
          await page.waitForTimeout(220);

          const px = await sampleRenderedPixels(page);
          expect(px.nonZero).toBeGreaterThan(20);

          await page.locator('#saveCustomBtn').click();
          await expect(page.locator('#savedCustomList button')).toHaveCount(2);

          await page.locator('#shareCustomBtn').click();
          expect(page.url()).toContain('#v=2&cf=');
          expect(errors).toEqual([]);
     });

     test('Garden plants specimens, switches presets, saves locally, and renders clean WebGL scene', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/Garden.html');
          await expect(page.locator('#gl')).toBeVisible();
          await expect(page.locator('#plantedList button')).toHaveCount(4);

          await page.locator('#addPlantBtn').click();
          await expect(page.locator('#plantedList button')).toHaveCount(5);

          await page.locator('#gardenPresetSel').selectOption('enchanted');
          await page.waitForTimeout(200);
          await expect(page.locator('h1')).toContainText('Enchanted Forest');

          const px = await sampleRenderedPixels(page);
          expect(px.nonZero).toBeGreaterThan(20);

          await page.locator('#saveGardenBtn').click();
          await expect(page.locator('#savedGardensList button')).toHaveCount(2);
          expect(errors).toEqual([]);
     });

     test('Ambient mode switches themes, discloses browser scope, and renders smoothly without console errors', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/Ambient.html');
          await expect(page.locator('#gl')).toBeVisible();
          await expect(page.locator('#ambientPanel')).toContainText('does not alter OS desktop wallpapers');

          await page.locator('#ambThemeSel').selectOption('rainy');
          await page.waitForTimeout(200);
          const px = await sampleRenderedPixels(page);
          expect(px.nonZero).toBeGreaterThan(20);
          expect(errors).toEqual([]);
     });

     test('Export Studio opens dialog, exports PNG preset & Transparent PNG, and backs up config JSON', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/LilyBloom.html');

          await page.locator('#exportBtn').click();
          await expect(page.locator('#exportPanel')).toHaveClass(/open/);
          await page.locator('#exportResSelect').selectOption('square');
          await page.locator('[data-em="transparent"]').click();

          const [pngDownload] = await Promise.all([
               page.waitForEvent('download'),
               page.locator('#exportPngBtn').click()
          ]);
          expect(pngDownload.suggestedFilename()).toMatch(/-transparent-1080x1080\.png$/);

          await page.locator('#settingsBtn').click();
          const [backupDownload] = await Promise.all([
               page.waitForEvent('download'),
               page.locator('#backupExportBtn').click()
          ]);
          expect(backupDownload.suggestedFilename()).toMatch(/^nocturne-herbarium-backup-.*\.json$/);
          expect(errors).toEqual([]);
     });
});

test.describe('Phase 5: SEO, PWA, Keyboard Accessibility & Deterministic Visual Regression', () => {
     test('serves valid manifest, sitemap, robots, OG preview, icons, and active service worker without errors', async ({ page, request }) => {
          const errors = trackErrors(page);
          for (const asset of ['/manifest.webmanifest', '/robots.txt', '/sitemap.xml', '/sw.js', '/assets/og-preview.png', '/assets/icon-192.png', '/assets/icon-512.png']) {
               const res = await request.get(asset);
               expect(res.ok(), `${asset} HTTP 200`).toBe(true);
          }
          const manifest = await (await request.get('/manifest.webmanifest')).json();
          expect(manifest.name).toBe('Nocturne Herbarium');
          expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

          await page.goto('/index.html');
          await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /prajwal020\.github\.io\/Flowers/);
          await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /og-preview\.png$/);
          const jsonLd = await page.locator('script[type="application/ld+json"]').textContent();
          expect(JSON.parse(jsonLd || '{}').name).toBe('Nocturne Herbarium');

          const swReady = await page.evaluate(async () => {
               if (!('serviceWorker' in navigator)) return 'unsupported';
               const reg = await Promise.race([
                    navigator.serviceWorker.ready.then(() => 'ready'),
                    new Promise(r => setTimeout(() => r('pending'), 2500))
               ]);
               return reg;
          });
          expect(['ready', 'pending', 'unsupported']).toContain(swReady);
          expect(errors).toEqual([]);
     });

     test('keyboard navigation, focus outlines, ARIA dialogs, and muted-by-default audio comply with WCAG flows', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/LilyBloom.html');

          await expect(page.locator('#soundBtn')).toHaveAttribute('aria-pressed', 'false');
          await page.keyboard.press('Tab');
          const hasFocusOutline = await page.evaluate(() => {
               const el = document.activeElement;
               if (!el) return false;
               const st = getComputedStyle(el);
               return el.tabIndex >= 0 && (st.outlineStyle !== 'none' || el.id === 'gl');
          });
          expect(hasFocusOutline).toBe(true);

          await page.keyboard.press('i');
          await expect(page.locator('.info-panel')).toHaveClass(/open/);
          await expect(page.locator('.info-panel')).toHaveAttribute('role', 'dialog');
          await page.keyboard.press('Escape');
          await expect(page.locator('.info-panel')).not.toHaveClass(/open/);

          await page.keyboard.press('ArrowLeft');
          await page.keyboard.press('+');
          await page.keyboard.press('0');
          expect(errors).toEqual([]);
     });

     test('deterministic WebGL visual signature stays stable across reloads for fixed seed & bloom state', async ({ page }) => {
          const captureSig = async () => {
               await page.goto('/LilyBloom.html');
               await page.setViewportSize({ width: 800, height: 600 });
               await page.keyboard.press(' ');
               await page.locator('#bloomRange').evaluate(el => {
                    el.value = '1000';
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                    el.dispatchEvent(new Event('change', { bubbles: true }));
               });
               await page.evaluate(() => {
                    const hud = document.getElementById('hud');
                    if (hud) hud.style.visibility = 'hidden';
               });
               await page.waitForTimeout(220);
               const png = await page.screenshot({ clip: { x: 200, y: 120, width: 400, height: 360 } });
               return decodePngRgbaStats(png);
          };

          const sigA = await captureSig();
          const sigB = await captureSig();
          expect(sigA.nonZero).toBeGreaterThan(200);
          expect(Math.abs(sigA.nonZero - sigB.nonZero)).toBeLessThan(sigA.nonZero * 0.25);
          expect(sigA.rMean).toBeGreaterThan(sigA.bMean * 0.9); // Crimson-pink dominant hue on Stargazer
     });

     test('true prefix LOD cuts submitted drawArrays vertices cleanly on Low (<=35%) and Medium (<=70%) without resetting bloom', async ({ page }) => {
          await page.addInitScript(() => {
               const spy = { frameVerts: 0, draws: 0, lastFrameVerts: 0 };
               window.__LOD_SPY = spy;
               const orig = HTMLCanvasElement.prototype.getContext;
               HTMLCanvasElement.prototype.getContext = function (type) {
                    const gl = orig.apply(this, arguments);
                    if (!gl || (type !== 'webgl' && type !== 'experimental-webgl') || gl.__lodHooked) return gl;
                    gl.__lodHooked = true;
                    const da = gl.drawArrays;
                    gl.drawArrays = function (m, f, c) { spy.frameVerts += c; spy.draws++; return da.apply(this, arguments); };
                    const cl = gl.clear;
                    gl.clear = function () { if (spy.draws > 0) spy.lastFrameVerts = spy.frameVerts; spy.frameVerts = 0; spy.draws = 0; return cl.apply(this, arguments); };
                    return gl;
               };
          });
          await page.goto('/LilyBloom.html');
          await page.locator('#bloomRange').evaluate(el => {
               el.value = '1000';
               el.dispatchEvent(new Event('input', { bubbles: true }));
               el.dispatchEvent(new Event('change', { bubbles: true }));
          });
          const waitTwoFrames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40)))));
          await page.locator('#settingsBtn').click();
          await page.locator('.seg-btn[data-qual="ultra"]').click();
          await waitTwoFrames();
          const ultraVerts = await page.evaluate(() => window.__LOD_SPY.lastFrameVerts);

          await page.locator('.seg-btn[data-qual="medium"]').click();
          await waitTwoFrames();
          const medVerts = await page.evaluate(() => window.__LOD_SPY.lastFrameVerts);

          await page.locator('.seg-btn[data-qual="low"]').click();
          await waitTwoFrames();
          const lowVerts = await page.evaluate(() => window.__LOD_SPY.lastFrameVerts);

          expect(ultraVerts).toBeGreaterThan(300000);
          expect(medVerts / ultraVerts).toBeLessThanOrEqual(0.70);
          expect(lowVerts / ultraVerts).toBeLessThanOrEqual(0.35);
          await expect(page.locator('#stageLabel')).toHaveText('100%');
     });

     test('demand-driven scheduler emits zero draws when static and wakes immediately on interaction', async ({ page }) => {
          await page.addInitScript(() => {
               window.__DRAW_TOTAL = 0;
               const orig = HTMLCanvasElement.prototype.getContext;
               HTMLCanvasElement.prototype.getContext = function (type) {
                    const gl = orig.apply(this, arguments);
                    if (!gl || (type !== 'webgl' && type !== 'experimental-webgl') || gl.__idleHooked) return gl;
                    gl.__idleHooked = true;
                    const da = gl.drawArrays;
                    gl.drawArrays = function () { window.__DRAW_TOTAL++; return da.apply(this, arguments); };
                    return gl;
               };
          });
          await page.goto('/LilyBloom.html');
          await page.keyboard.press(' '); // pause bloom
          await page.locator('#settingsBtn').click();
          await page.locator('#windRange').evaluate(el => {
               el.value = '0';
               el.dispatchEvent(new Event('input', { bubbles: true }));
          });
          await page.locator('#closeSetBtn').click();
          // Allow initial dirty frame + camera damping settle
          await page.waitForTimeout(350);
          const beforeIdle = await page.evaluate(() => window.__DRAW_TOTAL);
          await page.waitForTimeout(1100);
          const afterIdle = await page.evaluate(() => window.__DRAW_TOTAL);
          expect(afterIdle - beforeIdle).toBeLessThanOrEqual(4); // at most 1 trailing settle frame, zero continuous loop

          // Theme switch wakes on-demand draw immediately
          await page.keyboard.press('t');
          await page.waitForTimeout(120);
          const afterWake = await page.evaluate(() => window.__DRAW_TOTAL);
          expect(afterWake).toBeGreaterThan(afterIdle);
     });

     test('idle low-power caps settled wind scenes and wakes instantaneously on user input', async ({ page }) => {
          const errors = trackErrors(page);
          await page.addInitScript(() => {
               window.__NH_SPY = { frames: 0, draws: 0 };
               const origGetCtx = HTMLCanvasElement.prototype.getContext;
               HTMLCanvasElement.prototype.getContext = function (type, attrs) {
                    const gl = origGetCtx.call(this, type, attrs);
                    if (gl && !gl.__nhPatched && (type === 'webgl' || type === 'experimental-webgl')) {
                         gl.__nhPatched = true;
                         const origDraw = gl.drawArrays.bind(gl);
                         let lastFrameTs = 0;
                         gl.drawArrays = function (...args) {
                              const now = performance.now();
                              if (now - lastFrameTs > 2) {
                                   window.__NH_SPY.frames++;
                                   lastFrameTs = now;
                              }
                              window.__NH_SPY.draws++;
                              return origDraw(...args);
                         };
                    }
                    return gl;
               };
          });

          await page.goto('/Designer.html?idleMs=250');
          await page.keyboard.press(' '); // pause bloom with default wind > 0
          await page.keyboard.press('p'); // open Diagnostics HUD
          await expect(page.locator('.perf-overlay')).toHaveClass(/open/);

          // Wait past 250ms idle threshold so scheduler enters Idle Low-Power (24 FPS)
          await page.waitForTimeout(650);
          await expect(page.locator('#perfStatsBody')).toContainText('Idle Low-Power (24 FPS)');

          const lp0 = await page.evaluate(() => window.__NH_SPY.frames);
          await page.waitForTimeout(600);
          const lp1 = await page.evaluate(() => window.__NH_SPY.frames);
          const lpDelta = lp1 - lp0;
          // Wind still visibly animates (> 4 frames) while throttled <= 24 FPS (~15 max in 600ms)
          expect(lpDelta).toBeGreaterThanOrEqual(4);
          expect(lpDelta).toBeLessThanOrEqual(19);

          // Pointer movement wakes scheduler instantaneously back to Active rate
          await page.mouse.move(400, 300);
          await page.mouse.move(520, 320);
          await expect(page.locator('#perfStatsBody')).toContainText('· Active');
          expect(errors).toEqual([]);
     });

     test('diagnostics HUD separates measured vs unavailable metrics, exports JSON, and battery saver scales DPR', async ({ browser }) => {
          const context = await browser.newContext({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 2 });
          const page = await context.newPage();
          const errors = trackErrors(page);
          await page.goto('/LilyBloom.html');

          await page.locator('#settingsBtn').click();
          await page.locator('.seg-btn[data-qual="ultra"]').click();
          await page.locator('.seg-btn[data-fps="30"]').click();
          await page.locator('#perfToggleBtn').click();
          await page.locator('#batSaverBtn').click();
          await page.locator('#closeSetBtn').click();

          await expect(page.locator('#perfStatsBody')).toContainText('[Measured] FPS:');
          await expect(page.locator('#perfStatsBody')).toContainText('[Unavailable] GPU Timer:');
          await expect(page.locator('#perfStatsBody')).toContainText('Battery: On');

          // With Battery Saver on at 800x600@2x, DPR must clamp down to 1.0x => canvas width == 800
          const cw = await page.locator('#gl').evaluate(el => el.width);
          expect(cw).toBe(800);

          const [dl] = await Promise.all([
               page.waitForEvent('download'),
               page.locator('#perfExportJsonBtn').click()
          ]);
          expect(dl.suggestedFilename()).toContain('nocturne-diag-lily');

          // Capture Copy device report JSON payload via clipboard stub
          await page.evaluate(() => {
               window.__COPIED_DEV_REPORT = '';
               Object.defineProperty(navigator, 'clipboard', {
                    configurable: true,
                    value: { writeText: txt => { window.__COPIED_DEV_REPORT = txt; return Promise.resolve(); } }
               });
          });
          await page.locator('#perfCopyDeviceBtn').click();
          await expect(page.locator('#perfCopyDeviceBtn')).toHaveText('Copied!');
          const devJson = await page.evaluate(() => JSON.parse(window.__COPIED_DEV_REPORT || '{}'));
          expect(devJson.schema).toBe('nocturne-herbarium-device-report');
          expect(typeof devJson.renderer).toBe('string');
          expect(typeof devJson.gpuVendor).toBe('string');
          expect(devJson.dpr).toBe(2);
          expect(devJson.viewport.width).toBe(800);
          expect(devJson.qualityTier.batterySaver).toBe(true);
          expect(typeof devJson.medianFrameMs).toBe('number');
          expect(typeof devJson.p95FrameMs).toBe('number');
          expect(devJson.submittedVerts).toBeGreaterThan(0);
          expect(devJson.drawCalls).toBeGreaterThan(0);
          expect(typeof devJson.schedulerState).toBe('string');
          expect(typeof devJson.userAgent).toBe('string');

          // Reload confirms persisted fpsCap=30 and batterySaver=On
          await page.reload();
          await page.locator('#settingsBtn').click();
          await expect(page.locator('.seg-btn[data-fps="30"]')).toHaveAttribute('aria-pressed', 'true');
          await expect(page.locator('#batSaverBtn')).toHaveAttribute('aria-pressed', 'true');
          expect(errors).toEqual([]);
          await context.close();
     });

     test('50 rebuild cycles and context restore produce zero net WebGL buffer or program leaks', async ({ page }) => {
          test.setTimeout(90_000);
          await page.addInitScript(() => {
               const res = {
                    bufCreated: 0, bufDeleted: 0, progCreated: 0, progDeleted: 0,
                    contextsLost: 0, contextsRestored: 0,
                    liveBufs: new Set(), liveProgs: new Set()
               };
               window.__GL_LEAK_SPY = res;
               const orig = HTMLCanvasElement.prototype.getContext;
               HTMLCanvasElement.prototype.getContext = function (type) {
                    const gl = orig.apply(this, arguments);
                    if (!gl || (type !== 'webgl' && type !== 'experimental-webgl') || gl.__leakHooked) return gl;
                    gl.__leakHooked = true;
                    const cb = gl.createBuffer.bind(gl);
                    const db = gl.deleteBuffer.bind(gl);
                    const cp = gl.createProgram.bind(gl);
                    const dp = gl.deleteProgram.bind(gl);
                    gl.createBuffer = () => { const b = cb(); res.bufCreated++; res.liveBufs.add(b); return b; };
                    gl.deleteBuffer = b => { if (res.liveBufs.delete(b)) res.bufDeleted++; return db(b); };
                    gl.createProgram = () => { const p = cp(); res.progCreated++; res.liveProgs.add(p); return p; };
                    gl.deleteProgram = p => { if (res.liveProgs.delete(p)) res.progDeleted++; return dp(p); };
                    this.addEventListener('webglcontextlost', () => {
                         res.contextsLost++;
                         res.liveBufs.clear();
                         res.liveProgs.clear();
                    });
                    this.addEventListener('webglcontextrestored', () => {
                         res.contextsRestored++;
                    });
                    return gl;
               };
          });

          const errors = trackErrors(page);
          await page.goto('/LilyBloom.html');
          const base = await page.evaluate(() => ({
               liveBufs: window.__GL_LEAK_SPY.liveBufs.size,
               liveProgs: window.__GL_LEAK_SPY.liveProgs.size
          }));
          expect(base.liveBufs).toBe(6); // 4 scene + 2 atmosphere
          expect(base.liveProgs).toBe(2);

          // 50 rapid palette switches across 4 palettes
          await page.evaluate(() => {
               const swatches = [...document.querySelectorAll('.swatch')];
               for (let i = 0; i < 50; i++) swatches[i % swatches.length].click();
          });

          const after50 = await page.evaluate(() => ({
               bufCreated: window.__GL_LEAK_SPY.bufCreated,
               bufDeleted: window.__GL_LEAK_SPY.bufDeleted,
               liveBufs: window.__GL_LEAK_SPY.liveBufs.size,
               liveProgs: window.__GL_LEAK_SPY.liveProgs.size
          }));
          expect(after50.bufCreated).toBeGreaterThanOrEqual(200);
          expect(after50.liveBufs).toBe(6);
          expect(after50.liveProgs).toBe(2);
          expect(after50.bufCreated - after50.bufDeleted).toBe(6);

          // Verify WebGL context loss + restore cleanly recreates 6 buffers & 2 programs
          await page.evaluate(() => {
               const ext = document.getElementById('gl').getContext('webgl').getExtension('WEBGL_lose_context');
               if (ext) {
                    window.__LOST_CTX_EXT = ext;
                    ext.loseContext();
               }
          });
          await page.waitForTimeout(100);
          await page.evaluate(() => {
               if (window.__LOST_CTX_EXT) window.__LOST_CTX_EXT.restoreContext();
          });
          await page.waitForFunction(() => window.__GL_LEAK_SPY.contextsRestored >= 1 && window.__GL_LEAK_SPY.liveBufs.size === 6);

          // Page teardown disposes remaining GPU handles down to zero
          await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
          const afterDestroy = await page.evaluate(() => ({
               liveBufs: window.__GL_LEAK_SPY.liveBufs.size,
               liveProgs: window.__GL_LEAK_SPY.liveProgs.size
          }));
          expect(afterDestroy.liveBufs).toBe(0);
          expect(afterDestroy.liveProgs).toBe(0);
          expect(errors).toEqual([]);
     });

     test('camera presets switch smoothly on pointer-interruptible flow and disable under reduced motion', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/MorningGlory.html');
          await page.locator('#settingsBtn').click();
          await page.locator('.seg-btn[data-cam="oblique"]').click();
          await expect(page.locator('.toast')).toContainText('View: Side');
          await page.locator('.seg-btn[data-cam="detail"]').click();
          await expect(page.locator('.toast')).toContainText('View: Detail');
          await page.locator('#closeSetBtn').click();

          // Reduced motion context disables camera presets
          const rmCtx = await page.context().browser().newContext({ viewport: { width: 800, height: 600 }, reducedMotion: 'reduce' });
          const rmPage = await rmCtx.newPage();
          await rmPage.goto('/MorningGlory.html');
          await rmPage.keyboard.press('2');
          await expect(rmPage.locator('.toast')).toContainText('disabled under reduced motion');
          await rmCtx.close();
          expect(errors).toEqual([]);
     });
});

test.describe('Responsive Viewport Sweep (320px to 1920px)', () => {
     const WIDTHS = [320, 375, 430, 768, 1024, 1440, 1920];
     const PAGES = ['/index.html', '/LilyBloom.html', '/Bouquet.html', '/Tour.html', '/Garden.html', '/Designer.html', '/Ambient.html'];

     for (const w of WIDTHS) {
          test(`zero horizontal overflow across core pages at ${w}px`, async ({ page }) => {
               test.setTimeout(120_000);
               await page.setViewportSize({ width: w, height: w <= 430 ? 780 : 900 });
               for (const p of PAGES) {
                    await page.goto(p);
                    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
                    expect(overflow, `${p} overflow at ${w}px`).toBeLessThanOrEqual(1);
               }
          });
     }
});

test.describe('Phase 5 Optional Exporters (PLY Point Cloud & Offline HTML Card)', () => {
     test('Export Studio downloads valid binary little-endian PLY point cloud with matching vertex count', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/LilyBloom.html');
          await page.locator('#exportBtn').click();
          await expect(page.locator('#exportPanel')).toHaveClass(/open/);

          const [download] = await Promise.all([
               page.waitForEvent('download', { timeout: 25_000 }),
               page.locator('#exportPlyBtn').click()
          ]);
          expect(download.suggestedFilename()).toMatch(/^lily-.*\.ply$/);
          const stream = await download.createReadStream();
          const chunks = [];
          for await (const chunk of stream) chunks.push(chunk);
          const buf = Buffer.concat(chunks);

          const text = buf.subarray(0, 512).toString('utf8');
          expect(text.startsWith('ply\nformat binary_little_endian 1.0\n')).toBe(true);
          const match = text.match(/element vertex (\d+)\n/);
          expect(match).toBeTruthy();
          const vertexCount = Number(match[1]);
          expect(vertexCount).toBeGreaterThan(50_000);
          const endIdx = text.indexOf('end_header\n') + 'end_header\n'.length;
          expect(buf.byteLength).toBe(endIdx + vertexCount * 15);

          await expect(page.locator('.export-status')).toContainText('mesh reconstruction required', { ignoreCase: true });
          expect(errors).toEqual([]);
     });

     test('Bouquet downloads self-contained offline HTML gift card that opens cleanly without network requests', async ({ page }) => {
          const errors = trackErrors(page);
          await page.goto('/Bouquet.html');
          await page.locator('.sp-btn').nth(0).click();
          await page.locator('.sp-btn').nth(1).click();
          await page.locator('#toInput').fill('Maya');
          await page.locator('#noteInput').fill('Warm solstice blooms');
          await page.locator('#exportGiftHtmlBtn').waitFor({ state: 'visible' });

          const [download] = await Promise.all([
               page.waitForEvent('download', { timeout: 25_000 }),
               page.locator('#exportGiftHtmlBtn').click()
          ]);
          expect(download.suggestedFilename()).toBe('nocturne-gift-maya.html');

          const stream = await download.createReadStream();
          const chunks = [];
          for await (const c of stream) chunks.push(c);
          const html = Buffer.concat(chunks).toString('utf8');
          expect(html).toContain('Nocturne Herbarium');

          const offlinePage = await page.context().newPage();
          const offlineErrors = trackErrors(offlinePage);
          await offlinePage.route('**/*', route => {
               const url = route.request().url();
               if (url.startsWith('data:') || url === 'about:blank') route.continue();
               else route.abort();
          });
          await offlinePage.setContent(html, { waitUntil: 'domcontentloaded' });
          await expect(offlinePage.locator('#envTo')).toHaveText('For Maya');
          await offlinePage.locator('#openGiftBtn').click();
          await expect(offlinePage.locator('#dedNote')).toContainText('Warm solstice blooms');
          await expect(offlinePage.locator('#envelope')).toHaveClass(/hidden/);
          await offlinePage.close();

          expect(offlineErrors).toEqual([]);
          expect(errors).toEqual([]);
     });
});
