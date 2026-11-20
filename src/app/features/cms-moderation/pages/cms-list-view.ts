import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { I18nService } from '@core/i18n/i18n.service';
import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { ContentBlockType } from '@domain/enums/content-block-type';
import { NavigationMenuItemLinkType } from '@domain/enums/navigation-menu-item-link-type';
import { CmsPage, ContentBlock, NavigationMenu } from '@domain/models/cms.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
  FilterOption,
} from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';

/**
 * Columns, filters and label maps for the three CMS moderation lists.
 *
 * Two rules run through everything below.
 *
 * **Enum values are never written by hand.** `CmsPageStatus`,
 * `ContentBlockType` and `NavigationMenuItemLinkType` are generated from the
 * PHP enums (`scripts/generate-backend-types.mjs`); the payload's
 * `status_label` / `type_label` / `link_type_label` are *localised* by the
 * backend (`CmsPageStatus.php:22-29` and siblings call `__('cms::app…')`
 * against real en/ar entries, unlike several other modules) but are treated as
 * a fallback only, so chips stay consistent with the rest of the app and do not
 * depend on a round trip.
 *
 * **The owning-tenant column resolves client-side.** All three controllers
 * eager-load `'tenant'` and none of the three Base resources emits it
 * (cms-moderation.md Constraint 6), so the only name source is the cached
 * `/tenants/list-dropdown` projection behind `TenantLookup`; an unresolved id
 * degrades to `#<id>` rather than to a blank cell.
 */

export function cmsPageStatusLabels(i18n: I18nService): Record<CmsPageStatus, string> {
  return withEnumColors(CmsPageStatus, {
    [CmsPageStatus.DRAFT]: i18n.instant('cms.pages.statuses.draft'),
    [CmsPageStatus.PUBLISHED]: i18n.instant('cms.pages.statuses.published'),
    [CmsPageStatus.ARCHIVED]: i18n.instant('cms.pages.statuses.archived'),
  });
}

/**
 * `published` is the only "live on the storefront" state, so it is the only
 * green one; `archived` is what moderation produces and reads as the danger
 * colour; `draft` is neutral. Without an explicit variant the chip would derive
 * one from the raw int (`1` → success, `0` → danger), which would paint *draft*
 * green and published neutral — exactly backwards.
 */
export function cmsPageStatusVariant(status: CmsPageStatus | null): StatusChipVariant {
  switch (status) {
    case CmsPageStatus.DRAFT:
      return 'muted';
    case CmsPageStatus.PUBLISHED:
      return 'success';
    case CmsPageStatus.ARCHIVED:
      return 'muted';
    default:
      return 'neutral';
  }
}

/** Status tones express positive, negative, attention or neutral meaning. */
export function contentBlockTypeVariant(type: ContentBlockType | null): StatusChipVariant {
  switch (type) {
    case ContentBlockType.HTML:
      return 'neutral';
    case ContentBlockType.MARKDOWN:
      return 'neutral';
    case ContentBlockType.TEXT:
      return 'neutral';
    default:
      return 'muted';
  }
}

export function contentBlockTypeLabels(i18n: I18nService): Record<ContentBlockType, string> {
  return withEnumColors(ContentBlockType, {
    [ContentBlockType.HTML]: i18n.instant('cms.blocks.types.html'),
    [ContentBlockType.TEXT]: i18n.instant('cms.blocks.types.text'),
    [ContentBlockType.MARKDOWN]: i18n.instant('cms.blocks.types.markdown'),
    [ContentBlockType.IMAGE_CTA]: i18n.instant('cms.blocks.types.imageCta'),
    [ContentBlockType.PRODUCT_LIST]: i18n.instant('cms.blocks.types.productList'),
  });
}

export function navigationLinkTypeLabels(
  i18n: I18nService,
): Record<NavigationMenuItemLinkType, string> {
  return withEnumColors(NavigationMenuItemLinkType, {
    [NavigationMenuItemLinkType.CMS_PAGE]: i18n.instant('cms.menus.linkTypes.cmsPage'),
    [NavigationMenuItemLinkType.CATEGORY]: i18n.instant('cms.menus.linkTypes.category'),
    [NavigationMenuItemLinkType.EXTERNAL]: i18n.instant('cms.menus.linkTypes.external'),
    [NavigationMenuItemLinkType.NONE]: i18n.instant('cms.menus.linkTypes.none'),
    [NavigationMenuItemLinkType.PRODUCT]: i18n.instant('cms.menus.linkTypes.product'),
  });
}

export function activeStatusLabels(i18n: I18nService): Record<0 | 1, string> {
  return {
    0: i18n.instant('status.inactive'),
    1: i18n.instant('status.active'),
  };
}

// ---------------------------------------------------------------------------
// CMS pages
// ---------------------------------------------------------------------------

