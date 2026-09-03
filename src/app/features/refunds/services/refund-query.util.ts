import { QueryParamValue } from '@core/api/query-params.util';
import { RefundListQuery } from '../models/refund-filters.model';

/**
 * Only the keys `RefundFilter` implements, plus `page` and the `per_page` the
 * admin controller honours.
 *
 * `sortBy`/`sortDirection` are deliberately absent: the repository path
 * applies `filter()` + `latest()` and never reads them.
 */
export function refundListParams(query: RefundListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    tenantId: query.tenantId,
    orderId: query.orderId,
    paymentId: query.paymentId,
    status: query.status,
  };
}
