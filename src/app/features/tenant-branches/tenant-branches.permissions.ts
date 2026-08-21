import { PermissionKey } from '@core/authorization/permission-keys';

/** Every permission key the tenant-branches feature routes or gates on, declared once. */
export const TENANT_BRANCH_PERMISSIONS = {
  show: 'tenant-branches.show',
  create: 'tenant-branches.create',
  update: 'tenant-branches.update',
  destroy: 'tenant-branches.destroy',
  export: 'tenant-branches.export',
  import: 'tenant-branches.import',
} as const satisfies Record<string, PermissionKey>;
