import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/AuditLog/App/Filters/AuditLogFilter.php` — the complete set of
 * filter methods **minus one**.
 *
 * `AuditLogFilter::tenantId()` exists, but `Admin\AuditLogController::index`
 * (and `::export`) call `listForAdmin($request->except(['tenant_id']))`, so a
 * tenant narrowing param is stripped before the filter ever runs. The platform
 * audit view is deliberately tenant-blind: rows still carry `tenant_id` for
 * display, and this screen renders it as a column, but declaring a `tenantId`
 * filter here would advertise a control the endpoint discards.
 *
 * (Note the mismatch the backend leaves behind: the controller strips the
 * snake_case `tenant_id`, while the filter method is the camelCase `tenantId`.
 * The frontend does not exploit that — see AUDIT-OPEN-2 in the feature doc.)
 *
 * The base `search` key is implemented too (`AuditLogFilter::search()` — a
 * LIKE across `description`, `log_name`, `event` and `subject_type`), so the
 * filter bar's search box is honest; it rides on `BaseListQuery` rather than
 * being re-declared here.
 *
 * Everything below is matched with `where(...)` on a **free string**:
 * `log_name`, `event` and `description` are Spatie strings with no backing
 * enum, and `subjectType`/`causerType` are raw PHP FQCNs.
 */
export interface AuditLogFilters {
  /** `where('event', $event)` — an exact match on a free string. */
  event: string;
  subjectType: string;
  subjectId: number;
  causerType: string;
  causerId: number;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const AUDIT_LOG_FILTER_SPEC: FilterSpec<AuditLogFilters> = {
  event: stringQueryValue,
  subjectType: stringQueryValue,
  subjectId: positiveIntegerQueryValue,
  causerType: stringQueryValue,
  causerId: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type AuditLogListQuery = ListQuery<AuditLogFilters>;

/**
 * **Nothing is sortable.** `AuditLogRepository::getAllForAdmin()` builds
 * `newQuery()->with([...])->filter($filters)->orderByDesc('created_at')` and
 * never reads `sortBy`/`sortDirection`; `CustomBaseRepository`'s sort
 * whitelist is not on this path at all. Rendering a sortable header would sit
 * a control over server-fixed ordering.
 */
export const AUDIT_LOG_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * `Admin\AuditLogController::index` reads
 * `(int) $request->integer('per_page', 15)` explicitly and applies no cap, so
 * a page-size selector is honest here.
 */
export const AUDIT_LOG_PAGE_SIZE = 15;
export const AUDIT_LOG_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];

/**
 * `::export` hard-caps the re-run query with `->limit(10000)`. Surfaced in the
 * UI copy so an operator is never told they loaded "everything" when they may
 * have loaded the first ten thousand rows of a wider match.
 */
export const AUDIT_LOG_EXPORT_ROW_CAP = 10000;
