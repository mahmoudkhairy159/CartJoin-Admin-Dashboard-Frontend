import { VendorSubresourceVendorSummary } from './vendor-document.model';

interface VendorPayoutAccountTenantSummary {
  id: number;
  name: string;
}

export interface VendorPayoutAccountListItem {
  id: number;
  vendor_id: number;
  tenant_id: number;
  provider: string;
  external_account_reference_masked: string;
  is_verified: boolean;
  destination_revision?: number;
  verified_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface VendorPayoutAccount extends Omit<
  VendorPayoutAccountListItem,
  'external_account_reference_masked'
> {
  external_account_reference: string;
  vendor?: VendorSubresourceVendorSummary | null;
  tenant?: VendorPayoutAccountTenantSummary | null;
}
