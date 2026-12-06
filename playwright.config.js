import { defineConfig, devices } from '@playwright/test';
/** 端對端煙霧測試：跑在 Vite 開發伺服器上，只用 Chromium。 */
export default defineConfig({
    testDir: 'e2e',
    timeout: 60_000,
    fullyParallel: false,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? 'github' : 'list',
    use: { baseURL: 'http://localhost:5174', trace: 'off' },
    webServer: { command: 'npx vite --port 5174 --strictPort', url: 'http://localhost:5174', reuseExistingServer: !process.env.CI, timeout: 120_000 },
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /responsive/ },
        { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /responsive/ },
    ],
});
