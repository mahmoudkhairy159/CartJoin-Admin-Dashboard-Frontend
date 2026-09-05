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

/**
 * The wire params for `GET /wallet/reconciliation-cases`.
 *
 * Deliberately narrow:
 *
 * - **`case_type` is never sent.** `wallet.md` records it as accepted-then-
 *   dropped; reading the source shows the controller *does* forward it and
 *   `WalletReconciliationCaseFilter::caseType()` *does* apply it. Either way it
 *   is not a documented, agreed filter for this screen, and shipping a control
 *   for it would put a fourth dimension on a compliance queue whose contract
 *   has not been signed off. It stays off the wire until the plan says
 *   otherwise (reported as a wallet.md/source divergence).
 * - **`search` is likewise not sent.** The controller forwards it and the
 *   filter implements it (`public_id`, `deduplication_key`, `resolution_note`,
 *   the account owner and the tenant), but the queue ships with the two agreed
 *   filters only — the filter bar renders with `searchable=false` so the UI
 *   never advertises a term it does not transmit.
 * - **No `sortBy`/`sortDirection`** — `platformCases()` never reads them.
 * - **No `tenant_id`** — `platformCases()` has no tenant predicate at all.
 */
export function walletCaseListParams(query: WalletCaseListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: clampWalletCasePageSize(query.per_page),
    status: query.status,
    severity: query.severity,
  };
}
