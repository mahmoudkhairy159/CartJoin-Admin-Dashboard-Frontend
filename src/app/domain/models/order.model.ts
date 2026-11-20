import { OrderStatus } from '@domain/enums/order-status';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { Payment } from '@domain/models/payment.model';

/**
 * `Modules/Order/App/Http/Resources/Admin/Order/*` — the platform-admin
 * projection of an order. The surface is **read-only** (index + show); there is
 * no admin create/update/status-transition/note endpoint, so no payload types
 * live here.
 *
 * Money is `DECIMAL` end-to-end and arrives as a **string** — never
 * `parseFloat` it for arithmetic (CLAUDE.md rule 6).
 */

/** `order_addresses.type` is a raw MySQL enum column, not a PHP backed enum. */
type OrderAddressType = 'billing' | 'shipping';

/** `OrderAddressResource` — no timestamps, no `order_id`, no `tenant_id`. */
export interface OrderAddress {
  id: number;
  type: OrderAddressType | string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postal_code: string | null;
}

/**
 * `OrderItemResource`. `product_id`/`variant_id` are *soft* references (no FK)
 * so the purchased snapshot survives product deletion — the id may point at a
 * row that no longer exists, which is why the name/sku columns are duplicated
 * onto the line. `vendor_id` is on the table but is NOT exposed by the admin
 * resource.
 */
export interface OrderItem {
  id: number;
  order_id: number;
  variant_id: number | null;
  product_id: number | null;
  product_name: string | null;
  variant_name: string | null;
  sku: string | null;
  unit_price: string;
  unit_discount: string;
  tax_amount: string;
  quantity: number;
  line_total: string;
  image_url: string | null;
}

/**
 * `whenLoaded('statusHistory')` with **no resource class** — the raw
 * `OrderStatusHistory` model, so every column is emitted verbatim and the
 * status columns are uncast plain strings. `updated_at` is disabled on the
 * model (`UPDATED_AT = null`).
 *
 * OPEN-ORDER-1: no migration creates `order_status_history`; see
 * `admin-dashboard-frontend-documentation/features/orders.md`.
 */
export interface OrderStatusHistoryEntry {
  id: number;
  order_id: number;
  tenant_id: number;
  from_status: string | null;
  to_status: string | null;
  comment: string | null;
  changed_by_id: number | null;
  /** Polymorphic morph alias (`admin`, `tenant_admin`, `vendor_admin`, `user`, …). */
  changed_by_type: string | null;
  created_at: string | null;
}

/**
 * `whenLoaded('notes')` — also the raw model. `is_internal` is an uncast
 * `unsignedTinyInteger`, so it reads back as `0 | 1`, not a boolean.
 */
