import { InventoryBalance } from '@domain/models/inventory-balance.model';
import { I18nService } from '@core/i18n/i18n.service';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';

/**
 * `InventoryBalanceResource` eager-loads `variant.product` + `location` (since
 * the single-tenant read pass) — rows carry `variant_label` (product name +
 * SKU) and `location_label` (name), so the Variant/Location columns render
 * human-readable text. Variant links to its owning product (the only detail
 * page that exists); location has no detail page anywhere on this surface, so
 * it stays plain text.
 */
export function inventoryBalanceColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<InventoryBalance>[] {
  const dash = i18n.instant('inventoryBalances.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('inventoryBalances.columns.tenant'),
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      reference: (row) => ({ type: 'product' as const, id: row.variant_label?.id ?? null }),
      key: 'variant_id',
      header: i18n.instant('inventoryBalances.columns.variant'),
      cell: (row) =>
        row.variant_label?.product_name
          ? `${row.variant_label.product_name}${row.variant_label.sku ? ` — ${row.variant_label.sku}` : ''}`
          : row.variant_label?.sku?.trim() || `#${row.variant_id}`,
    },
    {
      key: 'location_id',
      header: i18n.instant('inventoryBalances.columns.location'),
      cell: (row) =>
        row.location_label?.name?.trim() ||
        row.location_label?.code?.trim() ||
        `#${row.location_id}`,
    },
    {
      key: 'on_hand',
      header: i18n.instant('inventoryBalances.columns.onHand'),
      align: 'end',
    },
    {
      key: 'reserved',
      header: i18n.instant('inventoryBalances.columns.reserved'),
      align: 'end',
    },
    {
      key: 'available',
      header: i18n.instant('inventoryBalances.columns.available'),
      align: 'end',
    },
    {
      key: 'low_stock_threshold',
      header: i18n.instant('inventoryBalances.columns.lowStockThreshold'),
      cell: (row) =>
        row.low_stock_threshold === null || row.low_stock_threshold === undefined
          ? dash
          : row.low_stock_threshold,
      align: 'end',
    },
    {
      key: 'is_low_stock',
      header: i18n.instant('inventoryBalances.columns.status'),
    },
    {
      key: 'created_at',
      header: i18n.instant('inventoryBalances.columns.createdAt'),
      cell: (row) =>
        row.created_at ? formatBackendUtcDateTime(row.created_at, locale, 'medium', dash) : dash,
    },
  ];
}

export interface InventoryBalanceFilterSources {
  tenant: EntitySelectSource;
}

/**
 * `variantId`/`locationId` are intentionally missing: no variant or
 * inventory-location list feature exists on this admin surface to back a
 * picker, so they stay relationship-scope-only keys. The generic search box
 * (filter-bar default) covers `InventoryBalanceFilter::search()` (location
 * code/name and tenant name/code) — the controller now whitelists it
 * (INV2-OPEN-2 resolved).
 */
export function inventoryBalanceFilters(
  i18n: I18nService,
  sources: InventoryBalanceFilterSources,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('inventoryBalances.filters.tenant'),
      source: sources.tenant,
    },
    {
      key: 'lowStock',
      label: i18n.instant('inventoryBalances.filters.lowStock'),
      options: [
        { label: i18n.instant('inventoryBalances.filters.lowStockOnly'), value: 1 },
        { label: i18n.instant('inventoryBalances.filters.allStock'), value: 0 },
      ],
    },
  ];
}

/** `is_low_stock` renders as a danger-variant chip — a neutral chip when healthy. */
export function inventoryBalanceStatusVariant(isLowStock: boolean): StatusChipVariant {
  return isLowStock ? 'danger' : 'neutral';
}

export function inventoryBalanceStatusLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    1: i18n.instant('inventoryBalances.status.lowStock'),
    0: i18n.instant('inventoryBalances.status.inStock'),
  };
}
