import { QueryParamValue } from '@core/api/query-params.util';
import {
  WALLET_CASE_PAGE_SIZE,
  WALLET_CASE_PAGE_SIZE_MAX,
  WALLET_CASE_PAGE_SIZE_MIN,
  WalletCaseListQuery,
} from '../models/wallet-case-filters.model';

/** Mirrors `min(100, max(1, (int) ($filters['per_page'] ?? 15)))` server-side. */
export function clampWalletCasePageSize(perPage: number | undefined): number {
  const requested = Number.isFinite(perPage) ? Number(perPage) : WALLET_CASE_PAGE_SIZE;
  return Math.min(
    WALLET_CASE_PAGE_SIZE_MAX,
    Math.max(WALLET_CASE_PAGE_SIZE_MIN, Math.trunc(requested) || WALLET_CASE_PAGE_SIZE),
  );
}

export function walletCaseListParams(query: WalletCaseListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: clampWalletCasePageSize(query.per_page),
    status: query.status,
    severity: query.severity,
    search: query.search,
    case_type: query.caseType,
    tenant_id: query.tenantId,
  };
}
