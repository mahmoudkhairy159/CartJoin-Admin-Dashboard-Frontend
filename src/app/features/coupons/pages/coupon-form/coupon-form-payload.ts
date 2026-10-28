import { AbstractControl, ValidationErrors } from '@angular/forms';

import { I18nService } from '@core/i18n/i18n.service';
import { CouponType } from '@domain/enums/coupon-type';
import { Coupon, CouponCreatePayload, CouponUpdatePayload } from '@domain/models/coupon.model';
import { normalizeOptionalText } from '@shared/utils/text';
import { translationField } from '@shared/utils/translations';

/** Shape of `couponForm.getRawValue()`. Schedule fields are `YYYY-MM-DD` + `HH:mm` pairs. */
export interface CouponFormValue {
  tenant_id: number | null;
  currency_id: number | null;
  code: string;
  type: CouponType;
  value: string;
  min_order_amount: string;
  max_discount_amount: string;
  usage_limit_global: number | null;
  usage_limit_per_user: number | null;
  is_active: boolean;
  is_stackable: boolean;
  first_order_only: boolean;
  starts_at_date: string;
  starts_at_time: string;
  ends_at_date: string;
  ends_at_time: string;
  en: { name: string; description: string };
  ar: { name: string; description: string };
  product_ids: readonly number[];
  category_ids: readonly number[];
}

/** Options that drive the sparse-update decisions. */
export interface CouponUpdateIntent {
  /** True only after the operator explicitly confirmed a tenant reassignment. */
  tenantReassigned: boolean;
  /**
   * Three-state restriction contract: `'preserve'` omits the key entirely,
   * `'clear'` sends `[]`, `'replace'` sends the selected ids.
   */
  productRestrictions: 'preserve' | 'clear' | 'replace';
  categoryRestrictions: 'preserve' | 'clear' | 'replace';
}

export const CODE_PATTERN = /^[A-Za-z0-9_-]+$/;

export const NAME_MAX_LENGTH = 255;
export const CODE_MAX_LENGTH = 64;
export const DECIMAL_PATTERN = /^\d+(\.\d+)?$/;

/** Snapshot of the loaded record the sparse update diffs against. */
export interface OriginalSnapshot {
  tenantId: number;
  currencyId: number | null;
  code: string;
  type: CouponType;
  value: string;
  minOrderAmount: string | null;
  maxDiscountAmount: string | null;
  usageLimitGlobal: number | null;
  usageLimitPerUser: number | null;
  isActive: boolean;
  isStackable: boolean;
  firstOrderOnly: boolean;
  startsAt: string | null;
  endsAt: string | null;
  productIds: readonly number[];
  categoryIds: readonly number[];
}

/** Strict "ends after starts" — the backend uses after:, not after_or_equal. */
export function strictScheduleOrderValidator(group: AbstractControl): ValidationErrors | null {
  const startDate = group.get('starts_at_date')?.value;
  const startTime = group.get('starts_at_time')?.value;
  const endDate = group.get('ends_at_date')?.value;
  const endTime = group.get('ends_at_time')?.value;
  if (!startDate || !startTime || !endDate || !endTime) {
    return null;
  }
  const starts = toBackendDateTime(startDate, startTime);
  const ends = toBackendDateTime(endDate, endTime);
  if (starts === null || ends === null) {
    return null;
  }
  return ends > starts ? null : { dateRange: true };
}

/** Percentage cap mirrored from the backend's withValidator. */
export function percentageCapValidator(group: AbstractControl): ValidationErrors | null {
  if (group.get('type')?.value !== CouponType.PERCENTAGE) {
    return null;
  }
  return percentageValueExceeds100(group.get('value')?.value ?? '')
    ? { percentageOverflow: true }
    : null;
}

/** The blank value the create form resets to; `tenant_id` may arrive pre-scoped. */
export function emptyCouponFormValue(tenantId: number | null): CouponFormValue {
  return {
    tenant_id: tenantId,
    currency_id: null,
    code: '',
    type: CouponType.PERCENTAGE,
    value: '',
    min_order_amount: '',
    max_discount_amount: '',
    usage_limit_global: null,
    usage_limit_per_user: null,
    is_active: true,
    is_stackable: false,
    first_order_only: false,
    starts_at_date: '',
    starts_at_time: '',
    ends_at_date: '',
    ends_at_time: '',
    en: { name: '', description: '' },
    ar: { name: '', description: '' },
    product_ids: [],
    category_ids: [],
  };
}

