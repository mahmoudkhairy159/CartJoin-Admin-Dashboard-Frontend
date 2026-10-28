import { I18nService } from '@core/i18n/i18n.service';
import { WalletReconciliationSeverityValues } from '@domain/enums/wallet-reconciliation-severity';
import { WalletReconciliationStatusValues } from '@domain/enums/wallet-reconciliation-status';
import { WalletReconciliationCaseRow } from '@domain/models/wallet.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  walletCaseSeverityLabels,
  walletCaseStatusLabels,
  walletCaseTypeLabels,
} from '../wallet-display.util';

/**
 * Columns for the reconciliation queue.
 *
 * **Every column is enumerated by hand.** The rows are raw
 * `WalletReconciliationCase` models with no Resource in between, so the payload
 * *is* the `wallet_reconciliation_cases` table — a column added upstream would
 * appear in the response automatically. Building the table by `Object.keys()`-
 * ing a row would surface that unreviewed, in an unpredictable order, and would
 * put internal keys (`deduplication_key`, `compensating_ledger_entry_id`) on a
 * compliance screen that has no use for them. Those live on the detail page,
 * inside the raw-row viewer, where they are clearly labelled as raw.
 *
 * `assigned_to_*` is likewise omitted here: no admin route assigns a case, so
 * the column would be uniformly empty across the queue. It is shown on the
 * detail page instead, where its emptiness is informative.
 */
export function walletCaseColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<WalletReconciliationCaseRow>[] {
  const dash = i18n.instant('wallet.emptyValue');
  const typeLabels = walletCaseTypeLabels(i18n);

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'public_id',
      header: i18n.instant('wallet.cases.columns.reference'),
      // A **UUID**, never an int (`whereUuid('case')`). Rendered through a cell
      // template so the anchor can be dropped for a row whose id is missing or
      // malformed, rather than linking at `/wallet/reconciliation-cases/null`.
      cell: (row) => (typeof row.public_id === 'string' ? row.public_id : dash),
    },
    {
      reference: (row) => ({
        type: 'tenant' as const,
        id: typeof row.tenant_id === 'number' ? row.tenant_id : null,
      }),
      key: 'tenant_name',
      header: i18n.instant('wallet.cases.columns.tenant'),
      // Nothing is eager-loaded on this endpoint, so the cached session-wide
      // lookup is the only tenant-name source.
      cell: (row) =>
        typeof row.tenant_id === 'number'
          ? (tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`)
          : dash,
    },
    {
      key: 'wallet_account_id',
      header: i18n.instant('wallet.cases.columns.account'),
      align: 'end',
      // The **internal** `wallet_accounts.id`, not the account's UUID
      // `public_id`, and no admin route resolves one into the other — so this
      // is displayed, never linked, and never fed to the freeze dialog.
      cell: (row) =>
        typeof row.wallet_account_id === 'number' ? `#${row.wallet_account_id}` : dash,
    },
    {
      key: 'case_type',
      header: i18n.instant('wallet.cases.columns.type'),
      // Bare int with no `*_label` on the wire; an unrecognised code degrades to
      // its own digits rather than a blank cell or a wrong label.
      cell: (row) =>
        typeof row.case_type === 'number'
          ? (typeLabels[row.case_type] ?? `#${row.case_type}`)
          : dash,
    },
    {
      key: 'severity',
      header: i18n.instant('wallet.cases.columns.severity'),
    },
    {
      key: 'status',
      header: i18n.instant('wallet.cases.columns.status'),
    },
    {
      key: 'difference_amount',
      header: i18n.instant('wallet.cases.columns.difference'),
      align: 'end',
      // `DECIMAL(10,2)` — a money string, rendered verbatim.
      cell: (row) => (typeof row.difference_amount === 'string' ? row.difference_amount : dash),
    },
    {
      key: 'detected_at',
      header: i18n.instant('wallet.cases.columns.detectedAt'),
      cell: (row) =>
        typeof row.detected_at === 'string'
          ? formatBackendUtcDateTime(row.detected_at, locale, 'medium', dash)
          : dash,
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ];
}

/**
 * **Two filters, and only two.**
 *
 * - **No tenant filter.** `platformCases()` queries
 *   `WalletReconciliationCase::query()` unscoped and passes no tenant key, so a
 *   tenant control would be a dead input. The queue is cross-tenant by design;
 *   the owning tenant is a *column*, and narrowing by tenant is only possible on
 *   `/wallet/overview`.
 * - **No case-type filter.** `wallet.md` records `case_type` as accepted by the
 *   controller and silently dropped, so it is neither offered nor transmitted
 *   (see `wallet-case-query.util.ts` for the divergence note).
 * - **No search box.** The queue's list-params builder never puts `search` on
 *   the wire, so `app-filter-bar` renders with `searchable=false` rather than
 *   advertising a term the screen does not send.
 * - **No sort.** `platformCases()` applies a fixed `latest()` and never reads
 *   `sortBy`/`sortDirection`; `WALLET_CASE_SORTABLE_COLUMNS` is empty.
 */
export function walletCaseFilters(i18n: I18nService): readonly FilterDefinition[] {
  const statusLabels = walletCaseStatusLabels(i18n);
  const severityLabels = walletCaseSeverityLabels(i18n);

  return [
    {
      key: 'status',
      label: i18n.instant('wallet.cases.filters.status'),
      options: WalletReconciliationStatusValues.map((value) => ({
        label: statusLabels[value] ?? String(value),
        value,
      })),
    },
    {
      key: 'severity',
      label: i18n.instant('wallet.cases.filters.severity'),
      options: WalletReconciliationSeverityValues.map((value) => ({
        label: severityLabels[value] ?? String(value),
        value,
      })),
    },
  ];
}
