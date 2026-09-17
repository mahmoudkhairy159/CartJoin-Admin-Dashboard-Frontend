import { RefundDestination } from '@domain/enums/refund-destination';
import { RefundStatus } from '@domain/enums/refund-status';
import { Refund } from '@domain/models/refund.model';
import { I18nService } from '@core/i18n/i18n.service';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Chip label maps built from the **generated** enums. `RefundStatus` and
 * `RefundDestination` are int-backed; the backend `*_label` fields return
 * translation keys, so real en/ar copy is owned here (CLAUDE.md "Generated
 * code").
 *
 * Lives at the feature root (not under `pages/`) so other features — an
 * order or payment detail tab embedding refund status — can depend on the
 * Refunds feature's public surface without reaching into its page-internal
 * files (mirrors `payments/payment-display.util.ts`).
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
 * `status-chip` polarity: succeeded is green, failed is rose, an automatic
 * refund still queued is amber, and one waiting on a human (`MANUAL_PENDING`)
 * is violet so the two kinds of "not done yet" never look alike.
 */
export function refundStatusVariant(status: Refund['status'] | null): StatusChipVariant {
  switch (status) {
    case RefundStatus.PENDING:
      return 'warning';
    case RefundStatus.MANUAL_PENDING:
      return 'progress';
    case RefundStatus.SUCCEEDED:
      return 'success';
    case RefundStatus.FAILED:
      return 'danger';
    default:
      return 'neutral';
  }
}
