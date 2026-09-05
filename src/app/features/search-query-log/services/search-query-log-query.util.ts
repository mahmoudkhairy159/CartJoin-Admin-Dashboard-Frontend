import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { SearchQueryLogListQuery } from '../models/search-query-log-filters.model';

/**
 * Only the keys `Admin\SearchController::queryLog` copies into its filter
 * payload, plus `page` and the `per_page` it reads explicitly.
 *
 * Deliberate absences:
 *
 * - **`sortBy`/`sortDirection`** — `getQueryLog()` paginates a builder with a
 *   fixed `latest()` ordering and never reads them.
 * - **`X-Tenant-ID`** — never on this application's surface; `?tenantId=` is
 *   the only tenant narrowing that exists.
 *
 * `dateRange` must reach Laravel as a real two-element query array: the
 * controller keeps it only when `is_array($request->input('dateRange'))`, and
 * `SearchQueryLogFilter::dateRange()` then requires `count($dates) === 2`, so a
 * comma-joined scalar would be dropped twice over.
 *
 * `search` **is** supported, contrary to the feature guide's filter list: the
 * controller forwards it in its first `$request->filled()` branch
 * (`SearchController.php:45-47`) and `SearchQueryLogFilter::search()` matches
 * `query` LIKE plus the owning tenant's translated `name` and `code`. The guide
 * transcribed the branches below it and skipped that one; the route file wins
 * (AGENTS.md rule 1), and searching the query text is this screen's whole point.
 */
export function searchQueryLogListParams(
  query: SearchQueryLogListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    tenantId: query.tenantId,
    // A presence flag: `$request->boolean('zeroResultsOnly')` reads `1` as
    // true, and the key is omitted entirely when the toggle is off.
    zeroResultsOnly: query.zeroResultsOnly,
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}
