import { RefundDestination } from '@domain/enums/refund-destination';
import { RefundStatus } from '@domain/enums/refund-status';
import { Refund } from '@domain/models/refund.model';
import { I18nService } from '@core/i18n/i18n.service';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';

/**
 * Chip label maps built from the **generated** enums. `RefundStatus` and
 * `RefundDestination` are int-backed; the backend `*_label` fields return
 * translation keys, so real en/ar copy is owned here (CLAUDE.md "Generated
 * code").
 */
export function refundStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    [RefundStatus.PENDING]: i18n.instant('refunds.status.pending'),
    [RefundStatus.MANUAL_PENDING]: i18n.instant('refunds.status.manualPending'),
    [RefundStatus.SUCCEEDED]: i18n.instant('refunds.status.succeeded'),
    [RefundStatus.FAILED]: i18n.instant('refunds.status.failed'),
  };
}

export function refundDestinationLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    [RefundDestination.ORIGINAL_PAYMENT]: i18n.instant('refunds.destination.originalPayment'),
    [RefundDestination.WALLET]: i18n.instant('refunds.destination.wallet'),
  };
}

/**
 * `status-chip` polarity: settled-good is green, failed is pink, in-flight
 * stays neutral.
 */
export function refundStatusVariant(status: Refund['status'] | null): StatusChipVariant {
  switch (status) {
    case RefundStatus.SUCCEEDED:
      return 'success';
    case RefundStatus.FAILED:
      return 'danger';
    default:
      return 'neutral';
  }
}

export function refundColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<Refund>[] {
  const dash = i18n.instant('refunds.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order_id',
      header: i18n.instant('refunds.columns.orderNumber'),
      cell: (row) => `#${row.order_id}`,
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('refunds.columns.tenant'),
      // `RefundResource` never embeds a tenant object, so the cached
      // session-wide lookup is the only name source.
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      key: 'amount',
      header: i18n.instant('refunds.columns.amount'),
      align: 'end',
      // DECIMAL string, rendered verbatim — never parsed to a number.
      cell: (row) => row.amount,
    },
    {
      key: 'status',
      header: i18n.instant('refunds.columns.status'),
    },
    {
      key: 'destination',
      header: i18n.instant('refunds.columns.destination'),
      cell: (row) => refundDestinationLabels(i18n)[row.destination] ?? String(row.destination ?? dash),
    },
    {
      // The list endpoint embeds the currency; correct for every id in the
      // result set (like Orders'/Payments' embedded currency).
      key: 'currency',
      header: i18n.instant('refunds.columns.currency'),
      cell: (row) => row.currency?.code?.trim() || (row.currency_id ? `#${row.currency_id}` : dash),
    },
    {
      key: 'reason',
      header: i18n.instant('refunds.columns.reason'),
      cell: (row) => row.reason ?? dash,
    },
    {
      key: 'settled_at',
      header: i18n.instant('refunds.columns.settledAt'),
      cell: (row) =>
        row.settled_at ? formatBackendUtcDateTime(row.settled_at, locale, 'medium', dash) : dash,
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ];
}

export interface RefundFilterSources {
  tenant: EntitySelectSource;
}

/**
 * `orderId`/`paymentId` are intentionally missing from the filter bar: the
 * backend implements both, but neither has an honest picker here. They remain
 * relationship-scope-only keys — order/payment detail pages inject them via
 * `RELATED_LIST_SCOPE`.
 */
export function refundFilters(
  i18n: I18nService,
  sources: RefundFilterSources,
): readonly FilterDefinition[] {
  const statusLabels = refundStatusLabels(i18n);

  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('refunds.filters.tenant'),
      source: sources.tenant,
    },
    {
      key: 'status',
      label: i18n.instant('refunds.filters.status'),
      options: Object.values(RefundStatus).map((value) => ({
        label: statusLabels[value] ?? String(value),
        value,
      })),
    },
  ];
}
