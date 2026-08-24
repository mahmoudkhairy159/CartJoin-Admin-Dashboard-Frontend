import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Settings module tenant-scope ACL. Keys are singular (`settings.tenant.*`) in
 * the backend ACL and controller middleware.
 */
export const TENANT_SETTINGS_PERMISSIONS = {
  show: 'settings.tenant.show',
  manage: 'settings.tenant.manage',
  export: 'settings.tenant.export',
  import: 'settings.tenant.import',
} as const satisfies Record<string, PermissionKey>;
