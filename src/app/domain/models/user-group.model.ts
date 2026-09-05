/**
 * `Modules/PriceList/App/resources/Admin/UserGroup/UserGroupResource` — a real
 * Admin-namespace resource (unlike price lists, which reuse the Tenant one).
 *
 * The surface is **read-only**: `routes/admin-api.php` declares
 * `GET /user-groups` and `GET /user-groups/{id}` only. Membership management,
 * create/update/delete all live on the tenant guard, so no payload types here.
 * See `admin-dashboard-frontend-documentation/features/user-groups` coverage in
 * `admin-dashboard-frontend-documentation/features/price-lists.md`.
 *
 * **No enums exist in this module at all** — `is_default` is a plain boolean.
 */
export interface UserGroup {
  id: number;
  tenant_id: number;
  name: string;
  description: string | null;
  is_default: boolean;
  created_at: string | null;
  updated_at: string | null;

  /**
   * `whenLoaded('tenant')` → `{id, name}`. `Admin\UserGroupController` loads
   * `tenant` on **both** `indexWith()` and `showWith()`, so the owning-tenant
   * column reads straight off the row here — no `TenantLookup` workaround,
   * unlike Payments (and unlike this module's own price lists, whose resource
   * omits the object).
   */
  tenant?: { id: number; name: string };

  /**
   * `whenCounted('users')`, serialized under the name `member_count`.
   * `indexWithCount()` **and** `showWithCount()` both declare `['users']`, so
   * it is present on either screen.
   */
  member_count?: number;
}
