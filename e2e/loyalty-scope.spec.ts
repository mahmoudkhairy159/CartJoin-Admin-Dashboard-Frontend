import { expect, test } from '@playwright/test';
import { envelope, installApiMocks, paginated, seedCredential } from './support/mock-backend';

test('keeps the confirmed store through reconciliation and risk-alert navigation', async ({
  page,
}) => {
  seedCredential(page);
  installApiMocks(page);
  const submissions: unknown[] = [];
  await page.route('**/api/admin/v1/tenants/**', (route) =>
    route.fulfill(paginated([{ id: 7, name: 'Cedar Studio' }])),
  );
  await page.route('**/api/admin/v1/loyalty/reconciliation', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    submissions.push(route.request().postDataJSON());
    await route.fulfill(
      envelope(
        {
          tenants_queued: 1,
          jobs: [{ tenant_id: 7, tenant_name: 'Cedar Studio', job_id: 'queued-7' }],
        },
        202,
      ),
    );
  });
  await page.goto('/loyalty/reconciliation?tenantId=7');
  const run = page.getByTestId('loyalty-reconciliation-run');
  await expect(run).toBeEnabled();
  for (const direction of ['ltr', 'rtl']) {
    await page.setViewportSize({ width: 1280, height: 900 });
    if (direction === 'rtl') await page.getByTestId('language-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('dir', direction);
    await expect(page.getByTestId('language-toggle')).not.toHaveAttribute('aria-busy', 'true');
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(run).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ),
        )
        .toBeLessThanOrEqual(0);
    }
  }

  await page.setViewportSize({ width: 390, height: 850 });
  await run.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(submissions).toEqual([]);
  await run.click();
  await dialog.locator('mat-dialog-actions .action-button--primary').click();
  await expect(page.getByTestId('loyalty-reconciliation-summary')).toBeVisible();
  expect(submissions).toEqual([{ tenant_id: 7 }]);
  await expect(page.getByTestId('loyalty-reconciliation-view-alerts')).toHaveAttribute(
    'href',
    /\/loyalty\/risk-alerts\?tenantId=7$/,
  );
});
