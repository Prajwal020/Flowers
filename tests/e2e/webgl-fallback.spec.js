import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { SPECIES_CATALOG } from '../../src/species/registry.js';
import { getFallbackPreviewEntry } from '../../src/ui/webglFallback.js';
import { DEFAULT_CUSTOM_FLOWER, encodeCustomFlowerShare } from '../../src/designer/generator.js';
import { encodeGardenShare } from '../../src/garden/composer.js';

function trackErrors(page) {
     const errors = [];
     page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
     page.on('console', msg => {
          if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
     });
     return errors;
}

async function disableWebGL(page) {
     await page.addInitScript(() => {
          const orig = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (type, attrs) {
               if (type === 'webgl' || type === 'experimental-webgl' || type === 'webgl2') {
                    return null;
               }
               return orig.call(this, type, attrs);
          };
     });
}

test.describe('WebGL Fallback Experience', () => {
     test('all 17 flower routes render specimen-matched WebP still previews when WebGL is unavailable', async ({ page }) => {
          const errors = trackErrors(page);
          await disableWebGL(page);

          for (const sp of SPECIES_CATALOG) {
               const entry = getFallbackPreviewEntry(sp.id);
               await page.goto(`/${sp.file}`, { waitUntil: 'load' });

               const fb = page.locator('.webgl-fallback');
               await expect(fb).toBeVisible();
               await expect(fb).toHaveAttribute('data-scene-id', sp.id);
               await expect(fb).toHaveAttribute('data-preview-state', 'loaded');
               await expect(fb.locator('#webglFallbackHeading')).toHaveText(entry.heading);
               await expect(fb.locator('#fallbackStatusMessage')).toContainText(
                    'This browser can’t show the interactive 3D scene. You’re viewing a still preview.'
               );

               const img = fb.locator('.fallback-img');
               await expect(img).toBeVisible();
               await expect(img).toHaveAttribute('src', entry.image);
               await expect(img).toHaveAttribute('alt', entry.alt);
               const dims = await img.evaluate(el => ({ complete: el.complete, nw: el.naturalWidth, nh: el.naturalHeight }));
               expect(dims.complete).toBe(true);
               expect(dims.nw).toBeGreaterThan(0);
               expect(dims.nh).toBeGreaterThan(0);

               await expect(fb.locator('.fallback-example-badge')).toHaveCount(0);
               await expect(fb.locator('.fallback-exit')).toHaveAttribute('href', 'index.html');
          }

          expect(errors).toEqual([]);
     });

     test('Bouquet, personalized Gift, Garden, Designer, Ambient, and Tour handle WebGL failure accurately', async ({ page }) => {
          const errors = trackErrors(page);
          await disableWebGL(page);

          // 1. Fresh Bouquet Composer -> shows Example preview, hides interactive composer
          await page.goto('/Bouquet.html', { waitUntil: 'load' });
          let fb = page.locator('.webgl-fallback');
          await expect(fb).toBeVisible();
          await expect(fb).toHaveAttribute('data-scene-id', 'bouquet');
          await expect(fb).toHaveAttribute('data-preview-state', 'loaded');
          await expect(fb.locator('.fallback-example-badge')).toContainText('Example preview');
          await expect(fb.locator('#fallbackStatusMessage')).toContainText(
               'This browser can’t show the interactive 3D scene. You’re viewing a still preview.'
          );
          await expect(page.locator('#composer')).toBeHidden();
          await expect(fb.locator('.fallback-exit')).toHaveAttribute('href', 'index.html');

          // 2. Shared Personalized Gift (fresh cold load) -> keeps dedication, recipient, sender & stems visible without mislabeling Example still
          const giftUrl = '/Bouquet.html#v=2&picks=rose:0,lily:1&arr=vase&mood=natural&gift=1&to=Aria&from=Sam&occ=anniversary&note=Starlight+Promises';
          await page.goto('about:blank');
          await page.goto(giftUrl, { waitUntil: 'load' });
          fb = page.locator('.webgl-fallback');
          await expect(fb).toBeVisible();
          await expect(page.locator('#giftEnvelopeOverlay')).toBeHidden();
          await expect(fb.locator('.fallback-note-card')).toContainText('Starlight Promises');
          await expect(fb.locator('.fallback-note-card')).toContainText('For Aria · From Sam');
          await expect(fb.locator('.fallback-note-card')).toContainText('Velvet Rose');
          await expect(fb.locator('.fallback-example-badge')).toContainText('Example preview');
          await expect(fb.locator('.fallback-example-note')).toContainText('does not render your exact stems or custom gift');

          // 3. Garden (default + shared #v=2&gd=...) -> shows Example preview + preserves garden details cleanly
          await page.goto('/Garden.html', { waitUntil: 'load' });
          fb = page.locator('.webgl-fallback');
          await expect(fb).toBeVisible();
          await expect(fb).toHaveAttribute('data-scene-id', 'garden');
          await expect(fb).toHaveAttribute('data-preview-state', 'loaded');
          await expect(fb.locator('.fallback-example-badge')).toContainText('Example preview');
          await expect(page.locator('#gardenPanel')).toHaveCount(0);

          const gardenHash = encodeGardenShare({
               name: 'Starlit Pergola',
               envId: 'celestial',
               plants: [
                    { speciesId: 'sakura', x: -0.6, z: 0.2, scale: 1.0, rotY: 0, colorIdx: 0 },
                    { speciesId: 'lotus', x: 0.6, z: -0.2, scale: 1.0, rotY: 15, colorIdx: 0 }
               ]
          });
          await page.goto('about:blank');
          await page.goto(`/Garden.html${gardenHash}`, { waitUntil: 'load' });
          fb = page.locator('.webgl-fallback');
          await expect(fb).toBeVisible();
          await expect(fb.locator('#webglFallbackHeading')).toHaveText('Starlit Pergola');
          await expect(fb.locator('.fallback-note-card')).toContainText('Sakura');
          await expect(fb.locator('.fallback-note-card')).toContainText('Lotus');
          await expect(fb.locator('.fallback-example-badge')).toContainText('Example preview');
          await expect(fb.locator('.fallback-example-note')).toContainText('Moonlit Garden rather than any saved or custom garden');

          // 4. Designer (with shared design hash) -> shows Example preview + keeps shared parameter summary visible
          const designerHash = encodeCustomFlowerShare({
               ...DEFAULT_CUSTOM_FLOWER,
               name: 'Starlight Lotus',
               petalCount: 16,
               layers: 3
          });
          await page.goto(`/Designer.html${designerHash}`, { waitUntil: 'load' });
          fb = page.locator('.webgl-fallback');
          await expect(fb).toBeVisible();
          await expect(fb).toHaveAttribute('data-scene-id', 'custom-flower');
          await expect(fb).toHaveAttribute('data-preview-state', 'loaded');
          await expect(fb.locator('#webglFallbackHeading')).toHaveText('Starlight Lotus');
          await expect(fb.locator('.fallback-note-card')).toContainText('16 petals');
          await expect(fb.locator('.fallback-example-badge')).toContainText('Example preview');
          await expect(page.locator('#designerPanel')).toHaveCount(0);

          // 5. Ambient -> shows Example preview cleanly without ambient control panel
          await page.goto('/Ambient.html', { waitUntil: 'load' });
          fb = page.locator('.webgl-fallback');
          await expect(fb).toBeVisible();
          await expect(fb).toHaveAttribute('data-scene-id', 'ambient');
          await expect(fb).toHaveAttribute('data-preview-state', 'loaded');
          await expect(fb.locator('.fallback-example-badge')).toContainText('Example preview');
          await expect(page.locator('#ambientPanel')).toHaveCount(0);

          // 6. Tour -> embedded stage displays current slide's flower preview without nested back links, Next advances slide preview
          await page.goto('/Tour.html', { waitUntil: 'load' });
          const stageFrame = page.frameLocator('#stage');
          const stageFb = stageFrame.locator('.webgl-fallback');
          await expect(stageFb).toBeVisible();
          await expect(stageFb).toHaveAttribute('data-scene-id', 'lily-bloom');
          await expect(stageFb).toHaveAttribute('data-preview-state', 'loaded');
          await expect(stageFb.locator('.fallback-exit')).toHaveCount(0);
          await expect(page.locator('#tourInfo')).toContainText('Still Tour 1 / 17');

          await page.locator('#nextBtn').click();
          await expect(stageFb).toHaveAttribute('data-scene-id', 'velvet-rose');
          await expect(stageFb).toHaveAttribute('data-preview-state', 'loaded');
          await expect(page.locator('#tourInfo')).toContainText('Still Tour 2 / 17');

          // 7. 2D Canvas index.html stays completely unaffected
          await page.goto('/index.html', { waitUntil: 'load' });
          await expect(page.locator('.webgl-fallback')).toHaveCount(0);
          await expect(page.locator('.card')).toHaveCount(17);

          expect(errors).toEqual([]);
     });

     test('broken preview image hides broken img, avoids false preview claims, and shows text + navigation fallback', async ({ page }) => {
          const pageErrors = [];
          page.on('pageerror', err => pageErrors.push(err.message));

          await page.route('**/assets/previews/*.webp', route => route.abort());
          await disableWebGL(page);

          await page.goto('/Sakura.html', { waitUntil: 'load' });
          const fb = page.locator('.webgl-fallback');
          await expect(fb).toBeVisible();
          await expect(fb).toHaveAttribute('data-preview-state', 'unavailable');
          await expect(fb.locator('img')).toHaveCount(0);
          await expect(fb.locator('.fallback-example-badge')).toHaveCount(0);
          await expect(fb.locator('#webglFallbackHeading')).toHaveText('Sakura Branch');
          await expect(fb.locator('.fallback-desc')).toContainText('five-petal blossoms');
          await expect(fb.locator('#fallbackStatusMessage')).not.toContainText('viewing a still preview');
          await expect(fb.locator('#fallbackStatusMessage')).toContainText('Preview image is unavailable');
          await expect(fb.locator('.fallback-exit')).toHaveAttribute('href', 'index.html');

          // Also confirm shared gift text survives cleanly even when Bouquet image fails to load
          await page.goto('/Bouquet.html#v=2&picks=rose:0&to=Lena&from=Max&note=Thinking+Of+You', { waitUntil: 'load' });
          await expect(fb).toHaveAttribute('data-preview-state', 'unavailable');
          await expect(fb.locator('img')).toHaveCount(0);
          await expect(fb.locator('.fallback-example-badge')).toHaveCount(0);
          await expect(fb.locator('.fallback-note-card')).toContainText('Thinking Of You');
          await expect(fb.locator('.fallback-exit')).toHaveAttribute('href', 'index.html');

          expect(pageErrors).toEqual([]);
     });

     test('shows fallback if shader compilation fails during GPU initialization without breaking runtime recovery', async ({ page }) => {
          const pageErrors = [];
          page.on('pageerror', err => pageErrors.push(err.message));

          await page.addInitScript(() => {
               const orig = HTMLCanvasElement.prototype.getContext;
               HTMLCanvasElement.prototype.getContext = function (type, attrs) {
                    const gl = orig.call(this, type, attrs);
                    if (gl && (type === 'webgl' || type === 'experimental-webgl')) {
                         gl.getShaderParameter = () => false;
                         gl.getShaderInfoLog = () => 'Simulated unsupported GPU shader failure';
                    }
                    return gl;
               };
          });

          await page.goto('/LilyBloom.html', { waitUntil: 'load' });
          const fb = page.locator('.webgl-fallback');
          await expect(fb).toBeVisible();
          await expect(fb).toHaveAttribute('data-scene-id', 'lily-bloom');
          await expect(fb).toHaveAttribute('data-preview-state', 'loaded');
          await expect(page.locator('#hud')).toHaveCount(0);
          expect(pageErrors).toEqual([]);
     });

     test('fallback is responsive without horizontal overflow on narrow mobile and passes WCAG 2.2 AA', async ({ page }) => {
          const errors = trackErrors(page);
          await disableWebGL(page);

          for (const width of [320, 360]) {
               await page.setViewportSize({ width, height: 740 });
               await page.goto('/Bouquet.html#v=2&picks=lily:1,rose:0&gift=1&to=Mia&from=Eli&note=Mobile+Bouquet+Wish', { waitUntil: 'load' });
               const fb = page.locator('.webgl-fallback');
               await expect(fb).toBeVisible();
               await expect(fb).toHaveAttribute('data-preview-state', 'loaded');

               const layout = await page.evaluate(() => ({
                    scrollW: document.documentElement.scrollWidth,
                    innerW: window.innerWidth,
                    exitRect: document.querySelector('.fallback-exit')?.getBoundingClientRect().toJSON()
               }));
               expect(layout.scrollW).toBeLessThanOrEqual(layout.innerW);
               expect(layout.exitRect.right).toBeLessThanOrEqual(layout.innerW + 1);
               expect(layout.exitRect.left).toBeGreaterThanOrEqual(0);
          }

          const axe = await new AxeBuilder({ page })
               .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
               .analyze();
          expect(axe.violations, JSON.stringify(axe.violations)).toEqual([]);
          expect(errors).toEqual([]);
     });

     test('with WebGL available, fallback stays hidden, preview assets are never requested, and normal controls work', async ({ page }) => {
          const errors = trackErrors(page);
          const previewRequests = [];
          page.on('request', req => {
               if (req.url().includes('/assets/previews/')) previewRequests.push(req.url());
          });

          for (const route of ['/LilyBloom.html', '/Bouquet.html', '/Garden.html', '/Designer.html', '/Ambient.html']) {
               await page.goto(route, { waitUntil: 'load' });
               await expect(page.locator('.webgl-fallback')).toHaveCount(0);
               await expect(page.locator('#gl')).toBeVisible();
               await expect(page.locator('#hud')).toBeVisible();
          }

          // Verify normal interactive controls still respond cleanly on LilyBloom.html
          await page.goto('/LilyBloom.html', { waitUntil: 'load' });
          await page.locator('#bloomRange').evaluate(el => {
               el.value = '1000';
               el.dispatchEvent(new Event('input', { bubbles: true }));
               el.dispatchEvent(new Event('change', { bubbles: true }));
          });
          await expect(page.locator('#stageLabel')).toHaveText('100%');
          await page.locator('#settingsBtn').click();
          await expect(page.locator('.settings-panel')).toHaveClass(/open/);

          expect(previewRequests).toEqual([]);
          expect(errors).toEqual([]);
     });
});
