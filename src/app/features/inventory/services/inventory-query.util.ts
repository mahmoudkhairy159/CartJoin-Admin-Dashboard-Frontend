import { QueryParamValue } from '@core/api/query-params.util';
import { InventoryBalanceListQuery } from '../models/inventory-balance-filters.model';

/**
 * Only the keys `InventoryBalanceController::index` whitelists
 * (`tenantId`, `variantId`, `locationId`, `lowStock`), plus `page` and
 * **`perPage`** — camelCase, not the project's usual `per_page` wire param.
 * `$request->input('perPage', 15)` is the only place this admin surface reads
 * the page size from (INV2-OPEN-1); `readListQuery`/`ListPageController`
 * still track the value internally as `query.per_page` so the rest of the
 * shared list machinery (URL sync, pager, filter bar) is unaffected — only
 * the wire key emitted here differs.
 *
 * `search` matches `InventoryBalanceFilter::search()` (location code/name and
 * tenant name/code) — the controller's whitelist now includes it
 * (INV2-OPEN-2 resolved). Deliberately **no `sortBy`/`sortDirection`** —
 * nothing is sortable (fixed insertion order).
 */
export function inventoryBalanceListParams(
  query: InventoryBalanceListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    perPage: query.per_page ?? 15,
    search: query.search,
    tenantId: query.tenantId,
    variantId: query.variantId,
    locationId: query.locationId,
    lowStock: query.lowStock,
    vendorId: query.vendorId,
    productId: query.productId,
  };
}
