import { CmsPageStatus, CmsPageStatusValues } from '@domain/enums/cms-page-status';
import { ContentBlockType, ContentBlockTypeValues } from '@domain/enums/content-block-type';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * Filters for the three CMS moderation lists, one interface per controller
 * whitelist. Unlike several other modules, **every whitelisted key here has a
 * real implementation** — verified by reading all three Filter classes end to
 * end (`CmsPageFilter.php:11,24,29,34`, `NavigationMenuFilter.php:11,24,29,34,39`,
 * `ContentBlockFilter.php:11,24,29,34,39`) — so nothing below is a dead control.
 *
 * `search` rides on the base `ListQuery` and joins through the **tenant**
 * relation as well as the entity's own columns (`CmsPageFilter.php:13-21`), so
 * typing a tenant name narrows the list before `tenantId` is even set.
 */

/** `CmsPageController::indexFilters()` (`CmsPageController.php:62-65`). */
export interface CmsPageFilters {
  tenantId: number;
  status: CmsPageStatus;
  /** `whereBetween` — exactly two elements or silently ignored (`CmsPageFilter.php:34-41`). */
  dateRange: readonly [string, string];
}

export const CMS_PAGE_FILTER_SPEC: FilterSpec<CmsPageFilters> = {
  tenantId: positiveIntegerQueryValue,
  status: intEnumQueryValue(CmsPageStatusValues),
  dateRange: twoElementRangeQueryValue,
};

export type CmsPageListQuery = ListQuery<CmsPageFilters>;

/** `NavigationMenuController::indexFilters()` (`NavigationMenuController.php:54-57`). */
export interface NavigationMenuFilters {
  tenantId: number;
  /**
   * A free-form string column, **not an enum** — there is no
   * `NavigationMenuLocation` PHP enum and no list-dropdown endpoint for it, so
   * this is a text filter and never a select.
   */
  location: string;
  isActive: 0 | 1;
  dateRange: readonly [string, string];
}

export const NAVIGATION_MENU_FILTER_SPEC: FilterSpec<NavigationMenuFilters> = {
  tenantId: positiveIntegerQueryValue,
  location: stringQueryValue,
  isActive: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type NavigationMenuListQuery = ListQuery<NavigationMenuFilters>;

/** `ContentBlockController::indexFilters()` (`ContentBlockController.php:55-58`). */
export interface ContentBlockFilters {
  tenantId: number;
  type: ContentBlockType;
  isActive: 0 | 1;
  dateRange: readonly [string, string];
}

export const CONTENT_BLOCK_FILTER_SPEC: FilterSpec<ContentBlockFilters> = {
  tenantId: positiveIntegerQueryValue,
  type: intEnumQueryValue(ContentBlockTypeValues),
  isActive: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type ContentBlockListQuery = ListQuery<ContentBlockFilters>;

/**
 * **The whole sortable set, for all three resources.** None of the three
 * controllers overrides `indexSortableColumns()`, so the whitelist is the
 * `BaseController` default (`BaseController.php:77-80`). An out-of-whitelist
 * `sortBy` is silently coerced to `null` server-side rather than rejected, so
 * offering "sort by title / key / location / status" would be a control that
 * quietly does nothing. `cmsSortParams()` drops anything not listed here before
 * it reaches the wire.
 */
export const CMS_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

/**
 * `(int) $request->get('per_page', 10)` — **10, not the 15 `CrudApiService`
 * defaults to** (`BaseController.php:176`, cms-moderation.md Constraint 9). The
 * value is always sent explicitly so the page size the pager shows is the one
 * that was actually requested.
 */
export const CMS_PAGE_SIZE = 10;
export const CMS_PAGE_SIZE_OPTIONS: readonly number[] = [10, 25, 50];
