import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Platform-admin grants used to manage vendor administrators.
 *
 * Export/import are deliberately absent: the backend exposes dispatch routes
 * but no status, preview, or download routes, so D-004 defers bulk tooling.
 */
export const VENDOR_ADMIN_PERMISSIONS = {
  show: 'vendor-admins.show',
  create: 'vendor-admins.create',
  update: 'vendor-admins.update',
  destroy: 'vendor-admins.destroy',
} as const satisfies Record<string, PermissionKey>;
