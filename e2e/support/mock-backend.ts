import type { Page, Route } from '@playwright/test';

/**
 * Network-layer stand-in for the Laravel admin API. Every fulfilment speaks
 * the backend envelope (`{data, success, statusCode, message?}`) and carries
 * permissive CORS headers, because the development server addresses the API
 * absolutely (`environment.development.ts`) and the browser therefore treats
 * it as cross-origin even though Playwright answers locally.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept-Language',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Content-Type': 'application/json',
};

export function envelope(
  data: unknown,
  statusCode = 200,
  message = '',
): {
  status: number;
  headers: Record<string, string>;
  body: string;
} {
  const body: Record<string, unknown> = { data, success: statusCode < 400, statusCode };
  if (message) {
    body.message = message;
  }
  return { status: statusCode, headers: CORS_HEADERS, body: JSON.stringify(body) };
}

export function paginated(rows: unknown[]): ReturnType<typeof envelope> {
  return envelope({
    data: rows,
    pagination: {
      total: rows.length,
      per_page: rows.length,
      current_page: 1,
      last_page: 1,
      from: rows.length ? 1 : null,
      to: rows.length || null,
    },
  });
}

export function validationError(errors: Record<string, string[]>): ReturnType<typeof envelope> {
  const response = envelope(errors, 422, 'The given data was invalid.');
  response.body = JSON.stringify({
    success: false,
    statusCode: 422,
    message: 'The given data was invalid.',
    errors,
  });
  return response;
}

export interface MockAdmin {
  id: number;
  name: string;
  username: string;
  email: string;
  role: { permission_type: 1 | 2; permissions: string[] | null };
}

export function adminWith(overrides: Partial<MockAdmin> = {}): MockAdmin {
  return {
    id: 1,
    name: 'E2E Admin',
    username: 'e2e-admin',
    email: 'e2e@example.test',
    // 1 = ALL: every permission check passes. Permission-scoped specs pass a
    // CUSTOM role with an explicit (possibly empty) list instead.
    role: { permission_type: 1, permissions: null },
    ...overrides,
  };
}

/** The credential `core/auth/token.storage.ts` persists after a real login. */
export function seedCredential(page: Page, admin: MockAdmin = adminWith()): void {
  void admin;
  page.addInitScript(() => {
    localStorage.setItem(
      'admin.auth.credential',
      JSON.stringify({
        token: 'e2e-token',
        expiresAt: Date.now() + 60 * 60_000,
        refreshableUntil: Date.now() + 24 * 60 * 60_000,
      }),
    );
  });
}

function fulfill(route: Route, response: ReturnType<typeof envelope>): void {
  void route.fulfill(response);
}

/**
 * Installs the shared mocks every authenticated spec needs (`get-info` for
 * `AuthService.restore()`, logout). Playwright matches handlers
 * last-registered-first, so the catch-all is registered FIRST and every
 * specific route below overrides it; a caller registering afterwards
 * overrides these in turn.
 */
export function installApiMocks(page: Page, admin: MockAdmin = adminWith()): void {
  // Unmatched API calls fail loudly (a 500 in the envelope) instead of hanging.
  void page.route('**/api/admin/v1/**', (route) => {
    if (route.request().method() === 'OPTIONS') {
      void route.fulfill({ status: 204, headers: CORS_HEADERS });
      return;
    }
    fulfill(route, envelope(null, 500, `Unhandled e2e mock: ${route.request().url()}`));
  });
  void page.route('**/api/admin/v1/auth/get-info', (route) => fulfill(route, envelope(admin)));
  void page.route('**/api/admin/v1/auth/logout', (route) =>
    fulfill(route, envelope(null, 200, 'Logged out.')),
  );
  void page.route('**/api/admin/v1/auth/refresh-token', (route) =>
    fulfill(route, envelope(null, 401, 'Expired.')),
  );
}

export function loginResponse(admin: MockAdmin): ReturnType<typeof envelope> {
  return envelope({
    admin,
    token: 'e2e-token',
    expires_in_minutes: 60,
    refresh_expires_in_minutes: 14 * 24 * 60,
  });
}
