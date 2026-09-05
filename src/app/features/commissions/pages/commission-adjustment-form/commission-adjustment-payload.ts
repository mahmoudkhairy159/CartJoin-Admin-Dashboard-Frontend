import { AbstractControl, ValidationErrors } from '@angular/forms';

import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionAdjustmentCreatePayload } from '@domain/models/commission.model';

export interface CommissionAdjustmentFormValue {
  tenant_id: number | null;
  vendor_id: number | null;
  currency_id: number | null;
  type: CommissionAdjustmentType | null;
  amount: string;
  reason: string;
  order_id: number | null;
  order_item_id: number | null;
  order_item_commission_id: number | null;
  metadata: string;
}

/**
 * `metadata` is `nullable|array` server-side, so the control holds raw JSON text
 * and is validated to a **plain object** before submit. An array or a scalar
 * would pass `array` in Laravel but is meaningless as an adjustment annotation,
 * and an unparseable string must fail here rather than as a 422.
 */
export function metadataJsonValidator(control: AbstractControl): ValidationErrors | null {
  const raw = String(control.value ?? '').trim();
  if (!raw) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { metadataJson: true };
  }

  return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
    ? null
    : { metadataJson: true };
}

function parseMetadata(raw: string): Record<string, unknown> | undefined {
  const value = raw.trim();
  if (!value) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Builds the `POST /commission-adjustments` body.
 *
 * - `amount` is passed through as the **string** the operator typed, trimmed and
 *   never routed through a JS `number` (Constraint 14). The server re-scales it
 *   with bcmath, so `"-25"` comes back as `"-25.00"`.
 * - Optional foreign keys are **omitted** rather than sent as `null`: each is
 *   `nullable|integer|min:1`, and an explicit `null` adds nothing.
 * - `refund_id`, `actor_id` and `actor_type` are never sent — `refund_id` is
 *   reserved for the clawback pipeline and the actor is derived server-side from
 *   the authenticated admin.
 * - `tenant_id` **is** sent: it is a legitimate body field on the platform-admin
 *   surface (CLAUDE.md hard rule 1). `X-Tenant-ID` is not, and never is.
 */
/**
 * The metadata key carrying the client-generated submission id.
 *
 * `POST /commission-adjustments` is **not idempotent** (Constraint 11): the only
 * uniqueness guard is `unique(refund_id, order_item_id)`, and a manual admin
 * adjustment has `refund_id = null`, which MySQL treats as always-distinct. Two
 * submits are two real money movements.
 *
 * The frontend cannot make the write idempotent — only the server can. What it
 * *can* do is make the outcome **knowable**: `metadata` is free-form, accepted on
 * write, and echoed back on every ledger row, so stamping each submission with a
 * uuid turns "did my money move?" from unanswerable into a lookup. See
 * `CommissionsApiService.findAdjustmentByIdempotencyKey()`.
 *
 * `backend-patches/finance-write-safety.patch` proposes the real fix — a
 * `firstOrCreate` on this same key — so the field is already the one the server
 * would consume.
 */
export const IDEMPOTENCY_METADATA_KEY = 'idempotency_key';

export function newIdempotencyKey(): string {
  // `randomUUID` needs a secure context; every browser this dashboard supports
  // serves over https, but a http://localhost dev origin is also secure. The
  // fallback keeps a non-secure origin from breaking the form outright.
  return (
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export function toCommissionAdjustmentPayload(
  value: CommissionAdjustmentFormValue,
  idempotencyKey?: string,
): CommissionAdjustmentCreatePayload {
  const payload: CommissionAdjustmentCreatePayload = {
    tenant_id: value.tenant_id as number,
    vendor_id: value.vendor_id as number,
    currency_id: value.currency_id as number,
    amount: value.amount.trim(),
    type: value.type as CommissionAdjustmentType,
    reason: value.reason.trim(),
  };

  if (value.order_id !== null) {
    payload.order_id = value.order_id;
  }
  if (value.order_item_id !== null) {
    payload.order_item_id = value.order_item_id;
  }
  if (value.order_item_commission_id !== null) {
    payload.order_item_commission_id = value.order_item_commission_id;
  }

  const metadata = parseMetadata(value.metadata);
  if (metadata || idempotencyKey) {
    // The operator's own annotation first, then the key — a hand-typed
    // `idempotency_key` must not be able to shadow the one the retry lookup
    // depends on.
    payload.metadata = {
      ...(metadata ?? {}),
      ...(idempotencyKey ? { [IDEMPOTENCY_METADATA_KEY]: idempotencyKey } : {}),
    };
  }

  return payload;
}

/** Reads the submission id back off a ledger row's free-form `metadata`. */
export function adjustmentIdempotencyKey(
  metadata: Record<string, unknown> | null | undefined,
): string | undefined {
  const value = metadata?.[IDEMPOTENCY_METADATA_KEY];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
