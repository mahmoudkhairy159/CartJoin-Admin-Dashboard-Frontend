import { Paginated } from '@core/models/paginated.model';
import { SeoMeta } from '@domain/models/seo.model';

/** Older deployments return only the items for the requested page. */
export const SEO_META_UNKNOWN_TOTAL = -1;

export function adaptSeoMetaPage(
  raw: unknown,
  requested: { page: number; per_page: number },
): Paginated<SeoMeta> {
  if (isNormalizedPage(raw)) return raw;

  const items = Array.isArray(raw) ? (raw as SeoMeta[]) : [];
  const currentPage = Math.max(1, requested.page);
  const mayHaveMore = items.length >= requested.per_page && items.length > 0;

  return {
    items,
    pagination: {
      total: SEO_META_UNKNOWN_TOTAL,
      per_page: requested.per_page,
      current_page: currentPage,
      last_page: mayHaveMore ? currentPage + 1 : currentPage,
      from: null,
      to: null,
    },
  };
}

export function seoMetaTotalIsKnown(page: Paginated<SeoMeta> | null): boolean {
  return page !== null && page.pagination.total !== SEO_META_UNKNOWN_TOTAL;
}

export function seoMetaHasMore(page: Paginated<SeoMeta> | null): boolean {
  return page !== null && page.pagination.last_page > page.pagination.current_page;
}

function isNormalizedPage(value: unknown): value is Paginated<SeoMeta> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;

  const candidate = value as Record<string, unknown>;
  const pagination = candidate['pagination'];
  return (
    Array.isArray(candidate['items']) &&
    typeof pagination === 'object' &&
    pagination !== null &&
    typeof (pagination as Record<string, unknown>)['total'] === 'number'
  );
}
