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

/** Polymorphic actor reference — id + morph alias only, no name. */
export interface RefundActorRef {
  type: string | null;
  id: number | null;
}

/** `RefundResource::items` — a per-line allocation, not an OrderItem. */
export interface RefundItemLine {
  order_item_id: number;
  quantity: number;
  amount: string;
  tax_amount: string;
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
  order_id: number;
  payment_id: number | null;
  amount: string;
  /**
   * `RefundResource` never eager-loads or serializes a `currency` relation —
   * only this id. The frontend resolves a display name via `CurrencyLookup`
   * (the cached `/currencies/list-dropdown` projection), not an embedded
   * object.
   */
  currency_id: number;
  status: RefundStatus;
  /** PHP label() output — a translation *key*, never rendered (CLAUDE.md). */
  status_label?: string | null;
  destination: RefundDestination;
  destination_label?: string | null;
  reason: string | null;
  provider_refund_id: string | null;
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
