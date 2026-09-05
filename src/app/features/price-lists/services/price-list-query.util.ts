import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort, rangeQueryParams } from '@shared/utils/list-query';
import {
  PRICE_LIST_SORTABLE_COLUMNS,
  PriceListListQuery,
} from '../models/price-list-filters.model';

/**
 * Forwards a sort only when its field is in `BaseController`'s default
 * allowlist (`id`, `created_at`, `updated_at`); `indexSortBy()` drops anything
 * else, so sending it would advertise control the endpoint does not offer.
 */
export function priceListSortParams(
  sort: ListQuerySort | undefined,
): Record<string, QueryParamValue> {
  if (!sort || !(PRICE_LIST_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

/**
 * Exactly the keys `Admin\PriceListController::indexFilters()` whitelists,
 * plus `page`, the `per_page` the base controller reads (default **10**), and
 * the two honoured sort params. `dateRange` is serialized as a real
 * two-element query array because `PriceListFilter::dateRange()` requires
 * `is_array($dates) && count($dates) === 2` before it applies `whereBetween`.
 */
export function priceListListParams(query: PriceListListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 10,
    search: query.search,
    tenantId: query.tenantId,
    userGroupId: query.userGroupId,
    currencyId: query.currencyId,
    isActive: query.isActive,
    ...rangeQueryParams('dateRange', query.dateRange),
    ...priceListSortParams(query.sort),
  };
}
