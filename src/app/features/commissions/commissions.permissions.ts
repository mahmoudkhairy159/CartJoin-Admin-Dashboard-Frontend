import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Commission/config/acl.php:8-17`. The gating is declared in the
 * **controller constructors**, not on the route file — `admin-api.php:20`
 * applies only `auth:admin-api` — so these three keys were read from
 * `CommissionController::__construct` (`:28-29`) and
 * `CommissionAdjustmentController::__construct` (`:29-30`):
 *
 * | key                 | routes                                                     |
 * |---------------------|------------------------------------------------------------|
 * | `commission.show`   | `GET /commissions`, `GET /commissions/{id}`, `GET /commission-adjustments` |
 * | `commission.report` | `GET /commissions/reports`                                  |
 * | `commission.adjust` | `POST /commission-adjustments`                              |
 *
 * `commission-rules.show` (`config/acl.php:19-25`) is deliberately **not**
 * listed: rules are a tenant-surface resource and `admin-api.php` has no
 * `commission-rules` route, so it is an orphan key (Constraint 3). Nothing on
 * this surface may be gated on it. `commission.manage` appears in
 * `lang/en/app.php:55` as a label but is not registered as a key at all.
 *
 * Permission keys are opaque strings — never parsed, never assembled
 * (CLAUDE.md hard rule 8).
 */
export const COMMISSION_PERMISSIONS = {
  show: 'commission.show',
  report: 'commission.report',
  adjust: 'commission.adjust',
} as const satisfies Record<string, PermissionKey>;
