import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { SettlementListQuery } from '../models/settlement-filters.model';
import { PayoutListQuery } from '../models/payout-filters.model';

/**
 * Only the keys `SettlementFilter` implements, plus `page` and the `per_page`
 * the admin controller actually honours. `sortBy`/`sortDirection` are
 * deliberately absent — the repository orders by `period_end` unconditionally.
 */
export function settlementListParams(
  query: SettlementListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    tenantId: query.tenantId,
    vendorId: query.vendorId,
    currencyId: query.currencyId,
    status: query.status,
    settlementNumber: query.settlementNumber,
    periodFrom: query.periodFrom,
    periodTo: query.periodTo,
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

/**
 * Only the keys `PayoutFilter` implements. `staleProcessing` rides as an int
 * (hours) and `paidMissingEvidence` as the scalar `1`; EloquentFilter drops a
 * filter whose value is empty, so neither may be sent as `''`.
 */
export function payoutListParams(query: PayoutListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    tenantId: query.tenantId,
    vendorId: query.vendorId,
    settlementId: query.settlementId,
    currencyId: query.currencyId,
    status: query.status,
    payoutNumber: query.payoutNumber,
    transferReference: query.transferReference,
    staleProcessing: query.staleProcessing,
    paidMissingEvidence: query.paidMissingEvidence,
    ...rangeQueryParams('amountRange', query.amountRange),
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}
