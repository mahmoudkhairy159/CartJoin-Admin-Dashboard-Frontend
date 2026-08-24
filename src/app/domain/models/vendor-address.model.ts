import { VendorAddressType } from '@domain/enums/vendor-address-type';
import { VendorSubresourceVendorSummary } from './vendor-document.model';

export interface VendorAddress {
  id: number;
  vendor_id: number;
  tenant_id: number | null;
  type: VendorAddressType | null;
  country_id: number | null;
  state_id: number | null;
  city_id: number | null;
  line1: string | null;
  line2: string | null;
  postal_code: string | null;
  phone: string | null;
  created_at: string;
  updated_at: string;
  vendor?: VendorSubresourceVendorSummary | null;
}
