// ---------------------------------------------------------------------------
// HAND-MAINTAINED FILE — not produced by scripts/generate-backend-types.mjs.
// The PHP enum (Modules/OrderReturn/App/Enums/ReturnRefundProgress.php) is
// int-backed, but the wire values come from the RESOURCE:
// `Admin\ReturnRequestResource.php:105` serializes
// `strtolower($this->refund_progress->name)`, so the payload carries the
// lowercased case names below, not the ints. No `App/Enums/*.php` scan can
// reproduce that projection, so this map is owned by hand. The generator's
// `HAND_WRITTEN_ENUM_FILES` list keeps regeneration from deleting it.
// ---------------------------------------------------------------------------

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
