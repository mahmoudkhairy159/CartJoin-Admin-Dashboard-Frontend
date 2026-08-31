import { I18nService } from '@core/i18n/i18n.service';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition, FilterBarSortDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { Banner } from '@domain/models/banner.model';
import { BannerPlacement, BannerPlacementValues } from '@domain/enums/banner-placement';

export const BANNER_SORTABLE_COLUMNS = ['id', 'sort_order', 'starts_at', 'ends_at', 'created_at'] as const;

export function bannerColumns(i18n: I18nService): readonly DataTableColumn<Banner>[] {
  return [
    { key: 'id', header: i18n.instant('banners.list.columns.id'), align: 'end' },
    { key: 'title', header: i18n.instant('banners.list.columns.title'), cell: (row) => row.translations?.[0]?.title ?? `#${row.id}` },
    { key: 'tenant', header: i18n.instant('banners.list.columns.tenant'), cell: (row) => row.tenant?.name ?? row.tenant?.code ?? `#${row.tenant_id}` },
    { key: 'placement', header: i18n.instant('banners.list.columns.placement'), cell: (row) => placementLabel(i18n, row.placement) },
    { key: 'sort_order', header: i18n.instant('banners.list.columns.sortOrder'), align: 'end' },
    { key: 'status', header: i18n.instant('banners.list.columns.status') },
    { key: 'actions', header: i18n.instant('banners.list.actions') },
  ];
}

export function bannerPlacementLabels(i18n: I18nService): Record<BannerPlacement, string> {
  return Object.fromEntries(
    BannerPlacementValues.map((placement) => [placement, placementLabel(i18n, placement)]),
  ) as Record<BannerPlacement, string>;
}

export function bannerStatusLabels(i18n: I18nService): Record<number, string> {
  return { 0: i18n.instant('status.inactive'), 1: i18n.instant('status.active') };
}

export function bannerFilters(i18n: I18nService, sources: { tenant: EntitySelectSource }): readonly FilterDefinition[] {
  return [
    { key: 'tenantId', label: i18n.instant('filters.tenant'), kind: 'entity', source: sources.tenant },
    {
      key: 'placement',
      label: i18n.instant('banners.filters.placement'),
      kind: 'select',
      options: BannerPlacementValues.map((value) => ({ value, label: placementLabel(i18n, value) })),
    },
    {
      key: 'isActive',
      label: i18n.instant('filters.status'),
      kind: 'select',
      options: [
        { value: 1, label: i18n.instant('status.active') },
        { value: 0, label: i18n.instant('status.inactive') },
      ],
    },
  ];
}

export function bannerSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: BANNER_SORTABLE_COLUMNS.map((field) => ({
      value: field,
      label: i18n.instant(`banners.sort.${field}`),
    })),
  };
}

function placementLabel(i18n: I18nService, placement: BannerPlacement): string {
  return i18n.instant(`banners.placements.${placement}`);
}
