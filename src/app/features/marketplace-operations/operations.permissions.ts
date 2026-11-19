import type { PermissionKey } from '@core/authorization/permission-keys';

/** Modules/MarketplaceOps/config/acl.php in the in-repository backend contract. */
export const OPERATIONS_PERMISSIONS = {
  show: 'marketplace-operations.show',
  review: 'marketplace-cases.review',
  showCodStatements: 'shipping-providers.show-cod-statements',
} as const satisfies Record<string, PermissionKey>;

export const RECONCILIATION_READ_PERMISSIONS = {
  'payment-reconciliation': 'payment-reconciliation.show',
  'refund-reconciliation': 'refund-reconciliation.show',
} as const satisfies Record<string, PermissionKey>;
