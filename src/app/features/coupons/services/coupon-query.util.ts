import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort } from '@shared/utils/list-query';
import {
  COUPON_SORTABLE_COLUMNS,
  CouponListQuery,
} from '../models/coupon-filters.model';
import { CouponRedemptionListQuery } from '../models/coupon-redemption-filters.model';

function couponSortParams(sort: ListQuerySort | undefined): Record<string, QueryParamValue> {
  if (!sort || !(COUPON_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

/** Laravel expects a real two-element query array, not a comma-delimited scalar. */
function rangeParams(
  key: string,
  range: readonly [string, string] | undefined,
): Record<string, QueryParamValue> {
  return range ? { [`${key}[0]`]: range[0], [`${key}[1]`]: range[1] } : {};
}

/**
 * Only the filter keys the controller whitelists — `expired`/`isStackable`
 * are not index filters and must never reach the wire.
 */
export function couponListParams(query: CouponListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 10,
    search: query.search,
    tenantId: query.tenantId,
    isActive: query.isActive,
    active: query.active,
    firstOrderOnly: query.firstOrderOnly,
    type: query.type,
    ...rangeParams('valueRange', query.valueRange),
    ...rangeParams('dateRange', query.dateRange),
    ...couponSortParams(query.sort),
  };
}

/** Export mirrors only the eight index-visible filters — never paging, sort, or `expired`. */
export function couponExportParams(query: CouponListQuery): Record<string, QueryParamValue> {
  return {
    search: query.search,
    tenantId: query.tenantId,
    isActive: query.isActive,
    active: query.active,
    firstOrderOnly: query.firstOrderOnly,
    type: query.type,
    ...rangeParams('valueRange', query.valueRange),
    ...rangeParams('dateRange', query.dateRange),
  };
}

/** Redemptions: filters only, no sort params — the backend orders newest-first. */
export function couponRedemptionListParams(
  query: CouponRedemptionListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 10,
    search: query.search,
    userId: query.userId,
    orderId: query.orderId,
    status: query.status,
    ...rangeParams('amountRange', query.amountRange),
    ...rangeParams('dateRange', query.dateRange),
  };
}
