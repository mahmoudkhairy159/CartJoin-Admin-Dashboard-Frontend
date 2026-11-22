export const TENANT_SETTING_KEYS = [
  'default_locale',
  'currency_id',
  'shipping_origin_country_id',
  'shipping_origin_state_id',
  'shipping_origin_city_id',
  'allow_guest_checkout',
  'vendor_marketplace_enabled',
  'return_window_days',
  'vendor_product_auto_publish',
] as const;

export interface TenantSettingDetail extends TenantSettingValues {
  id: number;
  tenant_id: number;
  timezone: string | null;
  tax_rate: number | null;
  created_by_type: string | null;
  created_by_id: number | null;
  updated_by_type: string | null;
  updated_by_id: number | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface TenantSettingValues {
  default_locale?: 'en' | 'ar' | null;
  currency_id: number | null;
  shipping_origin_country_id: number | null;
  shipping_origin_state_id: number | null;
  shipping_origin_city_id: number | null;
  allow_guest_checkout: boolean;
  vendor_marketplace_enabled: boolean;
  return_window_days: number | null;
  vendor_product_auto_publish: boolean;
}

export type TenantSettingUpdatePayload = Partial<TenantSettingValues>;
export type TenantSettingSnapshotValues = Partial<
  TenantSettingValues & { wallet_spend_limit_percent: number }
>;

export interface TenantSettingExport {
  version: number | null;
  exported_at: string | null;
  source_tenant_id: number | null;
  settings: TenantSettingSnapshotValues;
}

export type TenantSettingImportPayload =
  | {
      version?: number | null;
      settings: TenantSettingSnapshotValues;
      source_tenant_id?: never;
    }
  | {
      source_tenant_id: number;
      version?: never;
      settings?: never;
    };

export interface TenantSettingImportResult {
  imported_keys: string[];
}