/** Maps a loaded record onto the form's reset value. */
export function couponFormValueFromRecord(record: Coupon): CouponFormValue {
  const startsAt = toDateTimeInputValues(record.starts_at);
  const endsAt = toDateTimeInputValues(record.ends_at);

  return {
    tenant_id: record.tenant_id,
    currency_id: record.currency_id ?? null,
    code: record.code,
    type: record.type,
    value: record.value,
    min_order_amount: record.min_order_amount ?? '',
    max_discount_amount: record.max_discount_amount ?? '',
    usage_limit_global: record.usage_limit_global,
    usage_limit_per_user: record.usage_limit_per_user,
    is_active: record.is_active === 1,
    is_stackable: record.is_stackable === true,
    first_order_only: record.first_order_only === true,
    starts_at_date: startsAt.date,
    starts_at_time: startsAt.time,
    ends_at_date: endsAt.date,
    ends_at_time: endsAt.time,
    en: {
      name: translationField(record.translations, 'en', 'name'),
      description: translationField(record.translations, 'en', 'description'),
    },
    ar: {
      name: translationField(record.translations, 'ar', 'name'),
      description: translationField(record.translations, 'ar', 'description'),
    },
    product_ids: record.product_ids ?? [],
    category_ids: record.category_ids ?? [],
  };
}

/** The sparse-update diff baseline captured alongside the loaded record. */
export function originalSnapshotFromRecord(record: Coupon): OriginalSnapshot {
  return {
    tenantId: record.tenant_id,
    currencyId: record.currency_id ?? null,
    code: record.code,
    type: record.type,
    value: record.value,
    minOrderAmount: record.min_order_amount,
    maxDiscountAmount: record.max_discount_amount,
    usageLimitGlobal: record.usage_limit_global,
    usageLimitPerUser: record.usage_limit_per_user,
    isActive: record.is_active === 1,
    isStackable: record.is_stackable === true,
    firstOrderOnly: record.first_order_only === true,
    startsAt: record.starts_at,
    endsAt: record.ends_at,
    productIds: record.product_ids ?? [],
    categoryIds: record.category_ids ?? [],
  };
}

export function couponTypeOptions(
  i18n: I18nService,
): readonly { value: CouponType; label: string }[] {
  return [
    { value: CouponType.PERCENTAGE, label: i18n.instant('coupons.type.percentage') },
    { value: CouponType.FIXED, label: i18n.instant('coupons.type.fixed') },
    { value: CouponType.FREE_SHIPPING, label: i18n.instant('coupons.type.freeShipping') },
  ];
}

export function normalizeCouponCode(raw: string): string {
  return raw.trim().toUpperCase();
}

/** True when the (already normalized) code violates the backend's regex/max. */
export function isValidCouponCode(code: string): boolean {
  return code.length > 0 && code.length <= 64 && CODE_PATTERN.test(code);
}

/**
 * Percentage values are capped at 100 — mirrored client-side from
 * `StoreCouponRequest::withValidator` so the round trip is never needed.
 * Compares digit-wise on the string without float arithmetic on money.
 */
export function percentageValueExceeds100(value: string): boolean {
  const normalized = value.trim();
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return false;
  }
  const [rawWhole = '0', fraction = ''] = normalized.split('.');
  const whole = rawWhole.replace(/^0+(?=\d)/, '');
  if (whole.length !== 3) {
    return whole.length > 3;
  }
  if (whole > '100') {
    return true;
  }
  return whole === '100' && /[1-9]/.test(fraction);
}

/**
 * Combines a date-only (`YYYY-MM-DD`) and clock (`HH:mm`) control pair into an
 * ISO-8601 UTC timestamp, or `null` when either half is missing.
 */
export function toBackendDateTime(date: string, time: string): string | null {
  if (!date || !time) {
    return null;
  }
  const stamp = new Date(`${date}T${time}`);
  return Number.isNaN(stamp.getTime()) ? null : stamp.toISOString();
}

/**
 * Whether two nullable ISO-8601 strings denote the same instant.
 *
 * The API serializes with `toISO8601String()` (`2026-06-20T17:00:00+00:00`)
 * while {@link toBackendDateTime} emits `toISOString()`
 * (`2026-06-20T17:00:00.000Z`). Those are the same moment but never the same
 * string, so a literal `!==` marked an untouched schedule as changed and
 * re-sent both timestamps on every sparse PUT.
 */
export function isSameInstant(left: string | null, right: string | null): boolean {
  if (left === right) {
    return true;
  }
  if (left === null || right === null) {
    return false;
  }
  const leftTime = new Date(left).getTime();
  const rightTime = new Date(right).getTime();
  return !Number.isNaN(leftTime) && !Number.isNaN(rightTime) && leftTime === rightTime;
}

