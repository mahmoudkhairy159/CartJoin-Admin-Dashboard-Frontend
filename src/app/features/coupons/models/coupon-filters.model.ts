import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';
import { CouponType, CouponTypeValues } from '@domain/enums/coupon-type';

/**
 * The scalar keys `CouponController::indexFilters()` whitelists: `search`
 * (base), `tenantId`, `type`, `isActive`, `active`, `firstOrderOnly`,
 * `expired`. `valueRange`/`dateRange` are accepted by the backend but
 * deliberately not exposed (same shared-control decision as every earlier
 * feature — the URL pipeline carries scalars only). `isStackable` is NOT
 * whitelisted for index and must never be sent.
 */
export interface CouponFilters {
  tenantId: number;
  isActive: 0 | 1;
  active: 0 | 1;
  expired: 0 | 1;
  firstOrderOnly: 0 | 1;
  type: CouponType;
  valueRange: readonly [string, string];
  dateRange: readonly [string, string];
}

export function twoElementRangeQueryValue(raw: unknown): readonly [string, string] | undefined {
  const parts = Array.isArray(raw)
    ? raw.map(String)
    : typeof raw === 'string'
      ? raw.split(',')
      : [];
  if (parts.length !== 2) {
    return undefined;
  }
  const from = parts[0]?.trim() ?? '';
  const to = parts[1]?.trim() ?? '';
  return from && to ? [from, to] : undefined;
}

export const couponTypeQueryValue = (raw: unknown): CouponType | undefined => {
  return (CouponTypeValues as readonly unknown[]).includes(raw as string)
    ? (raw as CouponType)
    : undefined;
};

export const COUPON_FILTER_SPEC: FilterSpec<CouponFilters> = {
  tenantId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
  active: zeroOrOneQueryValue,
  expired: zeroOrOneQueryValue,
  firstOrderOnly: zeroOrOneQueryValue,
  type: couponTypeQueryValue,
  valueRange: twoElementRangeQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type CouponListQuery = ListQuery<CouponFilters>;

/** Only `id`/`created_at`/`updated_at` are sortable (`BaseController` allowlist). */
export const COUPON_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;
