import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/SettlementPayout/config/acl.php` registers four keys, but the admin
 * route file only *enforces* three. Each screen is gated by the key its route
 * really checks (verified in the two Admin controller constructors):
 *
 * ```php
 * SettlementController::__construct → permission:settlements.show-all
 * PayoutController::__construct     → permission:payouts.reconcile  (index)
 *                                   → permission:payouts.hold       (hold, release)
 * ```
 *
 * `payouts.show-all` is registered in the ACL but **no admin route references
 * it** — gating the payout list on it would hide the screen from operators the
 * server would happily serve, so it is deliberately absent here
 * (settlements.md Constraint 5).
 */
export const SETTLEMENT_PERMISSIONS = {
  showAll: 'settlements.show-all',
} as const satisfies Record<string, PermissionKey>;

export const PAYOUT_PERMISSIONS = {
  /** The payout list gate — NOT `payouts.show-all`. */
  reconcile: 'payouts.reconcile',
  /** One key covers both hold and release. */
  hold: 'payouts.hold',
} as const satisfies Record<string, PermissionKey>;
