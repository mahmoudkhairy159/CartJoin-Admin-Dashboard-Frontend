import { I18nService } from '@core/i18n/i18n.service';
import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionAdjustment } from '@domain/models/commission.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { VendorLookup } from '@shared/utils/vendor-lookup';
import {
  adjustmentActorLabel,
  commissionAdjustmentTypeLabels,
  truncateReason,
} from '../commission-display.util';

export {
  adjustmentActorLabel,
  adjustmentAmountSign,
  adjustmentAmountVariant,
  commissionAdjustmentTypeLabels,
  commissionAdjustmentTypeVariant,
  truncateReason,
} from '../commission-display.util';

/**
 * The FQCNs `CommissionAdjustmentFilter::actorType()` matches **exactly**
 * (`->where('actor_type', $type)`), so the filter must send the full
 * backslash-escaped class name (Constraint 10). They are values on the wire, not
 * strings for the screen — the label comes from `actorLabelKey`.
 *
 * Verified from `CommissionAdjustmentController::store` (`get_class($user)` on
 * the `admin-api` guard) and the tenant/vendor variants of the same controller.
 */
export const ADJUSTMENT_ACTOR_TYPES = {
  admin: 'Modules\\Admin\\App\\Models\\Admin',
  tenantAdmin: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
  vendorAdmin: 'Modules\\VendorAdmin\\App\\Models\\VendorAdmin',
} as const;

export function commissionAdjustmentColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
  currencyLookup: CurrencyLookup,
  vendorLookup: VendorLookup,
): readonly DataTableColumn<CommissionAdjustment>[] {
  const dash = i18n.instant('commissions.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('commissions.columns.tenant'),
      // Constraint 4 again: no tenant object, so the cached dropdown resolves it.
      referenceName: (row) => tenantLookup.nameFor(row.tenant_id) ?? null,
    },
    {
      reference: (row) => ({ type: 'vendor' as const, id: row.vendor_id }),
      key: 'vendor_id',
      header: i18n.instant('commissions.columns.vendor'),
      // The admin list eager-loads `vendor.translations`, so the payload's
      // vendor_name leads; the cached dropdown covers pre-refresh payloads.
      referenceName: (row) => row.vendor_name ?? vendorLookup.nameFor(row.vendor_id) ?? null,
    },
    {
      key: 'amount',
      header: i18n.instant('commissions.adjustments.balanceEffect'),
      align: 'end',
      // Signed DECIMAL string. Sign carries the semantics; never parsed.
      cell: (row) => row.amount,
    },
    {
      reference: (row) => ({ type: 'currency' as const, id: row.currency_id }),
      key: 'currency',
      header: i18n.instant('commissions.columns.currency'),
      // The admin surface eager-loads the currency, so the payload code
      // leads (amounts are quoted in codes); the cached session-wide
      // dropdown is the fallback and the muted #id the last resort.
      referenceName: (row) => row.currency_code ?? currencyLookup.nameFor(row.currency_id) ?? null,
    },
    { key: 'type', header: i18n.instant('commissions.columns.type') },
    {
      key: 'reason',
      header: i18n.instant('commissions.columns.reason'),
      // `reason` allows 2000 characters; the full text stays in the cell's
      // `title` so nothing is lost, but the row must not stretch the table.
      cell: (row) => (row.reason ? truncateReason(row.reason) : dash),
    },
    {
      key: 'actor',
      header: i18n.instant('commissions.columns.actor'),
      cell: (row) => adjustmentActorLabel(row, i18n),
    },
    {
      key: 'created_at',
      header: i18n.instant('commissions.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
  ];
}

export interface CommissionAdjustmentFilterSources {
  tenant: EntitySelectSource;
  vendor: EntitySelectSource;
  currency: EntitySelectSource;
}

export function commissionAdjustmentFilters(
  i18n: I18nService,
  sources: CommissionAdjustmentFilterSources,
): readonly FilterDefinition[] {
  const typeLabels = commissionAdjustmentTypeLabels(i18n);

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
      key: 'type',
      label: i18n.instant('commissions.filters.type'),
      // All five values are legal *filter* values — refund and return exist in
      // the ledger, written by the clawback pipeline. Only the create form is
      // restricted to 3/4/5.
      options: Object.values(CommissionAdjustmentType).map((value) => ({
        label: typeLabels[value] ?? String(value),
        value,
      })),
    },
    {
      key: 'actorType',
      label: i18n.instant('commissions.filters.actorType'),
      options: [
        { label: i18n.instant('commissions.actors.admin'), value: ADJUSTMENT_ACTOR_TYPES.admin },
        {
          label: i18n.instant('commissions.actors.tenant_admin'),
          value: ADJUSTMENT_ACTOR_TYPES.tenantAdmin,
        },
        {
          label: i18n.instant('commissions.actors.vendor_admin'),
          value: ADJUSTMENT_ACTOR_TYPES.vendorAdmin,
        },
      ],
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
