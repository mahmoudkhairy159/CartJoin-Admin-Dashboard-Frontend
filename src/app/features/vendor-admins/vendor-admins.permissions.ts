import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Platform-admin grants used to manage vendor administrators.
 */
export const VENDOR_ADMIN_PERMISSIONS = {
  show: 'vendor-admins.show',
  create: 'vendor-admins.create',
  update: 'vendor-admins.update',
  destroy: 'vendor-admins.destroy',
  export: 'vendor-admins.export',
} as const satisfies Record<string, PermissionKey>;
