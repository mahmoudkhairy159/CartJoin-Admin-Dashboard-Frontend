import {
  FilterSpec,
  ListQuery,
  QueryValueParser,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `Admin\SearchController::queryLog` builds its filter payload by hand
 * (`SearchController.php:46-56`) rather than forwarding the request, so the
 * legal key set is exactly what that method copies across — narrower than
 * `SearchQueryLogFilter` implements.
 *
 * Note the param name: it is **`zeroResultsOnly`**, read through
 * `$request->boolean(...)`, not an `isActive`-style `0|1` flag. `boolean()`
 * accepts `1`/`"1"`/`"true"`/`"on"`/`"yes"`, and the filter method is a no-op
 * for a falsy value, so the flag is carried as the scalar `1` and simply
 * omitted when off.
 */
export const zeroResultsFlagQueryValue: QueryValueParser<1> = (raw: unknown) =>
  raw === 1 || raw === '1' ? 1 : undefined;

export interface SearchQueryLogFilters {
  tenantId: number;
  /** Presence-only flag → `where('result_count', 0)`. */
  zeroResultsOnly: 1;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const SEARCH_QUERY_LOG_FILTER_SPEC: FilterSpec<SearchQueryLogFilters> = {
  tenantId: positiveIntegerQueryValue,
  zeroResultsOnly: zeroResultsFlagQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type SearchQueryLogListQuery = ListQuery<SearchQueryLogFilters>;

/**
 * **Nothing is sortable.** `SearchQueryLogRepository` inherits
 * `CustomBaseRepository::getAll()`, and `SearchService::getQueryLog()` paginates
 * that builder with its fixed `latest()` ordering — `sortBy`/`sortDirection`
 * are never read on this path.
 */
export const SEARCH_QUERY_LOG_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * The controller reads `(int) $request->get('per_page', 15)` explicitly and
 * applies no cap, so a page-size selector is honest here.
 */
export const SEARCH_QUERY_LOG_PAGE_SIZE = 15;
export const SEARCH_QUERY_LOG_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];

/** How many rows the client-side "top queries on this page" summary shows. */
export const SEARCH_QUERY_LOG_TOP_QUERIES = 5;
