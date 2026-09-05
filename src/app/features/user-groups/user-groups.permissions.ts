import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/PriceList/config/acl.php` — the `user-groups` group declares
 * **exactly one** key, and both admin routes sit behind it
 * (`$this->middleware('permission:user_groups.show')->only(['index','show'])`).
 *
 * The key is a **snake_case resource** (`user_groups.show`, not
 * `user-groups.show`). It comes from the generated `PermissionKey` union
 * verbatim — CLAUDE.md hard rules 7 and 8: never hand-write one, never parse
 * one, and never "fix" the casing.
 *
 * No create/update/destroy/manage-members key exists on this guard — the
 * module doc `documentation/modules/price-list.md` lists some, but
 * `config/acl.php` does not, and the config is authoritative. Render no write
 * CTAs anywhere in this feature.
 */
export const USER_GROUP_PERMISSIONS = {
  show: 'user_groups.show',
} as const satisfies Record<string, PermissionKey>;
