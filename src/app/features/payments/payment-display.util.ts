import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { Payment } from '@domain/models/payment.model';
import { I18nService } from '@core/i18n/i18n.service';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Chip label maps built from the **generated** enums. The resource emits only
 * raw enum values (no `*_label` fields), so real en/ar copy is owned here
 * (CLAUDE.md "Generated code").
 *
 * Lives at the feature root (not under `pages/`) so other features — Orders
 * embeds `payments` on its show response and needs the same labels/variant —
 * can depend on the Payments feature's public surface without reaching into
 * its page-internal files.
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
/**
 * True when the payment charges the umbrella **invoice** rather than a single
 * order (spec `079-multi-vendor-checkout`): `Payment::invoice()` is set and
 * `payments.order_id` is `NULL`, so the `order:id,order_number,user_id`
 * eager-load yields nothing either.
 *
 * This is meaningful state, not missing data, so callers render
 * `payments.invoiceLevel` (hint: `payments.invoiceLevelHint`) instead of a dash
 * — and never a `#null` label or a link to `/orders/null`.
 *
 * PAY-OPEN-1: `Admin\PaymentResource` does **not** serialize `invoice_id`
 * (verified against the resource), so the owning invoice cannot be named or
 * linked from this surface even though `PaymentFilter::invoiceId()` exists.
 * Do not synthesise the field — an invoice detail page reaches its payments the
 * other way round, by injecting `invoiceId` through `RELATED_LIST_SCOPE`.
 */
export function paymentIsInvoiceLevel(payment: Payment): boolean {
  return payment.order_id === null || payment.order_id === undefined;
}

/** Order number, `#id` fallback, or the invoice-level label for a null `order_id`. */
export function paymentOrderLabel(payment: Payment, i18n: I18nService): string {
  return paymentIsInvoiceLevel(payment)
    ? i18n.instant('payments.invoiceLevel')
    : (payment.order?.order_number?.trim() || `#${payment.order_id}`);
}

/**
 * One tone per case (mirrors `orderPaymentStatusVariant`): the three
 * pre-capture states get amber / sky / violet, paid is green, failed rose, a
 * partial refund orange (money still moving) and a full refund gray (closed).
 */
export function paymentStatusVariant(status: Payment['status'] | null): StatusChipVariant {
  switch (status) {
    case PaymentPaymentStatus.PENDING:
      return 'warning';
    case PaymentPaymentStatus.AWAITING_CONFIRMATION:
      return 'info';
    case PaymentPaymentStatus.PENDING_APPROVAL:
      return 'progress';
    case PaymentPaymentStatus.PAID:
      return 'success';
    case PaymentPaymentStatus.FAILED:
      return 'danger';
    case PaymentPaymentStatus.PARTIAL_REFUND:
      return 'caution';
    case PaymentPaymentStatus.REFUNDED:
      return 'muted';
    default:
      return 'neutral';
  }
}
