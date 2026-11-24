import { expect, test } from '@playwright/test';
import { adminWith, installApiMocks, paginated, seedCredential } from './support/mock-backend';

test('closing a row-menu confirmation returns keyboard focus to that row', async ({ page }) => {
  seedCredential(page);
  installApiMocks(page);
  const record = {
    ...adminWith({ id: 7, username: 'fixture-operator', name: 'Fixture Operator' }),
    role: { id: 3, name: 'Operators', permission_type: 2, permissions: [] },
    is_active: 1,
  };
  await page.route(/\/api\/admin\/v1\/admins(?:\?.*)?$/, (route) =>
    route.fulfill(paginated([record])),
  );
  await page.route(/\/api\/admin\/v1\/roles\/list-dropdown(?:\?.*)?$/, (route) =>
    route.fulfill(paginated([])),
  );
  await page.goto('/admins');
  const menu = page.locator('[data-testid="admin-row-menu-7"]:visible');
  await menu.press('Enter');
  await page.getByRole('menuitem', { name: /delete/i }).press('Enter');
  const dialog = page.locator('mat-dialog-container');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(menu).toBeFocused();
});
