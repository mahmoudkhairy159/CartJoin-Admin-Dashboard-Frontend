import { expect, test } from '@playwright/test';
import { envelope, installApiMocks, seedCredential } from './support/mock-backend';

test('the dashboard renders the revenue trend with the browser chart engine', async ({ page }) => {
  seedCredential(page);
  installApiMocks(page);
  await page.route('**/dashboard/widgets/**', async (route) => {
    const key = new URL(route.request().url()).pathname.split('/').pop();
    const points = [
      { bucket: '2026-11-17', revenue: '50.00', orders: 1 },
      { bucket: '2026-11-18', revenue: '120.00', orders: 3 },
    ];
    await route.fulfill(
      envelope({
        key,
        period: '7d',
        available: key === 'orders_trend',
        data: key === 'orders_trend' ? { granularity: 'day', points } : {},
      }),
    );
  });
  await page.goto('/dashboard');
  const css = page.locator('link#dashboard-chrome');
  await expect(css).toHaveAttribute('href', /dashboard-chrome\.css/);
  await expect(page.locator('.sidebar-area').first()).toHaveCSS('position', 'fixed');
  await expect(
    page.getByTestId('dashboard-chart-trend').locator('svg.apexcharts-svg'),
  ).toBeVisible();
});
