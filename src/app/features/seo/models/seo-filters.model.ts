import { SeoEntityType } from '@domain/enums/seo-entity-type';
import { SeoRedirectType, SeoRedirectTypeValues } from '@domain/enums/seo-redirect-type';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';
import { seoEntityTypeQueryValue } from './seo-entity-type.map';

/**
 * `SeoController` never whitelists filters — it forwards `$request->query()`
 * wholesale into the service (`SeoController.php:37-40`, `:64-67`), which hands
 * it to `Model::filter($filters)`. So the legal key set is **exactly** the
 * Filter class, and there is no whitelisted-but-unimplemented key to worry
 * about.
 *
 * The inverse risk applies instead: a **misspelled** param is accepted by
 * `eloquentfilter`, ignored, and answered with a 200 that filtered nothing. The
 * two specs below are therefore the whole contract; nothing may be added to
 * them without a matching method in the PHP filter.
 */

/** `Modules/Seo/App/Filters/SeoRedirectFilter.php:11,23,28,33,38`. */
export interface SeoRedirectFilters {
  tenantId: number;
  /** `where('type', $type)` against the `unsignedSmallInteger` column — 301/302. */
  type: SeoRedirectType;
  /**
   * `where('is_active', (bool) $value)`.
   *
   * Sent as `1`/`0`, never `true`/`false`: PHP's `(bool) "0"` is `false` but
   * `(bool) "false"` is **`true`**, so the string form would silently invert
   * the "inactive only" view (`SeoRedirectFilter.php:33-36`).
   */
  isActive: 0 | 1;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const SEO_REDIRECT_FILTER_SPEC: FilterSpec<SeoRedirectFilters> = {
  tenantId: positiveIntegerQueryValue,
  // 301/302, not 1/2 — the generated values are the HTTP codes themselves.
  type: intEnumQueryValue(SeoRedirectTypeValues),
  isActive: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type SeoRedirectListQuery = ListQuery<SeoRedirectFilters>;

/** `Modules/Seo/App/Filters/SeoMetaOverrideFilter.php:11,69,74,79,84,89`. */
export interface SeoMetaFilters {
  tenantId: number;
  /** The **int**, never the slug the response carries — see `seo-entity-type.map.ts`. */
  entityType: SeoEntityType;
  entityId: number;
  /** `where('noindex', (bool) $value)` — same `1`/`0` rule as `isActive`. */
  noindex: 0 | 1;
  dateRange: readonly [string, string];
}

export const SEO_META_FILTER_SPEC: FilterSpec<SeoMetaFilters> = {
  tenantId: positiveIntegerQueryValue,
  entityType: seoEntityTypeQueryValue,
  entityId: positiveIntegerQueryValue,
  noindex: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type SeoMetaListQuery = ListQuery<SeoMetaFilters>;

/**
 * **Nothing is sortable on either list.** Both repositories call `->latest()`
 * before `->paginate()` (`SeoRedirectRepository.php:81-86`,
 * `SeoMetaOverrideRepository.php:201-206`), the controller never reads
 * `sortBy`/`sortDirection` (`SeoController.php:35-73`), and because
 * `SeoController` does not extend `BaseController` the `indexSortBy()`
 * machinery is not in play either.
 *
 * Exported as an explicit empty list so the intent survives a future reader:
 * `hit_count DESC` — the single most useful oversight query on the redirects
 * screen — is genuinely unreachable, not merely unimplemented here.
 */
export const SEO_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * `(int) $request->get('per_page', 15)` on both indexes
 * (`SeoController.php:39`, `:66`) — **15**, not the `BaseController` default of
 * 10 used everywhere else. No cap is applied, so a size selector is honest.
 */
export const SEO_PAGE_SIZE = 15;
export const SEO_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
