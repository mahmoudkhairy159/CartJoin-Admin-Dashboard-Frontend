import {
  LoyaltyRiskAlertStatus,
  LoyaltyRiskAlertStatusValues,
} from '@domain/enums/loyalty-risk-alert-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

/**
 * `LoyaltyReportingService::platformRiskAlerts()` — hand-rolled `when()`
 * clauses, **not** an `EloquentFilter` class:
 *
 * ```php
 * ->when($filters['tenant_id'] ?? null, fn ($q, $t) => $q->where('tenant_id', $t))
 * ->when($filters['status']    ?? null, fn ($q, $s) => $q->where('status', (int) $s))
 * ->latest()->paginate($perPage);
 * ```
 *
 * So the complete set of working filters is **two**. `type`, `severity`,
 * `loyalty_account_id`, any date range and any free-text search are **not
 * implemented at all** and would be silently dropped — they are deliberately
 * absent from this spec and from the filter bar (Constraint 7). Likewise
 * ordering is fixed `latest()`, so nothing is sortable.
 *
 * The URL keys stay the dashboard-wide **camelCase** `tenantId`; the endpoint
 * reads only snake_case, and that conversion happens at the wire edge inside
 * `LoyaltyApiService.riskAlerts()` — exactly as
 * `InvoicesApiService.sequenceIntegrity()` does — rather than by
 * special-casing `query-params.util.ts`.
 */
export interface LoyaltyRiskAlertFilters {
  tenantId: number;
  status: LoyaltyRiskAlertStatus;
}

export const LOYALTY_RISK_ALERT_FILTER_SPEC: FilterSpec<LoyaltyRiskAlertFilters> = {
  tenantId: positiveIntegerQueryValue,
  // Int-backed enum: a URL always returns the value as a string, so it is
  // coerced once before the membership test.
  status: intEnumQueryValue(LoyaltyRiskAlertStatusValues),
};

export type LoyaltyRiskAlertListQuery = ListQuery<LoyaltyRiskAlertFilters>;

/**
 * `LoyaltyController::riskAlerts()` reads `$request->integer('per_page', 15)`
 * with **no upper bound** — `?per_page=100000` is accepted and would ask the
 * database for every alert in the platform. There is no validation anywhere on
 * this feature, so the clamp is entirely the client's responsibility.
 */
export const LOYALTY_RISK_ALERT_PAGE_SIZE = 15;
export const LOYALTY_RISK_ALERT_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50, 100];

/** Clamps to a whitelisted size; anything else falls back to the server default. */
export function clampLoyaltyPageSize(perPage: number | undefined): number {
  return perPage !== undefined && LOYALTY_RISK_ALERT_PAGE_SIZE_OPTIONS.includes(perPage)
    ? perPage
    : LOYALTY_RISK_ALERT_PAGE_SIZE;
}

/** Nothing is sortable: the query ends in a fixed `latest()`. */
export const LOYALTY_RISK_ALERT_SORTABLE_COLUMNS: readonly string[] = [];
