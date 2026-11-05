import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionStatus } from '@domain/enums/commission-status';

/**
 * `Modules/Commission/App/Http/Resources/Tenant/Commission/OrderItemCommissionResource.php`
 * — the **same** resource serves `GET /commissions` (via
 * `OrderItemCommissionCollection::$collects`) and `GET /commissions/{id}`, so a
 * list row and a detail record are one type (commissions.md Constraint 5).
 *
 * Every money field is a `DECIMAL(10,2)` explicitly `(string)`-cast in the
 * resource. They stay strings end-to-end — never `parseFloat` (CLAUDE.md hard
 * rule 6).
 *
 * There is **no `updated_at`**: the model sets `const UPDATED_AT = null`.
 */
export interface Commission {
  id: number;
  /** Scalar only — no nested `tenant` object is serialised (Constraint 4). */
  tenant_id: number;
  order_id: number;
  /**
   * Readable order reference — `whenLoaded('order')` on the shared resource,
   * so only the admin surface (which eager-loads `order:id,order_number`)
   * emits it; `null` on any surface that does not.
   */
  order_number?: string | null;
  order_item_id: number;
  /**
   * Checkout-snapshot labels from `order_items` — `whenLoaded('orderItem')`,
   * eager-loaded only by the admin surface. `null` otherwise; the UI
   * degrades to the plain `#order_item_id`.
   */
  product_name?: string | null;
  variant_name?: string | null;
  sku?: string | null;
  /** Scalar only — no nested `vendor` object either (Constraint 4). */
  vendor_id: number;
  /**
   * `whenLoaded('vendor')` — the vendor is translatable, so the admin
   * controllers eager-load `vendor.translations`. `null` when absent.
   */
  vendor_name?: string | null;
  /** Scalar only — no code, symbol or precision is exposed (Constraint 8). */
  currency_id: number;
  /** Display-only — `whenLoaded('currency')` on the admin surface. */
  currency_code?: string | null;

  gross_amount: string;
  commission_base_amount: string;
  commission_amount: string;
  /** `null` for a fixed-rate rule — the practical percentage-vs-fixed signal. */
  commission_percentage: string | null;
  /** The raw rule value: a percentage or a fixed amount, depending on the rule. */
  commission_value: string;

  /**
   * **Unreliable — commissions.md Constraint 9.** The column is a
   * `unsignedTinyInteger` but the model casts it to the *string*-backed
   * `CommissionRuleType` and the capture action writes `'percentage'`/`'fixed'`
   * into it, so MySQL coerces to `0` and hydration throws before this field is
   * ever produced honestly.
   *
   * Typed `string | null` deliberately — **never** narrowed to
   * `CommissionRuleType` and **never** branched on. Use
   * `commission_percentage !== null` instead.
   */
  commission_type: string | null;

  commission_rule_id: number | null;
  /**
   * Raw string; the model does **not** cast it to `CommissionResolutionSource`,
   * so an unknown value is possible and must render as itself, not crash.
   */
  resolution_source: string | null;

  /** Unbounded free-form JSON, returned on **every list row**, not just detail. */
  resolution_trace: Record<string, unknown> | null;
  /** Same: free-form JSON, present on list rows too. */
  base_components: Record<string, unknown> | null;

  status: CommissionStatus | null;
  /** Server-localised via `CommissionStatus::label()`; a fallback, not the source. */
  status_label: string | null;
  settled_at: string | null;
  created_at: string;
}

/**
 * `CommissionAdjustmentResource.php` — identical for `GET
 * /commission-adjustments` rows and for the **`201` create response body**
 * (`CommissionAdjustmentController::store` returns the full object, not a
 * message).
 *
 * No `updated_at` here either (`const UPDATED_AT = null`).
 */
