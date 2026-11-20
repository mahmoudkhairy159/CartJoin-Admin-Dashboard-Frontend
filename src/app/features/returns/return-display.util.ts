import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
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
  return withEnumColors(ReturnStatus, {
    [ReturnStatus.PENDING]: i18n.instant('returns.status.pending'),
    [ReturnStatus.APPROVED]: i18n.instant('returns.status.approved'),
    [ReturnStatus.REJECTED]: i18n.instant('returns.status.rejected'),
    [ReturnStatus.RECEIVED]: i18n.instant('returns.status.received'),
    [ReturnStatus.RESTOCKED]: i18n.instant('returns.status.restocked'),
    [ReturnStatus.REFUNDED]: i18n.instant('returns.status.refunded'),
    [ReturnStatus.EXCHANGED]: i18n.instant('returns.status.exchanged'),
    [ReturnStatus.CANCELLED]: i18n.instant('returns.status.cancelled'),
    [ReturnStatus.EXPIRED]: i18n.instant('returns.status.expired'),
  });
}

export function returnRefundMethodLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return withEnumColors(ReturnRefundMethod, {
    [ReturnRefundMethod.ORIGINAL_PAYMENT]: i18n.instant('returns.refundMethod.originalPayment'),
    [ReturnRefundMethod.STORE_CREDIT]: i18n.instant('returns.refundMethod.storeCredit'),
    [ReturnRefundMethod.EXCHANGE]: i18n.instant('returns.refundMethod.exchange'),
  });
}

export function returnItemConditionLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return withEnumColors(ReturnItemCondition, {
    [ReturnItemCondition.NEW]: i18n.instant('returns.condition.new'),
    [ReturnItemCondition.GOOD]: i18n.instant('returns.condition.good'),
    [ReturnItemCondition.DAMAGED]: i18n.instant('returns.condition.damaged'),
    [ReturnItemCondition.UNUSABLE]: i18n.instant('returns.condition.unusable'),
  });
}

export function vendorReturnRecommendationLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return withEnumColors(VendorReturnRecommendation, {
    [VendorReturnRecommendation.APPROVE]: i18n.instant('returns.vendorRecommendation.approve'),
    [VendorReturnRecommendation.REJECT]: i18n.instant('returns.vendorRecommendation.reject'),
  });
}

/** Status tones express positive, negative, attention or neutral meaning. */
export function returnStatusVariant(status: ReturnRequest['status'] | null): StatusChipVariant {
  switch (status) {
    case ReturnStatus.PENDING:
      return 'warning';
    case ReturnStatus.APPROVED:
      return 'success';
    case ReturnStatus.RECEIVED:
      return 'neutral';
    case ReturnStatus.RESTOCKED:
      return 'success';
    case ReturnStatus.REFUNDED:
      return 'muted';
    case ReturnStatus.REJECTED:
    case ReturnStatus.CANCELLED:
    case ReturnStatus.EXPIRED:
      return 'danger';
    case ReturnStatus.EXCHANGED:
      return 'success';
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