export interface OrderNote {
  id: number;
  order_id: number;
  tenant_id: number;
  body: string | null;
  is_internal: 0 | 1;
  created_by_id: number | null;
  created_by_type: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/** `whenLoaded('user')` — a four-field inline projection, not `UserResource`. */
interface OrderUserSummary {
  id: number | null;
  name: string | null;
  email: string | null;
  phone: string | null;
}

/**
 * `whenLoaded('vendor')` — the inline projection of the vendor whose products
 * the order holds (`orders.vendor_id`, one vendor per order since spec
 * `079-multi-vendor-checkout` splits a mixed cart into one order per vendor).
 * Same minimal shape as `TenantRef`: the API may emit `slug` and/or `code`
 * depending on the resource revision, so both are optional.
 */
interface OrderVendorSummary {
  id: number;
  name: string | null;
  slug?: string | null;
  code?: string | null;
}

/** Currency projection embedded by the admin order resource. */
interface OrderCurrencySummary {
  id: number;
  name: string | null;
  code: string;
  symbol: string;
}

/**
 * One row shape for list **and** detail — `OrderResource` is used by both.
 * Which relations are populated differs:
 *
 * | relation         | index | show |
 * |------------------|-------|------|
 * | `currency`       | ✅    | ✅   |
 * | `user`           | ✅    | ✅   |
 * | `vendor`         | ✅    | ✅   |
 * | `items`          | ✅    | ✅   |
 * | `status_history` | ✅    | ✅   |
 * | `invoice`        | ✅    | ✅   |
 * | `payments`       | ❌    | ✅   |
 * | `addresses`      | ❌    | ✅   |
 * | `notes`          | ❌    | ✅   |
 *
 * `tenant {id, name, code}` is embedded on both surfaces since the 2026-09-10
 * backend pass (ORDER-OPEN-4); `TenantLookup` remains the fallback for a
 * `whenLoaded` elision.
 */
interface OrderTenantRef {
  id: number;
  name: string | null;
  code: string | null;
}

export interface Order {
  settlement_review_at?: string | null;
  is_guest_checkout?: boolean;
  id: number;
  tenant_id: number;
  tenant?: OrderTenantRef | null;
  user_id: number | null;
  /**
   * The single vendor whose products this order holds. `null` means the order
   * holds tenant/platform-owned products (no vendor involved) — rendered as
   * `orders.detail.platformOwned`, never as `#null`.
   */
  vendor_id: number | null;
  order_number: string;

  status: OrderStatus | null;
  /** Server-rendered translation *key*, not copy — render from generated maps. */
  status_label?: string | null;
  payment_status: OrderPaymentStatus | null;
  payment_status_label?: string | null;
  shipping_status: ShippingStatus | null;
  shipping_status_label?: string | null;

  /** All money fields are DECIMAL strings. */
  subtotal: string;
  discount_total: string;
  /** `orders.coupon_id` — filterable via `?couponId=`; serialized since ORDER-OPEN-6. */
  coupon_id?: number | null;
  coupon_discount: string;
  coupon_code: string | null;
  tax_total: string;
  shipping_total: string;
  shipping_charges?: {
    buyer_shipping_quote_total: string | null;
    order_shipping_total: string;
    order_shipping_before_discount: string;
    shipping_discount_total: string;
  };
  grand_total: string;
  /** DECIMAL string; the running refunded amount (ORDER-OPEN-6). */
  refunded_total?: string;
  /** ISO-8601; null until the order is paid (ORDER-OPEN-6). */
  paid_at?: string | null;
  /**
   * Pre-tender payable amount. The tender breakdown
   * `gift_card_total + wallet_total + external_payment_due` must sum to it;
   * `grand_total` keeps its paid-by-customer meaning.
   */
  payable_total: string;
  gift_card_total: string;
  wallet_total: string;
  external_payment_due: string;

  currency_id: number | null;
  currency?: OrderCurrencySummary | null;
  placed_at: string | null;

  user?: OrderUserSummary | null;
  /** Eager-loaded on both index and show; `null` whenever `vendor_id` is null. */
  vendor?: OrderVendorSummary | null;
  items?: readonly OrderItem[];
  addresses?: readonly OrderAddress[];
  status_history?: readonly OrderStatusHistoryEntry[];
  notes?: readonly OrderNote[];
  /** Embedded money trail — show endpoint only, via the Payment admin resource. */
  payments?: readonly Payment[];

  /**
   * Spec `079-multi-vendor-checkout`: `orders.invoice_id` is a real FK to the
   * **umbrella invoice** a checkout issued. One invoice owns 1..N orders (one
   * per vendor in the cart), so this is the many side of that relation and is
   * the only link back — invoices carry no `order_id`.
   *
   * Null for any order placed before the invoice module landed.
   */
  invoice_id: number | null;
  /**
   * `whenLoaded('invoice')` → `$this->invoice?->invoice_number`. Both index and
   * show eager-load `invoice`, so the human-readable number is available on
   * list rows too; it is `null` when `invoice_id` is null.
   */
  invoice_number?: string | null;

  created_at: string | null;
  updated_at: string | null;
}
