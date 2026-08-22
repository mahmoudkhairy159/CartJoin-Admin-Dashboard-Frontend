import { PermissionKey } from '@core/authorization/permission-keys';

export const CURRENCY_PERMISSIONS = {
  show: 'currencies.show',
  create: 'currencies.create',
  update: 'currencies.update',
  destroy: 'currencies.destroy',
} as const satisfies Readonly<Record<'show' | 'create' | 'update' | 'destroy', PermissionKey>>;