export interface CommissionAdjustment {
  id: number;
  tenant_id: number;
  vendor_id: number;
  /** `whenLoaded('vendor')` — the admin list eager-loads `vendor.translations`. */
  vendor_name?: string | null;
  order_id: number | null;
  order_item_id: number | null;
  /** Written only by the refund-clawback pipeline; never submittable. */
  refund_id: number | null;
  order_item_commission_id: number | null;
  currency_id: number;
  /** Signed decimal **string**. Negative = clawback, positive = credit. */
  amount: string;
  /** Display-only — `whenLoaded('currency')` on the admin list. */
  currency_code?: string | null;
  type: CommissionAdjustmentType | null;
  type_label: string | null;
  reason: string | null;
  actor_id: number | null;
  /**
   * A raw PHP FQCN (`Modules\Admin\App\Models\Admin`) — `get_class($user)`
   * echoed verbatim (Constraint 10). Never render it; reduce it to a label with
   * `@shared/utils/actor-label`.
   */
  actor_type: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

/**
 * `StoreCommissionAdjustmentRequest` (admin variant). `tenant_id` is a
 * legitimate body field on this surface (CLAUDE.md hard rule 1).
 *
 * Deliberately absent: `refund_id` (reserved for the clawback pipeline, read by
 * neither the request nor the controller) and `actor_id`/`actor_type` (derived
 * server-side from the authenticated admin).
 */
export interface CommissionAdjustmentCreatePayload {
  tenant_id: number;
  vendor_id: number;
  currency_id: number;
  /** String, always. A JS `number` would emit `25` or `2.5e1` (Constraint 14). */
  amount: string;
  /** Only 3 correction / 4 goodwill / 5 manual are accepted (Constraint 7). */
  type: CommissionAdjustmentType;
  /** `nullable` in the rules array but required by the after-validator. */
  reason: string;
  order_id?: number;
  order_item_id?: number;
  order_item_commission_id?: number;
  metadata?: Record<string, unknown>;
}

/** `CommissionByVendorQuery::execute()` row. All money values are strings. */
export interface CommissionReportVendorRow {
  vendor_id: number;
  /** Readable vendor name resolved by the query; `null` for a deleted vendor. */
  vendor_name?: string | null;
  commission_count: number;
  gross_commission: string;
  gross_base: string;
}

/**
 * `CommissionByCategoryQuery::execute()` row. `category_id` is genuinely
 * nullable — the query `LEFT JOIN`s products, so an order item whose product
 * was deleted lands in a real null bucket.
 */
export interface CommissionReportCategoryRow {
  category_id: number | null;
  commission_count: number;
  gross_commission: string;
}

/** `MarketplaceTakeRateQuery` — `take_rate` is **already** a percentage (×100, 2dp). */
interface CommissionTakeRate {
  total_commission: string;
  total_gross: string;
  take_rate: string;
}

/** `ClawbackRatioQuery` — `total_clawback` is sign-stripped to positive. */
interface CommissionClawbackRatio {
  total_commission: string;
  total_clawback: string;
  clawback_ratio: string;
}

/** The four sections of `GET /commissions/reports` when a tenant is supplied. */
export interface CommissionReports {
  by_vendor: readonly CommissionReportVendorRow[];
  by_category: readonly CommissionReportCategoryRow[];
  take_rate: CommissionTakeRate;
  clawback_ratio: CommissionClawbackRatio;
}

/**
 * What `GET /commissions/reports` can actually return.
 *
 * Without `tenant_id` the endpoint answers **200** with a completely different
 * body — `{data: {message: "Specify a tenant_id…"}}` — and none of the four
 * sections are present (Constraint 2). So the response is modelled as partial,
 * and callers gate rendering on `take_rate` being present rather than on
 * `success`. The `message` is a hardcoded English PHP string with no lang key
 * and must never be displayed.
 */
export type CommissionReportsResponse = Partial<CommissionReports> & { message?: string };

/** Query for `GET /commissions/reports` — **snake_case**, unlike every list filter. */
export interface CommissionReportsQuery {
  tenant_id: number;
  /** Applied only when `to` is also present; the pair is atomic (Constraint 2). */
  from?: string;
  to?: string;
}
