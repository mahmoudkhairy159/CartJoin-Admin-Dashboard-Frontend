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

/** AuditLogController defaults to 15 rows. ApiPagination caps requests at 100. */
export const AUDIT_LOG_PAGE_SIZE = 15;
export const AUDIT_LOG_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
