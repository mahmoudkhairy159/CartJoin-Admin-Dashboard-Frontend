import { QueryParamValue } from '@core/api/query-params.util';
import { PaymentListQuery } from '../models/payment-filters.model';

/** Laravel expects a real two-element query array, not a comma-delimited scalar. */
function rangeParams(
  key: string,
  range: readonly [string, string] | undefined,
): Record<string, QueryParamValue> {
  return range ? { [`${key}[0]`]: range[0], [`${key}[1]`]: range[1] } : {};
}

/**
 * Only the keys `PaymentFilter` implements, plus `page` and the `per_page` the
 * admin controller actually honours — it reads `(int) $request->get('per_page',
 * 15)` explicitly, unlike Orders where the parameter would be a dead wire write.
 *
 * `sortBy`/`sortDirection` are deliberately absent: the repository path applies
 * `filter()` + `latest()` and never reads them.
 */
export function paymentListParams(query: PaymentListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    tenantId: query.tenantId,
    orderId: query.orderId,
    currencyId: query.currencyId,
    status: query.status,
    provider: query.provider,
    ...rangeParams('amountRange', query.amountRange),
    ...rangeParams('dateRange', query.dateRange),
  };
}
