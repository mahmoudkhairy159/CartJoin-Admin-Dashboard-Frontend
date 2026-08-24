import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';

export interface VendorTranslation {
  locale: 'en' | 'ar';
  name: string;
  description: string | null;
}

/**
 * One row of `GET /vendors`, restricted to what `indexSelected()` actually
 * selects. `updated_at` is **not** here on purpose: the resource declares it
 * but the query never selects the column, so it comes back `null` on every row
 * (vendors.md Constraint 5). It lives on `Vendor` (detail) instead, where it
 * carries a real value.
 */
export interface VendorListItem {
  id: number;
  name: string;
  slug: string | null;
  email: string;
  phone: string | null;
  logo_url: string | null;
  website: string | null;
  is_active: 0 | 1;
  created_at: string;
}

/**
 * A `tenant_vendors` row as `TenantVendorResource` renders it — read-only here.
 * The approval workflow and its own `tenant-vendors.*` permissions belong to
 * the separate Tenant-Vendors feature (vendors.md Constraint 7).
 *
 * `VendorController::showWith()` loads `['translations', 'tenantVendors.tenant']`,
 * so the summary can show the tenant name when the relation is present. The id
 * remains the fallback because sparse fixtures may omit it.
 *
 * `commission_percentage` is `DECIMAL` — a string end-to-end, never parsed.
 */
export interface VendorTenantRelationship {
  id: number;
  tenant_id: number;
  vendor_id: number;
  status: TenantVendorStatus;
  commission_percentage: string | null;
  approved_by_id: number | null;
  approved_by_type: number | null;
  approved_at: string | null;
  first_approved_by_id: number | null;
  first_approved_by_type: number | null;
  first_approved_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  tenant?: { id: number; name: string } | null;
}

export interface Vendor extends VendorListItem {
  updated_at: string | null;
  description: string | null;
  translations: VendorTranslation[];
  tenant_vendors?: VendorTenantRelationship[];
}
