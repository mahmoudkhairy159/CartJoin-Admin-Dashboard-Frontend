import { InvoiceNumberingReset } from '@domain/enums/invoice-numbering-reset';
import { InvoiceSeries } from '@domain/enums/invoice-series';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { OrderStatus } from '@domain/enums/order-status';
import { ShippingStatus } from '@domain/enums/shipping-status';

/**
 * `Modules/Invoice/App/Http/Resources/Admin/Invoice/*` — the platform-admin
 * projection of an invoice. The surface is **read-only** (index + show); the
 * controller docblock is explicit that "no admin surface issues/cancels an
 * invoice", and cancel / PDF / export / credit-note / settings all live on the
 * tenant guard. No payload types belong here.
 *
 * Money is `DECIMAL` end-to-end and arrives as a **string** — never
 * `parseFloat` it for arithmetic (CLAUDE.md rule 6).
 */

/**
 * `InvoiceResource::items` — the transcribed line, frozen at issuance.
 * `order_item_id`/`product_id`/`vendor_id` are snapshots, so an id may point
 * at a row that has since changed owner or been deleted; that is exactly why
 * `sku` and `name` are duplicated onto the line.
 */
export interface InvoiceItemLine {
  id: number;
  order_item_id: number | null;
  product_id: number | null;
  vendor_id: number | null;
  sku: string | null;
  name: string | null;
  quantity: number;
  unit_price: string;
  line_subtotal: string;
  discount_amount: string;
  tax_amount: string;
  line_total: string;
  tax_rate: string;
}

/**
 * `InvoiceResource::orders` — the per-vendor breakdown introduced by spec
 * `079-multi-vendor-checkout`: **1..N orders per invoice**, one per vendor in
 * the cart (a single-vendor purchase is still exactly one entry). This
 * relation — not the vestigial `invoiceable_*` morph — is what links an
 * invoice to its orders.
 *
 * The projection is inline (not `Admin\Order\OrderResource`), so it carries
 * only these eight fields: no `tenant_id`, no `user`, no `items`.
 */
export interface InvoiceOrderLine {
  id: number;
  order_number: string | null;
  status: OrderStatus | null;
  /** PHP `label()` output — a translation *key*, never rendered (CLAUDE.md). */
  status_label?: string | null;
  shipping_status: ShippingStatus | null;
  subtotal: string;
  tax_total: string;
  shipping_total: string;
  grand_total: string;
}

/**
 * `billing_snapshot` / `issuer_snapshot` are free-form JSON frozen at issuance
 * (`InvoiceService::buildBillingSnapshot`/`buildIssuerSnapshot`). Their shape
 * is deliberately not pinned: they are a historical record whose keys may
 * differ per invoice age, so the UI renders them generically rather than
 * asserting a contract the backend never promised.
 */
export type InvoiceSnapshot = Record<string, unknown>;

/**
 * One row shape for list **and** detail — `InvoiceResource` extends
 * `BaseInvoiceResource`, so detail is a strict superset:
 *
 * | field              | index | show |
 * |--------------------|-------|------|
 * | base scalars       | ✅    | ✅   |
 * | `billing_snapshot` | ❌    | ✅   |
 * | `issuer_snapshot`  | ❌    | ✅   |
 * | `items[]`          | ❌    | ✅   |
 * | `orders[]`         | ❌    | ✅   |
 * | `updated_at`       | ❌    | ✅   |
 *
 * Neither surface embeds a `tenant` object — tenant names resolve through the
 * cached `TenantLookup`. The admin list now eager-loads the buyer and the
 * currency, so its rows carry `user_name` and `currency_code` (display-only
 * `whenLoaded` fields); everything else resolves as before (INV-OPEN-2).
 */
export interface Invoice {
  id: number;
  tenant_id: number;
  invoice_number: string;
  series: InvoiceSeries | string;

  /**
   * Always `null` today. The morph columns exist "only for a future non-Order
   * invoiceable (e.g. Subscription)" per the create migration, and
   * `issueForOrders()` writes `null` to both — which is why `invoiceableType`
   * gets no filter control despite `InvoiceFilter` implementing it.
   */
  invoiceable_type: string | null;
  invoiceable_id: number | null;

  user_id: number | null;
  /** Display-only — `whenLoaded('user')` on the admin list; absent otherwise. */
  user_name?: string | null;
  currency_id: number | null;
  /** Display-only — `whenLoaded('currency')` on the admin list; absent otherwise. */
  currency_code?: string | null;

  /** All money fields are DECIMAL strings. */
  subtotal: string;
  discount_total: string;
  tax_total: string;
  shipping_total: string;
  grand_total: string;
  /** Blended rate across the lines, not a per-line rate. */
  tax_rate: string;

  status: InvoiceStatus | null;
  document_status?: InvoiceStatus | null;
  /** PHP `label()` output — a translation *key*, never rendered (CLAUDE.md). */
  status_label?: string | null;

  issued_at: string | null;
  due_at: string | null;
  paid_at: string | null;

  /**
   * `! empty($this->pdf_path)` — a rendered PDF exists on disk. The admin
   * guard has **no** `/pdf` route, so this is an informational badge, never a
   * download button (invoices.md, "PDF download UX" is tenant-only).
   */
  pdf_ready: boolean;

  created_at: string | null;

  // --- show only ---
  billing_snapshot?: InvoiceSnapshot | null;
  issuer_snapshot?: InvoiceSnapshot | null;
  items?: readonly InvoiceItemLine[];
  orders?: readonly InvoiceOrderLine[];
  updated_at?: string | null;
}

/**
 * `GET /invoice-sequences/integrity` — `InvoiceNumberGenerator::integrityReport()`
 * returns a **bare array**, not a resource and not a paginated envelope, so
 * `data` is this list directly. One row per
 * `(tenant_id, series, period)` sequence.
 *
 * `gap` flags an audit exception, even when the counter and issued count agree.
 */
export interface InvoiceSequenceIntegrityRow {
  tenant_id: number;
  series: InvoiceSeries | string;
  /** The numbering period the sequence resets on, e.g. `202609` or `2026`. */
  period: string;
  last_number: number;
  expected_count: number;
  gap: boolean;
  audited_at?: string | null;
  numbering_reset?: InvoiceNumberingReset | null;
  policy_version?: number | null;
  exception_count?: number;
  counter_exists?: boolean;
}
