import { I18nService } from '@core/i18n/i18n.service';
import { SettlementStatus } from '@domain/enums/settlement-status';
import { Settlement } from '@domain/models/settlement.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { VendorLookup } from '@shared/utils/vendor-lookup';
import {
  settlementPeriodText,
  settlementStatusLabels,
  settlementStatusText,
} from '../settlement-display.util';

export {
  settlementPeriodText,
  settlementStatusIsKnown,
  settlementStatusLabels,
  settlementStatusText,
  settlementStatusVariant,
} from '../settlement-display.util';

export interface SettlementColumnDependencies {
  i18n: I18nService;
  locale: string;
  tenantLookup: TenantLookup;
  currencyLookup: CurrencyLookup;
  vendorLookup: VendorLookup;
}

/**
 * Money columns render the backend's `DECIMAL` **strings** verbatim — no
 * `parseFloat`, no `| number` pipe, no locale grouping that would silently
 * round a settlement total (CLAUDE.md rule 6).
 *
 * `carry_forward_amount`, `calculation_hash` and the lifecycle timestamps stay
 * out of the table and live in the row's details panel: nine columns already
 * fill a laptop viewport, and the panel is free because there is no show
 * endpoint to pay for.
 */
export function settlementColumns(
  dependencies: SettlementColumnDependencies,
): readonly DataTableColumn<Settlement>[] {
  const { i18n, locale, tenantLookup, currencyLookup, vendorLookup } = dependencies;
  const dash = i18n.instant('settlements.emptyValue');
  const formatDate = (value: string | null): string =>
    formatBackendUtcDateTime(value, locale, 'mediumDate', dash);

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'settlement_number',
      header: i18n.instant('settlements.columns.settlementNumber'),
      cell: (row) => row.settlement_number?.trim() || `#${row.id}`,
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('settlements.columns.tenant'),
      // `SettlementResource` never embeds a tenant object, so the cached
      // session-wide lookup is the only name source on this cross-tenant list.
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      reference: (row) => ({ type: 'vendor' as const, id: row.vendor_id }),
      key: 'vendor',
      header: i18n.instant('settlements.columns.vendor'),
      // SET-OPEN-2 (resolved): the resource now serializes `vendor_name`, so
      // the payload leads; the shared session vendor lookup covers pre-refresh
      // payloads and the table renders the muted `#id` last. The column's
      // `reference` still links it to the vendor detail page.
      referenceName: (row) => row.vendor_name ?? vendorLookup.nameFor(row.vendor_id) ?? null,
    },
    {
      key: 'period',
      header: i18n.instant('settlements.columns.period'),
      cell: (row) => settlementPeriodText(row, formatDate, dash),
    },
    {
      key: 'gross_amount',
      header: i18n.instant('settlements.columns.grossAmount'),
      align: 'end',
      cell: (row) => row.gross_amount,
    },
    {
      key: 'commission_amount',
      header: i18n.instant('settlements.columns.commissionAmount'),
      align: 'end',
      cell: (row) => row.commission_amount,
    },
    {
      key: 'net_amount',
      header: i18n.instant('settlements.columns.netAmount'),
      align: 'end',
      cell: (row) => row.net_amount,
    },
    {
      reference: (row) => ({ type: 'currency' as const, id: row.currency_id }),
      key: 'currency',
      header: i18n.instant('settlements.columns.currency'),
      referenceName: (row) => row.currency_code ?? currencyLookup.nameFor(row.currency_id) ?? null,
    },
    {
      key: 'status',
      header: i18n.instant('settlements.columns.status'),
      cell: (row) => settlementStatusText(row, i18n),
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ];
}

export interface SettlementFilterSources {
  tenant: EntitySelectSource;
  vendor: EntitySelectSource;
  currency: EntitySelectSource;
}

/**
 * Every key `SettlementFilter` implements gets a control, because each one has
 * an honest input here: tenants, vendors and currencies all publish a
 * `list-dropdown`, and the three date/number fields are free text the filter
 * passes straight into a `where`.
 */
export function settlementFilters(
  i18n: I18nService,
  sources: SettlementFilterSources,
): readonly FilterDefinition[] {
  const statusLabels = settlementStatusLabels(i18n);

  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('settlements.filters.tenant'),
      source: sources.tenant,
    },
    {
      kind: 'entity',
      key: 'vendorId',
      label: i18n.instant('settlements.filters.vendor'),
      source: sources.vendor,
    },
    {
      kind: 'entity',
      key: 'currencyId',
      label: i18n.instant('settlements.filters.currency'),
      source: sources.currency,
    },
    {
      key: 'status',
      label: i18n.instant('settlements.filters.status'),
      options: Object.values(SettlementStatus).map((value) => ({
        label: statusLabels[value] ?? String(value),
        value,
      })),
    },
    {
      kind: 'text',
      key: 'settlementNumber',
      label: i18n.instant('settlements.filters.settlementNumber'),
      placeholder: i18n.instant('settlements.filters.settlementNumberPlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'periodFrom',
      label: i18n.instant('settlements.filters.periodFrom'),
      placeholder: i18n.instant('settlements.filters.datePlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'periodTo',
      label: i18n.instant('settlements.filters.periodTo'),
      placeholder: i18n.instant('settlements.filters.datePlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('settlements.filters.dateRange'),
      placeholder: i18n.instant('settlements.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
