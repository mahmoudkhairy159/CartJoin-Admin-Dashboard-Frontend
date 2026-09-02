import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Order/config/acl.php` — a **single** key. The whole admin route
 * group sits behind `permission:orders.show`, and there is no create, update,
 * destroy, toggle or export route, so the feature intentionally does not use
 * `createCrudRoutes` (which requires create/update keys that do not exist).
 */
export const ORDER_PERMISSIONS = {
  show: 'orders.show',
} as const satisfies Record<string, PermissionKey>;
