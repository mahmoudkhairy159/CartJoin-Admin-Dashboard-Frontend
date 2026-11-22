import { TenantSettingSnapshotValues } from './tenant-settings.model';

type SnapshotKey = keyof TenantSettingSnapshotValues;
export type SnapshotValue = number | boolean | 'en' | 'ar' | null;

type SnapshotField = { key: SnapshotKey; label: string } & (
  | { type: 'boolean' }
  | { type: 'currency' }
  | { type: 'locale' }
  | { type: 'number'; min: number; max?: number; required?: boolean }
);

const SNAPSHOT_FIELDS: Readonly<Record<SnapshotKey, SnapshotField>> = {
  default_locale: {
    key: 'default_locale',
    label: 'tenantSettings.fields.defaultLocale',
    type: 'locale',
  },
  currency_id: { key: 'currency_id', label: 'tenantSettings.fields.currency', type: 'currency' },
  shipping_origin_country_id: {
    key: 'shipping_origin_country_id',
    label: 'tenantSettings.import.fields.shippingOriginCountry',
    type: 'number',
    min: 1,
  },
  shipping_origin_state_id: {
    key: 'shipping_origin_state_id',
    label: 'tenantSettings.import.fields.shippingOriginState',
    type: 'number',
    min: 1,
  },
  shipping_origin_city_id: {
    key: 'shipping_origin_city_id',
    label: 'tenantSettings.import.fields.shippingOriginCity',
    type: 'number',
    min: 1,
  },
  wallet_spend_limit_percent: {
    key: 'wallet_spend_limit_percent',
    label: 'tenantSettings.import.fields.walletSpendLimitPercent',
    type: 'number',
    min: 0,
    max: 100,
    required: true,
  },
  allow_guest_checkout: {
    key: 'allow_guest_checkout',
    label: 'tenantSettings.fields.allowGuestCheckout',
    type: 'boolean',
  },
  vendor_marketplace_enabled: {
    key: 'vendor_marketplace_enabled',
    label: 'tenantSettings.fields.vendorMarketplaceEnabled',
    type: 'boolean',
  },
  return_window_days: {
    key: 'return_window_days',
    label: 'tenantSettings.fields.returnWindowDays',
    type: 'number',
    min: 0,
    required: true,
  },
  vendor_product_auto_publish: {
    key: 'vendor_product_auto_publish',
    label: 'tenantSettings.fields.vendorProductAutoPublish',
    type: 'boolean',
  },
};

export type SnapshotEntry = SnapshotField & { value: SnapshotValue };

export interface SnapshotFileError {
  message: string;
  params?: { key: string };
}

type SnapshotParseResult =
  { version?: number; fields: SnapshotEntry[] } | { error: SnapshotFileError };

export function parseTenantSettingsSnapshot(text: string): SnapshotParseResult {
  let snapshot: unknown;
  try {
    snapshot = JSON.parse(text.replace(/^\uFEFF/u, ''));
  } catch {
    return { error: { message: 'tenantSettings.import.errors.invalidJson' } };
  }

  if (!isObject(snapshot)) {
    return { error: { message: 'tenantSettings.import.errors.invalidShape' } };
  }

  const wrapped = Object.hasOwn(snapshot, 'settings');
  const settings = wrapped ? snapshot['settings'] : snapshot;
  if (!isObject(settings)) {
    return { error: { message: 'tenantSettings.import.errors.invalidShape' } };
  }

  const entries = Object.entries(settings);
  if (entries.length === 0) {
    return { error: { message: 'tenantSettings.import.errors.emptySnapshot' } };
  }

  const rawVersion = wrapped ? snapshot['version'] : undefined;
  const version = rawVersion == null ? undefined : integerValue(rawVersion);
  if (rawVersion != null && version === undefined) {
    return { error: { message: 'tenantSettings.import.errors.invalidVersion' } };
  }

  const fields: SnapshotEntry[] = [];
  for (const [key, rawValue] of entries) {
    if (!Object.hasOwn(SNAPSHOT_FIELDS, key)) {
      return { error: { message: 'tenantSettings.import.errors.unknownSetting', params: { key } } };
    }

    const field = SNAPSHOT_FIELDS[key as SnapshotKey];
    const value = parseFieldValue(field, rawValue);
    if (value === undefined) {
      return { error: { message: 'tenantSettings.import.errors.invalidSetting', params: { key } } };
    }
    fields.push({ ...field, value });
  }

  return { version, fields };
}

function parseFieldValue(field: SnapshotField, value: unknown): SnapshotValue | undefined {
  if (field.type === 'boolean') return booleanValue(value);
  if (value === null) return null;
  if (field.type === 'locale') return value === 'en' || value === 'ar' ? value : undefined;
  return integerValue(value);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function integerValue(value: unknown): number | undefined {
  const candidate =
    typeof value === 'string' && /^[+-]?\d+$/u.test(value.trim()) ? Number(value) : value;
  return typeof candidate === 'number' && Number.isSafeInteger(candidate) ? candidate : undefined;
}

function booleanValue(value: unknown): boolean | undefined {
  if (value === true || value === 1 || value === '1') return true;
  if (value === false || value === 0 || value === '0') return false;
  return undefined;
}
