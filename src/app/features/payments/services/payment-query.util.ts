import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { PaymentListQuery } from '../models/payment-filters.model';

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
    invoiceId: query.invoiceId,
    userId: query.userId,
    currencyId: query.currencyId,
    status: query.status,
    provider: query.provider,
    ...rangeQueryParams('amountRange', query.amountRange),
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}
