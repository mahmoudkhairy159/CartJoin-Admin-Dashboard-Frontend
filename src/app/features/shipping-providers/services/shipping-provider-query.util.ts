import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort, rangeQueryParams } from '@shared/utils/list-query';
import {
  SHIPPING_PROVIDER_PAGE_SIZE,
  SHIPPING_PROVIDER_SORTABLE_COLUMNS,
  ShippingProviderListQuery,
} from '../models/shipping-provider-filters.model';

/** Only forwards a sort whose field is in the `BaseController` default allowlist. */
export function shippingProviderSortParams(
  sort: ListQuerySort | undefined,
): Record<string, QueryParamValue> {
  if (!sort || !(SHIPPING_PROVIDER_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

/**
 * Only the keys `ShippingProviderController::indexFilters()` whitelists, plus
 * `page`/`per_page` (default 10) and the honoured `sortBy`/`sortDirection`.
 */
export function shippingProviderListParams(
  query: ShippingProviderListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? SHIPPING_PROVIDER_PAGE_SIZE,
    search: query.search,
    supportsLabels: query.supportsLabels,
    supportsTracking: query.supportsTracking,
    ...rangeQueryParams('dateRange', query.dateRange),
    ...shippingProviderSortParams(query.sort),
  };
}
