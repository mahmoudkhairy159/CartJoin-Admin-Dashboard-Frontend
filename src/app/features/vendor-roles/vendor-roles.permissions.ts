import { PermissionKey } from '@core/authorization/permission-keys';

export const VENDOR_ROLE_PERMISSIONS = {
  show: 'vendor-roles.show',
  create: 'vendor-roles.create',
  update: 'vendor-roles.update',
  destroy: 'vendor-roles.destroy',
} as const satisfies Record<string, PermissionKey>;
