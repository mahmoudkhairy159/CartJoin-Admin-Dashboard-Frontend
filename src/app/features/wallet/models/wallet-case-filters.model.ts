import {
  WalletReconciliationSeverity,
  WalletReconciliationSeverityValues,
} from '@domain/enums/wallet-reconciliation-severity';
import {
  WalletReconciliationStatus,
  WalletReconciliationStatusValues,
} from '@domain/enums/wallet-reconciliation-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

import {
  WalletReconciliationCaseType,
  WalletReconciliationCaseTypeValues,
} from '@domain/enums/wallet-reconciliation-case-type';

export interface WalletCaseFilters {
  tenantId: number;
  caseType: WalletReconciliationCaseType;
  status: WalletReconciliationStatus;
  severity: WalletReconciliationSeverity;
}

export const WALLET_CASE_FILTER_SPEC: FilterSpec<WalletCaseFilters> = {
  tenantId: positiveIntegerQueryValue,
  caseType: intEnumQueryValue(WalletReconciliationCaseTypeValues),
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