/** ISO-8601 from the API → the `{date, time}` pair the pickers consume. */
export function toDateTimeInputValues(iso: string | null): { date: string; time: string } {
  if (!iso) {
    return { date: '', time: '' };
  }
  const stamp = new Date(iso);
  if (Number.isNaN(stamp.getTime())) {
    return { date: '', time: '' };
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(stamp.getDate())}`,
    time: `${pad(stamp.getHours())}:${pad(stamp.getMinutes())}`,
  };
}

function decimalOrNull(raw: string): string | null {
  const normalized = raw.trim();
  return normalized === '' ? null : normalized;
}

function restrictionValue(
  intent: 'preserve' | 'clear' | 'replace',
  ids: readonly number[],
): readonly number[] | undefined {
  if (intent === 'preserve') {
    return undefined;
  }
  return intent === 'clear' ? [] : [...ids];
}

export function toCouponCreatePayload(value: CouponFormValue): CouponCreatePayload {
  return {
    tenant_id: requiredTenant(value.tenant_id),
    currency_id: value.currency_id,
    code: normalizeCouponCode(value.code),
    type: value.type,
    value: value.value.trim(),
    min_order_amount: decimalOrNull(value.min_order_amount),
    max_discount_amount: decimalOrNull(value.max_discount_amount),
    usage_limit_global: value.usage_limit_global,
    usage_limit_per_user: value.usage_limit_per_user,
    is_active: value.is_active ? 1 : 0,
    is_stackable: value.is_stackable ? 1 : 0,
    first_order_only: value.first_order_only ? 1 : 0,
    starts_at: toBackendDateTime(value.starts_at_date, value.starts_at_time),
    ends_at: toBackendDateTime(value.ends_at_date, value.ends_at_time),
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
    // Create has no prior restrictions to preserve: empty selections are the
    // starting state, so both keys travel unconditionally.
    product_ids: [...value.product_ids],
    category_ids: [...value.category_ids],
  };
}

/**
 * Sparse PUT: only what the operator actually changed should travel, within
 * the restrictions of what the request rules make sendable. `tenant_id` rides
 * ONLY on a confirmed reassignment; restriction keys follow the three-state
 * contract from the intent.
 */
export function toCouponUpdatePayload(
  value: CouponFormValue,
  intent: CouponUpdateIntent,
  original: {
    tenantId: number;
    currencyId: number | null;
    code: string;
    type: CouponType;
    value: string;
    minOrderAmount: string | null;
    maxDiscountAmount: string | null;
    usageLimitGlobal: number | null;
    usageLimitPerUser: number | null;
    isActive: boolean;
    isStackable: boolean;
    firstOrderOnly: boolean;
    startsAt: string | null;
    endsAt: string | null;
  },
): CouponUpdatePayload {
  const payload: CouponUpdatePayload = {};

  if (
    intent.tenantReassigned &&
    value.tenant_id !== null &&
    value.tenant_id !== original.tenantId
  ) {
    payload.tenant_id = value.tenant_id;
  }

  if (value.currency_id !== original.currencyId) {
    payload.currency_id = value.currency_id;
  }

  const code = normalizeCouponCode(value.code);
  if (code !== original.code) {
    payload.code = code;
  }
  if (value.type !== original.type) {
    payload.type = value.type;
  }
  if (value.value.trim() !== original.value) {
    payload.value = value.value.trim();
  }
  if (decimalOrNull(value.min_order_amount) !== original.minOrderAmount) {
    payload.min_order_amount = decimalOrNull(value.min_order_amount);
  }
  if (decimalOrNull(value.max_discount_amount) !== original.maxDiscountAmount) {
    payload.max_discount_amount = decimalOrNull(value.max_discount_amount);
  }
  if (value.usage_limit_global !== original.usageLimitGlobal) {
    payload.usage_limit_global = value.usage_limit_global;
  }
  if (value.usage_limit_per_user !== original.usageLimitPerUser) {
    payload.usage_limit_per_user = value.usage_limit_per_user;
  }
  if (value.is_active !== original.isActive) {
    payload.is_active = value.is_active ? 1 : 0;
  }
  if (value.is_stackable !== original.isStackable) {
    payload.is_stackable = value.is_stackable ? 1 : 0;
  }
  if (value.first_order_only !== original.firstOrderOnly) {
    payload.first_order_only = value.first_order_only ? 1 : 0;
  }

  const startsAt = toBackendDateTime(value.starts_at_date, value.starts_at_time);
  const endsAt = toBackendDateTime(value.ends_at_date, value.ends_at_time);
  if (!isSameInstant(startsAt, original.startsAt)) {
    payload.starts_at = startsAt;
  }
  if (!isSameInstant(endsAt, original.endsAt)) {
    payload.ends_at = endsAt;
  }

  const products = restrictionValue(intent.productRestrictions, value.product_ids);
  if (products !== undefined) {
    payload.product_ids = products;
  }
  const categories = restrictionValue(intent.categoryRestrictions, value.category_ids);
  if (categories !== undefined) {
    payload.category_ids = categories;
  }

  return payload;
}

function toLocalePayload(value: { name: string; description: string }) {
  return {
    name: value.name.trim(),
    description: normalizeOptionalText(value.description),
  };
}

function requiredTenant(tenantId: number | null): number {
  if (tenantId === null) {
    throw new Error('A tenant must be selected before the payload is built.');
  }
  return tenantId;
}
