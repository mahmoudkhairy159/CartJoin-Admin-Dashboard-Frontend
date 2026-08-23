import { PermissionKey } from '@core/authorization/permission-keys';

export const TAX_PERMISSIONS = {
  show: 'taxes.show',
  create: 'taxes.create',
  update: 'taxes.update',
  destroy: 'taxes.destroy',
  export: 'taxes.export',
} as const satisfies Record<string, PermissionKey>;

