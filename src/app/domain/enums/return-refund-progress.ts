// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**). Regenerate with:
//   node scripts/generate-backend-types.mjs
// ---------------------------------------------------------------------------
// Source: Modules/OrderReturn/App/Enums/ReturnRefundProgress.php
// (PHP enum is int-backed; `Admin\ReturnRequestResource` serializes
// `strtolower($this->refund_progress->name)`, so the wire values below are
// the lowercased case names the payload actually carries.)

export const ReturnRefundProgress = {
  PENDING: 'pending',
  PARTIAL: 'partial',
  ATTENTION: 'attention',
  SETTLED: 'settled',
} as const;

export type ReturnRefundProgress = (typeof ReturnRefundProgress)[keyof typeof ReturnRefundProgress];

export const ReturnRefundProgressValues: readonly ReturnRefundProgress[] = Object.values(ReturnRefundProgress);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReturnRefundProgressLabels: Record<ReturnRefundProgress, string> = {
  [ReturnRefundProgress.PENDING]: 'Pending',
  [ReturnRefundProgress.PARTIAL]: 'Partial',
  [ReturnRefundProgress.ATTENTION]: 'Attention',
  [ReturnRefundProgress.SETTLED]: 'Settled',
};

export function isReturnRefundProgress(value: unknown): value is ReturnRefundProgress {
  return (ReturnRefundProgressValues as readonly unknown[]).includes(value);
}
