import { expect, test } from '@playwright/test';
import { adminWith, envelope, installApiMocks, seedCredential } from './support/mock-backend';

const admin = { ...adminWith(), phone: '+201001001001' };

test.beforeEach(({ page }) => {
  seedCredential(page, admin);
  installApiMocks(page, admin);
});

test('profile keeps the draft on cancellation and saves the edited fields', async ({ page }) => {
  let savedName = '';
  await page.route('**/api/admin/v1/auth/update-info', async (route) => {
    savedName = route.request().postDataJSON().name;
    await route.fulfill(envelope({ ...admin, name: savedName }));
  });
  await page.goto('/profile');
  const name = page.locator('#profile-name');
  await expect(name).toHaveValue(admin.name);
  await name.fill('Updated fixture administrator');
  await page.locator('app-settings-tabs a[href="/profile/devices"]').press('Enter');
  const confirmation = page.locator('mat-dialog-container');
  await expect(confirmation).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(confirmation).toBeHidden();
  await expect(name).toHaveValue('Updated fixture administrator');
  await page.locator('app-profile button[type="submit"]').press('Enter');
  await expect.poll(() => savedName).toBe('Updated fixture administrator');
});

test('weak and mismatched passwords stay local, and a valid change clears the fields', async ({
  page,
}) => {
  let writes = 0;
  await page.route('**/api/admin/v1/me/change-password', async (route) => {
    writes++;
    await route.fulfill(envelope(null));
  });
  await page.goto('/profile/change-password');
  const form = page.locator('main form').filter({ has: page.locator('input[type="password"]') });
  const inputs = form.locator('input[type="password"]');
  await inputs.nth(0).fill('CurrentFixture91!');
  await inputs.nth(1).fill('weak');
  await inputs.nth(2).fill('mismatch');
  await form.locator('button[type="submit"]').press('Enter');
  await expect(form).toHaveClass(/ng-invalid/);
  expect(writes).toBe(0);
  await inputs.nth(1).fill('NewFixture91!');
  await inputs.nth(2).fill('NewFixture91!');
  await form.locator('button[type="submit"]').press('Enter');
  await expect(inputs.first()).toHaveValue('');
  expect(writes).toBe(1);
});

test('account closure restores focus on Escape and requires the exact username', async ({
  page,
}) => {
  let closed = false;
  await page.route('**/api/admin/v1/me/account', async (route) => {
    expect(route.request().method()).toBe('DELETE');
    closed = true;
    await route.fulfill(envelope(null));
  });
  await page.goto('/profile');
  await expect(page.locator('#profile-username')).toHaveValue(admin.username);
  const opener = page
    .locator('app-profile')
    .getByRole('button', { name: 'Close account', exact: true });
  await opener.press('Enter');
  const dialog = page.locator('mat-dialog-container');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await opener.press('Enter');
  const confirm = dialog.getByRole('button', { name: 'Close account', exact: true });
  await dialog.getByRole('textbox').fill(admin.username + 'x');
  await expect(confirm).toBeDisabled();
  expect(closed).toBe(false);
  await dialog.getByRole('textbox').fill(admin.username);
  await confirm.press('Enter');
  await expect(page).toHaveURL(/\/auth\/login/);
  expect(closed).toBe(true);
});
