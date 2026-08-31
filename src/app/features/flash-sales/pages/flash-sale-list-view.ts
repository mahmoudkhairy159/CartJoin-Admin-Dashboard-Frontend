import { I18nService } from '@core/i18n/i18n.service';
import { FlashSaleStatus, FlashSaleStatusValues } from '@domain/enums/flash-sale-status';
import { FlashSale } from '@domain/models/flash-sale.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition, FilterBarSortDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';

export const FLASH_SALE_SORTABLE_COLUMNS = ['id', 'starts_at', 'ends_at', 'created_at'] as const;

export function flashSaleColumns(i18n: I18nService): readonly DataTableColumn<FlashSale>[] {
  return [
    { key: 'id', header: i18n.instant('flashSales.list.columns.id'), align: 'end' },
    { key: 'name', header: i18n.instant('flashSales.list.columns.name') },
    { key: 'tenant', header: i18n.instant('flashSales.list.columns.tenant'), cell: (row) => row.tenant?.name ?? row.tenant?.code ?? `#${row.tenant_id}` },
    { key: 'status', header: i18n.instant('flashSales.list.columns.status') },
    { key: 'window', header: i18n.instant('flashSales.list.columns.window') },
    { key: 'products_count', header: i18n.instant('flashSales.list.columns.products'), align: 'end' },
    { key: 'actions', header: i18n.instant('flashSales.list.actions') },
  ];
}

export function flashSaleStatusLabels(i18n: I18nService): Record<FlashSaleStatus, string> {
  return Object.fromEntries(
    FlashSaleStatusValues.map((status) => [status, i18n.instant(`flashSales.status.${status}`)]),
  ) as Record<FlashSaleStatus, string>;
}

export function flashSaleFilters(i18n: I18nService, sources: { tenant: EntitySelectSource }): readonly FilterDefinition[] {
  return [
    { key: 'tenantId', label: i18n.instant('filters.tenant'), kind: 'entity', source: sources.tenant },
    {
      key: 'status',
      label: i18n.instant('flashSales.filters.status'),
      kind: 'select',
      options: FlashSaleStatusValues.map((value) => ({ value, label: i18n.instant(`flashSales.status.${value}`) })),
    },
  ];
}

export function flashSaleSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: FLASH_SALE_SORTABLE_COLUMNS.map((field) => ({
      value: field,
      label: i18n.instant(`flashSales.sort.${field}`),
    })),
  };
}
