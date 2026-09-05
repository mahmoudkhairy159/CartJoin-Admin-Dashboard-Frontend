import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/OrderReturn/config/acl.php` — a **single** key. The whole admin
 * route group sits behind `permission:returns.show`, and there is no admin
 * create/approve/reject/receive/restock/refund route (those live on the
 * tenant guard), so the feature does not use `createCrudRoutes`.
 */
export const RETURN_PERMISSIONS = {
  show: 'returns.show',
} as const satisfies Record<string, PermissionKey>;
