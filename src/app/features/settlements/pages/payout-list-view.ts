import { I18nService } from '@core/i18n/i18n.service';
import { PayoutStatus } from '@domain/enums/payout-status';
import { Payout } from '@domain/models/payout.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { VendorLookup } from '@shared/utils/vendor-lookup';
import { payoutStatusLabels, payoutStatusText } from '../settlement-display.util';

export {
  payoutStatusIsKnown,
  payoutStatusLabels,
  payoutStatusText,
  payoutStatusVariant,
} from '../settlement-display.util';

export interface PayoutColumnDependencies {
  i18n: I18nService;
  locale: string;
  tenantLookup: TenantLookup;
  currencyLookup: CurrencyLookup;
  vendorLookup: VendorLookup;
}

/**
 * `amount` is a `DECIMAL` string, rendered verbatim.
 *
 * `settlement_id` renders as text — its readable `settlement_number` with the
 * muted `#id` beside it — never a link: there is no admin settlement **show**
 * route and therefore no `settlement` entry in `ENTITY_DESTINATIONS` (and none
 * may be invented). Filtering the payout list by that settlement is offered
 * instead, from the row's details panel.
 *
 * `destination_snapshot`, the failure/hold fields and the six lifecycle
 * timestamps live in the details panel rather than the table.
 */
export function payoutColumns(
  dependencies: PayoutColumnDependencies,
): readonly DataTableColumn<Payout>[] {
  const { i18n, locale, tenantLookup, currencyLookup, vendorLookup } = dependencies;
  const dash = i18n.instant('payouts.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'payout_number',
      header: i18n.instant('payouts.columns.payoutNumber'),
      cell: (row) => row.payout_number?.trim() || `#${row.id}`,
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('payouts.columns.tenant'),
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      reference: (row) => ({ type: 'vendor' as const, id: row.vendor_id }),
      key: 'vendor',
      header: i18n.instant('payouts.columns.vendor'),
      // The resource now serializes `vendor_name` (list + hold/release), so
      // the payload leads; the shared session vendor lookup covers pre-refresh
      // payloads and the table renders the muted `#id` last.
      referenceName: (row) => row.vendor_name ?? vendorLookup.nameFor(row.vendor_id) ?? null,
    },
    {
      // Plain text via the shared name+ID label — `settlement_number` as the
      // readable reference, the muted `#id` beneath it. Never a link: there is
      // no `settlement` entity destination to point at.
      key: 'settlement',
      header: i18n.instant('payouts.columns.settlement'),
    },
    {
      key: 'amount',
      header: i18n.instant('payouts.columns.amount'),
      align: 'end',
      cell: (row) => row.amount,
    },
    {
      reference: (row) => ({ type: 'currency' as const, id: row.currency_id }),
      key: 'currency',
      header: i18n.instant('payouts.columns.currency'),
      referenceName: (row) => row.currency_code ?? currencyLookup.nameFor(row.currency_id) ?? null,
    },
    {
      key: 'provider',
      header: i18n.instant('payouts.columns.provider'),
      cell: (row) => row.provider?.trim() || dash,
    },
    {
      key: 'transfer_reference',
      header: i18n.instant('payouts.columns.transferReference'),
      cell: (row) => row.transfer_reference?.trim() || dash,
    },
    {
      key: 'status',
      header: i18n.instant('payouts.columns.status'),
      cell: (row) => payoutStatusText(row, i18n),
    },
    {
      key: 'created_at',
      header: i18n.instant('payouts.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ];
}

export interface PayoutFilterSources {
  tenant: EntitySelectSource;
  vendor: EntitySelectSource;
  currency: EntitySelectSource;
}

/**
 * `staleProcessing` and `paidMissingEvidence` are **absent** from this list on
 * purpose. They are reconciliation audit queries, not narrowing filters, and
 * the toolbar exposes them as one-click data-quality presets where an operator
 * will actually find them (settlements.md "Filters").
 *
 * `settlementId` has no control either: settlements publish no `list-dropdown`
 * and typing a raw id into a filter bar is not a picker. It stays a
 * programmatic key, set from a payout row's details panel ("show every payout
 * of this settlement") and read back from the URL.
 */
export function payoutFilters(
  i18n: I18nService,
  sources: PayoutFilterSources,
): readonly FilterDefinition[] {
  const statusLabels = payoutStatusLabels(i18n);

  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('payouts.filters.tenant'),
      source: sources.tenant,
    },
    {
      kind: 'entity',
      key: 'vendorId',
      label: i18n.instant('payouts.filters.vendor'),
      source: sources.vendor,
    },
    {
      kind: 'entity',
      key: 'currencyId',
      label: i18n.instant('payouts.filters.currency'),
      source: sources.currency,
    },
    {
      key: 'status',
      label: i18n.instant('payouts.filters.status'),
      options: Object.values(PayoutStatus).map((value) => ({
        label: statusLabels[value] ?? String(value),
        value,
      })),
    },
    {
      kind: 'text',
      key: 'payoutNumber',
      label: i18n.instant('payouts.filters.payoutNumber'),
      placeholder: i18n.instant('payouts.filters.payoutNumberPlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'transferReference',
      label: i18n.instant('payouts.filters.transferReference'),
      placeholder: i18n.instant('payouts.filters.transferReferencePlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'amountRange',
      label: i18n.instant('payouts.filters.amountRange'),
      placeholder: i18n.instant('payouts.filters.rangePlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('payouts.filters.dateRange'),
      placeholder: i18n.instant('payouts.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
