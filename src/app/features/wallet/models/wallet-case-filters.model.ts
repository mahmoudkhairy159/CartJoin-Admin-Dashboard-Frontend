import {
  WalletReconciliationSeverity,
  WalletReconciliationSeverityValues,
} from '@domain/enums/wallet-reconciliation-severity';
import {
  WalletReconciliationStatus,
  WalletReconciliationStatusValues,
} from '@domain/enums/wallet-reconciliation-status';
import { FilterSpec, ListQuery, intEnumQueryValue } from '@shared/utils/list-query';

/**
 * The reconciliation queue's legal filters.
 *
 * `Admin\WalletController::cases` forwards
 * `$request->only(['search', 'status', 'severity', 'case_type', 'page', 'per_page'])`
 * to `WalletReportingService::platformCases()`, which maps them onto
 * `WalletReconciliationCaseFilter`. Two consequences shape this file:
 *
 * - **There is no `tenant_id` filter.** `platformCases()` queries
 *   `WalletReconciliationCase::query()` unscoped and passes no tenant key, so a
 *   tenant control here would be a dead input. The queue is cross-tenant by
 *   design; the owning tenant is a *column*, and narrowing to one tenant is
 *   only possible on `/wallet/overview`.
 * - **`case_type` is not exposed** — see `wallet.md` Constraint and the note in
 *   `wallet-case-query.util.ts`. It is never put on the wire.
 *
 * Both exposed filters are **int-backed** enums, so they parse through
 * `intEnumQueryValue`: a URL hands `?status=3` back as the string `'3'`, and a
 * plain membership test would silently drop it on reload.
 */
export interface WalletCaseFilters {
  status: WalletReconciliationStatus;
  severity: WalletReconciliationSeverity;
}

export const WALLET_CASE_FILTER_SPEC: FilterSpec<WalletCaseFilters> = {
  status: intEnumQueryValue(WalletReconciliationStatusValues),
  severity: intEnumQueryValue(WalletReconciliationSeverityValues),
};

export type WalletCaseListQuery = ListQuery<WalletCaseFilters>;

/**
 * **Nothing is sortable.** `platformCases()` applies `latest()` before
 * `filter()` and never reads `sortBy`/`sortDirection`, so offering a sortable
 * header would show a sorted arrow over unsorted data.
 */
export const WALLET_CASE_SORTABLE_COLUMNS: readonly string[] = [];

/** `min(100, max(1, per_page ?? 15))` server-side — mirrored in the service. */
export const WALLET_CASE_PAGE_SIZE = 15;
export const WALLET_CASE_PAGE_SIZE_MIN = 1;
export const WALLET_CASE_PAGE_SIZE_MAX = 100;
export const WALLET_CASE_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50, 100];
