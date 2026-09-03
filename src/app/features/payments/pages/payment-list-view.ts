import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { Payment } from '@domain/models/payment.model';
import { I18nService } from '@core/i18n/i18n.service';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';

/**
 * Chip label maps built from the **generated** enums. The resource emits only
 * raw enum values (no `*_label` fields), so real en/ar copy is owned here
 * (CLAUDE.md "Generated code").
 */
export function paymentStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    [PaymentPaymentStatus.PENDING]: i18n.instant('payments.status.pending'),
    [PaymentPaymentStatus.AWAITING_CONFIRMATION]: i18n.instant('payments.status.awaitingConfirmation'),
    [PaymentPaymentStatus.PENDING_APPROVAL]: i18n.instant('payments.status.pendingApproval'),
    [PaymentPaymentStatus.PAID]: i18n.instant('payments.status.paid'),
    [PaymentPaymentStatus.FAILED]: i18n.instant('payments.status.failed'),
    [PaymentPaymentStatus.REFUNDED]: i18n.instant('payments.status.refunded'),
    [PaymentPaymentStatus.PARTIAL_REFUND]: i18n.instant('payments.status.partialRefund'),
  };
}

export function paymentProviderLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    [PaymentGatewayProvider.COD]: i18n.instant('payments.provider.cod'),
    [PaymentGatewayProvider.BANK_TRANSFER]: i18n.instant('payments.provider.bankTransfer'),
    [PaymentGatewayProvider.PAYMOB]: i18n.instant('payments.provider.paymob'),
    [PaymentGatewayProvider.SYSTEM_CREDIT]: i18n.instant('payments.provider.systemCredit'),
  };
}

/**
 * `status-chip` derives its polarity from `0 | 1`, which never matches a
 * string-backed enum, so every lifecycle chip would render neutral. These pin
 * it: terminal-good is green, terminal-bad is pink, in-flight stays neutral.
 */
export function paymentStatusVariant(status: Payment['status'] | null): StatusChipVariant {
  switch (status) {
    case PaymentPaymentStatus.PAID:
      return 'success';
    case PaymentPaymentStatus.FAILED:
    case PaymentPaymentStatus.REFUNDED:
    case PaymentPaymentStatus.PARTIAL_REFUND:
      return 'danger';
    default:
      return 'neutral';
  }
}

export function paymentColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<Payment>[] {
  const dash = i18n.instant('payments.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order_number',
      header: i18n.instant('payments.columns.orderNumber'),
      cell: (row) => row.order?.order_number ?? `#${row.order_id}`,
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('payments.columns.tenant'),
      // `PaymentResource` never embeds a tenant object (unlike coupons), so the
      // cached session-wide lookup is the only name source.
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      key: 'provider',
      header: i18n.instant('payments.columns.provider'),
      cell: (row) => paymentProviderLabels(i18n)[row.provider] ?? String(row.provider ?? dash),
    },
    {
      key: 'provider_transaction_id',
      header: i18n.instant('payments.columns.transaction'),
      cell: (row) => row.provider_transaction_id ?? dash,
    },
    {
      key: 'amount',
      header: i18n.instant('payments.columns.amount'),
      align: 'end',
      // DECIMAL string, rendered verbatim — never parsed to a number.
      cell: (row) => row.amount,
    },
    {
      key: 'status',
      header: i18n.instant('payments.columns.status'),
    },
    {
      key: 'refunded_amount',
      header: i18n.instant('payments.columns.refundedAmount'),
      align: 'end',
      cell: (row) => row.refunded_amount,
    },
    {
      // The list endpoint embeds the currency (id/code/symbol); like Orders'
      // embedded currency, that stays correct for every id in the result set.
      key: 'currency',
      header: i18n.instant('payments.columns.currency'),
      cell: (row) => row.currency?.code?.trim() || (row.currency_id ? `#${row.currency_id}` : dash),
    },
    {
      key: 'paid_at',
      header: i18n.instant('payments.columns.paidAt'),
      cell: (row) =>
        row.paid_at ? formatBackendUtcDateTime(row.paid_at, locale, 'medium', dash) : dash,
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ];
}

export interface PaymentFilterSources {
  tenant: EntitySelectSource;
  currency: EntitySelectSource;
}

/**
 * `orderId` and `userId` are intentionally missing from the filter bar: the
 * backend implements both, but neither has an honest picker here (no Payment
 * `list-dropdown`; payments carry no direct user id). They remain
 * relationship-scope-only keys — an order detail page can inject `orderId`
 * via `RELATED_LIST_SCOPE`.
 */
export function paymentFilters(
  i18n: I18nService,
  sources: PaymentFilterSources,
): readonly FilterDefinition[] {
  const statusLabels = paymentStatusLabels(i18n);
  const providerLabels = paymentProviderLabels(i18n);

  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('payments.filters.tenant'),
      source: sources.tenant,
    },
    {
      kind: 'entity',
      key: 'currencyId',
      label: i18n.instant('payments.filters.currency'),
      source: sources.currency,
    },
    {
      key: 'status',
      label: i18n.instant('payments.filters.status'),
      options: Object.values(PaymentPaymentStatus).map((value) => ({
        label: statusLabels[value] ?? value,
        value,
      })),
    },
    {
      key: 'provider',
      label: i18n.instant('payments.filters.provider'),
      options: Object.values(PaymentGatewayProvider).map((value) => ({
        label: providerLabels[value] ?? value,
        value,
      })),
    },
    {
      kind: 'text',
      key: 'amountRange',
      label: i18n.instant('payments.filters.amountRange'),
      placeholder: i18n.instant('payments.filters.rangePlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('payments.filters.dateRange'),
      placeholder: i18n.instant('payments.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
