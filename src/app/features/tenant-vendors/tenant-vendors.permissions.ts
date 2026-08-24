import { PermissionKey } from '@core/authorization/permission-keys';

export const TENANT_VENDOR_PERMISSIONS = {
  show: 'tenant-vendors.show',
  create: 'tenant-vendors.create',
  approve: 'tenant-vendors.approve',
  suspend: 'tenant-vendors.suspend',
  reject: 'tenant-vendors.reject',
  pending: 'tenant-vendors.pending',
  commissionUpdate: 'tenant-vendors.commission-update',
} as const satisfies Record<string, PermissionKey>;
