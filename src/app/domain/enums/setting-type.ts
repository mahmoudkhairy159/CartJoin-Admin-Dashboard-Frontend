// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**). Regenerate with:
//   node scripts/generate-backend-types.mjs
// ---------------------------------------------------------------------------
// Source: Modules/Settings/App/Enums/SettingType.php  (backed by string)

export const SettingType = {
  STRING: 'string',
  BOOLEAN: 'boolean',
  NUMBER: 'number',
} as const;

export type SettingType = (typeof SettingType)[keyof typeof SettingType];

export const SettingTypeValues: readonly SettingType[] = Object.values(SettingType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SettingTypeLabels: Record<SettingType, string> = {
  [SettingType.STRING]: 'String',
  [SettingType.BOOLEAN]: 'Boolean',
  [SettingType.NUMBER]: 'Number',
};

export function isSettingType(value: unknown): value is SettingType {
  return (SettingTypeValues as readonly unknown[]).includes(value);
}
