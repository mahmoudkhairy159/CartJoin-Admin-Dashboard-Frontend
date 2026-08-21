/** `{locale}.name` — one entry per supported locale, mirrored from StoreTenantBranchRequest. */
export interface TenantBranchLocaleNames {
  en: { name: string };
  ar: { name: string };
}

/**
 * The three address fields either branch form request accepts. The platform
 * reports several more (type, label, city, state, country, postal code) but
 * accepts none of them from this surface (A-006), so they are absent here.
 */
export interface TenantBranchAddressPayload {
  address: string;
  latitude: number;
  longitude: number;
}

export interface TenantBranchCreatePayload extends TenantBranchLocaleNames {
  /** Create-only: the owning tenant is fixed at creation (A-004, FR-022). */
  tenant_id: number;
  address: TenantBranchAddressPayload;
  phone?: string | null;
  email?: string | null;
}

/**
 * Identical to create minus `tenant_id`, which has no rule in
 * `UpdateTenantBranchRequest` and no path to change after creation. The type
 * never declares it, and the service strips it from stale input besides.
 */
export type TenantBranchUpdatePayload = Omit<TenantBranchCreatePayload, 'tenant_id'>;

export interface ImportTenantBranchesPayload {
  file: File;
  chunk_size?: number;
  override?: 0 | 1;
}
