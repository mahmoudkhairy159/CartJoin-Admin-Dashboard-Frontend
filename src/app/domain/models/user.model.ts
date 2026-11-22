/**
 * A shopper account on the platform (`Modules\User\App\Models\User`), read
 * through the `admin-api` guard.
 *
 * List and detail are the same shape — `BaseUserResource` and `UserResource`
 * are field-identical, and both eager-load only `tenant` — so there is no
 * detail-only field split the way Admins trim sign-in fields for the list.
 */
export interface User {
  id: number;
  name: string;
  username: string | null;
  phone: string;
  email: string | null;
  is_active: 0 | 1;
  blocked: 0 | 1;
  /** First registration attribution; never the current storefront. */
  tenant_id: number | null;
  deleted_by_user_at: string | null;
  login_attempts: number;
  last_failed_login_at: string | null;
  verified_at: string | null;
  setup_required?: boolean;
  image_url: string | null;
  /** Locale code string (`"en"`, `"ar"`) — never the int-backed enum value. */
  preferable_language: string | null;
  dark_mode: 0 | 1;
  registered_from: string | null;
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
  /** Eager-loaded by both index and show; never absent in practice. */
  tenant: UserTenantSummary | null;
  /**
   * Present in `UserResource` but never eager-loaded by the admin controller
   * (`showWith()` is `['tenant']`), so these keys stay absent on the wire.
   * Typed optional and rendered defensively rather than assumed.
   */
  created_by?: UserAuditActor | null;
  updated_by?: UserAuditActor | null;
}

/** The first-registration tenant summary the user resource embeds when eager-loaded. */
interface UserTenantSummary {
  id: number;
  name: string;
  email: string | null;
  image_url: string | null;
}

/** `created_by` / `updated_by` actor blocks from `UserResource`. */
interface UserAuditActor {
  /** snake_cased morph basename (admin / tenant_admin / …) — never a PHP FQCN. */
  type: string;
  id: number;
  name: string;
  email: string | null;
  image_url: string | null;
}
