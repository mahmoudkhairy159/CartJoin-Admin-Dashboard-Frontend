import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { ORDER_PAGE_SIZE } from '../models/order-filters.model';
import { OrderListQuery } from '../models/order-filters.model';

/**
 * Only the keys `OrderFilter` implements, plus `page`, `per_page` and the
 * `sortBy`/`sortDirection` pair the admin controller forwards to
 * `BaseService::getAll` (ORDER-OPEN-3, closed 2026-09-10).
 */
export function orderListParams(query: OrderListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? ORDER_PAGE_SIZE,
    sortBy: query.sort?.field,
    sortDirection: query.sort?.direction,
    search: query.search,
    tenantId: query.tenantId,
    userId: query.userId,
    vendorId: query.vendorId,
    productId: query.productId,
    currencyId: query.currencyId,
    couponId: query.couponId,
    status: query.status,
    paymentStatus: query.paymentStatus,
    shippingStatus: query.shippingStatus,
    ...rangeQueryParams('amountRange', query.amountRange),
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}
