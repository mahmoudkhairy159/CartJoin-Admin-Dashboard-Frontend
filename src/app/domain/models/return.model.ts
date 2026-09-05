/**
 * `Modules/OrderReturn/App/Http/Resources/Admin/OrderReturn/ReturnRequestResource` —
 * the platform-admin projection of a customer return request (RMA). The
 * surface is **read-only** (index + show only); every write transition
 * (approve/reject/receive/restock/refund) lives on the **tenant** guard, so no
 * payload types live here (`admin-dashboard-frontend-documentation/features/returns.md`).
 *
 * There are **no money fields anywhere** in this module — a return's
 * financial value lives in the `Refund` module and is not reachable from this
 * feature's payload (Known Limitations).
 *
 * `status`/`refund_method`/`condition`/`vendor_recommendation` are all
 * **int-backed** enums on the wire (unlike `orders.md`, which is entirely
 * string-backed) — Constraint/verification note in the doc's "Testing" section.
 */
import { ReturnItemCondition } from '@domain/enums/return-item-condition';
import { ReturnRefundMethod } from '@domain/enums/return-refund-method';
import { ReturnStatus } from '@domain/enums/return-status';
import { VendorReturnRecommendation } from '@domain/enums/vendor-return-recommendation';

/**
 * `ReturnItemResource` (show only). No product name/SKU/variant name/image —
 * only soft references to the order line and variant.
 */
export interface ReturnItem {
  id: number;
  order_item_id: number;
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
  created_at: string | null;
}

export interface ReturnRequest {
  id: number;
  /** The ONLY owning-tenant signal — no embedded `tenant` object. */
  tenant_id: number;
  /** Soft reference, no FK — no embedded `order` object either. */
  order_id: number;
  /** Soft reference — no embedded `user` object either. */
  user_id: number;
  return_number: string;
  status: ReturnStatus;
  status_label?: string | null;
  /** The customer's own words. */
  reason: string | null;
  notes: string | null;
  refund_method: ReturnRefundMethod | null;
  refund_method_label?: string | null;
  /** Raw PHP FQCN, nullable — never render directly. */
  approved_by_type: string | null;
  /** Id only — no actor name. */
  approved_by_id: number | null;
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
}
