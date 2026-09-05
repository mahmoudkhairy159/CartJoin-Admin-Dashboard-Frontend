import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Loyalty/config/acl.php` — three keys, and unusually all three are
 * declared **inline on the routes** rather than in the controller constructor
 * (`routes/admin-api.php:39-41`; the constructor applies only
 * `auth:admin-api`):
 *
 * ```php
 * Route::get('overview',       …)->middleware('permission:loyalty.programs.show-all');
 * Route::get('reconciliation', …)->middleware('permission:loyalty.reconcile');
 * Route::get('risk-alerts',    …)->middleware('permission:loyalty.risk-monitor');
 * ```
 *
 * Three **different** keys guard three routes, so an operator can hold one and
 * not the others. Every screen is gated independently and none may be treated
 * as implying another — a 403 on one says nothing about the rest.
 *
 * Note the shapes: `loyalty.programs.show-all` is three-segment while
 * `loyalty.reconcile` and `loyalty.risk-monitor` are two-segment, in the same
 * ACL group. A concrete instance of CLAUDE.md hard rule 8 — permission keys
 * are opaque strings and must never be parsed.
 *
 * `createCrudRoutes` and `CrudApiService` are not used by this feature: the
 * admin guard has no create, update, destroy, toggle, show or export route
 * here at all.
 */
export const LOYALTY_PERMISSIONS = {
  /** `GET /loyalty/overview` — the cross-tenant points-liability aggregate. */
  overview: 'loyalty.programs.show-all',
  /** `GET /loyalty/reconciliation` — a side-effecting recompute (Constraint 4). */
  reconcile: 'loyalty.reconcile',
  /** `GET /loyalty/risk-alerts` — the monitoring queue. */
  riskMonitor: 'loyalty.risk-monitor',
} as const satisfies Record<string, PermissionKey>;
