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
export interface PaymentCurrencyRef {
  id: number;
  name: string | null;
  code: string | null;
  symbol: string | null;
}

/**
 * Embedded owner context (id + order_number + user_id) — nothing more.
 * Absent whenever `order_id` is null (a checkout-originated, invoice-level
 * payment), because the eager-load is `order:id,order_number,user_id`.
 */
export interface PaymentOrderRef {
  id: number;
  order_number: string | null;
  user_id: number | null;
}

export interface PaymentInvoiceRef {
  id: number;
  invoice_number: string | null;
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
}
