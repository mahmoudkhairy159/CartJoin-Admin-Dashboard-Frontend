import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { ReturnListQuery } from '../models/return-filters.model';

/**
 * Only the keys `ReturnRequestFilter` implements, plus `page` and the
 * `per_page` the admin controller honours.
 *
 * `sortBy`/`sortDirection` are deliberately absent: the repository path is
 * `filter()` + `latest()` and never reads them. `search` matches only
 * `return_number`/`reason`/`notes` — local columns, never the customer,
 * order, or tenant.
 */
export function returnListParams(query: ReturnListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    tenantId: query.tenantId,
    orderId: query.orderId,
    userId: query.userId,
    refundMethod: query.refundMethod,
    status: query.status,
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}
