import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Inventory/config/acl.php` — a **single** key. The whole admin
 * route group (one route: `GET /inventory/balances`) sits behind
 * `permission:inventory.balances.show`, applied in the controller
 * constructor rather than route middleware. There is no admin
 * create/update/destroy/export/movements route, so this feature does not use
 * `createCrudRoutes`.
 */
export const INVENTORY_PERMISSIONS = {
  show: 'inventory.balances.show',
} as const satisfies Record<string, PermissionKey>;
