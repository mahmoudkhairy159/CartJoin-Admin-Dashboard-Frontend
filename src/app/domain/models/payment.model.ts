/**
 * `Modules/Payment/App/Http/Resources/Admin/Payment/PaymentResource` — the
 * platform-admin projection of a payment. The surface is **read-only**
 * (index + show); there is no admin create/update/refund endpoint, so no
 * payload types live here.
 *
 * Money is `DECIMAL` end-to-end and arrives as a **string** — never
 * `parseFloat` it for arithmetic (CLAUDE.md rule 6).
 *
 * `proof_path` is hidden on the backend model; only the `has_proof` boolean
 * crosses the wire, and never as a resolvable URL.
 */

/** Embedded currency (id/name/code/symbol) — the OrderResource shape. */
interface PaymentCurrencyRef {
  id: number;
  name: string | null;
  code: string | null;
  symbol: string | null;
}

/**
 * Embedded owner context. Absent whenever `order_id` is null (a
 * checkout-originated, invoice-level payment).
 *
 * The **list** eager-load is `order:id,order_number,user_id`; the **show**
 * path widens it to carry the order's own lifecycle and money
 * (`PaymentDetailResource`), so those four fields are optional here — the
 * same interface serves both payloads.
 */
interface PaymentOrderRef {
  id: number;
  order_number: string | null;
  user_id: number | null;
  /** Show-only. `OrderStatus` — string-backed. */
  status?: string | null;
  /** Show-only. Order-side `PaymentStatus` — string-backed. */
  payment_status?: string | null;
  /** Show-only. `DECIMAL(12,2)` as a string — never parsed. */
  grand_total?: string | null;
  /** Show-only. `null` means a platform-owned (non-vendor) order. */
  vendor_id?: number | null;
}

/**
 * The umbrella invoice a checkout-originated payment charges. `status` and
 * `grand_total` are **show-only** (the list eager-load is
 * `invoice:id,invoice_number`).
 */
interface PaymentInvoiceRef {
  id: number;
  invoice_number: string | null;
  /** Show-only. `InvoiceStatus` — int-backed. */
  status?: number | string | null;
  /** Show-only. `DECIMAL(12,2)` as a string. */
  grand_total?: string | null;
}

/**
 * Owning tenant, show-only. `name` is an Astrotomic **translated** attribute
 * (no `tenants.name` column), so it is null unless `tenant.translations` was
 * eager-loaded; `code` is the plain-column fallback.
 */
interface PaymentTenantRef {
  id: number;
  name: string | null;
  code: string | null;
}

/**
 * The gateway intent this payment was captured from (show-only).
 *
 * `client_secret_reference` and `metadata` are secrets: the backend never
 * selects them and never serializes them. Do not add them here.
 *
 * There is **no** `/payment-intents` admin route, so this is displayed but
 * never linked.
 */
interface PaymentIntentRef {
  id: number;
  provider: string | null;
  provider_intent_id: string | null;
  /** `PaymentIntentStatus` — string-backed. */
  status: string | null;
  /** `DECIMAL(12,2)` as a string. */
  amount: string | null;
  currency_id: number | null;
  expires_at: string | null;
}

/**
 * A polymorphic actor (`confirmed_by`), show-only. `type` is the **raw PHP
 * FQCN** — the Payment module installs no morph map — so it must never reach
 * the screen; reduce it with `@shared/utils/actor-label` first. `name` is
 * null whenever the morph target is missing or has no `name` attribute.
 */
export interface PaymentActorRef {
  type: string | null;
  id: number;
  name: string | null;
}

/** One refund raised against this payment (show-only, newest first). */
export interface PaymentRefundLine {
  id: number;
  /** `RefundStatus` — int-backed. */
  status: number | string | null;
  /** `DECIMAL(12,2)` as a string. */
  amount: string;
  currency_id: number | null;
  created_at: string | null;
}

/**
 * One order this payment settles (show-only). Exactly one row for a legacy
 * order-level payment; every child order of the umbrella invoice for a
 * checkout-originated one.
 */
export interface PaymentAffectedOrder {
  id: number;
  order_number: string | null;
  /** `OrderStatus` — string-backed. */
  status: string | null;
  /** Order-side `PaymentStatus` — string-backed. */
  payment_status: string | null;
  /** `DECIMAL(12,2)` as a string. */
  grand_total: string;
  vendor_id: number | null;
}

export interface Payment {
  id: number;
  tenant_id: number;
  /**
   * **Nullable since spec `079-multi-vendor-checkout`.** A legacy payment
   * targets a single order; a checkout-originated payment charges the umbrella
   * *invoice* and leaves this `null` (`Payment::order()` vs `Payment::invoice()`
   * — `payments.invoice_id` is set instead). Every consumer must handle the
   * null branch: `order` is then absent too.
   *
   * `invoice_id` / `invoice {id, invoice_number}` are serialized since the
   * 2026-09-10 backend pass (PAY-OPEN-1 closed), so the umbrella invoice is
   * nameable and linkable on both surfaces.
   */
  order_id: number | null;
  invoice_id?: number | null;
  invoice?: PaymentInvoiceRef | null;
  payment_intent_id: number | null;
  provider: string;
  provider_transaction_id: string | null;
  amount: string;
  order_payment?: {
    scope: 'direct_order' | 'allocated_invoice' | 'shared_invoice';
    invoice_total?: string | null;
    invoice_amount: string | null;
    order_amount: string | null;
  };
  currency_id: number;
  currency?: PaymentCurrencyRef | null;
  status: string;
  refunded_amount: string;
  paid_at: string | null;
  refunded_at: string | null;
  metadata: Record<string, unknown> | null;
  has_proof: boolean;
  order?: PaymentOrderRef | null;
  created_at: string | null;
  updated_at: string | null;

  // ---------------------------------------------------------------------
  // SHOW-ONLY (`PaymentDetailResource`).
  //
  // Every key below is optional on purpose: the SAME `Payment` interface
  // types the list rows and the copies `OrderResource` embeds, where the
  // shared `PaymentResource` emits none of them. `affected_orders` in
  // particular is query-backed on the server, which is exactly why it lives
  // on a show-only resource. Always narrow before rendering.
  // ---------------------------------------------------------------------

  /** Owning tenant, embedded so the page needn't hit the tenant lookup. */
  tenant?: PaymentTenantRef | null;
  payment_intent?: PaymentIntentRef | null;
  /** Null when `confirmed_by_id` is null (no manual confirmation). */
  confirmed_by?: PaymentActorRef | null;
  refunds?: readonly PaymentRefundLine[];
  refunds_count?: number;
  /** `bcadd` sum of `refunds[].amount` — a string, agreeing with the list. */
  refunds_total?: string;
  affected_orders?: readonly PaymentAffectedOrder[];
  affected_order_ids?: readonly number[];
  /** `bcsub(amount, refunded_amount)` — retained value, as a string. */
  net_amount?: string;
}
