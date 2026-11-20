import { ShipmentStatus, ShipmentStatusValues } from '@domain/enums/shipment-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/Shipping/App/Filters/ShipmentFilter.php` implements `search`
 * (carrier/tracking LIKE), `status`, `tenantId`, `orderId`, `vendorId`,
 * `dateRange` — but `ShipmentController::index` relies on `BaseController`'s
 * default `indexFilters()` whitelist (`search, status, blocked, tenantId,
 * verified, createdBetween, createdBy, updatedBy, deletedBy`), so only
 * `search`, `status`, `tenantId` actually reach the wire. `orderId`,
 * `vendorId` and `dateRange` are implemented on the filter class yet dead on
 * this admin surface (SHIP-OPEN-4) — an order-detail or vendor-detail →
 * Shipments related tab is **not possible** until the backend whitelists
 * those keys. `search` is carried by the base `ListQuery`, not declared here.
 *
 * `status` is an **int-backed** enum on the wire.
 */
export interface ShipmentFilters {
  attentionOnly: 0 | 1;
  tenantId: number;
  status: ShipmentStatus;
  /** Whitelisted by `ShipmentController::indexFilters()` since 2026-09-11 (SHIP-OPEN-4 closed). */
  orderId: number;
  vendorId: number;
}

export const SHIPMENT_FILTER_SPEC: FilterSpec<ShipmentFilters> = {
  attentionOnly: zeroOrOneQueryValue,
  tenantId: positiveIntegerQueryValue,
  status: intEnumQueryValue(ShipmentStatusValues),
  orderId: positiveIntegerQueryValue,
  vendorId: positiveIntegerQueryValue,
};

export type ShipmentListQuery = ListQuery<ShipmentFilters>;

/**
 * `ShipmentController` does not override `indexSortableColumns()`, so only
 * the `BaseController` default allowlist is honoured — `sortBy`/
 * `sortDirection` are otherwise silently ignored.
 */
export const SHIPMENT_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

/** `BaseController::handleIndex` default — 10, not 15 like most other resources. */
export const SHIPMENT_PAGE_SIZE = 10;
export const SHIPMENT_PAGE_SIZE_OPTIONS: readonly number[] = [10, 25, 50];
