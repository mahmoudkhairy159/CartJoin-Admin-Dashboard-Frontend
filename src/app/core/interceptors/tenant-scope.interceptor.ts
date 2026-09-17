import { HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Injector, inject, runInInjectionContext } from '@angular/core';

import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { apiPath } from './api-request';

export const TENANT_SCOPE_PARAM = 'tenantId';

/**
 * Endpoints the global tenant scope must never narrow:
 *
 * - `auth`, `me`, `profile`, `notifications` — the administrator's own
 *   session, account and inbox are platform-level, not tenant data.
 * - `tenants`, `tenants/list-dropdown`, `tenants/{id}…` — scoping the tenant
 *   resource *by tenant* is meaningless, and the picker itself reads
 *   `list-dropdown` to offer every tenant.
 */
const EXCLUDED_PATH = /^\/(auth|me|profile|notifications|tenants)(\/|$)/;

/**
 * Applies the header's global tenant scope to every admin **GET**.
 *
 * When a scope is active, `?tenantId=<id>` is appended unless the request
 * already carries one — a related-list tab's fixed parent scope, or a
 * feature that set it explicitly, always wins. Writes are left alone: on
 * this surface `tenant_id` is a legitimate create-payload field, and a query
 * param on a POST/PUT would be ignored by the backend anyway.
 *
 * This is a query parameter, never `X-Tenant-ID` (CLAUDE.md hard rule 2;
 * `no-tenant-header.spec.ts` guards the chain).
 */
export const tenantScopeInterceptor: HttpInterceptorFn = (request, next) => {
  if (request.method !== 'GET') {
    return next(request);
  }

  const path = apiPath(request);
  if (path === null || EXCLUDED_PATH.test(path) || hasTenantParam(request)) {
    return next(request);
  }

  // Resolved lazily, in step with the locale interceptor, so the chain never
  // pulls a service graph into an HTTP call it does not need.
  const injector = inject(Injector);
  const tenantId = runInInjectionContext(injector, () => inject(TenantScopeService).tenantId());
  if (tenantId === null) {
    return next(request);
  }

  return next(request.clone({ setParams: { [TENANT_SCOPE_PARAM]: String(tenantId) } }));
};

function hasTenantParam(request: HttpRequest<unknown>): boolean {
  if (request.params.has(TENANT_SCOPE_PARAM)) {
    return true;
  }

  // A feature may have built the query string by hand.
  const queryStart = request.url.indexOf('?');
  return (
    queryStart !== -1 && new URLSearchParams(request.url.slice(queryStart)).has(TENANT_SCOPE_PARAM)
  );
}
