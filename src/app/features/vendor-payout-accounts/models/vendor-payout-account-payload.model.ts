/**
 * `StoreVendorPayoutAccountRequest` — `vendor_id`, `tenant_id`, `provider` and
 * `external_account_reference` are all required. `tenant_id` is required here
 * even though it is nullable on a vendor address: a payout destination is
 * always per-(vendor, tenant), and that pair is uniquely constrained.
 */
export interface VendorPayoutAccountCreatePayload {
  vendor_id: number;
  tenant_id: number;
  provider: string;
  external_account_reference: string;
  is_verified?: 0 | 1 | null;
}

/** `UpdateVendorPayoutAccountRequest` — every rule is `sometimes`. */
export type VendorPayoutAccountUpdatePayload = Partial<VendorPayoutAccountCreatePayload>;

export const VENDOR_PAYOUT_PROVIDER_MAX_LENGTH = 100;
export const VENDOR_PAYOUT_REFERENCE_MAX_LENGTH = 1000;
