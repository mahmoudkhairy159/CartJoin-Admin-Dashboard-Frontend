import { PermissionKey } from '@core/authorization/permission-keys';

export const VENDOR_PAYOUT_ACCOUNT_PERMISSIONS = {
  show: 'vendor-payout-accounts.show',
  create: 'vendor-payout-accounts.create',
  update: 'vendor-payout-accounts.update',
  destroy: 'vendor-payout-accounts.destroy',
  verify: 'vendor-payout-accounts.verify',
} as const satisfies Record<string, PermissionKey>;
