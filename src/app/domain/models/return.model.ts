/**
 * `Modules/OrderReturn/App/Http/Resources/Admin/OrderReturn/ReturnRequestResource` —
 * the platform-admin projection of a customer return request (RMA). The
 * surface is **read-only** (index + show only); every write transition
 * (approve/reject/receive/restock/refund) lives on the **tenant** guard, so no
 * payload types live here (`admin-dashboard-frontend-documentation/features/returns.md`).
 *
 * `return_requests` itself has **no money column at all** and the OrderReturn
 * module deliberately performs no money arithmetic. Every figure that reaches
 * this payload is a verbatim DECIMAL **string** copied from the row that owns
 * it — the order, the umbrella invoice, the `order_items` snapshot, or an
 * embedded `Refund`. Never `parseFloat` one for arithmetic (CLAUDE.md rule 6),
 * and never read an order-line `line_total` as a *refund* amount: it is the
 * original purchase amount. The actual refunded figures live in `refunds[]`.
 *
 * `status`/`refund_method`/`condition`/`vendor_recommendation` are all
 * **int-backed** enums on the wire (unlike `orders.md`, which is entirely
 * string-backed) — Constraint/verification note in the doc's "Testing" section.
 * The embedded `order`/`invoice` summaries carry their own modules' enums,
 * which are string-backed.
 */
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { OrderStatus } from '@domain/enums/order-status';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { ReturnItemCondition } from '@domain/enums/return-item-condition';
import { ReturnRefundMethod } from '@domain/enums/return-refund-method';
import { ReturnRefundProgress } from '@domain/enums/return-refund-progress';
import { ReturnStatus } from '@domain/enums/return-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { VendorReturnRecommendation } from '@domain/enums/vendor-return-recommendation';
import { Payment } from '@domain/models/payment.model';
import { Refund } from '@domain/models/refund.model';

/**
 * `ReturnItemResource` (show only).
 *
 * The purchase snapshot keys below come from `whenLoaded('orderItem')` — the
 * admin `show` endpoint eager-loads `items.orderItem`, so they are present
 * there and **absent** anywhere the relation is not loaded. `line_total` /
 * `unit_price` are the ORIGINAL order-line amounts, not a requested or
 * approved refund (neither of which this module records).
 */
export interface ReturnItem {
  stock_disposition?: 'pending' | 'restocked' | 'not_restocked';
  quantity_to_restock?: number;
  restock_location_id?: number | null;
  id: number;
  order_item_id: number;
  /** `order_items.product_id` — a soft reference; the product may be gone. */
  product_id?: number | null;
  product_name?: string | null;
  variant_name?: string | null;
  sku?: string | null;
  vendor_id?: number | null;
  image_url?: string | null;
  /** DECIMAL string — the purchase unit price, verbatim. */
  unit_price?: string | null;
  /** DECIMAL string — the ORIGINAL order line amount, verbatim. */
  line_total?: string | null;
  variant_id: number | null;
  quantity_requested: number;
  quantity_received: number;
  condition: ReturnItemCondition;
  /** PHP label() output — a translation *key*, never rendered (CLAUDE.md). */
  condition_label?: string | null;
  /**
   * A real JSON **boolean** (Constraint 8) — an exception to the project's
   * `0|1` tinyint convention. Do not run this through the tinyint→bool
   * converter.
   */
  restock: boolean;
  /**
   * Advisory only — never moves the parent request's status. Render as a
   * clearly distinct advisory badge, never conflated with `status`.
   */
  vendor_recommendation: VendorReturnRecommendation | null;
  vendor_recommendation_label?: string | null;
  inspection_notes: string | null;
  inspected_at: string | null;
  restocked_at: string | null;
}

/**
 * `ReturnShipmentResource` (show only). A *return* shipment (customer →
 * warehouse) — a completely different table/module from the outbound
 * `Shipment` covered by `shipments.md`. All fields nullable except `id`.
 */
export interface ReturnShipment {
  id: number;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  shipped_at: string | null;
  received_at: string | null;
  missing_at?: string | null;
  missing_reason?: string | null;
}

/**
 * `ReturnStatusHistoryResource` (show only). `changed_by_type` is a raw PHP
 * fully-qualified class name (or bare morph alias) — never render it
 * directly; resolve via `@shared/utils/actor-label`. The relation carries no
 * explicit ordering — sort client-side by `created_at` then `id`.
 */
export interface ReturnStatusHistoryEntry {
  id: number;
  from_status: ReturnStatus | null;
  from_status_label?: string | null;
  to_status: ReturnStatus;
  to_status_label?: string | null;
  comment: string | null;
  changed_by_type: string | null;
  changed_by_id: number | null;
  /**
   * `whenLoaded('changedBy')` — the actor's real name. `null` for a system
   * transition (no actor) and for an actor model without a `name`; absent
   * wherever the relation is not eager-loaded. Keep the "kind #id" fallback.
   */
  changed_by_name?: string | null;
  created_at: string | null;
}

/** `whenLoaded('tenant')` — the full relation, so the translatable name resolves. */
interface ReturnTenantRef {
  id: number;
  name: string | null;
  code: string | null;
}

/**
 * `whenLoaded('order')`. Money is verbatim DECIMAL string and belongs to the
 * **order**, not to the return — label it as such on screen.
 */
interface ReturnOrderSummary {
  id: number;
  order_number: string | null;
  status: OrderStatus | null;
  payment_status: OrderPaymentStatus | null;
  shipping_status: ShippingStatus | null;
  grand_total: string;
  refunded_total: string;
  placed_at: string | null;
  paid_at: string | null;
}

