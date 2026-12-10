import { defineConfig, devices } from '@playwright/test';
// Dedicated review-only test: direct Vite process, no npm wrapper, no traces.
export default defineConfig({
  testDir: 'e2e',
  testMatch: ['cmyk-engine-proof.spec.ts','cmyk-dense-engine-proof.spec.ts'],
  timeout: 180_000,
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, baseURL: 'http://127.0.0.1:5174', trace: 'off', screenshot: 'off', video: 'off' },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5174 --strictPort --force',
    url: 'http://127.0.0.1:5174',
    reuseExistingServer: false,
    timeout: 120_000
  }
});
