import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort, rangeQueryParams } from '@shared/utils/list-query';
import {
  CMS_PAGE_SIZE,
  CMS_SORTABLE_COLUMNS,
  CmsPageListQuery,
  ContentBlockListQuery,
  NavigationMenuListQuery,
} from '../models/cms-filters.model';

/**
 * List params for the three CMS moderation index endpoints.
 *
 * Shared rules, all three:
 *
 * - **`per_page` is always sent.** `BaseController::handleIndex` defaults it to
 *   **10** here, not the 15 `CrudApiService` assumes
 *   (`BaseController.php:176`), so leaving it off would make the pager's page
 *   size disagree with the server's.
 * - **`dateRange` must be a real two-element query array.**
 *   `CmsPageFilter::dateRange()` (and its two siblings) require
 *   `count($dates) === 2`, so a comma-joined scalar is dropped silently.
 *   `rangeQueryParams` emits `dateRange[0]=` / `dateRange[1]=`.
 * - **`X-Tenant-ID` is never attached** — `?tenantId=` is the only tenant
 *   narrowing on this surface, and the controller says so in as many words:
 *   "Admin is global — `tenantId` is an allowed filter here, not an injection
 *   risk, because this guard is the platform operator"
 *   (`CmsPageController.php:58-61`).
 * - **An out-of-whitelist `sortBy` is not sent at all.** See
 *   {@link cmsSortParams}.
 */
export function cmsPageListParams(query: CmsPageListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? CMS_PAGE_SIZE,
    search: query.search,
    tenantId: query.tenantId,
    status: query.status,
    ...cmsSortParams(query.sort),
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

export function navigationMenuListParams(
  query: NavigationMenuListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? CMS_PAGE_SIZE,
    search: query.search,
    tenantId: query.tenantId,
    // Free-form string column; there is no enum and no dropdown behind it.
    location: query.location,
    isActive: query.isActive,
    ...cmsSortParams(query.sort),
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

export function contentBlockListParams(
  query: ContentBlockListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? CMS_PAGE_SIZE,
    search: query.search,
    tenantId: query.tenantId,
    type: query.type,
    isActive: query.isActive,
    ...cmsSortParams(query.sort),
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

/**
 * Emits `sortBy`/`sortDirection` **only** for the three columns the backend
 * actually honours (`BaseController.php:77-80`).
 *
 * The filter is here rather than in the UI because the URL is user-editable:
 * a hand-typed `?sortBy=title` would otherwise ride to a server that coerces it
 * to `null` and returns default ordering, leaving the table showing a sort
 * indicator for an ordering that never happened. Dropping it keeps the request
 * and the rendered state honest.
 */
export function cmsSortParams(sort: ListQuerySort | undefined): Record<string, QueryParamValue> {
  if (!sort || !(CMS_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}
