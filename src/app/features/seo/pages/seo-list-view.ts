import { I18nService } from '@core/i18n/i18n.service';
import { SeoRedirectType, SeoRedirectTypeValues } from '@domain/enums/seo-redirect-type';
import { SeoMeta, SeoRedirect } from '@domain/models/seo.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  SEO_ENTITY_TYPE_SLUG_VALUES,
  SEO_ENTITY_TYPE_VALUES,
  SeoEntityTypeSlug,
} from '../models/seo-entity-type.map';

/**
 * Column and filter builders for the two SEO lists. Kept beside the pages, in
 * the `search-query-log-list-view.ts` shape, so the components stay about state
 * and the contract notes stay next to the thing they constrain.
 */

// --- Redirect type -----------------------------------------------------------

/**
 * `SeoRedirectType` values are **HTTP status codes** — `301` and `302`, not
 * 1-based ordinals (`Modules/Seo/App/Enums/SeoRedirectType.php:15-18`, a
 * documented deliberate exception at `:8-14`). Any shared helper that assumes
 * "enum value − 1 = index" is wrong here; this map is keyed by the real value.
 *
 * The copy **embeds the numeral** — "Moved Permanently (301)", matching the
 * server's own `lang/en/app.php:19` and `lang/ar/app.php:19` — so a screen must
 * render the label *or* a `301` badge, never both.
 */
export function seoRedirectTypeLabels(
  i18n: I18nService,
): Readonly<Record<SeoRedirectType, string>> {
  return {
    [SeoRedirectType.MOVED_PERMANENTLY]: i18n.instant('seo.redirectType.301'),
    [SeoRedirectType.FOUND]: i18n.instant('seo.redirectType.302'),
  };
}

/**
 * Neither code is a success or a failure — only `is_active` has polarity on
 * this screen — but a single shared constant painted 301 and 302 the same
 * cobalt, so the column carried no signal at all.
 *
 * The permanent redirect is the consequential one (search engines bake it
 * in), so it keeps the neutral informational treatment and the temporary 302
 * takes `info` (sky). `warning` is deliberately not used: a 302 is not an
 * error and nothing is waiting on anyone. An unrecognised code — the column
 * renders whatever the wire sent — falls to `muted`.
 */
export function seoRedirectTypeVariant(type: SeoRedirectType | null): StatusChipVariant {
  switch (type) {
    case SeoRedirectType.MOVED_PERMANENTLY:
      return 'neutral';
    case SeoRedirectType.FOUND:
      return 'info';
    default:
      return 'muted';
  }
}

export function seoRedirectTypeOptions(i18n: I18nService) {
  const labels = seoRedirectTypeLabels(i18n);
  return SeoRedirectTypeValues.map((value) => ({ label: labels[value], value }));
}

// --- Entity type -------------------------------------------------------------

/** Keyed by the **slug**, because that is what a response row contains. */
export function seoEntityTypeLabels(
  i18n: I18nService,
): Readonly<Record<SeoEntityTypeSlug, string>> {
  return {
    product: i18n.instant('seo.entityType.product'),
    category: i18n.instant('seo.entityType.category'),
    page: i18n.instant('seo.entityType.page'),
    brand: i18n.instant('seo.entityType.brand'),
  };
}

/**
 * The filter's option **values are the ints**, even though the labels are built
 * from the slugs: `SeoMetaOverrideFilter::entityType()` compares against the
 * raw tinyint column (`SeoMetaOverrideFilter.php:74-77`). Sending a slug here
 * would return 200 with zero rows.
 */
export function seoEntityTypeOptions(i18n: I18nService) {
  const labels = seoEntityTypeLabels(i18n);
  return SEO_ENTITY_TYPE_SLUG_VALUES.map((slug) => ({
    label: labels[slug],
    value: SEO_ENTITY_TYPE_VALUES[slug],
  }));
}

// --- Redirects list ----------------------------------------------------------

export function seoRedirectColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<SeoRedirect>[] {
  const dash = i18n.instant('seo.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      // `SeoRedirectResource` emits `tenant_id` and nothing else — neither
      // repository passes `with(['tenant'])` (`SeoRedirectRepository.php:81-94`)
      // and the resource has no `tenant` object. The cached session-wide
      // dropdown is the only name source; an unresolved id degrades to `#id`.
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('seo.columns.tenant'),
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    { key: 'path', header: i18n.instant('seo.redirects.columns.path') },
    { key: 'type', header: i18n.instant('seo.redirects.columns.type') },
    { key: 'is_active', header: i18n.instant('seo.columns.status') },
    {
      key: 'hit_count',
      header: i18n.instant('seo.redirects.columns.hitCount'),
      align: 'end',
      cell: (row) => row.hit_count,
    },
    {
      key: 'created_at',
      header: i18n.instant('seo.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
  ];
}

export function seoRedirectFilterDefinitions(
  i18n: I18nService,
  sources: { tenant: EntitySelectSource },
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('seo.filters.tenant'),
      source: sources.tenant,
    },
    {
      key: 'type',
      label: i18n.instant('seo.redirects.filters.type'),
      options: seoRedirectTypeOptions(i18n),
    },
    {
      key: 'isActive',
      label: i18n.instant('seo.filters.status'),
      // `1`/`0`, not `true`/`false`: `(bool) "false"` is `true` in PHP, so the
      // string form would make "inactive only" silently mean "active only".
      options: [
        { label: i18n.instant('seo.status.active'), value: 1 },
        { label: i18n.instant('seo.status.inactive'), value: 0 },
      ],
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('seo.filters.dateRange'),
      placeholder: i18n.instant('seo.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}

// --- Meta list ---------------------------------------------------------------

export function seoMetaColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<SeoMeta>[] {
  const dash = i18n.instant('seo.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('seo.columns.tenant'),
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    { key: 'entity_type', header: i18n.instant('seo.meta.columns.entityType') },
    {
      key: 'entity_id',
      header: i18n.instant('seo.meta.columns.entityId'),
      align: 'end',
      // Deliberately not an `app-entity-link`: `entity_type` is a *content*
      // discriminator, and the target row may belong to a tenant this operator
      // cannot open. Nothing in the payload proves the destination exists.
      cell: (row) => row.entity_id,
    },
    { key: 'title', header: i18n.instant('seo.meta.columns.title') },
    { key: 'canonical_url', header: i18n.instant('seo.meta.columns.canonicalUrl') },
    { key: 'noindex', header: i18n.instant('seo.meta.columns.noindex') },
    {
      key: 'updated_at',
      header: i18n.instant('seo.columns.updatedAt'),
      cell: (row) => formatBackendUtcDateTime(row.updated_at, locale, 'medium', dash),
    },
  ];
}

export function seoMetaFilterDefinitions(
  i18n: I18nService,
  sources: { tenant: EntitySelectSource },
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('seo.filters.tenant'),
      source: sources.tenant,
    },
    {
      key: 'entityType',
      label: i18n.instant('seo.meta.filters.entityType'),
      options: seoEntityTypeOptions(i18n),
    },
    {
      kind: 'text',
      key: 'entityId',
      label: i18n.instant('seo.meta.filters.entityId'),
      placeholder: i18n.instant('seo.meta.filters.entityIdPlaceholder'),
      dir: 'ltr',
    },
    {
      key: 'noindex',
      label: i18n.instant('seo.meta.filters.noindex'),
      options: [
        { label: i18n.instant('seo.meta.noindex.on'), value: 1 },
        { label: i18n.instant('seo.meta.noindex.off'), value: 0 },
      ],
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('seo.filters.dateRange'),
      placeholder: i18n.instant('seo.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
