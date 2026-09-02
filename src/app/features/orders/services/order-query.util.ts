import { QueryParamValue } from '@core/api/query-params.util';
import { OrderListQuery } from '../models/order-filters.model';

/** Laravel expects a real two-element query array, not a comma-delimited scalar. */
function rangeParams(
  key: string,
  range: readonly [string, string] | undefined,
): Record<string, QueryParamValue> {
  return range ? { [`${key}[0]`]: range[0], [`${key}[1]`]: range[1] } : {};
}

/**
 * Only the keys `OrderFilter` implements, plus `page`.
 *
 * `per_page`, `sortBy` and `sortDirection` are deliberately absent: the admin
 * controller forwards neither, so putting them on the wire would advertise
 * control the endpoint does not offer.
 */
export function orderListParams(query: OrderListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    search: query.search,
    tenantId: query.tenantId,
    userId: query.userId,
    vendorId: query.vendorId,
    currencyId: query.currencyId,
    couponId: query.couponId,
    status: query.status,
    paymentStatus: query.paymentStatus,
    shippingStatus: query.shippingStatus,
    ...rangeParams('amountRange', query.amountRange),
    ...rangeParams('dateRange', query.dateRange),
  };
}
