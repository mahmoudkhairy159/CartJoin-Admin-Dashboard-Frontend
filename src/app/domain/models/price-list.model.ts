/**
 * `Modules/PriceList/App/resources/Tenant/PriceList/PriceListResource` — the
 * platform admin surface **reuses the Tenant-namespace resource verbatim**
 * (`Admin\PriceListController::resourceClass()` returns
 * `Modules\PriceList\App\resources\Tenant\PriceList\PriceListResource`), so
 * every field below is read off that class, not an admin-specific projection.
 *
 * The surface is **read-only** — `routes/admin-api.php` declares
 * `GET /price-lists` and `GET /price-lists/{id}` and nothing else — so no
 * create/update payload types live here. See
 * `admin-dashboard-frontend-documentation/features/price-lists.md`.
 *
 * **No enums exist in this module at all.** `is_active` is a plain boolean
 * (the resource casts `(bool)`), never an int-backed enum.
 */

/**
 * `PriceListItemResource`. Present **only** on the show payload
 * (`showWith()` includes `items`; `indexWith()` does not), and it is the
 * *complete* set for the price list — the relation is serialized whole, not
 * paginated. Render it as an embedded table; never simulate paging over it.
 */
export interface PriceListItem {
  id: number;
  price_list_id: number;
  variant_id: number;
  /** Owning product exposed by PriceListItemResource; nullable for an orphaned variant. */
  product_id?: number | null;
  /**
   * Display-only variant label attached by the admin show endpoint's bounded
   * lookup (FK-level, no Product import on the backend). Absent on surfaces
   * that do not run the enrichment — the UI falls back to the plain id.
   */
  variant_name?: string | null;
  variant_sku?: string | null;
  /**
   * ⚠ The **raw model attribute**, not a normalized 2dp DECIMAL string. The
   * resource emits `$this->price` with no `number_format` cast, so the exact
   * text the driver returned is what arrives. Render it verbatim; never
   * `parseFloat` it and never do arithmetic on it (CLAUDE.md hard rule 6).
   */
  price: string;
  /** `$this->min_quantity ?? 1` — the resource already applies the fallback. */
  min_quantity: number;
}

export interface PriceList {
  id: number;
  tenant_id: number;
  /** Nullable — `onDelete('set null')` when the group is deleted. */
  user_group_id: number | null;
  /**
   * Display-only — `whenLoaded('userGroup')` on the admin list (plain `name`
   * column on user_groups); absent on surfaces that do not load the relation.
   */
  user_group_name?: string | null;
  name: string;
  currency_id: number;
  /**
   * `whenLoaded('currency', fn () => $this->currency->code)` — a bare code
   * string, not a currency object. Both `indexWith()` and `showWith()` load
   * `currency`, so it is present on either screen; typed optional because
   * `whenLoaded` can still elide it.
   */
  currency_code?: string;
  is_active: boolean;
  valid_from: string | null;
  valid_to: string | null;
  created_at: string | null;
  updated_at: string | null;

  /**
   * `whenCounted('items')` — list rows only. `Admin\PriceListController`
   * overrides `indexWithCount()` (`['items']`) but **not** `showWithCount()`,
   * so the show payload carries `items[]` instead of a count.
   */
  items_count?: number;

  /** Show payload only (`showWith()` adds `items`); complete, never partial. */
  items?: readonly PriceListItem[];

  /**
   * ⚠ **Never populated.** `Admin\PriceListController::indexWith()` eager-loads
   * `['tenant','currency']`, but `PriceListResource` serializes only
   * `tenant_id` — unlike `Admin\UserGroup\UserGroupResource`, which does embed
   * `tenant: {id,name}`. The owning-tenant column on this resource therefore
   * falls back to the session-cached `TenantLookup`, then `#id`.
   *
   * The key is declared (optional) so a future backend change that starts
   * emitting it is a type-safe drop-in rather than a silent miss — but no
   * screen may assume its presence today. (PL-OPEN-1 in the report.)
   */
  tenant?: { id: number; name: string };
}
