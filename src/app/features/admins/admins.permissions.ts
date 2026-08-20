import { PermissionKey } from '@core/authorization/permission-keys';

/** Every permission key the admins feature routes or gates on, declared once. */
export const ADMIN_PERMISSIONS = {
  show: 'admins.show',
  create: 'admins.create',
  update: 'admins.update',
  destroy: 'admins.destroy',
  reactivate: 'admins.reactivate',
  export: 'admins.export',
  import: 'admins.import',
} as const satisfies Record<string, PermissionKey>;
