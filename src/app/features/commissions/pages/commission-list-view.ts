import { I18nService } from '@core/i18n/i18n.service';
import { CommissionResolutionSource } from '@domain/enums/commission-resolution-source';
import { CommissionStatus } from '@domain/enums/commission-status';
import { Commission } from '@domain/models/commission.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { VendorLookup } from '@shared/utils/vendor-lookup';
import {
  commissionResolutionSourceLabel,
  commissionResolutionSourceLabels,
  commissionStatusLabels,
} from '../commission-display.util';

export {
  commissionResolutionSourceLabel,
  commissionResolutionSourceLabels,
  commissionStatusLabels,
  commissionStatusVariant,
} from '../commission-display.util';

/**
 * `resolution_trace` and `base_components` are deliberately **not** columns:
 * they are unbounded JSON blobs shipped on every row (Constraint 5) and belong
 * in the detail screen's collapsible viewer, not in a table cell.
 *
 * `commission_type` is not a column either — it is a broken field (Constraint 9)
 * and nothing may be rendered from or branched on it.
 */
export function commissionColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
  currencyLookup: CurrencyLookup,
  vendorLookup: VendorLookup,
): readonly DataTableColumn<Commission>[] {
  const dash = i18n.instant('commissions.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('commissions.columns.tenant'),
      // Constraint 4: no `tenant` object is serialised, so the session-cached
      // dropdown is the only name source — never a per-row request. The table
      // renders the shared name+ID treatment from this resolver.
      referenceName: (row) => tenantLookup.nameFor(row.tenant_id) ?? null,
    },
    {
      reference: (row) => ({ type: 'vendor' as const, id: row.vendor_id }),
      key: 'vendor_id',
      header: i18n.instant('commissions.columns.vendor'),
      // The admin list now eager-loads the vendor, so the payload's
      // `vendor_name` leads; the session-cached dropdown covers pre-refresh
      // payloads and the muted `#id` covers a deleted vendor.
      referenceName: (row) => row.vendor_name ?? vendorLookup.nameFor(row.vendor_id) ?? null,
    },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order_id',
      header: i18n.instant('commissions.columns.order'),
      // `order_number` rides the admin list's `order:id,order_number` load.
      referenceName: (row) => row.order_number ?? null,
    },
    {
      key: 'commission_amount',
      header: i18n.instant('commissions.columns.commissionAmount'),
      align: 'end',
      // DECIMAL string, rendered verbatim — never parsed to a number.
      cell: (row) => row.commission_amount,
    },
    {
      key: 'commission_percentage',
      header: i18n.instant('commissions.columns.commissionPercentage'),
      align: 'end',
      // `null` means a fixed-rate rule; that is meaningful state, not a gap.
      cell: (row) => row.commission_percentage ?? i18n.instant('commissions.fixedRate'),
    },
    {
      reference: (row) => ({ type: 'currency' as const, id: row.currency_id }),
      key: 'currency',
      header: i18n.instant('commissions.columns.currency'),
      // The admin surface eager-loads the currency, so the payload code
      // leads (amounts are quoted in codes); the cached session-wide
      // dropdown is the fallback and the muted #id the last resort.
      referenceName: (row) =>
        row.currency_code ?? currencyLookup.nameFor(row.currency_id) ?? null,
    },
    { key: 'status', header: i18n.instant('commissions.columns.status') },
    {
      key: 'resolution_source',
      header: i18n.instant('commissions.columns.resolutionSource'),
      cell: (row) => commissionResolutionSourceLabel(row.resolution_source, i18n),
    },
    {
      key: 'created_at',
      header: i18n.instant('commissions.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export interface CommissionFilterSources {
  tenant: EntitySelectSource;
  vendor: EntitySelectSource;
  currency: EntitySelectSource;
}

/**
 * `orderId`/`orderItemId` are implemented backend-side but have no picker here
 * (orders publish no `list-dropdown`), so they stay relationship-scope-only keys
 * injected through `RELATED_LIST_SCOPE`.
 */
export function commissionFilters(
  i18n: I18nService,
  sources: CommissionFilterSources,
): readonly FilterDefinition[] {
  const statusLabels = commissionStatusLabels(i18n);
  const sourceLabels = commissionResolutionSourceLabels(i18n);

  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('commissions.filters.tenant'),
      source: sources.tenant,
    },
    {
      kind: 'entity',
      key: 'vendorId',
      label: i18n.instant('commissions.filters.vendor'),
      source: sources.vendor,
    },
    {
      kind: 'entity',
      key: 'currencyId',
      label: i18n.instant('commissions.filters.currency'),
      source: sources.currency,
    },
    {
      key: 'status',
      label: i18n.instant('commissions.filters.status'),
      options: Object.values(CommissionStatus).map((value) => ({
        label: statusLabels[value] ?? String(value),
        value,
      })),
    },
    {
      key: 'resolutionSource',
      label: i18n.instant('commissions.filters.resolutionSource'),
      options: Object.values(CommissionResolutionSource).map((value) => ({
        label: sourceLabels[value] ?? value,
        value,
      })),
    },
    {
      kind: 'text',
      key: 'amountRange',
      label: i18n.instant('commissions.filters.amountRange'),
      placeholder: i18n.instant('commissions.filters.rangePlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('commissions.filters.dateRange'),
      placeholder: i18n.instant('commissions.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
