import { defineConfig } from '@playwright/test';

const origin = 'http://localhost:' + (process.env.QUIZHUB_WEB_PORT || '5173');

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  use: {
    baseURL: origin,
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    url: origin,
    reuseExistingServer: false,
  },
});