export function cmsPageColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<CmsPage>[] {
  const dash = i18n.instant('cms.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'title', header: i18n.instant('cms.pages.columns.title'), cell: (row) => row.title },
    { key: 'slug', header: i18n.instant('cms.pages.columns.slug'), cell: (row) => row.slug },
    { key: 'status', header: i18n.instant('cms.pages.columns.status') },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('cms.columns.tenant'),
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      key: 'published_at',
      header: i18n.instant('cms.pages.columns.publishedAt'),
      cell: (row) => formatBackendUtcDateTime(row.published_at, locale, 'medium', dash),
    },
    {
      key: 'updated_at',
      header: i18n.instant('cms.columns.updatedAt'),
      cell: (row) => formatBackendUtcDateTime(row.updated_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function cmsPageFilters(
  i18n: I18nService,
  tenantSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('cms.filters.tenant'),
      source: tenantSource,
    },
    {
      key: 'status',
      label: i18n.instant('cms.pages.filters.status'),
      options: cmsPageStatusOptions(i18n),
    },
    dateRangeFilter(i18n),
  ];
}

function cmsPageStatusOptions(i18n: I18nService): readonly FilterOption[] {
  return [
    { label: i18n.instant('cms.pages.statuses.draft'), value: CmsPageStatus.DRAFT },
    { label: i18n.instant('cms.pages.statuses.published'), value: CmsPageStatus.PUBLISHED },
    { label: i18n.instant('cms.pages.statuses.archived'), value: CmsPageStatus.ARCHIVED },
  ];
}

// ---------------------------------------------------------------------------
// Navigation menus
// ---------------------------------------------------------------------------

export function navigationMenuColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<NavigationMenu>[] {
  const dash = i18n.instant('cms.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'name', header: i18n.instant('cms.menus.columns.name'), cell: (row) => row.name },
    {
      // Free-form string column, never an enum — rendered as plain text.
      key: 'location',
      header: i18n.instant('cms.menus.columns.location'),
      cell: (row) => row.location ?? dash,
    },
    { key: 'is_active', header: i18n.instant('cms.columns.status') },
    {
      key: 'items_count',
      header: i18n.instant('cms.menus.columns.items'),
      align: 'end',
      cell: (row) => row.items?.length ?? 0,
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('cms.columns.tenant'),
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      key: 'updated_at',
      header: i18n.instant('cms.columns.updatedAt'),
      cell: (row) => formatBackendUtcDateTime(row.updated_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
    // Deliberately NO `link_target` column: `index()` never runs
    // `resolveItemTargets()` (`NavigationMenuController.php:74-77`), so on a
    // list row the field is `null` for every page/category item regardless of
    // whether the target exists. Showing it here would report every internal
    // link as broken. It belongs on the detail screen only (Constraint 5).
  ];
}

export function navigationMenuFilters(
  i18n: I18nService,
  tenantSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('cms.filters.tenant'),
      source: tenantSource,
    },
    {
      // A text input, not a select: `location` is a free-form varchar unique
      // per tenant (`create_navigation_menus_table.php:17,24`) with no enum and
      // no dropdown endpoint behind it, so any fixed option list would be a
      // guess at what tenants happen to have named their menus.
      kind: 'text',
      key: 'location',
      label: i18n.instant('cms.menus.filters.location'),
      placeholder: i18n.instant('cms.menus.filters.locationPlaceholder'),
      dir: 'auto',
    },
    {
      key: 'isActive',
      label: i18n.instant('cms.filters.status'),
      options: activeOptions(i18n),
    },
    dateRangeFilter(i18n),
  ];
}

// ---------------------------------------------------------------------------
// Content blocks
// ---------------------------------------------------------------------------

export function contentBlockColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<ContentBlock>[] {
  const dash = i18n.instant('cms.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'key', header: i18n.instant('cms.blocks.columns.key'), cell: (row) => row.key },
    { key: 'type', header: i18n.instant('cms.blocks.columns.type') },
    { key: 'is_active', header: i18n.instant('cms.columns.status') },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('cms.columns.tenant'),
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      key: 'updated_at',
      header: i18n.instant('cms.columns.updatedAt'),
      cell: (row) => formatBackendUtcDateTime(row.updated_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function contentBlockFilters(
  i18n: I18nService,
  tenantSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('cms.filters.tenant'),
      source: tenantSource,
    },
    {
      key: 'type',
      label: i18n.instant('cms.blocks.filters.type'),
      options: contentBlockTypeOptions(i18n),
    },
    {
      key: 'isActive',
      label: i18n.instant('cms.filters.status'),
      options: activeOptions(i18n),
    },
    dateRangeFilter(i18n),
  ];
}

function contentBlockTypeOptions(i18n: I18nService): readonly FilterOption[] {
  return [
    { label: i18n.instant('cms.blocks.types.html'), value: ContentBlockType.HTML },
    { label: i18n.instant('cms.blocks.types.text'), value: ContentBlockType.TEXT },
    { label: i18n.instant('cms.blocks.types.markdown'), value: ContentBlockType.MARKDOWN },
    { label: i18n.instant('cms.blocks.types.imageCta'), value: ContentBlockType.IMAGE_CTA },
    { label: i18n.instant('cms.blocks.types.productList'), value: ContentBlockType.PRODUCT_LIST },
  ];
}

// ---------------------------------------------------------------------------
// Shared
// ---------------------------------------------------------------------------

/**
 * The sort options offered by all three lists.
 *
 * Exactly the `BaseController` default whitelist (`BaseController.php:77-80`) —
 * none of the three controllers overrides `indexSortableColumns()`. Offering
 * "sort by title / key / location / status" would render a control that the
 * server silently coerces to `null`.
 */
export function cmsSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('cms.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('cms.columns.updatedAt'), value: 'updated_at' },
    ],
  };
}

function activeOptions(i18n: I18nService): readonly FilterOption[] {
  return [
    { label: i18n.instant('status.active'), value: 1 },
    { label: i18n.instant('status.inactive'), value: 0 },
  ];
}

/** `whereBetween('created_at', $dates)`; the pair rides as `from,to` in the URL. */
function dateRangeFilter(i18n: I18nService): FilterDefinition {
  return {
    kind: 'text',
    key: 'dateRange',
    label: i18n.instant('cms.filters.dateRange'),
    placeholder: i18n.instant('cms.filters.dateRangePlaceholder'),
    dir: 'ltr',
  };
}
