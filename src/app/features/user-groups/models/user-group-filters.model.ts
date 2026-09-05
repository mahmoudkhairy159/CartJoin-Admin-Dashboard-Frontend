import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/PriceList/App/Filters/UserGroupFilter.php` implements exactly four
 * methods — `search`, `tenantId`, `isDefault`, `dateRange` — and
 * `Admin\UserGroupController::indexFilters()` whitelists precisely that set:
 *
 * ```php
 * return $request->only(['search', 'tenantId', 'isDefault', 'dateRange']);
 * ```
 *
 * So unlike the resources that inherit `BaseController`'s default whitelist,
 * every key here is both implemented *and* reachable. Nothing else is: any
 * other param is dropped by `only()` before the filter ever sees it.
 *
 * `search` is carried by the base `ListQuery` (name/description LIKE, plus a
 * translated tenant name/code `whereHas`), so it is not declared here.
 *
 * **No enums exist in this module.** `isDefault` is a plain `0 | 1` tinyint
 * filter — `UserGroupFilter::isDefault()` casts with `(bool)` — so it uses the
 * shared `status.*` copy and the boolean chip conventions, never a generated
 * enum map.
 */
export interface UserGroupFilters {
  tenantId: number;
  isDefault: 0 | 1;
  dateRange: readonly [string, string];
}

export const USER_GROUP_FILTER_SPEC: FilterSpec<UserGroupFilters> = {
  tenantId: positiveIntegerQueryValue,
  isDefault: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type UserGroupListQuery = ListQuery<UserGroupFilters>;

/**
 * `Admin\UserGroupController` does not override `indexSortableColumns()`, so
 * only `BaseController`'s default allowlist is honoured. Anything else falls
 * back to `created_at` server-side, which would render a sorted header over
 * differently-sorted data — these three are the honest set.
 */
export const USER_GROUP_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

/** `BaseController::handleIndex` reads `(int) $request->get('per_page', 10)`. */
export const USER_GROUP_PAGE_SIZE = 10;
export const USER_GROUP_PAGE_SIZE_OPTIONS: readonly number[] = [10, 25, 50];
