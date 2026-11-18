import { expect, test } from '@playwright/test';

import {
  adminWith,
  envelope,
  installApiMocks,
  loginResponse,
  validationError,
} from './support/mock-backend';

test.describe('authentication', () => {
  test('an unauthenticated visit to the dashboard is redirected to the login screen', async ({
    page,
  }) => {
    installApiMocks(page);

    await page.goto('/');

    await expect(page).toHaveURL(/\/auth\/login/);
    await expect(page.getByLabel(/phone number or email/i)).toBeVisible();
  });

  test('a successful login lands on the dashboard with the admin signed in', async ({ page }) => {
    const admin = adminWith();
    installApiMocks(page);
    await page.route('**/api/admin/v1/auth/login', (route) => route.fulfill(loginResponse(admin)));

    await page.goto('/auth/login');
    await page.getByLabel(/phone number or email/i).fill('e2e-admin');
    await page.getByRole('textbox', { name: 'Password' }).fill('secret-password');
    await page.getByRole('button', { name: /sign in|login/i }).click();

    await expect(page).not.toHaveURL(/\/auth\/login/);
    await expect(page.locator('app-dashboard-layout').first()).toBeVisible();
  });

  test('invalid credentials surface the mapped message inline instead of navigating', async ({
    page,
  }) => {
    installApiMocks(page);
    await page.route('**/api/admin/v1/auth/login', (route) =>
      route.fulfill(envelope(null, 401, 'These credentials do not match our records.')),
    );

    await page.goto('/auth/login');
    await page.getByLabel(/phone number or email/i).fill('e2e-admin');
    await page.getByRole('textbox', { name: 'Password' }).fill('wrong-password');
    await page.getByRole('button', { name: /sign in|login/i }).click();

    // A 401 is translated to the `auth.login.errors.invalid` fallback, not the
    // raw backend message.
    await expect(page).toHaveURL(/\/auth\/login/);
    await expect(page.getByText(/identity or password is incorrect/i)).toBeVisible();
  });

  test('a 422 validation response maps onto the offending fields', async ({ page }) => {
    installApiMocks(page);
    await page.route('**/api/admin/v1/auth/login', (route) =>
      route.fulfill(validationError({ password: ['The password is too short.'] })),
    );

    await page.goto('/auth/login');
    // Both fields filled so client-side `required` passes and the request
    // actually reaches the (mocked) API.
    await page.getByLabel(/phone number or email/i).fill('e2e-admin');
    await page.getByRole('textbox', { name: 'Password' }).fill('wrong-password');
    await page.getByRole('button', { name: /sign in|login/i }).click();

    await expect(page.getByText(/the password is too short/i)).toBeVisible();
  });
});
