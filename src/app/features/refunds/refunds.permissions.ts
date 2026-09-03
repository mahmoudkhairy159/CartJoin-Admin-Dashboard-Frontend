import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Refund/config/acl.php` — a **single** key. The whole admin route
 * group sits behind `permission:refunds.show`, and there is no admin
 * create/settle/withdraw route (those live on the tenant guard), so the
 * feature does not use `createCrudRoutes`.
 */
export const REFUND_PERMISSIONS = {
  show: 'refunds.show',
} as const satisfies Record<string, PermissionKey>;
