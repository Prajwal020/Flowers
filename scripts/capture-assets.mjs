import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createStaticServer } from './dev-server.mjs';

const ROOT = process.cwd();
fs.mkdirSync(path.join(ROOT, 'assets', 'screenshots'), { recursive: true });

const server = createStaticServer(ROOT);
const port = await new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({
     channel: process.env.CI ? undefined : 'chrome',
     headless: true,
     args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
});

try {
     const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
     const page = await ctx.newPage();

     await page.goto(`${base}/index.html`);
     await page.waitForTimeout(700);
     await page.screenshot({ path: path.join(ROOT, 'assets', 'screenshots', 'gallery.png') });

     await page.goto(`${base}/LilyBloom.html`);
     await page.locator('#bloomRange').evaluate(el => {
          el.value = '1000';
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
     });
     await page.waitForTimeout(300);
     await page.screenshot({ path: path.join(ROOT, 'assets', 'screenshots', 'lily.png') });

     await page.setViewportSize({ width: 1200, height: 630 });
     await page.evaluate(() => {
          const hud = document.getElementById('hud');
          if (hud) hud.style.display = 'none';
          const plate = document.createElement('div');
          plate.style.cssText = 'position:fixed;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:flex-end;padding:42px 54px;background:linear-gradient(180deg,transparent 50%,rgba(6,6,11,0.88) 100%);font-family:Georgia,serif;color:#f4efe8;';
          const ey = document.createElement('div');
          ey.textContent = 'NOCTURNE HERBARIUM · WEBGL POINT-LINE BOTANICAL ART';
          ey.style.cssText = 'font-family:system-ui,sans-serif;font-size:13px;letter-spacing:0.26em;color:rgba(244,239,232,0.68);margin-bottom:8px;';
          const h = document.createElement('div');
          h.textContent = '17 Living Procedural Blooms · Garden · Custom Studio';
          h.style.cssText = 'font-size:38px;font-weight:300;letter-spacing:0.02em;';
          plate.append(ey, h);
          document.body.appendChild(plate);
     });
     await page.waitForTimeout(250);
     await page.screenshot({ path: path.join(ROOT, 'assets', 'og-preview.png') });

     await page.setViewportSize({ width: 1280, height: 800 });
     await page.goto(`${base}/Bouquet.html#v=2&picks=rose:0,lily:1,sakura:0&arr=heart&mood=natural&note=Nocturnal+Gift`);
     await page.locator('#bloomRange').evaluate(el => {
          el.value = '1000';
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
     });
     await page.waitForTimeout(450);
     await page.screenshot({ path: path.join(ROOT, 'assets', 'screenshots', 'bouquet.png') });

     await page.goto(`${base}/Garden.html`);
     await page.locator('#bloomRange').evaluate(el => {
          el.value = '1000';
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
     });
     await page.waitForTimeout(450);
     await page.screenshot({ path: path.join(ROOT, 'assets', 'screenshots', 'garden.png') });

     await page.goto(`${base}/Designer.html`);
     await page.locator('#bloomRange').evaluate(el => {
          el.value = '1000';
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
     });
     await page.waitForTimeout(450);
     await page.screenshot({ path: path.join(ROOT, 'assets', 'screenshots', 'designer.png') });

     const svgData = fs.readFileSync(path.join(ROOT, 'favicon.svg'), 'utf8');
     for (const size of [192, 512]) {
          await page.setViewportSize({ width: size, height: size });
          await page.setContent('<!doctype html><html><body style="margin:0;background:#06060b;display:grid;place-items:center;width:100vw;height:100vh;"></body></html>');
          await page.evaluate((raw) => {
               const img = document.createElement('img');
               img.src = `data:image/svg+xml;utf8,${encodeURIComponent(raw)}`;
               img.style.cssText = 'width:84%;height:84%;object-fit:contain;';
               document.body.appendChild(img);
          }, svgData);
          await page.waitForTimeout(100);
          await page.screenshot({ path: path.join(ROOT, 'assets', `icon-${size}.png`) });
     }

     await ctx.close();
     console.log('Generated OG preview, PWA icons (192/512), and 5 app screenshots under assets/.');
} finally {
     await browser.close();
     server.closeAllConnections?.();
     server.close();
     process.exit(0);
}
