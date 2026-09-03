import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Payment/config/acl.php` — the admin surface exposes exactly one
 * reachable key. The whole admin route group sits behind
 * `permission:payments.transactions.show`; `payments.gateways.manage` guards
 * the tenant-side gateway endpoints (not in this dashboard) and
 * `payments.export` has no admin route yet, so neither is referenced here.
 */
export const PAYMENT_PERMISSIONS = {
  show: 'payments.transactions.show',
} as const satisfies Record<string, PermissionKey>;
