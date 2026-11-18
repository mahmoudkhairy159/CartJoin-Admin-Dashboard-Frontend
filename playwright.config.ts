import { defineConfig, devices } from '@playwright/test';

/**
 * Browser-level smoke tests. The suite runs against `ng serve` (development
 * configuration) and intercepts every `/api/admin/v1/**` call at the network
 * layer (see `e2e/support/mock-backend.ts`), so no real backend — and no real
 * credentials — is ever involved. Only flows that need a real browser to prove
 * something unit/component tests cannot (guard redirects, the full login
 * round-trip, permission-gated routing) belong here; everything else lives in
 * the Vitest suites.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4200',
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.DASHBOARD_E2E_URL
    ? undefined
    : {
        command: 'npm start -- --port 4200',
        url: 'http://localhost:4200',
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
});
