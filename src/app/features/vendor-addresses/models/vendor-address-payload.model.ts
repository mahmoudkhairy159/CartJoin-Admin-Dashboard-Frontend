import { VendorAddressType } from '@domain/enums/vendor-address-type';

/**
 * `StoreVendorAddressRequest` / `UpdateVendorAddressRequest` — identical rule
 * sets, so one payload serves both. `vendor_id` is `required` on **both**
 * verbs; every other field is `nullable`.
 */
export interface VendorAddressPayload {
  vendor_id: number;
  tenant_id?: number | null;
  type?: VendorAddressType | null;
  country_id?: number | null;
  state_id?: number | null;
  city_id?: number | null;
  line1?: string | null;
  line2?: string | null;
  postal_code?: string | null;
  phone?: string | null;
}

export const VENDOR_ADDRESS_LINE_MAX_LENGTH = 500;
export const VENDOR_ADDRESS_POSTAL_CODE_MAX_LENGTH = 50;
export const VENDOR_ADDRESS_PHONE_MAX_LENGTH = 50;
