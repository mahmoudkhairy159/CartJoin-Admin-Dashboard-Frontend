// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**). Regenerate with:
//   node scripts/generate-backend-types.mjs
// ---------------------------------------------------------------------------
// Source: Modules/Tenant/App/Enums/TaxMode.php  (backed by int)

export const TaxMode = {
  INCLUSIVE: 1,
  EXCLUSIVE: 2,
  NONE: 3,
} as const;

export type TaxMode = (typeof TaxMode)[keyof typeof TaxMode];

export const TaxModeValues: readonly TaxMode[] = Object.values(TaxMode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TaxModeLabels: Record<TaxMode, string> = {
  [TaxMode.INCLUSIVE]: 'Inclusive',
  [TaxMode.EXCLUSIVE]: 'Exclusive',
  [TaxMode.NONE]: 'None',
};

export function isTaxMode(value: unknown): value is TaxMode {
  return (TaxModeValues as readonly unknown[]).includes(value);
}
