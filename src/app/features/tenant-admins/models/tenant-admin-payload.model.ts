import { TenantAdminAddressType } from '@domain/enums/tenant-admin-address-type';

export interface TenantAdminAddressPayload {
  type?: TenantAdminAddressType | null;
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

export interface TenantAdminCreatePayload {
  tenant_id: number;
  role_id: number;
  name: string;
  email: string;
  phone: string;
  password: string;
  password_confirmation: string;
  username?: string | null;
  birth_date?: string | null;
  image?: File;
  is_active?: 0 | 1;
  blocked?: 0 | 1;
  address?: TenantAdminAddressPayload | null;
}

export type TenantAdminUpdatePayload = Omit<
  TenantAdminCreatePayload,
  'password' | 'password_confirmation'
> & {
  password?: string;
  password_confirmation?: string;
};
