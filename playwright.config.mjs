import { defineConfig } from '@playwright/test';
// En local, utilise Microsoft Edge ou Chrome déjà installés ; en CI : `npx playwright install chromium`.
const channel = process.env.CI ? undefined : (process.env.PW_CHANNEL || 'msedge');
export default defineConfig({
  testDir: 'e2e', testMatch: '*.spec.mjs', timeout: 40000, workers: 1, retries: 0,
  use: { baseURL: 'http://localhost:4200', channel, permissions: ['camera'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, locale: 'fr-FR', trace: 'retain-on-failure', actionTimeout: 15000 },
  webServer: { command: 'node e2e/server.mjs', url: 'http://localhost:4200/api/health', reuseExistingServer: false, timeout: 120000, stdout: 'ignore' }
});
