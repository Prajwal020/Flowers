import { defineConfig } from '@playwright/test';

const externalUrl = process.env.E2E_BASE_URL;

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
          channel: process.env.PW_CHANNEL || (process.env.CI ? undefined : 'chrome'),
          headless: true,
          launchOptions: {
               args: [
                    '--use-gl=angle',
                    '--use-angle=swiftshader',
                    '--enable-webgl',
                    '--ignore-gpu-blocklist'
               ]
          },
          trace: 'on-first-retry'
     },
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
