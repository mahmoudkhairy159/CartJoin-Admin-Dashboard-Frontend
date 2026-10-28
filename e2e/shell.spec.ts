import { expect, test } from '@playwright/test';

import { adminWith, installApiMocks, paginated, seedCredential } from './support/mock-backend';

test.describe('authenticated shell', () => {
  test('renders the tenants list from a mocked page, including server paging chrome', async ({
    page,
  }) => {
    seedCredential(page);
    installApiMocks(page);
    await page.route('**/api/admin/v1/tenants/list-dropdown*', (route) =>
      route.fulfill(paginated([])),
    );
    // `*` rather than `?**`: the first page load requests the bare
    // collection URL without a query string.
    await page.route('**/api/admin/v1/tenants*', (route) =>
      route.fulfill(
        paginated([
          { id: 7, name: 'Acme Store', is_active: 1 },
          { id: 9, name: 'Globex', is_active: 0 },
        ]),
      ),
    );

    await page.goto('/tenants');

    // The row renders the name in a link (desktop table) plus an avatar span,
    // so target the link role rather than bare text.
    await expect(page.getByRole('link', { name: 'Acme Store', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Globex', exact: true })).toBeVisible();
  });

  test('a route gated on a permission the admin lacks redirects to /forbidden', async ({
    page,
  }) => {
    seedCredential(page);
    // CUSTOM role with an empty permission list — the permissionGuard must
    // bounce every permission-gated route.
    installApiMocks(page, adminWith({ role: { permission_type: 2, permissions: [] } }));

    await page.goto('/tenants');

    await expect(page).toHaveURL(/\/forbidden/);
  });

  test('the not-found wildcard renders for an unknown path', async ({ page }) => {
    seedCredential(page);
    installApiMocks(page);

    await page.goto('/definitely-not-a-route');

    await expect(page).toHaveURL(/\/definitely-not-a-route/);
    await expect(page.getByText(/not found/i).first()).toBeVisible();
  });
});
