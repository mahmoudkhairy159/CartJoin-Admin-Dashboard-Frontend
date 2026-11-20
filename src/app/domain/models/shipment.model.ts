/**
 * `Modules/Shipping/App/resources/Admin/Shipment/ShipmentResource` — the
 * platform-admin projection of an outbound shipment (tenant/vendor →
 * customer). The surface is **read-only** (index + show only); every write
 * (create/update/append-event) lives on the tenant/vendor guards, so no
 * payload types live here
 * (`admin-dashboard-frontend-documentation/features/shipments.md`).
 *
 * `status` is an **int-backed** enum on the wire (`@domain/enums/shipment-status`).
 *
 * **Two projections, one interface.** `indexWith()` eager-loads the thin set
 * `['tenant','shippingMethod','vendor','events']`; `showWith()` (added
 * alongside this model — it used to be missing, which is what made the detail
 * page thinner than a list row) loads the full context: the order with its
 * currency, customer, invoice, addresses and items, the shipping method's
 * zone, the carrier labels, the rate quotes, and the `created_by` actor.
 * Every relation key below is therefore **optional** — a list row carries the
 * thin set, a show response carries all of it. Render each conditionally;
 * never assume presence on either screen.
 *
 * **Money.** The `shipments` table itself has no money column — there is no
 * shipment cost, currency, weight, dimension, package or service-level field
 * anywhere in the migration, and none is synthesised. The money that *does*
 * appear here is borrowed from the embedded order (`subtotal`,
 * `shipping_total`, `grand_total`) and from a carrier rate **quote**. All of
 * it is `DECIMAL(10,2)` on the wire, i.e. a **string** — concatenate it with
 * a currency code, never `Number()` / `parseFloat` (CLAUDE.md rule 6).
 *
 * A **rate quote is an indicative carrier price, not a charged cost.** The
 * platform never bills it; do not present it as one.
 */
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { ShipmentStatus } from '@domain/enums/shipment-status';
import { ShippingMethodType } from '@domain/enums/shipping-method-type';
import { ShippingStatus } from '@domain/enums/shipping-status';

/**
 * `ShipmentEventResource`. Present as `Shipment.events` on both projections.
 * The relation arrives pre-ordered by its default scope — sort client-side by
 * `occurred_at` before rendering, as with the order status timeline.
 */
export interface ShipmentEvent {
  is_verified?: boolean;
  is_test?: boolean;
  id: number;
  shipment_id: number;
  tenant_id: number;
  status: ShipmentStatus;
  /** PHP label() output — a translation *key*, never rendered (CLAUDE.md). */
  status_label?: string | null;
  description: string | null;
  location: string | null;
  occurred_at: string | null;
  created_at: string | null;
}

/** `order.addresses` filtered by `type` — the enum is `'shipping' | 'billing'`. */
export interface ShipmentAddress {
  id: number;
  type: 'shipping' | 'billing';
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

/** The Order module's admin `OrderItemResource`, embedded verbatim. */
export interface ShipmentOrderItem {
  id: number;
  order_id: number;
  variant_id: number | null;
  product_id: number | null;
  product_name: string | null;
  variant_name: string | null;
  sku: string | null;
  /** DECIMAL(10,2) strings — never parsed. */
  unit_price: string;
  unit_discount: string;
  tax_amount: string;
  quantity: number;
  line_total: string;
  image_url: string | null;
}

/** The owning order, projected for context — not the full `OrderResource`. */
interface ShipmentOrderSummary {
  id: number;
  order_number: string | null;
  status: OrderStatus | null;
  status_label?: string | null;
  payment_status: OrderPaymentStatus | null;
  payment_status_label?: string | null;
  shipping_status: ShippingStatus | null;
  shipping_status_label?: string | null;
  /** DECIMAL(10,2) strings — never parsed. */
  subtotal: string;
  shipping_total: string;
  grand_total: string;
  placed_at: string | null;
  currency?: { id: number; code: string; symbol: string | null; name: string | null } | null;
  customer?: {
    id: number;
    name: string | null;
    email: string | null;
    phone: string | null;
  } | null;
  invoice?: { id: number; invoice_number: string | null } | null;
}

/** `ShippingProvider` — a carrier integration, linked by its own detail route. */
interface ShipmentProviderRef {
  id: number;
  code: string | null;
  name: string | null;
}

/** `ShipmentLabel` — a purchased carrier label with a downloadable artifact. */
export interface ShipmentLabel {
  id: number;
  provider?: ShipmentProviderRef | null;
  tracking_number: string | null;
  label_url: string | null;
  created_at: string | null;
}

/**
 * `ProviderRateQuote` — an **indicative** carrier price captured at quote
 * time. It is never charged and must never be labelled as a shipment cost.
 */
export interface ShipmentRateQuote {
  id: number;
  provider?: ShipmentProviderRef | null;
  /** DECIMAL(10,2) string — never parsed. */
  amount: string | null;
  currency?: { id: number; code: string; symbol: string | null } | null;
  expires_at: string | null;
  is_expired: boolean;
}

export interface ShipmentDeliveryException {
  id: number;
  state: string;
  attempt_count: number;
  occurred_at: string;
  acknowledged_at?: string | null;
  reason_code?: string | null;
  carrier_state?: number | null;
}

export interface Shipment {
  verified_status?: ShipmentStatus | null;
  verified_status_at?: string | null;
  manual_status_options?: ShipmentStatus[];
  delivery_exception?: ShipmentDeliveryException | null;
  delivery_exception_actions?: ('report_attempt' | 'acknowledge')[];
  is_voided?: number | boolean;
  id: number;
  tenant_id: number;
  order_id: number;
  vendor_id: number | null;
  status: ShipmentStatus;
  status_label?: string | null;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  shipping_method_id: number;
  shipped_at: string | null;
  delivered_at: string | null;
  created_at: string | null;
  updated_at: string | null;

  /** `whenLoaded('tenant')` — embedded by both projections. */
  tenant?: { id: number; name: string; code?: string | null };
  /** `code`/`estimated_days`/`zone` are show-only additions. */
  shipping_method?: {
    id: number;
    name: string;
    type: ShippingMethodType;
    type_label?: string | null;
    carrier?: string | null;
    /** Transit estimate in days — the closest thing to an ETA that exists. */
    estimated_days?: number | null;
    zone?: { id: number; name: string } | null;
  } | null;
  /** Nullable even when loaded (a tenant-fulfilled shipment has no vendor). */
  vendor?: { id: number; name: string; slug?: string | null } | null;
  events?: readonly ShipmentEvent[];

  /** `withCount('events')` — show only. */
  events_count?: number;

  /* ---- show-only relations ------------------------------------------- */

  order?: ShipmentOrderSummary | null;
  /** `order.addresses` where `type === 'shipping'`. */
  destination_address?: ShipmentAddress | null;
  /** `order.addresses` where `type === 'billing'`. */
  billing_address?: ShipmentAddress | null;
  /**
   * The **order's** lines. The platform records a shipment against the whole
   * order — there is no per-shipment line split table — so this is context,
   * not a packing list.
   */
  order_items?: readonly ShipmentOrderItem[];
  labels?: readonly ShipmentLabel[];
  rate_quotes?: readonly ShipmentRateQuote[];
  /**
   * Polymorphic creator. `ShipmentService` does not populate `created_by_*`
   * on any path today, so this is absent on every existing row; it is typed
   * and rendered for the day it is.
   */
  created_by?: { type: string | null; id: number | null } | null;
}
