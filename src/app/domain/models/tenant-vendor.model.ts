import { TenantVendorActorType } from '@domain/enums/tenant-vendor-actor-type';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';

export interface TenantVendorTenantSummary {
  id: number;
  name: string;
}

export interface TenantVendorVendorSummary {
  id: number;
  name: string;
  slug: string | null;
  logo_url: string | null;
}

export interface TenantVendor {
  id: number;
  tenant_id: number;
  vendor_id: number;
  status: TenantVendorStatus;
  commission_percentage: string | null;
  approved_by_id: number | null;
  approved_by_type: TenantVendorActorType | null;
  approved_at: string | null;
  first_approved_by_id: number | null;
  first_approved_by_type: TenantVendorActorType | null;
  first_approved_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  vendor?: TenantVendorVendorSummary | null;
  tenant?: TenantVendorTenantSummary | null;
}

export type TenantVendorListItem = TenantVendor;