/**
 * `whenLoaded('invoice')` — reached through `orders.invoice_id`
 * (`ReturnRequest::invoice()` is a `HasOneThrough`; there is no
 * `return_requests.invoice_id` column). `null` when the order predates
 * invoicing.
 */
interface ReturnInvoiceSummary {
  id: number;
  invoice_number: string | null;
  status: InvoiceStatus | null;
  grand_total: string;
  issued_at: string | null;
  paid_at: string | null;
}

/**
 * `whenLoaded('order')` → `order.vendor`. `null` is meaningful: the order is
 * **platform-owned**, not "unknown" — render that explicitly, never a dash.
 */
interface ReturnVendorRef {
  id: number;
  name: string | null;
  slug: string | null;
}

/** `whenLoaded('order')` → `order.currency`. */
interface ReturnCurrencyRef {
  id: number;
  code: string | null;
  name: string | null;
  symbol: string | null;
}

/** `whenLoaded('order')` → `order.user`. The return row itself has only `user_id`. */
interface ReturnCustomerRef {
  id: number;
  name: string | null;
  email: string | null;
  phone: string | null;
}

/** `whenLoaded('exchangeOrder')` — set only when `refund_method` was EXCHANGE. */
interface ReturnExchangeOrderRef {
  id: number;
  order_number: string | null;
}

/**
 * `whenLoaded('approvedBy')` — the resolved polymorphic approver. `type` is a
 * snake_cased basename (`tenant_admin`), never the PHP FQCN, so it feeds
 * `@shared/utils/actor-label` directly. `name` may still be `null`.
 */
interface ReturnApproverRef {
  type: string | null;
  id: number | null;
  name: string | null;
}

export interface ReturnRequest {
  id: number;
  tenant_id: number;
  /**
   * The owning tenant, loaded as the full relation so the Astrotomic-translatable
   * `name` resolves. **Admin list AND show**: `ReturnRequestRepository::listGlobal`
   * eager-loads `tenant.translations` alongside the order context (display-only
   * enrichment for the cross-tenant list), so list rows carry it too.
   * `TenantLookup` stays the fallback for a pre-refresh payload.
   */
  tenant?: ReturnTenantRef | null;
  /** Soft reference, no FK. */
  order_id: number;
  /** The resolved order this return was raised against — list AND show (see `tenant`). */
  order?: ReturnOrderSummary | null;
  /** Show only — the umbrella invoice, via `orders.invoice_id`. */
  invoice?: ReturnInvoiceSummary | null;
  /** Resolved off the order; list AND show (see `tenant`). `null` = platform-owned. */
  vendor?: ReturnVendorRef | null;
  /** Resolved off the order; list AND show (see `tenant`). */
  currency?: ReturnCurrencyRef | null;
  /** Soft reference. */
  user_id: number;
  /** The resolved customer, via the order — list AND show (see `tenant`). */
  customer?: ReturnCustomerRef | null;
  /** `return_requests.exchange_order_id` — set only for an EXCHANGE return. */
  exchange_order_id?: number | null;
  /** Show only — the resolved exchange order. */
  exchange_order?: ReturnExchangeOrderRef | null;
  return_number: string;
  status: ReturnStatus;
  status_label?: string | null;
  /** The customer's own words. */
  reason: string | null;
  notes: string | null;
  refund_method: ReturnRefundMethod | null;
  refund_method_label?: string | null;
  /**
   * SHOW ONLY — `Admin\ReturnRequestResource::refund_progress`, the settling
   * state of the refund legs (`strtolower(ReturnRefundProgress->name)` on the
   * wire; `null` before any leg exists). `ATTENTION` means a leg needs a
   * human. Typed by the generated `ReturnRefundProgress` map.
   */
  refund_progress?: ReturnRefundProgress | null;
  /** Raw PHP FQCN, nullable — never render directly. */
  approved_by_type: string | null;
  approved_by_id: number | null;
  /**
   * SHOW ONLY — the resolved approver (`{type, id, name}`). The two raw
   * columns above are kept alongside it, not replaced.
   */
  approved_by?: ReturnApproverRef | null;
  approved_at: string | null;
  rejected_at: string | null;
  /** The tenant's justification — a *different* field from `reason`. */
  rejection_reason: string | null;
  received_at: string | null;
  restocked_at: string | null;
  refunded_at: string | null;
  created_at: string | null;
  updated_at: string | null;

  /**
   * SHOW ONLY (Constraint 1). `index` never loads these relations, so on a
   * list row the keys are **absent**, not `[]` and not `null`. Treat
   * `undefined` (unloaded) as distinct from `[]` (genuinely empty on show).
   */
  items?: readonly ReturnItem[];
  shipments?: readonly ReturnShipment[];
  status_history?: readonly ReturnStatusHistoryEntry[];

  /**
   * SHOW ONLY — integer totals over `items`. Quantities are the only figures
   * this module is allowed to sum; no money total exists or may be derived.
   */
  quantity_requested_total?: number;
  quantity_received_total?: number;

  /** SHOW ONLY — `loadCount` results, for tab badges without walking arrays. */
  items_count?: number;
  shipments_count?: number;
  status_history_count?: number;

  /**
   * SHOW ONLY — the money trail that funded the order, via the Payment
   * module's admin projection. Falls back to the umbrella invoice's payments
   * when the order has none (a checkout-originated payment carries
   * `invoice_id` with `order_id` NULL).
   */
  payments?: readonly Payment[];
  /**
   * SHOW ONLY — the refunds this return produced, reached through
   * `refund_commands.source_type = 'return'`. `[]` until a refund is issued.
   * These carry the **actual refunded** figures; nothing on the return itself
   * does.
   */
  refunds?: readonly Refund[];
}
