import { describe, expect, it } from 'vitest';

import { CouponType } from '@domain/enums/coupon-type';
import {
  normalizeCouponCode,
  percentageValueExceeds100,
  toBackendDateTime,
  toCouponCreatePayload,
  toCouponUpdatePayload,
  toDateTimeInputValues,
} from './coupon-form-payload';

const baseForm = {
  tenant_id: 7,
  currency_id: 41,
  code: ' save10 ',
  type: CouponType.PERCENTAGE,
  value: '10.00',
  min_order_amount: '',
  max_discount_amount: '50.00',
  usage_limit_global: 100,
  usage_limit_per_user: 1,
  is_active: true,
  is_stackable: false,
  first_order_only: true,
  starts_at_date: '2026-09-10',
  starts_at_time: '09:00',
  ends_at_date: '2026-09-12',
  ends_at_time: '17:30',
  en: { name: 'Summer save', description: ' 10% off ' },
  ar: { name: 'عرض الصيف', description: '' },
  product_ids: [1, 2] as readonly number[],
  category_ids: [] as readonly number[],
};

const original = {
  tenantId: 7,
  currencyId: 41,
  code: 'SAVE10',
  type: CouponType.PERCENTAGE,
  value: '10.00',
  minOrderAmount: null,
  maxDiscountAmount: '50.00',
  usageLimitGlobal: 100,
  usageLimitPerUser: 1,
  isActive: true,
  isStackable: false,
  firstOrderOnly: true,
  // Derived through the same converter the payload uses, so the "unchanged"
  // comparison is timezone-independent.
  startsAt: toBackendDateTime('2026-09-10', '09:00'),
  endsAt: toBackendDateTime('2026-09-12', '17:30'),
};

