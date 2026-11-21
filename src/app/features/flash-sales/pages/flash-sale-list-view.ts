import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { I18nService } from '@core/i18n/i18n.service';
import { FlashSaleStatus, FlashSaleStatusValues } from '@domain/enums/flash-sale-status';
import { FlashSale } from '@domain/models/flash-sale.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';

const FLASH_SALE_STATUS_TRANSLATION_KEYS: Readonly<Record<FlashSaleStatus, string>> = {
  [FlashSaleStatus.DRAFT]: 'flashSales.status.draft',
  [FlashSaleStatus.ACTIVE]: 'flashSales.status.active',
  [FlashSaleStatus.ENDED]: 'flashSales.status.ended',
  [FlashSaleStatus.CANCELLED]: 'flashSales.status.cancelled',
};

export function flashSaleStatusLabels(
  i18n: I18nService,
): Readonly<Record<FlashSaleStatus, string>> {
  return withEnumColors(
    FlashSaleStatus,
    Object.fromEntries(
      FlashSaleStatusValues.map((status) => [
        status,
        i18n.instant(FLASH_SALE_STATUS_TRANSLATION_KEYS[status]),
      ]),
    ),
  ) as Readonly<Record<FlashSaleStatus, string>>;
}

/**
 * `status-chip` would otherwise derive polarity from the raw int and paint
 * `DRAFT = 1` green. Draft gray, active green, ended cobalt, cancelled rose.
 */
export function flashSaleStatusVariant(
  status: FlashSaleStatus | null | undefined,
): StatusChipVariant {
  switch (status) {
    case FlashSaleStatus.DRAFT:
      return 'muted';
    case FlashSaleStatus.ACTIVE:
      return 'success';
    case FlashSaleStatus.ENDED:
      return 'neutral';
    case FlashSaleStatus.CANCELLED:
      return 'danger';
    default:
      return 'neutral';
  }
}

function flashSaleStatusOptions(
  i18n: I18nService,
): readonly { label: string; value: FlashSaleStatus }[] {
  return FlashSaleStatusValues.map((value) => ({
    value,
    label: i18n.instant(FLASH_SALE_STATUS_TRANSLATION_KEYS[value]),
  }));
}

export function flashSaleColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<FlashSale>[] {
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      reference: (row) => ({ type: 'flash-sale' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('flashSales.columns.name'),
      cell: (row) => row.name,
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('flashSales.columns.tenant'),
      // Embedded `tenant` first; the session-wide lookup covers a `whenLoaded`
      // elision before the raw `#id`.
      cell: (row) => row.tenant?.name ?? tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      key: 'period',
      header: i18n.instant('flashSales.columns.period'),
      cell: (row) => {
        const start = row.starts_at
          ? formatBackendUtcDateTime(row.starts_at, locale, 'shortDate', '…')
          : '…';
        const end = row.ends_at
          ? formatBackendUtcDateTime(row.ends_at, locale, 'shortDate', '…')
          : '…';
        return `${start} → ${end}`;
      },
    },
    {
      key: 'products_count',
      header: i18n.instant('flashSales.columns.products'),
      align: 'end',
      cell: (row) => row.products_count ?? i18n.instant('flashSales.emptyValue'),
    },
    { key: 'status', header: i18n.instant('flashSales.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('flashSales.columns.createdAt'),
      cell: (row) =>
        formatBackendUtcDateTime(
          row.created_at,
          locale,
          'medium',
          i18n.instant('flashSales.emptyValue'),
        ),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function flashSaleFilters(
  i18n: I18nService,
  tenantSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('flashSales.filters.tenant'),
      source: tenantSource,
    },
    {
      key: 'status',
      label: i18n.instant('flashSales.filters.status'),
      options: flashSaleStatusOptions(i18n),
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
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('flashSales.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('flashSales.columns.updatedAt'), value: 'updated_at' },
    ],
  };
}
