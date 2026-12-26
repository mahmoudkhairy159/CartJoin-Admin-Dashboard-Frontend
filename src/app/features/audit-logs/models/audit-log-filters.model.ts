import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * Local filters use exact event names and fully qualified subject and
 * causer types. Search and workspace scope come from the shared controls.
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
