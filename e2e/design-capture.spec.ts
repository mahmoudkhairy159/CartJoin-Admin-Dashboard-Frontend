import { expect, test, type Page } from '@playwright/test';

import {
  MockAdmin,
  adminWith,
  envelope,
  installApiMocks,
  paginated,
  seedCredential,
} from './support/mock-backend';

/**
 * Design-review capture harness (visual QA, not a functional test).
 *
 * One invocation captures one (state, theme, direction, viewport) combination
 * across every route in ROUTES, writing full-page screenshots to
 * design-audit/<CAP_OUT|before>/. Drive it from the CLI, e.g.:
 *
 *   CAP_STATE=ready CAP_THEME=light CAP_DIR=ltr CAP_WIDTH=1440 \
 *   npx playwright test e2e/design-capture.spec.ts
 *
 * States: ready | empty | error | loading | forbidden | validation.
 * Screenshots are captured with reduced motion and after fonts settle so
 * before/after pairs stay deterministic. Only mocked data ever renders.
 * Ready includes sample revenue and wallet totals. Other lists start empty.
 */

const ROUTES = [
  '/dashboard',
  '/tenants',
  '/users',
  '/admins',
  '/roles',
  '/vendors',
  '/products',
  '/categories',
  '/brands',
  '/banners',
  '/coupons',
  '/flash-sales',
  '/orders',
  '/payments',
  '/refunds',
  '/returns',
  '/shipments',
  '/invoices',
  '/reports/revenue',
  '/wallet',
  '/webhooks',
  '/coupons/new',
  '/banners/new',
  '/flash-sales/5/edit',
];

const STATE = process.env.CAP_STATE ?? 'ready';
const THEME = process.env.CAP_THEME ?? 'light';
const DIR = process.env.CAP_DIR ?? 'ltr';
const WIDTH = Number(process.env.CAP_WIDTH ?? 1440);
const OUT = process.env.CAP_OUT ?? 'before';

const PAGED = new Set([
  'tenants',
  'users',
  'admins',
  'roles',
  'vendors',
  'product/products',
  'category/categories',
  'brands',
  'banners',
  'coupons',
  'flash-sales',
  'orders',
  'payments',
  'refunds',
  'returns',
  'shipments',
  'invoices',
  'webhooks',
  'me/notifications',
  'wallet/reconciliation-cases',
  'currencies',
  'tenants/list-dropdown',
  'currencies/list-dropdown',
  'category/categories/list-dropdown',
]);

function runtimeErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (
      STATE !== 'error' &&
      response.status() >= 500 &&
      response.url().includes('/api/admin/v1/')
    ) {
      errors.push(`Unexpected ${response.status()} from ${response.url()}`);
    }
  });
  page.on('console', (message) => {
    // Angular can report an exception via its global error handler instead of window.onerror.
    if (
      message.type() === 'error' &&
      /(?:TypeError|ReferenceError|RangeError|SyntaxError):/.test(message.text())
    ) {
      errors.push(message.text());
    }
  });
  return errors;
}

