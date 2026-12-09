import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

function trackRuntimeAndCspErrors(page) {
     const errors = [];
     page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
     page.on('console', msg => {
          if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
     });
     return errors;
}

const CORE_ROUTES = [
     { name: 'Gallery', url: '/index.html' },
     { name: 'Stargazer Lily', url: '/LilyBloom.html' },
     { name: 'Bouquet Creator', url: '/Bouquet.html' },
     { name: 'My Garden', url: '/Garden.html' },
     { name: 'Flower Designer', url: '/Designer.html' },
     { name: 'Botanical Tour', url: '/Tour.html' },
     { name: 'Ambient Wallpaper', url: '/Ambient.html' }
];

test.describe('Phase 4: Accessibility (axe-core), Focus Trap, Corrupted Storage & Security', () => {
     for (const rt of CORE_ROUTES) {
          test(`axe WCAG 2.2 AA scan + zero CSP/console errors on ${rt.name}`, async ({ page }) => {
               const errors = trackRuntimeAndCspErrors(page);
               await page.goto(rt.url, { waitUntil: 'load' });
               await page.waitForTimeout(250);

               const results = await new AxeBuilder({ page })
                    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
                    .analyze();

               expect(results.violations, `Axe violations on ${rt.url}: ${JSON.stringify(results.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, msg: v.help })))}`).toEqual([]);
               expect(errors).toEqual([]);
          });
     }

     test('open Settings dialog satisfies axe WCAG 2.2 AA rules cleanly', async ({ page }) => {
          const errors = trackRuntimeAndCspErrors(page);
          await page.goto('/LilyBloom.html', { waitUntil: 'load' });
          await page.locator('#settingsBtn').click();
          await expect(page.locator('.settings-panel')).toHaveClass(/open/);
          const results = await new AxeBuilder({ page })
               .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
               .analyze();
          expect(results.violations, `Axe violations with Settings open: ${JSON.stringify(results.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, msg: v.help })))}`).toEqual([]);
          expect(errors).toEqual([]);
     });

     test('modal dialogs trap Tab focus and restore focus to trigger on Escape', async ({ page }) => {
          const errors = trackRuntimeAndCspErrors(page);
          await page.goto('/LilyBloom.html');

          const settingsBtn = page.locator('#settingsBtn');
          await settingsBtn.focus();
          await settingsBtn.click();

          await expect(page.locator('.settings-panel')).toHaveClass(/open/);
          await expect(page.locator('#closeSetBtn')).toBeFocused();

          // Tabbing backwards (Shift+Tab) from first focusable element inside modal must stay inside modal
          await page.keyboard.press('Shift+Tab');
          const stillInsideAfterBack = await page.evaluate(() => {
               const panel = document.querySelector('.settings-panel');
               return Boolean(panel && panel.contains(document.activeElement));
          });
          expect(stillInsideAfterBack).toBe(true);

          // Escape closes modal and restores focus cleanly to #settingsBtn
          await page.keyboard.press('Escape');
          await expect(page.locator('.settings-panel')).not.toHaveClass(/open/);
          await expect(settingsBtn).toBeFocused();
          expect(errors).toEqual([]);
     });

     test('corrupted localStorage triggers visible non-destructive warning and allows Raw Recovery export', async ({ page }) => {
          const corruptBlob = '{broken_gardens_json: [1,2';
          await page.addInitScript((raw) => {
               localStorage.setItem('nh_gardens_v1', raw);
          }, corruptBlob);

          await page.goto('/Garden.html');
          await expect(page.locator('.toast')).toContainText('Raw Recovery');
          // Verify original raw unparseable string in localStorage was NOT overwritten
          const intact = await page.evaluate(() => localStorage.getItem('nh_gardens_v1'));
          expect(intact).toBe(corruptBlob);

          await page.locator('#settingsBtn').click();
          await expect(page.locator('#recoverRawBtn')).toBeVisible();
          const [dl] = await Promise.all([
               page.waitForEvent('download'),
               page.locator('#recoverRawBtn').click()
          ]);
          expect(dl.suggestedFilename()).toContain('nocturne-corrupt-raw-recovery');
     });
});
