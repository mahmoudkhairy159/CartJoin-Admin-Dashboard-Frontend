import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { Payment } from '@domain/models/payment.model';
import { I18nService } from '@core/i18n/i18n.service';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  paymentOrderLabel,
  paymentProviderLabels,
  paymentStatusLabels,
} from '../payment-display.util';

export {
  paymentIsInvoiceLevel,
  paymentOrderLabel,
  paymentProviderLabels,
  paymentStatusLabels,
  paymentStatusVariant,
} from '../payment-display.util';

export function paymentColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
  currencyLookup: CurrencyLookup,
): readonly DataTableColumn<Payment>[] {
  const dash = i18n.instant('payments.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      // 079-multi-vendor-checkout: `order_id` is nullable — a checkout payment
      // charges the umbrella invoice instead. `entityCommands` returns null for
      // a null id, so no row ever links to `/orders/null`; the cell then reads
      // `payments.invoiceLevel` rather than a dash or `#null`.
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order_number',
      header: i18n.instant('payments.columns.orderNumber'),
      cell: (row) => paymentOrderLabel(row, i18n),
    },
    {
      // 079: a checkout payment charges the umbrella invoice. Null id → no anchor.
      reference: (row) => ({ type: 'invoice' as const, id: row.invoice_id ?? null }),
      key: 'invoice',
      header: i18n.instant('payments.columns.invoice'),
      cell: (row) => row.invoice?.invoice_number ?? (row.invoice_id ? `#${row.invoice_id}` : dash),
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
      // Payload code leads; the session-cached lookup's "Name (ID)" covers
      // pre-refresh payloads; the muted `#id` is the last resort.
      reference: (row) => ({ type: 'currency' as const, id: row.currency_id }),
      key: 'currency',
      header: i18n.instant('payments.columns.currency'),
      cell: (row) =>
        row.currency?.code?.trim() ||
        (row.currency_id
          ? (currencyLookup.nameWithIdFor(row.currency_id) ?? `#${row.currency_id}`)
          : dash),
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
 * `orderId`, `invoiceId` and `userId` are intentionally missing from the filter
 * bar: the backend implements all three, but none has an honest picker here (no
 * Payment or Invoice `list-dropdown`; payments carry no direct user id). They
 * remain relationship-scope-only keys — an order detail page injects `orderId`
 * and an invoice detail page injects `invoiceId` via `RELATED_LIST_SCOPE`.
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
