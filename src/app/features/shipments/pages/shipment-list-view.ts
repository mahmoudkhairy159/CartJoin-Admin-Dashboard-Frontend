import { ShipmentStatus } from '@domain/enums/shipment-status';
import { Shipment } from '@domain/models/shipment.model';
import { I18nService } from '@core/i18n/i18n.service';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { shipmentStatusLabels } from '../shipment-display.util';

export { shipmentStatusLabels, shipmentStatusVariant } from '../shipment-display.util';

/**
 * `tenant` is embedded on every list row; the session-cached dropdown lookup
 * covers a `whenLoaded` elision before the raw `#id` is shown.
 */
export function shipmentColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<Shipment>[] {
  const dash = i18n.instant('shipments.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'carrier',
      header: i18n.instant('shipments.columns.carrier'),
      cell: (row) => row.carrier ?? dash,
    },
    {
      key: 'tracking_number',
      header: i18n.instant('shipments.columns.trackingNumber'),
      cell: (row) => row.tracking_number ?? dash,
    },
    {
      key: 'status',
      header: i18n.instant('shipments.columns.status'),
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('shipments.columns.tenant'),
      // The embedded tenant leads; the session-cached dropdown covers a
      // `whenLoaded` elision and the table renders the muted `#id` last.
      referenceName: (row) => row.tenant?.name ?? tenantLookup.nameFor(row.tenant_id) ?? null,
    },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order_id',
      header: i18n.instant('shipments.columns.order'),
      // `order` (with its `order_number`) rides the admin list's `indexWith()`;
      // a stale payload degrades to the muted `#id`.
      referenceName: (row) => row.order?.order_number ?? null,
    },
    {
      // Nullable — a shipment may have no vendor (tenant-fulfilled). No
      // lookup is needed: `vendor` rides the admin list's `indexWith()`. A
      // missing id renders no anchor (a null id resolves no commands) and
      // the shared dash; a present id renders the name or, for a stale
      // payload, the muted `#id`.
      reference: (row) => ({ type: 'vendor' as const, id: row.vendor_id }),
      key: 'vendor_id',
      header: i18n.instant('shipments.columns.vendor'),
      referenceName: (row) => row.vendor?.name ?? (row.vendor_id === null ? dash : null),
    },
    {
      key: 'shipped_at',
      header: i18n.instant('shipments.columns.shippedAt'),
      cell: (row) =>
        row.shipped_at ? formatBackendUtcDateTime(row.shipped_at, locale, 'medium', dash) : dash,
    },
    {
      key: 'delivered_at',
      header: i18n.instant('shipments.columns.deliveredAt'),
      cell: (row) =>
        row.delivered_at
          ? formatBackendUtcDateTime(row.delivered_at, locale, 'medium', dash)
          : dash,
    },
    {
      key: 'created_at',
      header: i18n.instant('shipments.columns.createdAt'),
      cell: (row) =>
        row.created_at ? formatBackendUtcDateTime(row.created_at, locale, 'medium', dash) : dash,
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ];
}

export interface ShipmentFilterSources {
  tenant: EntitySelectSource;
}

/**
 * Exactly the two controls the whitelist reaches: `tenantId` and `status`.
 * `search` is the generic filter-bar box (always on, carried by the base
 * `ListQuery`). `orderId`/`vendorId`/`dateRange` are implemented on
 * `ShipmentFilter` but dead on this admin surface (SHIP-OPEN-4) — no control
 * is rendered for them.
 */
export function shipmentFilters(
  i18n: I18nService,
  sources: ShipmentFilterSources,
): readonly FilterDefinition[] {
  const statusLabels = shipmentStatusLabels(i18n);

  return [
    {
      kind: 'select',
      key: 'attentionOnly',
      label: i18n.instant('shippingCharges.attention'),
      options: [{ value: 1, label: i18n.instant('shippingCharges.attentionOnly') }],
    },
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('shipments.filters.tenant'),
      source: sources.tenant,
    },
    {
      key: 'status',
      label: i18n.instant('shipments.filters.status'),
      options: Object.values(ShipmentStatus).map((value) => ({
        label: statusLabels[value] ?? String(value),
        value,
      })),
    },
  ];
}

/** Only the default allowlist — every other column degrades silently server-side. */
export function shipmentSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('shipments.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('shipments.columns.updatedAt'), value: 'updated_at' },
    ],
  };
}
