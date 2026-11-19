import { HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Injector, inject, runInInjectionContext } from '@angular/core';

import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { apiPath } from './api-request';

export const TENANT_SCOPE_PARAM = 'tenantId';

const TENANT_ID_PARAM = 'tenant_id';
const SNAKE_CASE_READS = new Set([
  '/invoice-sequences/integrity',
  '/loyalty/reconciliation',
  '/loyalty/risk-alerts',
  '/wallet/overview/insights',
]);

/** Reads without a tenant-aware ListPageController or a required page picker. */
const CAMEL_CASE_READS = new Set([
  '/audit-logs',
  '/audit-logs/export',
  '/loyalty/overview',
  '/wallet/overview',
  '/wallet/reconciliation-cases',
]);

const DASHBOARD_WIDGET_PATH = /^\/dashboard\/widgets\/[^/]+$/;
const REPORT_PATH = /^\/reports\/[^/]+$/;
/** Report exports read the same query filter as the report snapshot. */
const REPORT_EXPORT_PATH = /^\/reports\/[^/]+\/export$/;
const COHORT_GENERATE_PATH = '/reports/customer-cohorts/generate';
const COHORT_GENERATION_PATH =
  /^\/reports\/customer-cohorts\/generations\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FUNNEL_GENERATE_PATH = '/reports/shopping-funnel/generate';
const FUNNEL_WORK_PATH =
  /^\/reports\/shopping-funnel\/(?:generations\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|exports\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/download)?)$/i;

const OPERATIONS_GENERATE_PATH = '/reports/order-operations/generate';
const OPERATIONS_WORK_PATH =
  /^\/reports\/order-operations\/(?:generations\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|exports\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/download)?)$/i;

const LIFECYCLE_GENERATE_PATH = '/reports/merchant-lifecycle/generate';
const LIFECYCLE_WORK_PATH =
  /^\/reports\/merchant-lifecycle\/(?:generations\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|exports\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/download)?)$/i;

export const tenantScopeInterceptor: HttpInterceptorFn = (request, next) => {
  const path = apiPath(request);
  if (path === null || hasTenantParam(request)) {
    return next(request);
  }

  const key = tenantParamFor(path, request.method);
  if (key === null) {
    return next(request);
  }

  const injector = inject(Injector);
  const tenantId = runInInjectionContext(injector, () => inject(TenantScopeService).tenantId());
  if (tenantId === null) {
    return next(request);
  }

  return next(request.clone({ setParams: { [key]: String(tenantId) } }));
};

function tenantParamFor(path: string, method: string): string | null {
  if (method === 'POST') {
    return REPORT_EXPORT_PATH.test(path) ||
      path === COHORT_GENERATE_PATH ||
      path === FUNNEL_GENERATE_PATH ||
      path === OPERATIONS_GENERATE_PATH ||
      path === LIFECYCLE_GENERATE_PATH
      ? TENANT_SCOPE_PARAM
      : null;
  }

  if (method !== 'GET') {
    return null;
  }

  if (SNAKE_CASE_READS.has(path)) {
    return TENANT_ID_PARAM;
  }

  return CAMEL_CASE_READS.has(path) ||
    DASHBOARD_WIDGET_PATH.test(path) ||
    REPORT_PATH.test(path) ||
    COHORT_GENERATION_PATH.test(path) ||
    FUNNEL_WORK_PATH.test(path) ||
    OPERATIONS_WORK_PATH.test(path) ||
    LIFECYCLE_WORK_PATH.test(path)
    ? TENANT_SCOPE_PARAM
    : null;
}

/** Both wire spellings may represent an explicit screen or parent scope. */
function hasTenantParam(request: HttpRequest<unknown>): boolean {
  const queryStart = request.url.indexOf('?');
  const urlParams = new URLSearchParams(queryStart === -1 ? '' : request.url.slice(queryStart + 1));

  return [TENANT_SCOPE_PARAM, TENANT_ID_PARAM].some(
    (key) => request.params.has(key) || urlParams.has(key),
  );
}
