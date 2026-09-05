import { ReviewStatus, ReviewStatusValues } from '@domain/enums/review-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/Review/App/Filters/ReviewFilter.php:11-60` — the complete set of
 * filter methods, and therefore the complete set of legal keys.
 *
 * `Admin\ReviewController::index` forwards `$request->query()` wholesale
 * (`ReviewController.php:40-43`), so a key with no matching filter method is
 * **silently ignored** rather than rejected — sending an invented one would
 * quietly return the unfiltered, cross-tenant review stream. Nothing outside
 * this interface is ever put on the wire.
 *
 * Notes per key, from the filter source:
 *
 * - `search` (`:11-21`) matches `title`/`body` LIKE plus the reviewer's
 *   `name`/`email` — so the search box legitimately covers the author.
 * - `status` (`:23-26`) is a bare `where('status', $status)` against a
 *   `tinyInteger` column cast to the int-backed `ReviewStatus`. It is parsed
 *   with `intEnumQueryValue`, not `enumQueryValue`: a URL hands the value back
 *   as the string `"4"`, which would never match the numeric member.
 * - `tenantId` (`:28-31`) is the only cross-tenant narrowing that exists; the
 *   `X-Tenant-ID` header is never sent on this surface.
 * - `productId` (`:33-36`) / `userId` (`:38-41`) are plain id equality and
 *   double as the immutable `RELATED_LIST_SCOPE` keys a Product or Customer
 *   detail page injects.
 * - `rating` (`:43-46`) is `where('rating', $rating)` — an exact match, not a
 *   minimum, so the control is a 1–5 select rather than a "3 stars and up".
 * - `isVerifiedPurchase` (`:48-51`) casts with `(bool)`, and PHP reads the
 *   string `"0"` as false, so the `0 | 1` scalar the filter bar emits is read
 *   correctly in both directions.
 * - `dateRange` (`:53-60`) requires `is_array($dates) && count($dates) === 2`
 *   and must therefore reach Laravel as `dateRange[0]=&dateRange[1]=`.
 */
export interface ReviewFilters {
  status: ReviewStatus;
  tenantId: number;
  productId: number;
  userId: number;
  /** Exact star match, 1–5 (`where('rating', $rating)`). */
  rating: number;
  /** `where('is_verified_purchase', (bool) $value)` — a `0 | 1` scalar. */
  isVerifiedPurchase: 0 | 1;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const reviewStatusQueryValue = intEnumQueryValue(ReviewStatusValues);

/** `rating` is a `tinyInteger` column populated 1–5 by the storefront form. */
export const REVIEW_RATINGS: readonly number[] = [1, 2, 3, 4, 5];

const reviewRatingQueryValue = (raw: unknown): number | undefined => {
  const parsed = positiveIntegerQueryValue(raw);
  return parsed !== undefined && REVIEW_RATINGS.includes(parsed) ? parsed : undefined;
};

export const REVIEW_FILTER_SPEC: FilterSpec<ReviewFilters> = {
  status: reviewStatusQueryValue,
  tenantId: positiveIntegerQueryValue,
  productId: positiveIntegerQueryValue,
  userId: positiveIntegerQueryValue,
  rating: reviewRatingQueryValue,
  isVerifiedPurchase: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type ReviewListQuery = ListQuery<ReviewFilters>;

/**
 * **Nothing is sortable.** `ReviewRepository::listGlobal()`
 * (`ReviewRepository.php:157-163`) is `Review::filter($filters)->latest()
 * ->paginate($perPage)` — a hard-coded newest-first ordering with no branch
 * that reads `sortBy`/`sortDirection`. Every header therefore renders as a
 * disabled `mat-sort-header` and no sort state ever reaches the URL or the
 * query string; a sortable header here would be a sorted-looking control over
 * unsorted data.
 */
export const REVIEW_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * `Admin\ReviewController::index` reads `(int) $request->get('per_page', 15)`
 * explicitly (`ReviewController.php:42`) and applies no cap, so a page-size
 * selector is honest here.
 */
export const REVIEW_PAGE_SIZE = 15;
export const REVIEW_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
