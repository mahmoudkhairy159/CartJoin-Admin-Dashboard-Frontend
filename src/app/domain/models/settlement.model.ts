import { SettlementStatus } from '@domain/enums/settlement-status';

/**
 * `Modules/SettlementPayout/App/Http/Resources/Admin/Settlement/SettlementResource`
 * — the platform-admin projection of a vendor settlement.
 *
 * The surface is **read-only**: `Modules/SettlementPayout/routes/admin-api.php`
 * declares a single `GET /settlements` route and no show, create, update,
 * approve, dispute or export route, so no payload types live here and the
 * inherited `CrudApiService` mutators must never be called.
 *
 * Money is `DECIMAL(10,2)` end-to-end and arrives as a **string** — never
 * `parseFloat` it for arithmetic (CLAUDE.md rule 6).
 *
 * The controller eager-loads `['lines']`, but `SettlementResource::toArray()`
 * does **not** serialize them, so no line-item breakdown is reachable from this
 * surface. That is a contract gap, not missing data — screens say so rather
 * than inventing a total (see `settlements.md`, SET-OPEN-1).
 */
export interface Settlement {
  id: number;
  tenant_id: number;
  vendor_id: number;
  /**
   * `whenLoaded('vendor')` — the admin list eager-loads the translatable
   * vendor; `null` when the relation was not loaded or the vendor is gone.
   */
  vendor_name?: string | null;
  currency_id: number;
  /** Display-only — `whenLoaded('currency')` on the admin list. */
  currency_code?: string | null;
  settlement_number: string | null;
  /** `date` casts — `YYYY-MM-DD` (or a full timestamp), never pre-formatted. */
  period_start: string | null;
  period_end: string | null;
  gross_amount: string;
  commission_amount: string;
  net_amount: string;
  carry_forward_amount: string;
  /** Int-backed enum value; `status_label` is the server's localized text. */
  status: SettlementStatus | number | null;
  status_label: string | null;
  calculation_hash: string | null;
  closed_at: string | null;
  approved_at: string | null;
  disputed_at: string | null;
  paid_at: string | null;
  approval_note: string | null;
  dispute_reason: string | null;
  failure_reason: string | null;
  created_at: string | null;
  updated_at: string | null;
}
