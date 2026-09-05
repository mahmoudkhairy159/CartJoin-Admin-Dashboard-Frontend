import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Wallet/config/acl.php`, group `wallet-platform` — exactly four keys,
 * and every one of them has a route.
 *
 * Unusually for this dashboard the permissions are declared **per route**, not
 * on the group: `Admin\WalletController` applies only `auth:admin-api`, and
 * each of the five routes carries its own `permission:` middleware. So the
 * three screens are gated **independently** — an operator may hold
 * `wallet.overview.show` without `wallet.reconciliation.show`, and either
 * freeze grant without the other. Never collapse these into one "wallet" gate.
 *
 * Note the shape: these keys are opaque strings and are *not* uniformly
 * `resource.action` (`wallet.accounts.compliance-freeze` has a hyphenated verb
 * and a three-segment path). Never parse one — CLAUDE.md hard rule 8.
 */
export const WALLET_PERMISSIONS = {
  overview: 'wallet.overview.show',
  reconciliation: 'wallet.reconciliation.show',
  freeze: 'wallet.accounts.compliance-freeze',
  unfreeze: 'wallet.accounts.compliance-unfreeze',
} as const satisfies Record<string, PermissionKey>;
