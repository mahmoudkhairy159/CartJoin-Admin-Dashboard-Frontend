/**
 * `Modules/Refund/App/Http/Resources/Admin/Refund/RefundResource` — the
 * platform-admin projection of a refund. The surface is **read-only**
 * (index + show); refund create/settle/withdraw live on the **tenant** guard,
 * so no payload types live here.
 *
 * Money is `DECIMAL` end-to-end and arrives as a **string** — never
 * `parseFloat` it for arithmetic (CLAUDE.md rule 6).
 *
 * `status`/`destination` are **int-backed** enums on the wire (tinyint
 * columns); labels come from the generated maps via the i18n service.
 */
import { RefundStatus } from '@domain/enums/refund-status';
import { RefundDestination } from '@domain/enums/refund-destination';
import { RefundFundingRail } from '@domain/enums/refund-funding-rail';

/**
 * `whenLoaded('currency')` — a **three**-field projection
 * (`currency:id,code,symbol`), narrower than the Order/Payment embed: there is
 * deliberately no `name`, so a display name still needs `CurrencyLookup`.
 */
interface RefundCurrencyRef {
  id: number;
  code: string | null;
  symbol: string | null;
}

/** `whenLoaded('order')` — enough to name and link the owning order. */
interface RefundOrderRef {
  id: number;
  order_number: string | null;
}

/**
 * The umbrella invoice, reached **through the order**: there is no
 * `refunds.invoice_id` column, and `orders.invoice_id` is nullable, so `null`
 * is a legitimate value meaning "this order was never invoiced".
 */
interface RefundInvoiceRef {
  id: number;
  invoice_number: string | null;
}

/** `whenLoaded('payment')` — gateway identity, not the full payment record. */
interface RefundPaymentRef {
  id: number;
  /** `PaymentGatewayProvider` — string-backed; render via `paymentProviderLabels`. */
  provider: string | null;
  provider_transaction_id: string | null;
}

/** `whenLoaded('tenant')` — `name` is translatable, `code` is the plain-column fallback. */
interface RefundTenantRef {
  id: number;
  name: string | null;
  code: string | null;
}

/** The buyer, reached through the order (a refund carries no `user_id`). */
interface RefundUserRef {
  id: number;
  name: string | null;
  email: string | null;
}

/** The owning vendor, through the order; absent/null means platform-owned. */
interface RefundVendorRef {
  id: number;
  name: string | null;
  slug: string | null;
}

/**
 * Polymorphic actor reference. `name` is present only when the morph target was
 * eager-loaded **and** actually has a name — the morph is unconstrained, so
 * callers keep a "kind #id" fallback.
 */
export interface RefundActorRef {
  type: string | null;
  id: number | null;
  name?: string | null;
}

/**
 * `RefundResource::items` — a per-line allocation, not an OrderItem. The
 * `product_*`/`sku` fields are the denormalised checkout snapshot copied from
 * `order_items`, so a line stays readable after the product is renamed or
 * deleted. There is no `order-item` detail route; `product_id` is the
 * linkable id.
 */
export interface RefundItemLine {
  order_item_id: number;
  quantity: number;
  amount: string;
  tax_amount: string;
  product_id?: number | null;
  product_name?: string | null;
  variant_name?: string | null;
  sku?: string | null;
}

/** `RefundResource::status_history` entry. */
export interface RefundStatusHistoryEntry {
  from_status: number | null;
  to_status: number;
  comment: string | null;
  changed_by: RefundActorRef | null;
  created_at: string | null;
}

export interface Refund {
  id: number;
  tenant_id: number;
  /** `whenLoaded('tenant')` — present on **both** list and show. */
  tenant?: RefundTenantRef | null;
  order_id: number;
  /** `whenLoaded('order')` — present on **both** list and show. */
  order?: RefundOrderRef | null;
  /**
   * Show only, and legitimately `null`: the invoice hangs off the order's
   * nullable `invoice_id`, so an un-invoiced order has none.
   */
  invoice?: RefundInvoiceRef | null;
  /** Show only — the buyer, through the order. */
  user?: RefundUserRef | null;
  /** Show only — `null` means the order is platform-owned, not missing data. */
  vendor?: RefundVendorRef | null;
  payment_id: number | null;
  /** Show only; `null` when `payment_id` is null. */
  payment?: RefundPaymentRef | null;
  amount: string;
  currency_id: number;
  /**
   * Eager-loaded on **both** endpoints (`listGlobal()` projects
   * `currency:id,code,symbol`, `findGlobal()` loads the relation), so it is
   * normally present. Still name-less either way — `CurrencyLookup` remains the
   * source for a display name, with `code` as the offline fallback.
   */
  currency?: RefundCurrencyRef | null;
  status: RefundStatus;
  /** PHP label() output — a translation *key*, never rendered (CLAUDE.md). */
  status_label?: string | null;
  destination: RefundDestination;
  destination_label?: string | null;
  /**
   * The rail that carries the money (`RefundResource::funding_rail`, int on
   * the wire; `null` while the settling leg is unassigned). Rendered from the
   * generated map — never hand-transcribed (CLAUDE.md rule 7).
   */
  funding_rail?: RefundFundingRail | null;
  reason: string | null;
  provider_refund_id: string | null;
  /**
   * Settlement/reconciliation evidence (billing-hardening contract).
   * `settlement_reference` names the settling transfer, `has_settlement_proof`
   * flags attached proof of execution, and `verified_non_execution_at` stamps
   * the operator-verified failure of a PENDING refund. Optional while the
   * backend rolls out; read-only on this surface either way.
   */
  settlement_reference?: string | null;
  has_settlement_proof?: boolean;
  verified_non_execution_at?: string | null;
  initiated_by: RefundActorRef | null;
  settled_at: string | null;
  settled_by: RefundActorRef | null;
  failure_reason: string | null;
  withdrawn_at: string | null;
  withdrawn_by: RefundActorRef | null;
  items?: readonly RefundItemLine[];
  status_history?: readonly RefundStatusHistoryEntry[];
  created_at: string | null;
  updated_at: string | null;
}
