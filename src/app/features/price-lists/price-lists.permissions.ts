import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/PriceList/config/acl.php` — the `price-lists` group declares
 * **exactly one** key, and both admin routes sit behind it
 * (`$this->middleware('permission:price_lists.show')->only(['index','show'])`).
 *
 * The key is a **snake_case resource** (`price_lists.show`, not
 * `price-lists.show`). It is imported from the generated `PermissionKey` union
 * verbatim — CLAUDE.md hard rules 7 and 8: never hand-write one, never parse
 * one, and never "fix" the casing to match the URL segment.
 *
 * No create/update/destroy key exists on this guard (`documentation/modules/
 * price-list.md` claims `price_lists.create` and friends; `config/acl.php` is
 * authoritative and has none), so this feature renders no write CTAs.
 */
export const PRICE_LIST_PERMISSIONS = {
  show: 'price_lists.show',
} as const satisfies Record<string, PermissionKey>;
