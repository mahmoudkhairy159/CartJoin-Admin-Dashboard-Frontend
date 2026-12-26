import type { ShipmentStatus } from '@domain/enums/shipment-status';
import type { PackingManifestState } from '@domain/enums/packing-manifest-state';
import type { PackingManifestAction } from '@domain/enums/packing-manifest-action';
import type { FulfillmentActorType } from '@domain/enums/fulfillment-actor-type';

export interface PackingAllocation {
  shipment_id: number;
  order_item_id: number;
  quantity: number;
}
export interface PackingItem {
  id: number;
  vendor_id: number | null;
  sku: string;
  product_name: string;
  quantity: number;
  refunded_quantity: number;
  required_quantity: number;
}
export interface PackingParcel {
  id: number;
  vendor_id: number | null;
  status: ShipmentStatus;
  tracking_number: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  voided_at: string | null;
  has_handoff_evidence: boolean;
  has_test_evidence: boolean;
  last_evidence_id: number | null;
}
export interface PackingEvent {
  id: number;
  action: PackingManifestAction;
  actor_type: FulfillmentActorType;
  result_revision: number;
  message: string;
  occurred_at: string;
  snapshot: { allocations: PackingAllocation[] };
}
export interface PhysicalProgress {
  packing_complete: boolean;
  all_dispatched: boolean;
  all_delivered: boolean;
  is_test: boolean;
  required_quantity: number;
  dispatched_quantity: number;
  delivered_quantity: number;
  dispatched_at: string | null;
  delivered_at: string | null;
  blockers?: string[];
  automatic_updates_enabled?: boolean;
  parcels: {
    shipment_id: number;
    quantity: number;
    dispatched: boolean;
    delivered: boolean;
    dispatched_at: string | null;
    delivered_at: string | null;
  }[];
  projection?: {
    state: number;
    attempts: number;
    available_at: string | null;
    pending_changes: boolean;
    blockers: string[];
  } | null;
}

export interface PackingState {
  physical_progress?: PhysicalProgress;
  order_id: number;
  tenant_id: number;
  vendor_id: number | null;
  order_number: string;
  items: PackingItem[];
  parcels: PackingParcel[];
  allocations: PackingAllocation[];
  status: PackingManifestState;
  revision: number;
  sealed_revision: number | null;
  sealed_at: string | null;
  content_fingerprint: string;
  readiness_errors: string[];
  readiness_error_codes?: string[];
  order_blocked_code?: string | null;
  complete: boolean;
  order_ready: boolean;
  order_blocked_reason: string | null;
  can_save: boolean;
  can_seal: boolean;
  can_reopen: boolean;
  can_void: boolean;
  can_create_parcel: boolean;
  events: PackingEvent[];
  history_before_id: number | null;
}

/** Machine codes keep server explanations translatable without replacing an unsaved draft. */
export function packingReadinessMessages(state: PackingState): string[] {
  return state.readiness_errors.map((message, index) =>
    state.readiness_error_codes?.[index] === 'incomplete'
      ? 'packing.incompleteExplanation'
      : message,
  );
}

export function packingBlockedMessage(state: PackingState): string | null {
  return state.order_blocked_code === 'order_state'
    ? 'packing.orderStateExplanation'
    : state.order_blocked_reason;
}
