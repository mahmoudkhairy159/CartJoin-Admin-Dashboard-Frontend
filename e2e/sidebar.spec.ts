import { expect, test } from '@playwright/test';

import { installApiMocks, paginated, seedCredential } from './support/mock-backend';

const layouts = [
  {
    name: 'Arabic desktop',
    language: 'ar',
    direction: 'rtl',
    appearance: 'light',
    width: 1440,
    mobile: false,
    orders: 'الطلبات',
    finance: 'المالية',
    toggle: 'إظهار/إخفاء الشريط الجانبي',
  },
  {
    name: 'English desktop',
    language: 'en',
    direction: 'ltr',
    appearance: 'dark',
    width: 1440,
    mobile: false,
    orders: 'Orders',
    finance: 'Finance',
    toggle: 'Toggle sidebar',
  },
  {
    name: 'Arabic mobile with reduced motion',
    language: 'ar',
    direction: 'rtl',
    appearance: 'dark',
    width: 390,
    mobile: true,
    orders: 'الطلبات',
    finance: 'المالية',
    toggle: 'إظهار/إخفاء الشريط الجانبي',
  },
];

for (const layout of layouts) {
  test.describe(layout.name, () => {
    test.use({
      viewport: { width: layout.width, height: 800 },
      hasTouch: layout.mobile,
      reducedMotion: layout.mobile ? 'reduce' : 'no-preference',
    });

    test('clips an open submenu when its parent closes', async ({ page }) => {
      seedCredential(page);
      installApiMocks(page);
      await page.route('**/api/admin/v1/shipments?*', (route) => route.fulfill(paginated([])));
      await page.addInitScript(
        ({ language, appearance }) => {
          localStorage.setItem('ui.language', JSON.stringify(language));
          localStorage.setItem('ui.theme', JSON.stringify({ appearance }));
        },
        { language: layout.language, appearance: layout.appearance },
      );

      await page.goto('/shipments');
      await expect(page.locator('html')).toHaveAttribute('dir', layout.direction);
      if (layout.mobile) {
        await page.locator('app-header').getByRole('button', { name: layout.toggle }).tap();
      }

      const sidebar = page.locator('#app-sidebar-panel');
      const orders = sidebar.getByRole('button', { name: layout.orders, exact: true });
      const finance = sidebar.getByRole('button', { name: layout.finance, exact: true });
      const shipments = sidebar.locator('a.sidemenu-link[href="/shipments"]');

      await expect(orders).toHaveAttribute('aria-expanded', 'true');
      await expect(shipments).toHaveAttribute('aria-current', 'page');
      await shipments.scrollIntoViewIfNeeded();
      await expect(shipments).toBeInViewport();

      if (layout.mobile) {
        await orders.tap();
      } else {
        await orders.press('Enter');
      }
      await expect(orders).toHaveAttribute('aria-expanded', 'false');
      await finance.click();
      await expect(finance).toHaveAttribute('aria-expanded', 'true');
      await expect(shipments).not.toBeInViewport();

      if (layout.mobile) {
        await orders.tap();
      } else {
        await orders.press('Enter');
        await expect(orders).toHaveCSS('outline-style', 'solid');
        await expect(orders).toHaveCSS('outline-offset', '-2px');
      }
      await shipments.scrollIntoViewIfNeeded();
      await expect(shipments).toBeInViewport();
    });
  });
}

test('keeps the rail preference separate and restores focus after an interrupted drawer entrance', async ({
  page,
}) => {
  seedCredential(page);
  installApiMocks(page);
  await page.route('**/api/admin/v1/shipments?*', (route) => route.fulfill(paginated([])));
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto('/shipments');
  const toggle = page.locator('#header-sidebar-toggle');
  const panel = page.locator('#app-sidebar-panel');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.setViewportSize({ width: 375, height: 667 });
  await expect(toggle).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toBeHidden();

  await toggle.press('Enter');
  await expect(panel.locator('.sidebar-close')).toBeFocused();
  await expect(page.locator('html')).toHaveCSS('overflow-y', 'hidden');
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(panel).toBeHidden();
  await expect(page.locator('html')).not.toHaveCSS('overflow-y', 'hidden');

  await page.setViewportSize({ width: 1440, height: 800 });
  await expect(toggle).not.toHaveAttribute('aria-haspopup', 'dialog');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toBeVisible();
});
