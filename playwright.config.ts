import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const windowsChrome =
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const bundled = process.env.DEMO_BROWSER === 'chromium';

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  workers: 3,
  timeout: 40_000,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel:
      !bundled && process.platform === 'win32' && existsSync(windowsChrome)
        ? 'chrome'
        : undefined,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
