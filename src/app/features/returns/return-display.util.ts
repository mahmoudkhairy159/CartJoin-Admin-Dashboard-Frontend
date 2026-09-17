import { ReturnItemCondition } from '@domain/enums/return-item-condition';
import { ReturnRefundMethod } from '@domain/enums/return-refund-method';
import { ReturnStatus } from '@domain/enums/return-status';
import { VendorReturnRecommendation } from '@domain/enums/vendor-return-recommendation';
import { ReturnRequest } from '@domain/models/return.model';
import { I18nService } from '@core/i18n/i18n.service';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Chip label maps built from the **generated** int-backed enums. The
 * backend's `*_label` fields already come back localized (Constraint 7 —
 * every enum in this module has full en/ar server copy), so these maps exist
 * only for the filter bar and for status-chip `labelMap`, matching the
 * `refund-display.util.ts` pattern.
 */
export function returnStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    [ReturnStatus.PENDING]: i18n.instant('returns.status.pending'),
    [ReturnStatus.APPROVED]: i18n.instant('returns.status.approved'),
    [ReturnStatus.REJECTED]: i18n.instant('returns.status.rejected'),
    [ReturnStatus.RECEIVED]: i18n.instant('returns.status.received'),
    [ReturnStatus.RESTOCKED]: i18n.instant('returns.status.restocked'),
    [ReturnStatus.REFUNDED]: i18n.instant('returns.status.refunded'),
    [ReturnStatus.EXCHANGED]: i18n.instant('returns.status.exchanged'),
  };
}

export function returnRefundMethodLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [ReturnRefundMethod.ORIGINAL_PAYMENT]: i18n.instant('returns.refundMethod.originalPayment'),
    [ReturnRefundMethod.STORE_CREDIT]: i18n.instant('returns.refundMethod.storeCredit'),
    [ReturnRefundMethod.EXCHANGE]: i18n.instant('returns.refundMethod.exchange'),
  };
}

export function returnItemConditionLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [ReturnItemCondition.NEW]: i18n.instant('returns.condition.new'),
    [ReturnItemCondition.GOOD]: i18n.instant('returns.condition.good'),
    [ReturnItemCondition.DAMAGED]: i18n.instant('returns.condition.damaged'),
    [ReturnItemCondition.UNUSABLE]: i18n.instant('returns.condition.unusable'),
  };
}

export function vendorReturnRecommendationLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [VendorReturnRecommendation.APPROVE]: i18n.instant('returns.vendorRecommendation.approve'),
    [VendorReturnRecommendation.REJECT]: i18n.instant('returns.vendorRecommendation.reject'),
  };
}

/**
 * One tone per RMA stage: pending amber, approved sky (the request may now
 * ship back), received violet (warehouse is working it), restocked cobalt,
 * refunded green (the customer outcome), rejected rose, exchanged gray — it
 * closed through a different path, and gray keeps it out of a scan for
 * "still owed money".
 */
export function returnStatusVariant(status: ReturnRequest['status'] | null): StatusChipVariant {
  switch (status) {
    case ReturnStatus.PENDING:
      return 'warning';
    case ReturnStatus.APPROVED:
      return 'info';
    case ReturnStatus.RECEIVED:
      return 'progress';
    case ReturnStatus.RESTOCKED:
      return 'neutral';
    case ReturnStatus.REFUNDED:
      return 'success';
    case ReturnStatus.REJECTED:
      return 'danger';
    case ReturnStatus.EXCHANGED:
      return 'muted';
    default:
      return 'neutral';
  }
}

/**
 * `vendor_recommendation` is advisory only (never moves `status`) — rendered
 * with its own variant so it is never visually confused with the request's
 * status chip.
 */
export function vendorRecommendationVariant(
  value: VendorReturnRecommendation | null,
): StatusChipVariant {
  switch (value) {
    case VendorReturnRecommendation.APPROVE:
      return 'success';
    case VendorReturnRecommendation.REJECT:
      return 'danger';
    default:
      return 'neutral';
  }
}
