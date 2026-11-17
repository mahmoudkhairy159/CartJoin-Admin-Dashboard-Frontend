import { VendorAdminAddressType } from '@domain/enums/vendor-admin-address-type';
import { VendorAdminGender } from '@domain/enums/vendor-admin-gender';
import { VendorRoleListItem } from './vendor-role.model';

interface VendorAdminVendorSummary {
  id: number;
  name: string;
  slug: string | null;
  logo_url: string | null;
}

export interface VendorAdminListItem {
  id: number;
  vendor_id: number;
  role_id: number | null;
  name: string;
  email: string;
  phone?: string | null;
  is_active: 0 | 1;
  is_owner: 0 | 1;
  role?: VendorRoleListItem | null;
  vendor?: VendorAdminVendorSummary | null;
}

interface VendorAdminProfile {
  id: number;
  admin_id: number;
  preferred_locale: string | null;
  bio: string | null;
  preferences: Record<string, unknown> | null;
  additional_information: Record<string, unknown> | null;
  date_of_birth: string | null;
  gender: VendorAdminGender | null;
  nationality: string | null;
  national_id: string | null;
}

interface VendorAdminAddress {
  id: number;
  vendor_id: number;
  admin_id: number;
  type: VendorAdminAddressType | null;
  label: string | null;
  phone: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
  city_id: number | null;
  state_id: number | null;
  country_id: number | null;
  postal_code: string | null;
  created_at: string;
  updated_at: string;
}

export interface VendorAdmin extends VendorAdminListItem {
  created_at: string;
  updated_at: string;
  profile?: VendorAdminProfile | null;
  address?: VendorAdminAddress | null;
}
