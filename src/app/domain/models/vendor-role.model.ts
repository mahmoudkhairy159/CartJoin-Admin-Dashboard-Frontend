import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';

/** One role row. Localized `name` / `description` follow the active request locale. */
export interface VendorRoleListItem {
  id: number;
  vendor_id: number;
  name: string;
  description: string | null;
  permission_type: VendorRolePermissionType;
  permissions?: readonly string[] | null;
  admins_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface VendorRoleTranslation {
  locale: 'en' | 'ar';
  name: string;
  description: string | null;
}

/** Detail response. Translations are present when the resource eager-loads them. */
export interface VendorRole extends VendorRoleListItem {
  permissions: readonly string[] | null;
  admins_count: number;
  created_at: string;
  updated_at: string;
  translations: VendorRoleTranslation[];
}
