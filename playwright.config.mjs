import { defineConfig, devices } from '@playwright/test';

const externalUrl = process.env.E2E_BASE_URL;
const chromiumArgs = [
     '--use-gl=angle',
     '--use-angle=swiftshader',
     '--enable-webgl',
     '--ignore-gpu-blocklist'
];

export default defineConfig({
     testDir: './tests/e2e',
     timeout: 65_000,
     fullyParallel: true,
     forbidOnly: !!process.env.CI,
     retries: process.env.CI ? 1 : 0,
     workers: 2,
     reporter: [['list']],
     use: {
          baseURL: externalUrl || 'http://127.0.0.1:4173',
          headless: true,
          trace: 'on-first-retry'
     },
     projects: [
          {
               name: 'chromium',
               use: {
                    ...devices['Desktop Chrome'],
                    channel: process.env.PW_CHANNEL || (process.env.CI ? undefined : 'chrome'),
                    viewport: { width: 1280, height: 800 },
                    launchOptions: { args: chromiumArgs }
               }
          },
          {
               name: 'firefox',
               testMatch: /cross-browser\.spec\.js/,
               use: {
                    ...devices['Desktop Firefox'],
                    viewport: { width: 1280, height: 800 },
                    launchOptions: {
                         firefoxUserPrefs: {
                              'webgl.force-enabled': true,
                              'webgl.disabled': false
                         }
                    }
               }
          },
          {
               name: 'webkit',
               testMatch: /cross-browser\.spec\.js/,
               use: {
                    ...devices['Desktop Safari'],
                    viewport: { width: 1280, height: 800 }
               }
          },
          {
               name: 'mobile-chromium',
               testMatch: /cross-browser\.spec\.js/,
               use: {
                    ...devices['Pixel 5'],
                    channel: process.env.PW_CHANNEL || (process.env.CI ? undefined : 'chrome'),
                    launchOptions: { args: chromiumArgs }
               }
          }
     ],
     ...(externalUrl ? {} : {
          webServer: {
               command: 'node scripts/dev-server.mjs',
               url: 'http://127.0.0.1:4173/',
               reuseExistingServer: !process.env.CI,
               timeout: 15_000,
               env: { PORT: '4173' }
          }
     })
});
