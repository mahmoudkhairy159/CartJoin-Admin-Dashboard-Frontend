import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/Inventory/App/Http/Controllers/Admin/InventoryBalanceController::index`
 * forwards a **hand-written whitelist** —
 * `$request->only(['search','tenantId','variantId','locationId','lowStock'])`
 * — to `InventoryBalanceFilter`, not the filter class's full method set.
 * `search` is now whitelisted (INV2-OPEN-2 resolved) and is handled generically
 * by the base `ListQuery.search`/filter-bar, so it is not a field here.
 * `vendorId`/`dateRange` are implemented on the filter class but remain
 * absent from the whitelist (INV2-OPEN-3) — not rendered.
 *
 * `variantId`/`locationId` have no picker anywhere on this admin surface (no
 * product-variant list feature, no inventory-location list feature) — they
 * stay relationship-scope-only keys for a future embedding detail page.
 */
export interface InventoryBalanceFilters {
  tenantId: number;
  variantId: number;
  locationId: number;
  /** `whereRaw('(on_hand - reserved) <= low_stock_threshold') + whereNotNull` — a boolean toggle. */
  lowStock: 0 | 1;
  /** Relationship-scope keys (vendor / product detail tabs); whitelisted 2026-09-11. */
  vendorId: number;
  productId: number;
}

export const INVENTORY_BALANCE_FILTER_SPEC: FilterSpec<InventoryBalanceFilters> = {
  tenantId: positiveIntegerQueryValue,
  variantId: positiveIntegerQueryValue,
  locationId: positiveIntegerQueryValue,
  lowStock: zeroOrOneQueryValue,
  vendorId: positiveIntegerQueryValue,
  productId: positiveIntegerQueryValue,
};

export type InventoryBalanceListQuery = ListQuery<InventoryBalanceFilters>;

/**
 * **Nothing is sortable.** `InventoryBalance::filter($filters)->paginate(...)`
 * never reads `sortBy`/`sortDirection` — fixed insertion order only.
 */
export const INVENTORY_BALANCE_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * The controller reads `perPage` (camelCase, `$request->input('perPage', 15)`)
 * with **no max/min clamp** — the page-size selector is honest but must stay
 * a fixed allow-list; never forward a user-typed value.
 */
export const INVENTORY_BALANCE_PAGE_SIZE = 15;
export const INVENTORY_BALANCE_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
