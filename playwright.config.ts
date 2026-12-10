import { defineConfig } from '@playwright/test';

const browserName = (process.env.E2E_BROWSER as 'chromium' | 'firefox' | 'webkit') || 'firefox';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60000,
  reporter: [['list']],
  webServer: {
    command: 'npx tsx server/src/scripts/e2eServer.ts',
    url: 'http://localhost:5055/api/v1/health',
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
  use: {
    browserName,
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5055',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
