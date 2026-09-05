/**
 * `Modules/Inventory/App/Http/Resources/Admin/InventoryBalanceResource` — the
 * platform-admin projection of a per-variant, per-location stock balance.
 *
 * Read-only surface: `Modules/Inventory/routes/admin-api.php` declares a
 * single `GET /inventory/balances` route (index only, no show, no
 * create/update/destroy, no export/movements endpoint) — see
 * `admin-dashboard-frontend-documentation/features/inventory.md`.
 *
 * No money fields. `on_hand`/`reserved`/`available`/`low_stock_threshold` are
 * plain integer quantities — never run through the currency pipe.
 */
export interface InventoryBalance {
  id: number;
  /** The only owning-tenant signal — no embedded `tenant` object. */
  tenant_id: number;
  /** Soft reference — no embedded `variant` object; no variant picker exists on this surface. */
  variant_id: number;
  /** Soft reference — no embedded `location` object; no location picker exists on this surface. */
  location_id: number;
  on_hand: number;
  reserved: number;
  /** Derived server-side: `on_hand - reserved`. Never recompute client-side. */
  available: number;
  low_stock_threshold: number | null;
  /** Computed server-side: `(on_hand - reserved) <= low_stock_threshold`, only when a threshold is set. */
  is_low_stock: boolean;
  created_at: string | null;
  updated_at: string | null;
}
