import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { AuditLogListQuery } from '../models/audit-log-filters.model';

/**
 * Only the keys `AuditLogFilter` implements, plus `page` and the `per_page`
 * the admin controller reads explicitly.
 *
 * Three deliberate absences:
 *
 * - **`tenantId`** — `Admin\AuditLogController` calls
 *   `listForAdmin($request->except(['tenant_id']))`, and the platform audit
 *   view is tenant-blind by design. Sending it would be a dead param.
 * - **`sortBy`/`sortDirection`** — `getAllForAdmin()` applies
 *   `orderByDesc('created_at')` unconditionally.
 * - **`X-Tenant-ID`** — never on this application's surface at all.
 *
 * `dateRange` must reach Laravel as a real two-element query array
 * (`dateRange[0]`/`dateRange[1]`); `AuditLogFilter::dateRange()` returns the
 * unfiltered builder for anything that is not `count($dates) === 2`, so a
 * comma-joined scalar would silently do nothing.
 */
export function auditLogListParams(query: AuditLogListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    event: query.event,
    subjectType: query.subjectType,
    subjectId: query.subjectId,
    causerType: query.causerType,
    causerId: query.causerId,
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

/**
 * The export re-runs the *same* filtered query capped at 10,000 rows, so it
 * takes the identical filter set — minus paging, which the endpoint ignores
 * (`->limit(10000)->get()`, no `paginate`).
 */
export function auditLogExportParams(query: AuditLogListQuery): Record<string, QueryParamValue> {
  const { page: _page, per_page: _perPage, ...params } = auditLogListParams(query);
  return params;
}
