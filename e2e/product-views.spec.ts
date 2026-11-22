import { expect, test, type Page } from '@playwright/test';
import { installApiMocks, paginated, seedCredential } from './support/mock-backend';

async function mockProducts(page: Page): Promise<void> {
  seedCredential(page);
  installApiMocks(page);
  await page.route(/\/api\/admin\/v1\/product\/products(?:\?.*)?$/, (route) => {
    const search = new URL(route.request().url()).searchParams.get('search');
    const rows =
      search === 'Orbital'
        ? [{ id: 12, name: 'Orbital Phone', tenant_id: 7, type: 1, status: 2 }]
        : [];
    return route.fulfill(paginated(rows));
  });
}

async function openSavedViews(page: Page) {
  const views = page.locator('cj-saved-views');
  await views.locator('summary').click();
  await expect(views.getByRole('textbox')).toBeVisible();
  return views;
}

test('captures the current search and cancels queued search when restoring', async ({ page }) => {
  await mockProducts(page);
  await page.goto('/products?page=2&search=Previous&status=2&sortBy=id&sortDirection=asc');
  const search = page.locator('app-product-list .filter-bar__search-input');
  const views = await openSavedViews(page);
  await views.getByRole('textbox', { name: 'View name' }).fill('Latest products');

  const save = views.getByRole('button', { name: 'Save current view' });
  await save.evaluate((button) => {
    const search = document.querySelector<HTMLInputElement>(
      'app-product-list .filter-bar__search-input',
    )!;
    search.value = 'Orbital';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    button.click();
  });
  await expect(views.getByRole('button', { name: 'Latest products', exact: true })).toBeVisible();

  await page.goto('/products?page=2&search=Other');
  await openSavedViews(page);
  await page.clock.install();
  const changedSearches: Array<string | null> = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/product/products'))
      changedSearches.push(url.searchParams.get('search'));
  });

  const restoredRequest = page.waitForRequest((request) => {
    const url = new URL(request.url());
    const query = url.searchParams;
    return (
      url.pathname.endsWith('/product/products') &&
      query.get('search') === 'Orbital' &&
      query.get('status') === '2' &&
      query.get('sortBy') === 'id' &&
      query.get('sortDirection') === 'asc' &&
      query.get('page') === '1'
    );
  });
  await views.getByRole('button', { name: 'Latest products', exact: true }).evaluate((button) => {
    const search = document.querySelector<HTMLInputElement>(
      'app-product-list .filter-bar__search-input',
    )!;
    search.value = 'Unwanted pending search';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    button.click();
  });
  await page.clock.runFor(400);
  await restoredRequest;

  await expect(search).toHaveValue('Orbital');
  await expect(page.getByRole('link', { name: 'Orbital Phone', exact: true })).toBeVisible();
  expect(changedSearches).not.toContain('Unwanted pending search');
});

test('keeps saved views synchronized across tabs and retains previous views', async ({
  page,
  context,
}) => {
  await mockProducts(page);
  await page.addInitScript(() => {
    const scopeKey = 'cartjoin.views.admin.products.1.all';
    if (!localStorage.getItem(scopeKey)) {
      localStorage.setItem(
        scopeKey,
        JSON.stringify([
          { name: 'Previous release view', filters: { search: 'Previous' }, sort: null },
        ]),
      );
    }
  });

  const secondTab = await context.newPage();
  await mockProducts(secondTab);
  await Promise.all([
    page.goto('/products?search=First'),
    secondTab.goto('/products?search=Second'),
  ]);
  const firstMenu = await openSavedViews(page);
  const secondMenu = await openSavedViews(secondTab);
  for (const menu of [firstMenu, secondMenu]) {
    await expect(
      menu.getByRole('button', { name: 'Previous release view', exact: true }),
    ).toBeVisible();
  }

  await firstMenu.getByRole('textbox').fill('First tab view');
  await secondMenu.getByRole('textbox').fill('Second tab view');
  await Promise.all([
    firstMenu.getByRole('button', { name: 'Save current view' }).click(),
    secondMenu.getByRole('button', { name: 'Save current view' }).click(),
  ]);
  for (const menu of [firstMenu, secondMenu]) {
    await expect(menu.getByRole('button', { name: 'First tab view', exact: true })).toBeVisible();
    await expect(menu.getByRole('button', { name: 'Second tab view', exact: true })).toBeVisible();
  }

  await secondMenu.getByRole('button', { name: 'Remove Previous release view' }).click();
  await expect(
    firstMenu.getByRole('button', { name: 'Previous release view', exact: true }),
  ).toHaveCount(0);
  await page.reload();
  const reloadedMenu = await openSavedViews(page);
  await expect(
    reloadedMenu.getByRole('button', { name: 'Previous release view', exact: true }),
  ).toHaveCount(0);
  await expect(
    reloadedMenu.getByRole('button', { name: 'First tab view', exact: true }),
  ).toBeVisible();
  await expect(
    reloadedMenu.getByRole('button', { name: 'Second tab view', exact: true }),
  ).toBeVisible();
});

test('keeps the Arabic Saved Views controls inside a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await mockProducts(page);
  await page.addInitScript(() => localStorage.setItem('ui.language', JSON.stringify('ar')));
  await page.goto('/products');

  const views = page.locator('cj-saved-views');
  const trigger = views.locator('summary');
  await expect(trigger).toHaveText('طرق العرض المحفوظة');
  await trigger.press('Enter');
  const bounds = await views.locator('.menu').boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);

  const name = views.getByRole('textbox');
  await name.fill('منتجاتي');
  await name.press('Enter');
  await expect(views.getByRole('button', { name: 'منتجاتي', exact: true })).toBeVisible();
  await name.evaluate((input) => {
    const summary = input.closest('details')!.querySelector('summary')!;
    (input as HTMLInputElement).value = 'مسودة';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    summary.click();
  });
  await expect(name).toHaveValue('');
  await name.press('Escape');
  await expect(name).toBeHidden();
  await expect(trigger).toBeFocused();
});
