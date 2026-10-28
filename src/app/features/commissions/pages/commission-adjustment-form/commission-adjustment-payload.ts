import { AbstractControl, FormArray, ValidationErrors } from '@angular/forms';

import { ApiError } from '@core/models/api-error.model';
import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionAdjustmentCreatePayload } from '@domain/models/commission.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { FieldErrorOptions } from '@shared/forms/form-errors';

import { ADMIN_ADJUSTMENT_TYPES } from '../../commission-display.util';

export interface MetadataPairValue {
  key: string;
  value: string;
}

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
  metadata_pairs: MetadataPairValue[];
}

/**
 * The key-value editor holds trimmed pairs; a row whose key is blank (and
 * whose value may be anything) is an in-progress row and is dropped, while a
 * filled key with any value is kept. Later rows win on duplicate keys — the
 * array-level `metadataPairsValidator` flags duplicates before submit.
 */
export function metadataPairsToRecord(
  pairs: readonly MetadataPairValue[] | undefined,
): Record<string, string> | undefined {
  const record: Record<string, string> = {};
  let kept = 0;
  for (const pair of pairs ?? []) {
    const key = pair.key.trim();
    if (!key) {
      continue;
    }
    record[key] = pair.value;
    kept++;
  }
  return kept > 0 ? record : undefined;
}

/**
 * Array-level guard for the key-value editor: a row with a value but no key is
 * an unfinished pair, and the same key twice is ambiguous. Both block submit
 * with a translated message rather than silently dropping operator input.
 */
export function metadataPairsValidator(control: AbstractControl): ValidationErrors | null {
  const array = control as FormArray;
  const seen = new Set<string>();
  let blankKeyWithValue = false;
  let duplicate = false;
  for (const group of array.controls) {
    const key = String(group.get('key')?.value ?? '').trim();
    const value = String(group.get('value')?.value ?? '');
    if (!key && value) {
      blankKeyWithValue = true;
    }
    if (key) {
      if (seen.has(key)) {
        duplicate = true;
      }
      seen.add(key);
    }
  }
  if (blankKeyWithValue || duplicate) {
    return { metadataKeyRequired: blankKeyWithValue, metadataDuplicate: duplicate };
  }
  return null;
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

  const metadata = metadataPairsToRecord(value.metadata_pairs);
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

export const REASON_MAX_LENGTH = 2000;

/**
 * True when a failure cannot distinguish "the request never arrived" from "it
 * committed and the reply was lost":
 *
 * - `statusCode === 0` — what `ApiClient` reports for a network drop, an
 *   aborted request or a client-side timeout. The request may well have reached
 *   the server and committed.
 * - `502`/`503`/`504` — a proxy answering for an upstream it could not hear
 *   from. A gateway timeout in particular is the classic "it may have
 *   committed" case.
 *
 * **`500` is deliberately excluded.** The only documented 500 on this endpoint
 * is the `currency_id` foreign-key violation (Constraint 12), which aborts the
 * insert — nothing is written, so it stays an ordinary form error with its own
 * message rather than costing the operator a lookup. 4xx is likewise
 * unambiguous.
 */
export function isOutcomeUnknown(error: ApiError): boolean {
  return error.statusCode === 0 || (error.statusCode >= 502 && error.statusCode <= 504);
}

export function adjustmentTypeOptions(
  labels: Record<number, string>,
): readonly { value: CommissionAdjustmentType; label: string }[] {
  return ADMIN_ADJUSTMENT_TYPES.map((value) => ({
    value,
    label: labels[value] ?? String(value),
  }));
}

/** The dropdown selections captured purely to name the records in the confirm dialog. */
export interface AdjustmentConfirmSelection {
  readonly tenant: DropdownOption | null;
  readonly vendor: DropdownOption | null;
  readonly currency: DropdownOption | null;
}

export function adjustmentConfirmBodyParams(
  value: CommissionAdjustmentFormValue,
  selected: AdjustmentConfirmSelection,
  typeLabels: Record<number, string>,
): Record<string, string> {
  const type = value.type;
  return {
    tenant: selected.tenant?.name ?? `#${value.tenant_id}`,
    vendor: selected.vendor?.name ?? `#${value.vendor_id}`,
    currency: selected.currency?.name ?? `#${value.currency_id}`,
    amount: value.amount.trim(),
    type: type === null ? '' : (typeLabels[type] ?? String(type)),
  };
}

export function adjustmentControlErrorOverrides(
  path: 'amount' | 'reason' | 'metadata',
): FieldErrorOptions {
  return {
    maxlength:
      path === 'reason' ? 'commissions.adjustments.form.validation.reasonLength' : undefined,
    // Constraint 7: the request's after-validator attaches
    // `commission::app.adjustments.not-found` → "Commission adjustment not
    // found." to the `reason` key. That message is simply wrong and would
    // confuse an operator, so every server-authored `reason` error is replaced
    // with our own copy. Client-side `maxLength` already catches the only
    // other rule on the field, so nothing informative is lost.
    api: path === 'reason' ? 'commissions.adjustments.form.validation.reasonRequired' : undefined,
  };
}
