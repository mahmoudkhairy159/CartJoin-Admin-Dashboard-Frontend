// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**). Regenerate with:
//   node scripts/generate-backend-types.mjs
// ---------------------------------------------------------------------------
// Source: Modules/Invoice/App/Enums/CreditNoteSource.php  (backed by string)

export const CreditNoteSource = {
  REFUND: 'refund',
  ORDER_CANCELLATION: 'order_cancellation',
} as const;

export type CreditNoteSource = (typeof CreditNoteSource)[keyof typeof CreditNoteSource];

export const CreditNoteSourceValues: readonly CreditNoteSource[] = Object.values(CreditNoteSource);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CreditNoteSourceLabels: Record<CreditNoteSource, string> = {
  [CreditNoteSource.REFUND]: 'Refund',
  [CreditNoteSource.ORDER_CANCELLATION]: 'Order Cancellation',
};

export function isCreditNoteSource(value: unknown): value is CreditNoteSource {
  return (CreditNoteSourceValues as readonly unknown[]).includes(value);
}
