import { VendorAdminAddressType } from '@domain/enums/vendor-admin-address-type';

export interface VendorAdminAddressPayload {
  type?: VendorAdminAddressType | null;
  label?: string | null;
  phone?: string | null;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  city_id?: number | null;
  state_id?: number | null;
  country_id?: number | null;
  postal_code?: string | null;
}

export interface VendorAdminProfilePayload {
  preferred_locale?: string | null;
  bio?: string | null;
  date_of_birth?: string | null;
  gender?: number | null;
  nationality?: string | null;
  national_id?: string | null;
}

export interface VendorAdminCreatePayload {
  vendor_id: number;
  role_id?: number | null;
  name: string;
  email: string;
  phone?: string;
  password: string;
  password_confirmation: string;
  is_active?: 0 | 1;
  is_owner?: 0 | 1;
  profile?: VendorAdminProfilePayload | null;
  address?: VendorAdminAddressPayload | null;
}

export type VendorAdminUpdatePayload = Omit<
  VendorAdminCreatePayload,
  'password' | 'password_confirmation'
> & {
  password?: string;
  password_confirmation?: string;
};
