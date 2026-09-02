import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';
import { CouponRedemptionStatus, CouponRedemptionStatusValues } from '@domain/enums/coupon-redemption-status';
import { twoElementRangeQueryValue } from './coupon-filters.model';

/**
 * `CouponController::redemptions()` whitelists `search`, `userId`, `orderId`,
 * `status`, `amountRange`, `dateRange`. Ranges stay unexposed (shared scalar
 * pipeline); the redemptions list is backend-ordered newest-first and NOT
 * sortable.
 */
export interface CouponRedemptionFilters {
  userId: number;
  orderId: number;
  status: CouponRedemptionStatus;
  amountRange: readonly [string, string];
  dateRange: readonly [string, string];
}

export const redemptionStatusQueryValue = (
  raw: unknown,
): CouponRedemptionStatus | undefined => {
  return (CouponRedemptionStatusValues as readonly unknown[]).includes(raw as string)
    ? (raw as CouponRedemptionStatus)
    : undefined;
};

export const COUPON_REDEMPTION_FILTER_SPEC: FilterSpec<CouponRedemptionFilters> = {
  userId: positiveIntegerQueryValue,
  orderId: positiveIntegerQueryValue,
  status: redemptionStatusQueryValue,
  amountRange: twoElementRangeQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type CouponRedemptionListQuery = ListQuery<CouponRedemptionFilters>;
