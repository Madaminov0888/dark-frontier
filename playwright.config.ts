import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:8787';

// Runs against the production build served by the Worker, so run `pnpm build` first.
export default defineConfig({
  testDir: 'apps/mini-app/e2e',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // Tables are drawn without a graphics card here. Two tests at once starve each other of processor time.
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'off', screenshot: 'only-on-failure' },
  projects: [{ name: 'mobile-chromium', use: { ...devices['Pixel 7'] } }],
  webServer: {
    command: 'pnpm --filter @dark-frontier/worker dev',
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
  },
});
