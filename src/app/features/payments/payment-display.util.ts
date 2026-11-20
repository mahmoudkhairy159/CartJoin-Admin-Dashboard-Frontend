import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { PaymentIntentStatus } from '@domain/enums/payment-intent-status';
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
  return withEnumColors(PaymentPaymentStatus, {
    [PaymentPaymentStatus.PENDING]: i18n.instant('payments.status.pending'),
    [PaymentPaymentStatus.AWAITING_CONFIRMATION]: i18n.instant(
      'payments.status.awaitingConfirmation',
    ),
    [PaymentPaymentStatus.PENDING_APPROVAL]: i18n.instant('payments.status.pendingApproval'),
    [PaymentPaymentStatus.PAID]: i18n.instant('payments.status.paid'),
    [PaymentPaymentStatus.FAILED]: i18n.instant('payments.status.failed'),
    [PaymentPaymentStatus.REFUNDED]: i18n.instant('payments.status.refunded'),
    [PaymentPaymentStatus.PARTIAL_REFUND]: i18n.instant('payments.status.partialRefund'),
    [PaymentPaymentStatus.EXPIRED]: i18n.instant('payments.status.expired'),
  });
}

/**
 * Labels for the gateway **intent** status embedded on the show payload
 * (`PaymentIntentStatus`, string-backed). Mirrors `paymentStatusLabels` —
 * built from the generated enum, never hand-transcribed (CLAUDE.md rule 7).
 */
export function paymentIntentStatusLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return withEnumColors(PaymentIntentStatus, {
    [PaymentIntentStatus.PENDING]: i18n.instant('payments.intentStatus.pending'),
    [PaymentIntentStatus.REQUIRES_ACTION]: i18n.instant('payments.intentStatus.requiresAction'),
    [PaymentIntentStatus.PROCESSING]: i18n.instant('payments.intentStatus.processing'),
    [PaymentIntentStatus.SUCCEEDED]: i18n.instant('payments.intentStatus.succeeded'),
    [PaymentIntentStatus.FAILED]: i18n.instant('payments.intentStatus.failed'),
    [PaymentIntentStatus.CANCELLED]: i18n.instant('payments.intentStatus.cancelled'),
  });
}

/** Status tones express positive, negative, attention or neutral meaning. */
export function paymentIntentStatusVariant(status: string | null | undefined): StatusChipVariant {
  switch (status) {
    case PaymentIntentStatus.PENDING:
      return 'warning';
    case PaymentIntentStatus.REQUIRES_ACTION:
      return 'warning';
    case PaymentIntentStatus.PROCESSING:
      return 'warning';
    case PaymentIntentStatus.SUCCEEDED:
      return 'success';
    case PaymentIntentStatus.FAILED:
      return 'danger';
    case PaymentIntentStatus.CANCELLED:
      return 'danger';
    default:
      return 'neutral';
  }
}

export function paymentProviderLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return withEnumColors(PaymentGatewayProvider, {
    [PaymentGatewayProvider.COD]: i18n.instant('payments.provider.cod'),
    [PaymentGatewayProvider.BANK_TRANSFER]: i18n.instant('payments.provider.bankTransfer'),
    [PaymentGatewayProvider.PAYMOB]: i18n.instant('payments.provider.paymob'),
    [PaymentGatewayProvider.SYSTEM_CREDIT]: i18n.instant('payments.provider.systemCredit'),
  });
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
 * **PAY-OPEN-1 is closed.** `Admin\PaymentResource` *does* serialize
 * `invoice_id` and `invoice {id, invoice_number}` (verified against the
 * resource and the repository eager-load), so the umbrella invoice IS nameable
 * and linkable here: the detail page renders a real `app-entity-link` to
 * `/invoices/{invoice_id}`. The italic `payments.invoiceLevel` text survives
 * only as the fallback for the genuinely orphan case where `order_id` **and**
 * `invoice_id` are both null.
 */
export function paymentIsInvoiceLevel(payment: Payment): boolean {
  return payment.order_id === null || payment.order_id === undefined;
}

/** Order number, `#id` fallback, or the invoice-level label for a null `order_id`. */
export function paymentOrderLabel(payment: Payment, i18n: I18nService): string {
  return paymentIsInvoiceLevel(payment)
    ? i18n.instant('payments.invoiceLevel')
    : payment.order?.order_number?.trim() || `#${payment.order_id}`;
}

/** Status tones express positive, negative, attention or neutral meaning. */
export function paymentStatusVariant(status: Payment['status'] | null): StatusChipVariant {
  switch (status) {
    case PaymentPaymentStatus.PENDING:
      return 'warning';
    case PaymentPaymentStatus.AWAITING_CONFIRMATION:
      return 'warning';
    case PaymentPaymentStatus.PENDING_APPROVAL:
      return 'warning';
    case PaymentPaymentStatus.PAID:
      return 'success';
    case PaymentPaymentStatus.FAILED:
      return 'danger';
    case PaymentPaymentStatus.EXPIRED:
      // Terminal without a capture and without recourse on this surface —
      // quiet-muted like the refund states, not the alarm red of `failed`.
      return 'muted';
    case PaymentPaymentStatus.PARTIAL_REFUND:
      return 'muted';
    case PaymentPaymentStatus.REFUNDED:
      return 'muted';
    default:
      return 'neutral';
  }
}
