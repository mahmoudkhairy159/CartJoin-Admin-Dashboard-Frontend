export interface TenantVendorCreatePayload {
  tenant_id: number;
  vendor_id: number;
  commission_percentage?: string | null;
  notes?: string | null;
}

export interface TenantVendorTransitionPayload {
  notes?: string | null;
}

export interface TenantVendorCommissionPayload {
  commission_percentage: string;
}
