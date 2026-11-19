import { CouponType } from '@domain/enums/coupon-type';
import { CouponRedemptionStatus } from '@domain/enums/coupon-redemption-status';
import { TranslationMap } from '@shared/utils/translations';

/** `CouponTranslation` fields — name/description per locale (slug is server-generated). */
interface CouponTranslationFields {
  name: string | null;
  slug: string | null;
  description: string | null;
}

type CouponTranslations = TranslationMap<CouponTranslationFields>;

/**
 * One row shape for list **and** detail (`CouponResource` extends
 * `BaseCouponResource`). The resource emits a `tenant` object when the
 * relation is eager-loaded (index and show both load it); the client-side
 * tenant lookup remains as a fallback. `redemptions_count` arrives via
 * `whenCounted` on BOTH list and show. `name`/`description` are active-locale
 * projections from Astrotomic accessors; the per-locale truth is
 * `translations`.
 */
interface CouponTenantSummary {
  id: number;
  name: string;
  code: string;
}

/** `whenLoaded('currency')` — the denomination of a `fixed` coupon's value. */
interface CouponCurrencySummary {
  id: number;
  code: string;
  symbol: string;
}

export interface Coupon {
  id: number;
  tenant_id: number;
  coupon_batch_id?: number | null;
  /** `whenLoaded('tenant')` — present on index and show. */
  tenant?: CouponTenantSummary | null;
  currency_id?: number | null;
  currency?: CouponCurrencySummary | null;
  code: string;
  type: CouponType;
  type_label?: string;
  /** DECIMAL string end-to-end — never `parseFloat` for arithmetic. */
  value: string;
  min_order_amount: string | null;
  max_discount_amount: string | null;
  usage_limit_global: number | null;
  usage_limit_per_user: number | null;
  used_count: number;
  /** No model cast — the raw `unsignedTinyInteger` column, so `0 | 1` on read. */
  is_active: 0 | 1;
  /**
   * `is_stackable` and `first_order_only` are both `'boolean'` in `Coupon::$casts`,
   * so they read back as JSON booleans even though the columns are tinyints and
   * the write payload is still `in:0,1`. Asymmetric on purpose — do not narrow
   * these to `0 | 1`.
   */
  is_stackable: boolean;
  first_order_only: boolean;
  starts_at: string | null;
  ends_at: string | null;
  /** Active-locale projection; use `translations` for form hydration. */
  name?: string | null;
  description?: string | null;
  created_at: string | null;
  updated_at: string | null;

  /** `whenCounted('redemptions')` — list AND show. */
  redemptions_count?: number | null;
  /** `whenLoaded('products')` — show only. */
  product_ids?: readonly number[];
  /** `whenLoaded('categories')` — show only. */
  category_ids?: readonly number[];
  /**
   * Display-only name lists riding the same `whenLoaded('products')` /
   * `whenLoaded('categories')` loads — `{id, name}` pairs for the readable
   * restriction chips (id arrays above stay for API compatibility).
   */
  restricted_products?: readonly { id: number; name: string | null }[];
  restricted_categories?: readonly { id: number; name: string | null }[];
  /** `whenCounted('products')` — show only. */
  products_count?: number | null;
  /** `whenCounted('categories')` — show only. */
  categories_count?: number | null;
  translations?: CouponTranslations;
}

/** Locale bag for the translatable `{locale}.{field}` payload shape. */
interface CouponLocalePayload {
  name: string;
  description?: string | null;
}

/**
 * Create payload — `tenant_id` required (admin carve-out), `code` uppercased
 * client-side (the backend also uppercases via `prepareForValidation`).
 */
export interface CouponCreatePayload {
  tenant_id: number;
  /** Denomination of a `fixed` coupon's value; null falls back to the tenant default. */
  currency_id?: number | null;
  code: string;
  type: CouponType;
  value: string;
  min_order_amount?: string | null;
  max_discount_amount?: string | null;
  usage_limit_global?: number | null;
  usage_limit_per_user?: number | null;
  is_active: 0 | 1;
  is_stackable?: 0 | 1;
  first_order_only?: 0 | 1;
  starts_at?: string | null;
  ends_at?: string | null;
  en: CouponLocalePayload;
  ar: CouponLocalePayload;
  product_ids?: readonly number[];
  category_ids?: readonly number[];
}

/**
 * Update payload — PUT with genuine sparse semantics. Every field is
 * optional. Product and category restrictions keep the three-state
 * contract: key omitted = preserve, `[]` = clear, non-empty = replace.
 */
export type CouponUpdatePayload = Partial<
  Omit<CouponCreatePayload, 'tenant_id' | 'product_ids' | 'category_ids'>
> & {
  product_ids?: readonly number[];
  category_ids?: readonly number[];
};

/** One redemption row — `CouponRedemptionResource`. No updated_at. */
export interface CouponRedemption {
  id: number;
  coupon_id: number;
  tenant_id: number;
  user_id: number | null;
  order_id: number | null;
  invoice_id?: number | null;
  currency_code?: string | null;
  /** DECIMAL string end-to-end. */
  discount_amount: string;
  shipping_discount_amount?: string | null;
  status: CouponRedemptionStatus;
  status_label?: string;
  created_at: string | null;
  confirmed_at?: string | null;
  released_at?: string | null;
  /** `whenLoaded('user')` — the service always eager-loads it. */
  user?: { id: number; name: string | null; email: string | null } | null;
  /** `whenLoaded('order')` — the service always eager-loads it. */
  order?: {
    id: number;
    order_number: string | null;
    status: string | null;
    grand_total: string | null;
  } | null;
}
