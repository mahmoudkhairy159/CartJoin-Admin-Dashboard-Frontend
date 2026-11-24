import { PermissionKey } from '@core/authorization/permission-keys';

export const JOB_CENTER_PERMISSIONS = [
  'admins.export',
  'users.export',
  'tenants.export',
  'tenant-branches.export',
  'tenant-admins.export',
  'vendors.export',
  'reports.export',
  'queue-operations.show',
] as const satisfies readonly PermissionKey[];
