import {
  FilterSpec,
  ListQuery,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `ShippingProviderController::indexFilters()` whitelists exactly
 * `['search', 'supportsLabels', 'supportsTracking', 'dateRange']`.
 * `ShippingProviderFilter::status()` exists on the filter class but is **not**
 * in that whitelist — a `?status=` query param is silently dropped, so no
 * status filter control is rendered (SHIPPROV-OPEN-4). There is no `tenantId`
 * concept here: the registry is global, not tenant-owned.
 */
export interface ShippingProviderFilters {
  supportsLabels: 0 | 1;
  supportsTracking: 0 | 1;
  dateRange: readonly [string, string];
}

export const SHIPPING_PROVIDER_FILTER_SPEC: FilterSpec<ShippingProviderFilters> = {
  supportsLabels: zeroOrOneQueryValue,
  supportsTracking: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type ShippingProviderListQuery = ListQuery<ShippingProviderFilters>;

/** `BaseController::indexSortableColumns()` default — never overridden here. */
export const SHIPPING_PROVIDER_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

/** `BaseController::handleIndex` default `per_page` — 10. */
export const SHIPPING_PROVIDER_PAGE_SIZE = 10;
export const SHIPPING_PROVIDER_PAGE_SIZE_OPTIONS: readonly number[] = [10, 25, 50];
