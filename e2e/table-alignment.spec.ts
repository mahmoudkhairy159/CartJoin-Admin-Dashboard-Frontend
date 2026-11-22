import { expect, test, type Locator } from '@playwright/test';

import { installApiMocks, paginated, seedCredential } from './support/mock-backend';

const names = [
  'دفاية كهربائية 1800 وات بجهاز تحكم ودرجات حرارة متعددة موديل MVR-1800 BL',
  'MVR-1800 BL دفاية كهربائية مزودة بإعدادات مختلفة للحرارة ومؤقت للتشغيل',
];

async function wrappedLineOffsets(title: Locator, direction: 'ltr' | 'rtl'): Promise<number[]> {
  return title.evaluate((cellTitle, dir) => {
    const name = cellTitle.querySelector('.app-media-cell__name')!;
    const bounds = cellTitle.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(name);
    const lines = new Map<number, { left: number; right: number }>();
    for (const rect of range.getClientRects()) {
      if (rect.top >= bounds.bottom) continue;
      const row = Math.round(rect.top);
      const line = lines.get(row);
      lines.set(row, {
        left: Math.min(line?.left ?? rect.left, rect.left),
        right: Math.max(line?.right ?? rect.right, rect.right),
      });
    }
    return [...lines.values()].map((line) =>
      dir === 'rtl' ? bounds.right - line.right : line.left - bounds.left,
    );
  }, direction);
}

test('aligns wrapped product names with the current language on desktop and mobile', async ({
  page,
}) => {
  seedCredential(page);
  installApiMocks(page);
  await page.route(/\/api\/admin\/v1\/product\/products(?:\?.*)?$/, (route) =>
    route.fulfill(
      paginated(
        names.map((name, index) => ({
          id: 18 - index,
          name,
          sku: `SKU-${18 - index}`,
          slug: `product-${18 - index}`,
          tenant_id: 7,
          type: 1,
          status: 1,
          image_url: null,
        })),
      ),
    ),
  );

  await page.goto('/products');
  await page.evaluate(() => document.fonts.ready);

  for (const direction of ['ltr', 'rtl'] as const) {
    await page.setViewportSize({ width: 1280, height: 800 });
    if (direction === 'rtl') {
      await page.getByTestId('language-toggle').click();
    }
    await expect(page.locator('html')).toHaveAttribute('dir', direction);
    await expect(page.getByTestId('language-toggle')).not.toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('th.mat-column-image .mat-sort-header-container')).toHaveCSS(
      'justify-content',
      'center',
    );
    await expect(page.locator('td.mat-column-id').first()).toHaveCSS('text-align', 'end');

    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 800 });
      const container = width === 1280 ? 'td.mat-column-name' : '.tagus-table-card';
      const titles = page.locator(`${container} .app-media-cell__title`);
      await expect(titles).toHaveCount(names.length);
      for (const title of await titles.all()) {
        await expect(title).toBeVisible();
        await expect(title.locator('.app-media-cell__name')).toHaveAttribute('dir', 'auto');
        const offsets = await wrappedLineOffsets(title, direction);
        expect(offsets.length).toBeGreaterThan(1);
        expect(Math.max(...offsets.map(Math.abs))).toBeLessThanOrEqual(2);
      }
    }
  }
});
