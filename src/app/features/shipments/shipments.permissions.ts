import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Shipping/config/acl.php` — a **single** key. The whole admin route
 * group sits behind `permission:shipments.show`, and there is no admin
 * create/update/append-event route (those live on the tenant/vendor guards),
 * so the feature does not use `createCrudRoutes`.
 */
export const SHIPMENT_PERMISSIONS = {
  show: 'shipments.show',
} as const satisfies Record<string, PermissionKey>;
