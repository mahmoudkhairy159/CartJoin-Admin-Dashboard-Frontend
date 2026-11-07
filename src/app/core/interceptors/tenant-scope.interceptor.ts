import { HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Injector, inject, runInInjectionContext } from '@angular/core';

import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { apiPath } from './api-request';

export const TENANT_SCOPE_PARAM = 'tenantId';

const TENANT_ID_PARAM = 'tenant_id';
const EXCLUDED_PATH = /^\/(auth|me|profile|notifications|tenants)(\/|$)/;
const SNAKE_CASE_READS = new Set([
  '/invoice-sequences/integrity',
  '/loyalty/reconciliation',
  '/loyalty/risk-alerts',
  '/wallet/overview/insights',
]);

/** Report exports read the same query filter as the report snapshot. */
const REPORT_EXPORT_PATH = /^\/reports\/[^/]+\/export$/;

export const tenantScopeInterceptor: HttpInterceptorFn = (request, next) => {
  const path = apiPath(request);
  if (
    path === null ||
    EXCLUDED_PATH.test(path) ||
    (request.method !== 'GET' &&
      !(request.method === 'POST' && REPORT_EXPORT_PATH.test(path))) ||
    hasTenantParam(request)
  ) {
    return next(request);
  }

  const injector = inject(Injector);
  const tenantId = runInInjectionContext(injector, () => inject(TenantScopeService).tenantId());
  if (tenantId === null) {
    return next(request);
  }

  const key = SNAKE_CASE_READS.has(path) ? TENANT_ID_PARAM : TENANT_SCOPE_PARAM;
  return next(request.clone({ setParams: { [key]: String(tenantId) } }));
};

/** Both wire spellings may represent an explicit screen or parent scope. */
function hasTenantParam(request: HttpRequest<unknown>): boolean {
  const queryStart = request.url.indexOf('?');
  const urlParams = new URLSearchParams(queryStart === -1 ? '' : request.url.slice(queryStart + 1));

  return [TENANT_SCOPE_PARAM, TENANT_ID_PARAM].some(
    (key) => request.params.has(key) || urlParams.has(key),
  );
}
