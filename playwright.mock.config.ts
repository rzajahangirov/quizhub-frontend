import { defineConfig } from '@playwright/test';

const port = process.env.QUIZHUB_WEB_PORT || '5184';
const origin = 'http://localhost:' + port;

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.mock.spec.ts',
  use: { baseURL: origin, channel: process.env.CI ? undefined : 'chrome', viewport: { width: 360, height: 800 } },
  webServer: {
    command: 'npm run dev',
    url: origin,
    reuseExistingServer: false,
    env: { QUIZHUB_WEB_PORT: port, VITE_PRODUCT_V2_MOCK: 'true' },
  },
});
