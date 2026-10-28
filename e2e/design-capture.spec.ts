import { test, type Page } from '@playwright/test';

import { MockAdmin, adminWith, installApiMocks, seedCredential } from './support/mock-backend';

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

const CORS = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };

function jsonBody(data: unknown, statusCode = 200, message = ''): string {
  const body: Record<string, unknown> = { data, success: statusCode < 400, statusCode };
  if (message) {
    body.message = message;
  }
  return JSON.stringify(body);
}

async function installStateMocks(page: Page, admin: MockAdmin): Promise<void> {
  // Playwright matches handlers last-registered-first, so the catch-all is
  // registered FIRST and every specific route below overrides it. Getting
  // this backwards silently empties the admin session (the auth shell then
  // collapses) — the reason dashboard shots once rendered almost bare.
  // Catch-all per review state.
  if (STATE === 'error') {
    await page.route('**/api/admin/v1/**', (route) =>
      route.fulfill({
        status: 500,
        headers: CORS,
        body: jsonBody(null, 500, 'Forced error state.'),
      }),
    );
  } else if (STATE === 'loading') {
    await page.route('**/api/admin/v1/**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 4000));
      await route.fulfill({ status: 200, headers: CORS, body: jsonBody([]) });
    });
  } else {
    // ready | empty | validation: every unmocked GET answers an empty page.
    await page.route('**/api/admin/v1/**', (route) =>
      route.fulfill({ status: 200, headers: CORS, body: jsonBody([]) }),
    );
  }

  // Auth surface stays functional in every state — the shell must render so
  // the page-level states are visible.
  await page.route('**/api/admin/v1/auth/get-info', (route) =>
    route.fulfill({ status: 200, headers: CORS, body: jsonBody(admin) }),
  );
  await page.route('**/api/admin/v1/auth/logout', (route) =>
    route.fulfill({ status: 200, headers: CORS, body: jsonBody(null, 200, 'Logged out.') }),
  );
  await page.route('**/api/admin/v1/auth/refresh-token', (route) =>
    route.fulfill({ status: 401, headers: CORS, body: jsonBody(null, 401, 'Expired.') }),
  );
  // The flash-sale edit form needs a record.
  await page.route('**/api/admin/v1/flash-sales/5', (route) =>
    route.fulfill({
      status: 200,
      headers: CORS,
      body: jsonBody({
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
    }),
  );
  await page.route('**/api/admin/v1/reports/revenue*', (route) =>
    route.fulfill({
      status: 200,
      headers: CORS,
      body: jsonBody({
        report_type: 'revenue',
        available: true,
        period_start: '2026-10-01',
        period_end: '2026-10-28',
        data: {
          gross_revenue: '12500.00',
          refunded: '300.00',
          net_revenue: '12200.00',
          orders_count: 210,
        },
      }),
    }),
  );
  // Wallet liability overview — the real payload carries `as_of`; without it
  // the header reads "Computed at —" (a harness gap, not a backend one).
  await page.route('**/api/admin/v1/wallet/overview', (route) =>
    route.fulfill({
      status: 200,
      headers: CORS,
      body: jsonBody({
        total_posted_liability: '18420.50',
        total_held: '310.00',
        total_available: '18110.50',
        total_accounts: 128,
        frozen_accounts: 2,
        closed_accounts: 9,
        open_cases: 3,
        as_of: '2026-10-28T12:00:00+00:00',
      }),
    }),
  );
}

test.describe.configure({ mode: 'serial' });
// 26 routes × (goto + settle) needs more than the default 30s.
test.setTimeout(240_000);

test(`design capture — ${STATE}/${THEME}/${DIR}/${WIDTH}px`, async ({ page }) => {
  const admin =
    STATE === 'forbidden'
      ? adminWith({ role: { permission_type: 2, permissions: [] } })
      : adminWith();

  seedCredential(page);
  installApiMocks(page, admin);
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

    if (STATE === 'validation' && /\/(new|edit)/.test(route)) {
      const submit = page.getByRole('button', { name: /save|update|create/i }).first();
      if (await submit.isVisible().catch(() => false)) {
        await submit.click();
        await page.waitForTimeout(400);
      }
    }
    if (STATE === 'validation' && route === '/login') {
      await page.getByRole('button', { name: /sign in/i }).click();
      await page.waitForTimeout(300);
    }

    await page.screenshot({
      path: `design-audit/${OUT}/${name}__${WIDTH}__${THEME}__${DIR}__${STATE}.png`,
      fullPage: true,
    });
  }

  // The login screen is captured from a signed-out context only.
});

test(`design capture — ${STATE}/${THEME}/${DIR}/${WIDTH}px — login (signed out)`, async ({
  page,
}) => {
  installApiMocks(page, adminWith());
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
  await page.waitForTimeout(500);
  await page.screenshot({
    path: `design-audit/${OUT}/login__${WIDTH}__${THEME}__${DIR}__${STATE}.png`,
    fullPage: true,
  });
});
