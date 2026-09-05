import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/PriceList/App/Filters/PriceListFilter.php` implements six methods —
 * `search`, `tenantId`, `userGroupId`, `currencyId`, `isActive`, `dateRange` —
 * and `Admin\PriceListController::indexFilters()` whitelists exactly that set:
 *
 * ```php
 * return $request->only(['search', 'tenantId', 'userGroupId', 'currencyId', 'isActive', 'dateRange']);
 * ```
 *
 * Every key is therefore both implemented and reachable, and nothing outside
 * the list survives `only()`. `search` (name LIKE, plus a translated tenant
 * name/code `whereHas`) is carried by the base `ListQuery`.
 *
 * **No enums exist in this module.** `isActive` is a plain `0 | 1` tinyint —
 * `PriceListFilter::isActive()` casts with `(bool)` — so it reuses the shared
 * `status.active`/`status.inactive` copy and the boolean chip conventions
 * rather than a generated enum map.
 *
 * `userGroupId` doubles as the relationship-scope key: a user-group detail
 * page injects it through `RELATED_LIST_SCOPE` to render that group's price
 * lists (the module's only navigable relationship — price lists reference a
 * user group, never the other way round).
 */
export interface PriceListFilters {
  tenantId: number;
  userGroupId: number;
  currencyId: number;
  isActive: 0 | 1;
  dateRange: readonly [string, string];
}

export const PRICE_LIST_FILTER_SPEC: FilterSpec<PriceListFilters> = {
  tenantId: positiveIntegerQueryValue,
  userGroupId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type PriceListListQuery = ListQuery<PriceListFilters>;

/**
 * `Admin\PriceListController` does not override `indexSortableColumns()`, so
 * only `BaseController`'s default allowlist is honoured; anything else is
 * dropped by `indexSortBy()` and the list silently falls back to `created_at`.
 * Declaring exactly these three keeps the sortable headers honest.
 */
export const PRICE_LIST_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

/** `BaseController::handleIndex` reads `(int) $request->get('per_page', 10)`. */
export const PRICE_LIST_PAGE_SIZE = 10;
export const PRICE_LIST_PAGE_SIZE_OPTIONS: readonly number[] = [10, 25, 50];
