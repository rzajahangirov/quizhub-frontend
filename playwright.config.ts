import { defineConfig } from '@playwright/test';

const existingOrigin = process.env.QUIZHUB_E2E_BASE_URL;
const origin = existingOrigin || 'http://localhost:' + (process.env.QUIZHUB_WEB_PORT || '5173');

export default defineConfig({
  testDir: './e2e',
  testIgnore: '*.mock.spec.ts',
  timeout: 60_000,
  use: {
    baseURL: origin,
    channel: process.env.CI ? undefined : 'chrome',
    trace: process.env.CI ? 'off' : 'retain-on-failure',
  },
  webServer: existingOrigin ? undefined : {
    command: 'npm run dev',
    url: origin,
    reuseExistingServer: false,
  },
});
