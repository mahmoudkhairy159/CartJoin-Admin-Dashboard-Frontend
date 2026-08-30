export type CoreConfigType = 'string' | 'boolean' | 'number' | 'file';

export type CoreConfigSection =
  'general' | 'contacts' | 'mobile' | 'client_mobile' | 'credentials' | 'terms' | 'client_terms';

export type CoreConfigValue = string | number | 0 | 1 | null;

export interface CoreConfigEntry {
  key: string;
  type: CoreConfigType;
  value: CoreConfigValue;
  validation: readonly string[];
  section: CoreConfigSection;
  display_name: string;
}

export type CoreConfigMap = Record<string, CoreConfigEntry>;

export interface TermsDocument {
  privacy_policy: string;
  terms_of_services: string;
  cancellation_policy: string;
}

export const CONFIG_SECTION_ORDER: readonly CoreConfigSection[] = [
  'general',
  'contacts',
  'mobile',
  'client_mobile',
  'credentials',
  'terms',
  'client_terms',
] as const;

export function normalizeConfigEntry(entry: CoreConfigEntry): CoreConfigEntry {
  return {
    ...entry,
    value: normalizeConfigValue(entry.type, entry.value),
  };
}

export function normalizeConfigValue(type: CoreConfigType, value: unknown): CoreConfigValue {
  if (value === undefined || value === null || value === '') {
    return type === 'boolean' ? 0 : null;
  }

  if (type === 'boolean') {
    return value === true || value === 1 || value === '1' ? 1 : 0;
  }

  if (type === 'number') {
    const numeric = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  }

  return String(value);
}
