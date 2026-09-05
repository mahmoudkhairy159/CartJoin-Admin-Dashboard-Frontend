import { Paginated } from '@core/models/paginated.model';
import { SeoMeta } from '@domain/models/seo.model';

/**
 * The `GET /seo/meta` envelope bypass — localized here, deliberately **not** in
 * the shared `ApiClient` normalizer.
 *
 * `SeoController::metaIndex()` returns `SeoMetaResource::collection($paginator)`
 * nested inside `successResponse()` (`SeoController.php:69-72`) instead of
 * passing a `…Collection` class the way `redirectIndex()` does two methods
 * above (`:42-45`). A nested `AnonymousResourceCollection` serialises through
 * `toArray()`, and Laravel's `PaginatedResourceResponse` only attaches the
 * pagination wrapper when a resource collection is *returned as the response* —
 * which it is not. So `data` is a **bare array** with no pagination metadata:
 *
 * ```jsonc
 * { "success": true, "statusCode": 200, "data": [ …one page of rows… ] }
 * ```
 *
 * `ApiClient.normalizeData()` only synthesises a `Paginated` when it recognises
 * a `pagination`/`meta` block, so the array falls through untouched — correct,
 * and the reason this bypass belongs here. Papering over it inside the shared
 * normalizer would hide the identical bug on the next endpoint that makes it.
 *
 * The backend still paginates internally
 * (`SeoMetaOverrideRepository::listGlobal()` → `->paginate($perPage)`,
 * `SeoMetaOverrideRepository.php:201-206`), so `?page=2` genuinely returns the
 * second page. What is missing is only the ability to *know* `total` and
 * `last_page` — hence load-more, never a numbered pager.
 */

/**
 * Stands in for the `total` the endpoint cannot report. Negative so it can
 * never be mistaken for a count if it ever leaks into a template, and exported
 * so a caller can assert against it rather than against a magic number.
 *
 * **Never render this.** `seoMetaTotalIsKnown()` is the guard.
 */
export const SEO_META_UNKNOWN_TOTAL = -1;

export interface SeoMetaPageAdaptation {
  /** Shaped for `ListPageController`, which is otherwise reused wholesale. */
  page: Paginated<SeoMeta>;
  /**
   * `true` once `GET /seo/meta` starts answering with a real `pagination`
   * object — i.e. the backend added the missing `SeoMetaCollection` and this
   * whole file can be deleted. The contract-shape spec asserts both states.
   */
  envelopeFixed: boolean;
}

/**
 * Reads whichever shape the endpoint returned.
 *
 * Today's shape is a bare array (`raw` is `SeoMeta[]`). The other branch is the
 * future: if `ApiClient` hands back an already-normalized `{items, pagination}`
 * the backend fix has landed, and the real figures are used as-is.
 */
export function adaptSeoMetaPage(
  raw: unknown,
  requested: { page: number; per_page: number },
): SeoMetaPageAdaptation {
  if (isNormalizedPage(raw)) {
    return { page: raw, envelopeFixed: true };
  }

  const items = Array.isArray(raw) ? (raw as SeoMeta[]) : [];
  const currentPage = Math.max(1, requested.page);

  // A full page came back, so another page *may* exist. This is the only
  // honest statement available without `total`/`last_page`, and it is encoded
  // as `last_page = current_page + 1` so `ListPageController`'s out-of-range
  // recovery (which fires on `current_page > last_page`) can never trigger on
  // a guess — the "you have gone past the end" case is handled explicitly by
  // the screen instead, with a "back to first page" action.
  const mayHaveMore = items.length >= requested.per_page && items.length > 0;

  return {
    envelopeFixed: false,
    page: {
      items,
      pagination: {
        total: SEO_META_UNKNOWN_TOTAL,
        per_page: requested.per_page,
        current_page: currentPage,
        last_page: mayHaveMore ? currentPage + 1 : currentPage,
        // Unknowable without `total`; a synthesised "1–15 of ?" would be a
        // fabricated range, so the footer omits it entirely.
        from: null,
        to: null,
      },
    },
  };
}

/** Whether a page's `total` is a real count rather than the sentinel. */
export function seoMetaTotalIsKnown(page: Paginated<SeoMeta> | null): boolean {
  return page !== null && page.pagination.total !== SEO_META_UNKNOWN_TOTAL;
}

/** "A further page may exist" — the load-more affordance's only input. */
export function seoMetaHasMore(page: Paginated<SeoMeta> | null): boolean {
  return page !== null && page.pagination.last_page > page.pagination.current_page;
}

function isNormalizedPage(value: unknown): value is Paginated<SeoMeta> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  const pagination = candidate['pagination'];

  return (
    Array.isArray(candidate['items']) &&
    typeof pagination === 'object' &&
    pagination !== null &&
    typeof (pagination as Record<string, unknown>)['total'] === 'number'
  );
}
