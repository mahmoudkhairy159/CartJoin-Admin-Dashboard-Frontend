import { PayoutStatus } from '@domain/enums/payout-status';

/**
 * The payout destination as it was captured when the payout was created.
 *
 * **Already masked server-side** (`{provider, holder: '****', reference:
 * masked}`) and immutable. There is no unmask endpoint on any guard, so the
 * frontend renders the snapshot verbatim and never requests, reconstructs or
 * stores raw account data (settlements.md Constraint 4).
 *
 * The shape is free-form JSON on the model — the three documented keys are
 * optional and any additional key is tolerated — so it is rendered through the
 * schema-free `app-json-viewer` rather than a typed field list.
 */
interface PayoutDestinationSnapshot {
  provider?: string | null;
  holder?: string | null;
  reference?: string | null;
  [key: string]: unknown;
}

/**
 * `Modules/SettlementPayout/App/Http/Resources/Admin/Payout/PayoutResource`.
 *
 * Reads are cross-tenant and list-only (`GET /payouts`; there is **no** show
 * route). The only writes on this surface are `POST /payouts/{payout}/hold` and
 * `POST /payouts/{payout}/release`, both behind `payouts.hold`.
 *
 * `amount` is a `DECIMAL` string — rendered verbatim, never parsed.
 */
export interface Payout {
  id: number;
  tenant_id: number;
  vendor_id: number;
  /** `whenLoaded('vendor')` — the admin list/hold/release eager-load the translatable vendor. */
  vendor_name?: string | null;
  settlement_id: number | null;
  /** `whenLoaded('settlement')` — readable settlement reference for reconciliation screens. */
  settlement_number?: string | null;
  payout_number: string | null;
  vendor_payout_account_id: number | null;
  currency_id: number;
  /** Display-only — `whenLoaded('currency')` on the admin list/hold/release. */
  currency_code?: string | null;
  destination_snapshot: PayoutDestinationSnapshot | null;
  amount: string;
  provider: string | null;
  transfer_reference: string | null;
  proof_reference: string | null;
  note: string | null;
  /** Int-backed enum value; `status_label` is the server's localized text. */
  status: PayoutStatus | number | null;
  status_label: string | null;
  failure_code: string | null;
  failure_reason: string | null;
  hold_reason: string | null;
  hold_origin?: 'platform' | 'tenant' | null;
  evidence_outcome?: 'paid' | 'not_executed' | null;
  evidence_verified_at?: string | null;
  processing_at: string | null;
  transferred_at: string | null;
  paid_at: string | null;
  held_at: string | null;
  failed_at: string | null;
  cancelled_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/** `Admin\Payout\HoldPayoutRequest` — `reason` required, 3–2000 characters. */
export interface PayoutHoldPayload {
  reason: string;
}

export const PAYOUT_HOLD_REASON_MIN_LENGTH = 3;
export const PAYOUT_HOLD_REASON_MAX_LENGTH = 2000;