async function installStateMocks(page: Page, admin: MockAdmin): Promise<void> {
  installApiMocks(page, admin);
  // The flash-sale edit form needs a record.
  await page.route('**/api/admin/v1/flash-sales/5', (route) =>
    route.fulfill(
      envelope({
        id: 5,
        tenant_id: 6,
        name: 'Weekend Beauty Flash',
        slug: 'weekend-beauty-flash',
        description: 'Beauty favorites.',
        status: 1,
        starts_at: '2026-10-17T20:09:00+00:00',
        ends_at: '2026-10-18T19:09:00+00:00',
        image_url: null,
        created_at: '2026-10-01T09:00:00+00:00',
        updated_at: '2026-10-01T09:00:00+00:00',
        translations: {
          en: {
            name: 'Weekend Beauty Flash',
            slug: 'weekend-beauty-flash',
            description: 'Beauty favorites.',
          },
          ar: { name: 'عرض نهاية الأسبوع', slug: 'weekend-ar', description: 'مختارات.' },
        },
      }),
    ),
  );
  const totals =
    STATE === 'empty'
      ? { paid_total: '0.00', refunded_total: '0.00', net_revenue: '0.00', payment_count: 0 }
      : {
          paid_total: '12500.00',
          refunded_total: '300.00',
          net_revenue: '12200.00',
          payment_count: 210,
        };
  await page.route('**/api/admin/v1/reports/revenue*', (route) =>
    route.fulfill(
      envelope({
        report_type: 'revenue',
        available: true,
        period_start: '2026-10-01',
        period_end: '2026-10-28',
        data: {
          ...totals,
          by_currency:
            STATE === 'empty'
              ? []
              : [
                  {
                    ...totals,
                    currency_id: 1,
                    currency_code: 'EGP',
                    gross_by_provider: { bank_transfer: totals.paid_total },
                    refunded_by_rail: {
                      external: totals.refunded_total,
                      wallet: '0.00',
                      gift_card: '0.00',
                    },
                    net_external: totals.net_revenue,
                  },
                ],
        },
      }),
    ),
  );
  // Wallet liability overview — the real payload carries `as_of`; without it
  // the header reads "Computed at —" (a harness gap, not a backend one).
  await page.route('**/api/admin/v1/wallet/overview', (route) =>
    route.fulfill(
      envelope({
        total_posted_liability: STATE === 'empty' ? '0.00' : '18420.50',
        total_held: STATE === 'empty' ? '0.00' : '310.00',
        total_available: STATE === 'empty' ? '0.00' : '18110.50',
        total_accounts: STATE === 'empty' ? 0 : 128,
        frozen_accounts: STATE === 'empty' ? 0 : 2,
        closed_accounts: STATE === 'empty' ? 0 : 9,
        open_cases: STATE === 'empty' ? 0 : 3,
        as_of: '2026-10-28T12:00:00+00:00',
      }),
    ),
  );
  // Playwright tries the last handler first. Apply state overrides before detail fixtures.
  // Keep the shared authentication handlers and fail loudly on unknown requests.
  await page.route('**/api/admin/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice('/api/admin/v1/'.length);
    if (request.method() !== 'GET' || path.startsWith('auth/')) return route.fallback();
    if (STATE === 'error') return route.fulfill(envelope(null, 500, 'Forced error state.'));
    if (STATE === 'loading') await new Promise((resolve) => setTimeout(resolve, 4000));
    if (PAGED.has(path)) return route.fulfill(paginated([]));
    if (path === 'webhooks/events') return route.fulfill(envelope({ events: [] }));
    if (path === 'wallet/overview/insights') {
      return route.fulfill(
        envelope({
          by_currency: [],
          by_status: [],
          top_balances: [],
          as_of: '2026-10-28T12:00:00+00:00',
        }),
      );
    }
    if (path.startsWith('dashboard/widgets/')) {
      return route.fulfill(
        envelope({ key: path.split('/').pop(), period: '7d', available: false, data: {} }),
      );
    }
    return route.fallback();
  });
}

test.describe.configure({ mode: 'serial' });
// 24 routes × (goto + settle) needs more than the default 30s.
test.setTimeout(240_000);

test(`design capture — ${STATE}/${THEME}/${DIR}/${WIDTH}px`, async ({ page }) => {
  const admin =
    STATE === 'forbidden'
      ? adminWith({ role: { permission_type: 2, permissions: [] } })
      : adminWith();

  seedCredential(page);
  const errors = runtimeErrors(page);
  await installStateMocks(page, admin);
  await page.addInitScript(
    ([theme, lang]) => {
      localStorage.setItem('ui.theme', JSON.stringify({ appearance: theme }));
      localStorage.setItem('ui.language', JSON.stringify(lang));
    },
    [THEME, DIR === 'rtl' ? 'ar' : 'en'],
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: WIDTH, height: 900 });

  for (const route of ROUTES) {
    const name = route.replace(/^\//, '').replace(/[/?&=]/g, '_') || 'root';
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(STATE === 'loading' ? 900 : 600);

    if (route === '/reports/revenue' && STATE === 'ready') {
      const currency = page
        .locator('main table:visible, main article:visible')
        .filter({ hasText: 'EGP' });
      await expect(currency.first()).toContainText('12200.00');
    }
    if (STATE === 'validation' && /\/(new|edit)$/.test(route)) {
      const form = page.locator('main form').filter({ has: page.locator('button[type="submit"]') });
      if (route.endsWith('/edit')) {
        await form.locator('app-translatable-input input[required]:visible').first().fill('');
      }
      await expect(form).toHaveClass(/ng-invalid/);
      await form.locator('button[type="submit"]').click();
      await expect(form.locator('mat-error:visible, [role="alert"]:visible').first()).toBeVisible();
    }
    await page.screenshot({
      path: `design-audit/${OUT}/${name}__${WIDTH}__${THEME}__${DIR}__${STATE}.png`,
      fullPage: true,
    });
  }

  expect(errors).toEqual([]);
});

test(`design capture — ${STATE}/${THEME}/${DIR}/${WIDTH}px — login (signed out)`, async ({
  page,
}) => {
  const errors = runtimeErrors(page);
  await installStateMocks(page, adminWith());
  await page.addInitScript(
    ([theme, lang]) => {
      localStorage.setItem('ui.theme', JSON.stringify({ appearance: theme }));
      localStorage.setItem('ui.language', JSON.stringify(lang));
    },
    [THEME, DIR === 'rtl' ? 'ar' : 'en'],
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: WIDTH, height: 900 });

  await page.goto('/auth/login');
  await page.evaluate(() => document.fonts.ready);
  if (STATE === 'validation') {
    await page.locator('form button[type="submit"]').click();
    await expect(page.locator('mat-error:visible').first()).toBeVisible();
  }
  await page.waitForTimeout(500);
  await page.screenshot({
    path: `design-audit/${OUT}/login__${WIDTH}__${THEME}__${DIR}__${STATE}.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