describe('coupon-form-payload', () => {
  it('normalizes the code by trimming and uppercasing', () => {
    expect(normalizeCouponCode(' save10 ')).toBe('SAVE10');
  });

  it('flags percentage values over 100 without float arithmetic on money', () => {
    expect(percentageValueExceeds100('100')).toBe(false);
    expect(percentageValueExceeds100('100.0')).toBe(false);
    expect(percentageValueExceeds100('100.00')).toBe(false);
    expect(percentageValueExceeds100('100.5')).toBe(true);
    expect(percentageValueExceeds100('101')).toBe(true);
    expect(percentageValueExceeds100('250')).toBe(true);
    expect(percentageValueExceeds100('abc')).toBe(false);
  });

  it('combines date + time pairs into ISO timestamps', () => {
    expect(toBackendDateTime('2026-09-10', '09:00')).toMatch(/^2026-09-10T\d{2}:00:00\.000Z$/);
    expect(toBackendDateTime('', '09:00')).toBeNull();
    const { date, time } = toDateTimeInputValues('2026-09-10T06:00:00+00:00');
    expect(date).toBe('2026-09-10');
    expect(time).toMatch(/^\d{2}:\d{2}$/);
  });

  it('builds the create payload with uppercased code and 0|1 flags', () => {
    const payload = toCouponCreatePayload(baseForm);
    expect(payload.code).toBe('SAVE10');
    expect(payload.tenant_id).toBe(7);
    expect(payload.is_active).toBe(1);
    expect(payload.is_stackable).toBe(0);
    expect(payload.first_order_only).toBe(1);
    expect(payload.min_order_amount).toBeNull();
    expect(payload.max_discount_amount).toBe('50.00');
    expect(payload.en.description).toBe('10% off');
    expect(payload.product_ids).toEqual([1, 2]);
    expect(payload.category_ids).toEqual([]);
    expect('slug' in payload.en).toBe(false);
    expect('slug' in payload.ar).toBe(false);
  });

  it('update payload is sparse — unchanged fields do not travel', () => {
    const payload = toCouponUpdatePayload(
      baseForm,
      {
        tenantReassigned: false,
        productRestrictions: 'preserve',
        categoryRestrictions: 'preserve',
      },
      original,
    );

    expect(Object.keys(payload)).toEqual([]);
  });

  it('tenant_id rides only a confirmed reassignment', () => {
    const moved = { ...baseForm, tenant_id: 9 };

    const unconfirmed = toCouponUpdatePayload(
      moved,
      {
        tenantReassigned: false,
        productRestrictions: 'replace',
        categoryRestrictions: 'replace',
      },
      original,
    );
    expect('tenant_id' in unconfirmed).toBe(false);

    const confirmed = toCouponUpdatePayload(
      moved,
      {
        tenantReassigned: true,
        productRestrictions: 'replace',
        categoryRestrictions: 'replace',
      },
      original,
    );
    expect(confirmed.tenant_id).toBe(9);
  });

  it('restriction keys keep the omitted vs cleared vs replaced contract', () => {
    const cleared = { ...baseForm, product_ids: [] as readonly number[] };

    const preserved = toCouponUpdatePayload(
      baseForm,
      {
        tenantReassigned: false,
        productRestrictions: 'preserve',
        categoryRestrictions: 'preserve',
      },
      original,
    );
    expect('product_ids' in preserved).toBe(false);
    expect('category_ids' in preserved).toBe(false);

    const emptied = toCouponUpdatePayload(
      cleared,
      {
        tenantReassigned: false,
        productRestrictions: 'clear',
        categoryRestrictions: 'clear',
      },
      original,
    );
    expect(emptied.product_ids).toEqual([]);
    expect(emptied.category_ids).toEqual([]);

    const replaced = toCouponUpdatePayload(
      baseForm,
      {
        tenantReassigned: false,
        productRestrictions: 'replace',
        categoryRestrictions: 'replace',
      },
      original,
    );
    expect(replaced.product_ids).toEqual([1, 2]);
    expect(replaced.category_ids).toEqual([]);
  });

  it('only changed fields travel on update', () => {
    const edited = {
      ...baseForm,
      value: '15.00',
      usage_limit_global: null,
      is_stackable: true,
    };
    const payload = toCouponUpdatePayload(
      edited,
      {
        tenantReassigned: false,
        productRestrictions: 'preserve',
        categoryRestrictions: 'preserve',
      },
      original,
    );

    expect(payload.value).toBe('15.00');
    expect(payload.usage_limit_global).toBeNull();
    expect(payload.is_stackable).toBe(1);
    expect('code' in payload).toBe(false);
    expect('type' in payload).toBe(false);
    expect('starts_at' in payload).toBe(false);
  });

  /**
   * The other sparse tests derive `original.startsAt` through
   * `toBackendDateTime`, which hides the real wire shape: the API serializes
   * with `toISO8601String()` (`+00:00`), not `toISOString()` (`.000Z`). A
   * literal string compare therefore marked an untouched schedule as changed
   * and re-sent both timestamps on every PUT.
   */
  it('treats a server-format schedule as unchanged on a sparse update', () => {
    const serverOriginal = {
      ...original,
      startsAt: new Date(toBackendDateTime('2026-09-10', '09:00')!)
        .toISOString()
        .replace('.000Z', '+00:00'),
      endsAt: new Date(toBackendDateTime('2026-09-12', '17:30')!)
        .toISOString()
        .replace('.000Z', '+00:00'),
    };

    const payload = toCouponUpdatePayload(
      baseForm,
      {
        tenantReassigned: false,
        productRestrictions: 'preserve',
        categoryRestrictions: 'preserve',
      },
      serverOriginal,
    );

    expect('starts_at' in payload).toBe(false);
    expect('ends_at' in payload).toBe(false);
  });

  it('still sends a schedule the operator actually moved', () => {
    const payload = toCouponUpdatePayload(
      { ...baseForm, ends_at_time: '18:30' },
      {
        tenantReassigned: false,
        productRestrictions: 'preserve',
        categoryRestrictions: 'preserve',
      },
      original,
    );

    expect(payload.ends_at).toBe(toBackendDateTime('2026-09-12', '18:30'));
    expect('starts_at' in payload).toBe(false);
  });

  it('sends a cleared schedule as null', () => {
    const payload = toCouponUpdatePayload(
      { ...baseForm, ends_at_date: '', ends_at_time: '' },
      {
        tenantReassigned: false,
        productRestrictions: 'preserve',
        categoryRestrictions: 'preserve',
      },
      original,
    );

    expect(payload.ends_at).toBeNull();
  });
});
