// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**). Regenerate with:
//   node scripts/generate-backend-types.mjs
// ---------------------------------------------------------------------------
// Source: Modules/Tenant/App/Enums/MarketplaceMode.php  (backed by int)

export const MarketplaceMode = {
  SINGLE_VENDOR: 1,
  MULTI_VENDOR: 2,
} as const;

export type MarketplaceMode = (typeof MarketplaceMode)[keyof typeof MarketplaceMode];

export const MarketplaceModeValues: readonly MarketplaceMode[] = Object.values(MarketplaceMode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const MarketplaceModeLabels: Record<MarketplaceMode, string> = {
  [MarketplaceMode.SINGLE_VENDOR]: 'Single Vendor',
  [MarketplaceMode.MULTI_VENDOR]: 'Multi Vendor',
};

export function isMarketplaceMode(value: unknown): value is MarketplaceMode {
  return (MarketplaceModeValues as readonly unknown[]).includes(value);
}
