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
