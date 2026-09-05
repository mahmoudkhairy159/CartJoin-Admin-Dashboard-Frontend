import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { ReviewListQuery } from '../models/review-filters.model';

/**
 * Exactly the keys `ReviewFilter` implements, plus `page` and the `per_page`
 * the controller reads explicitly (`Admin/ReviewController.php:42`).
 *
 * Deliberate absences:
 *
 * - **`sortBy` / `sortDirection`** — `ReviewRepository::listGlobal()` pins
 *   `->latest()` (`ReviewRepository.php:160-162`) and never reads them. They
 *   are dropped here rather than in the component so no caller can reintroduce
 *   them; `toListQueryParams()` (which *would* translate `query.sort`) is
 *   deliberately not used.
 * - **`X-Tenant-ID`** — never on the platform-admin surface. `?tenantId=` is
 *   the only tenant narrowing that exists (CLAUDE.md hard rule 2).
 * - **anything else** — the controller forwards `$request->query()` wholesale,
 *   so an unrecognised key is silently ignored and would return the unfiltered
 *   cross-tenant stream while the UI claimed a filter was applied.
 *
 * `dateRange` must reach Laravel as a real two-element query array:
 * `ReviewFilter::dateRange()` requires `is_array($dates) && count($dates) === 2`
 * (`ReviewFilter.php:53-60`), so a comma-joined scalar would be dropped.
 *
 * `isVerifiedPurchase` is carried as the scalar `0` or `1`.
 * `ReviewFilter::isVerifiedPurchase()` casts with `(bool)`, and PHP reads the
 * query string `"0"` as `false`, so "unverified only" is expressible — unlike a
 * presence-flag param, where `0` would be indistinguishable from "off".
 */
export function reviewListParams(query: ReviewListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    status: query.status,
    tenantId: query.tenantId,
    productId: query.productId,
    userId: query.userId,
    rating: query.rating,
    isVerifiedPurchase: query.isVerifiedPurchase,
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}
