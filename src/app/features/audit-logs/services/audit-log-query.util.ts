import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { AuditLogListQuery } from '../models/audit-log-filters.model';

/**
 * The scope interceptor supplies tenantId for both GET routes. Local
 * filters omit it so a copied URL cannot override the header selection.
 * Supply dateRange as an indexed pair. Results are newest first.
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

/** The synchronous export uses the same filters and a 10,000-row limit. */
export function auditLogExportParams(query: AuditLogListQuery): Record<string, QueryParamValue> {
  const { page: _page, per_page: _perPage, ...params } = auditLogListParams(query);
  return params;
}
