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
export function toCommissionAdjustmentPayload(
  value: CommissionAdjustmentFormValue,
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
  if (metadata) {
    payload.metadata = metadata;
  }

  return payload;
}
