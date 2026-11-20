import { LoyaltyRiskAlertStatus } from '@domain/enums/loyalty-risk-alert-status';

/**
 * `Modules/Loyalty` — the **platform-admin** surface only: three GETs, no
 * writes, no show route, no export.
 *
 * `Admin\LoyaltyController` returns raw service arrays through
 * `successResponse()`; there is no API Resource anywhere on this guard, so the
 * shapes below are transcribed from `LoyaltyReportingService`,
 * `LoyaltyReconciliationService` and the `loyalty_risk_alerts` migration
 * rather than from a Resource class.
 *
 * **There is no money here.** Every figure on this surface is an integer point
 * count — `liability()` casts every sum with `(int)` and `reconcileTenant()`
 * compares integers throughout. None of these fields is a `DECIMAL(10,2)`
 * string, so CLAUDE.md hard rule 6 does not apply and they are plain `number`s
 * formatted with the locale **integer** formatter, never a currency one.
 */

/** One row of `GET /loyalty/overview` — `LoyaltyReportingService::liability()`. */
export interface LoyaltyTenantLiability {
  tenant_id: number;
  /** `SUM(remaining_points)` over AVAILABLE + RESERVED lots. */
  outstanding_points: number;
  /** `SUM(loyalty_accounts.reserved_points)`. */
  reserved_points: number;
  /**
   * `max(0, outstanding − reserved)` — **clamped server-side**, so it can hide
   * a negative drift. Compare `outstanding_points − reserved_points` yourself
   * for the raw signed figure.
   */
  available_points: number;
  /** `SUM(points_balance)` over accounts below zero — always ≤ 0. */
  negative_points: number;
  /**
   * Hardcoded `null` (`LoyaltyReportingService.php:50`). Loyalty liability has
   * no monetary valuation on this surface: never render a currency column and
   * never attempt a currency lookup.
   */
  currency_id: null;
}

/**
 * `GET /loyalty/overview` — a **flat aggregate object**, not a paginated list.
 * No `pagination`, no `meta`, no total; one entry per tenant that owns at
 * least one `loyalty_programs` row.
 */
export interface LoyaltyPlatformOverview {
  tenants: LoyaltyTenantLiability[];
}

/** One entry of `results[]` — `LoyaltyReconciliationService::reconcileTenant()`. */
interface LoyaltyReconciliationResult {
  tenant_id: number;
  /** Display-only: resolved by the preview endpoint's bounded tenant lookup. */
  tenant_name?: string | null;
  mismatches: number;
}

/**
 * `GET /loyalty/reconciliation` — a flat aggregate, and the **entire** payload.
 * There is no per-account breakdown, no account ids, no drift amounts and no
 * link to the alerts the run just created; `/loyalty/risk-alerts` is the only
 * place to see what actually drifted.
 */
export interface LoyaltyPlatformReconciliation {
  tenants_checked: number;
  mismatches: number;
  results: LoyaltyReconciliationResult[];
}

/** One queued `ReconcileLoyaltyBalancesJob`, correlated per tenant. */
export interface LoyaltyReconciliationJob {
  tenant_id: number;
  /** Display-only: resolved by the queue endpoint's bounded tenant lookup. */
  tenant_name?: string | null;
  job_id: string;
  status?: number;
  mismatches?: number | null;
  completed_at?: string | null;
}

/**
 * `POST /loyalty/reconciliation` → `202`. The sweep runs on the maintenance
 * queue; its findings land in `/loyalty/risk-alerts`. Nothing about drift is
 * known at response time — only which tenants were queued.
 */
export interface LoyaltyReconciliationQueued {
  tenants_queued: number;
  jobs: LoyaltyReconciliationJob[];
}

/**
 * The `evidence` blob written by `LoyaltyReconciliationService::recordMismatch()`
 * for a `type = 1` (negative_breach) alert. Alerts of other types are written
 * elsewhere and may carry a different key set, which is why `evidence` on the
 * row below is typed as untyped JSON and rendered through `app-json-viewer`.
 * Every value is a signed integer point count.
 */
interface LoyaltyRiskAlertReconciliationEvidence {
  cached_balance?: number;
  ledger_sum?: number;
  difference?: number;
  lot_remaining_sum?: number;
  lot_difference?: number;
  cached_reserved?: number;
  active_reservation_sum?: number;
  reserved_difference?: number;
}

/**
 * One row of `GET /loyalty/risk-alerts`.
 *
 * **Constraint 8 — these rows bypass the Resource layer entirely.**
 * `platformRiskAlerts()` returns `$paginator->items()`, i.e. raw Eloquent
 * models with only the model's three casts applied, so the wire shape is the
 * `loyalty_risk_alerts` table itself. Any column added upstream appears
 * automatically and any column renamed breaks the contract silently.
 *
 * The type is therefore deliberately **defensive**: every nullable column is
 * optional, unknown keys are tolerated through the index signature, and no
 * consumer may `Object.keys()` a row to build a table.
 *
 * `type` and `severity` are **bare ints with no backend enum class** — see
 * `loyalty-risk-alert-enums.ts` for the hand-written frontend mapping.
 */
export interface LoyaltyRiskAlert {
  id: number;
  tenant_id: number;
  /**
   * Display-only, attached by `platformRiskAlerts()`'s bounded lookups
   * (setAttribute) — the readable tenant/order references for the admin
   * table. Absent on rows from before the enrichment.
   */
  tenant_name?: string | null;
  order_number?: string | null;
  /** uuid; the intended external identifier, but not addressable — no show route. */
  public_id?: string | null;
  loyalty_account_id?: number | null;
  order_id?: number | null;
  refund_id?: number | null;
  adjustment_request_id?: number | null;
  /** Raw int — 1 negative_breach / 2 refund_abuse / 3 velocity / 4 manual. */
  type?: number | null;
  /** Raw int — 1 low / 2 medium / 3 high. */
  severity?: number | null;
  /** Cast to `LoyaltyRiskAlertStatus` server-side, so it arrives as its int. */
  status?: LoyaltyRiskAlertStatus | number | null;
  /** `array` cast — untyped JSON; render generically, never by a fixed schema. */
  evidence?: LoyaltyRiskAlertReconciliationEvidence | Record<string, unknown> | null;
  /** `nullableMorphs` — a raw PHP FQCN string; map to a label client-side. */
  assigned_type?: string | null;
  assigned_id?: number | null;
  resolver_type?: string | null;
  resolver_id?: number | null;
  resolved_at?: string | null;
  resolution_note?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  /** Schema-coupled contract: tolerate columns this build has never seen. */
  [key: string]: unknown;
}
