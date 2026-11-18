import type { PermissionKey } from '@core/authorization/permission-keys';

/** Modules/MarketplaceOps/config/acl.php in the in-repository backend contract. */
export const OPERATIONS_PERMISSIONS = {
  show: 'marketplace-operations.show',
  review: 'marketplace-cases.review',
} as const satisfies Record<string, PermissionKey>;
