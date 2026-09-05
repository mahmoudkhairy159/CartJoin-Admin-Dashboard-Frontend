import { QueryParamValue } from '@core/api/query-params.util';
import { CommissionReportsQuery } from '@domain/models/commission.model';
import { rangeQueryParams } from '@shared/utils/list-query';
import {
  CommissionAdjustmentListQuery,
  CommissionListQuery,
} from '../models/commission-filters.model';

/**
 * `GET /commissions`. Only the keys `OrderItemCommissionFilter` implements, plus
 * the `per_page` the controller reads explicitly.
 *
 * **`search` is deliberately not sent.** Filters are camelCase here; the
 * snake_case `tenant_id` belongs to `/commissions/reports` alone and must never
 * leak onto a ledger request.
 *
 * `sortBy`/`sortDirection` are absent — `index()` hardcodes
 * `orderByDesc('created_at')`.
 */
export function commissionListParams(
  query: CommissionListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    tenantId: query.tenantId,
    orderId: query.orderId,
    orderItemId: query.orderItemId,
    vendorId: query.vendorId,
    currencyId: query.currencyId,
    status: query.status,
    resolutionSource: query.resolutionSource,
    ...rangeQueryParams('amountRange', query.amountRange),
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

/**
 * `GET /commission-adjustments`. Unlike the commission ledger this filter does
 * implement `search` (`CommissionAdjustmentFilter::search` matches `reason` plus
 * the tenant's translated name/code), so the term is forwarded.
 */
export function commissionAdjustmentListParams(
  query: CommissionAdjustmentListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    tenantId: query.tenantId,
    vendorId: query.vendorId,
    orderId: query.orderId,
    orderItemId: query.orderItemId,
    orderItemCommissionId: query.orderItemCommissionId,
    currencyId: query.currencyId,
    type: query.type,
    actorType: query.actorType,
    ...rangeQueryParams('amountRange', query.amountRange),
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

/**
 * `GET /commissions/reports`. Validated inline by
 * `CommissionController::reports` (`:65-69`) rather than by a form request, and
 * its three params are **snake_case** — `tenant_id`, `from`, `to` — the one
 * place on this surface where that is true.
 *
 * `from`/`to` are emitted as a **pair or not at all**: all four report queries
 * apply the range only when both are non-null, so a half-filled range would be
 * silently ignored and produce all-time figures under a partial-range label
 * (Constraint 2).
 */
export function commissionReportsParams(
  query: CommissionReportsQuery,
): Record<string, QueryParamValue> {
  const from = query.from?.trim();
  const to = query.to?.trim();
  const range = from && to ? { from, to } : {};

  return { tenant_id: query.tenant_id, ...range };
}
