import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import {
  SEO_PAGE_SIZE,
  SeoMetaListQuery,
  SeoRedirectListQuery,
} from '../models/seo-filters.model';

/**
 * The two list param builders. Both send **only** keys implemented by the
 * matching PHP filter class — a misspelled key returns 200 and filters nothing
 * (`SeoController` applies no whitelist, `SeoController.php:37-40`, `:64-67`).
 *
 * Deliberate absences, shared by both:
 *
 * - **`sortBy` / `sortDirection`** — never read. Both repositories paginate a
 *   fixed `latest()` builder (`SeoRedirectRepository.php:81-86`,
 *   `SeoMetaOverrideRepository.php:201-206`). `toListQueryParams()` would have
 *   emitted them from a `sort` in the URL, which is why neither builder uses
 *   it: sending them would look like sorting worked.
 * - **`X-Tenant-ID`** — never on this application's surface. `?tenantId=` is
 *   the only tenant narrowing that exists (CLAUDE.md hard rule 2).
 *
 * `dateRange` must reach Laravel as a real two-element indexed array: both
 * filters guard on `count($dates) === 2` (`SeoRedirectFilter.php:38-45`,
 * `SeoMetaOverrideFilter.php:89-96`), so a comma-joined scalar is dropped.
 *
 * `per_page` is sent explicitly on every request. The controller default is 15
 * (`SeoController.php:39`, `:66`) — not the 10 the rest of the platform uses —
 * so relying on the default would silently change page size per endpoint.
 */

export function seoRedirectListParams(
  query: SeoRedirectListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? SEO_PAGE_SIZE,
    // Matches `from_path` OR `to_path` OR the owning tenant's translated
    // name/code (`SeoRedirectFilter.php:11-21`).
    search: query.search,
    tenantId: query.tenantId,
    // 301/302 — the HTTP code, straight onto the wire.
    type: query.type,
    // `1`/`0`, never `true`/`false`: PHP `(bool) "false"` is `true`.
    isActive: query.isActive,
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

export function seoMetaListParams(query: SeoMetaListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? SEO_PAGE_SIZE,
    // Matches `title` OR `canonical_url` OR the owning tenant
    // (`SeoMetaOverrideFilter.php:11-21`).
    search: query.search,
    tenantId: query.tenantId,
    // The **int**. The response serialises the slug; the filter compares the
    // raw tinyint column. Sending the slug returns zero rows, silently.
    entityType: query.entityType,
    entityId: query.entityId,
    noindex: query.noindex,
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}
