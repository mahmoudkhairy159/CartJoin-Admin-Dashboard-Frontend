/** `{locale}.name` — one entry per supported locale, mirrored from StoreTenantBranchRequest. */
export interface TenantBranchLocaleNames {
  en: { name: string };
  ar: { name: string };
}

/** One locale's writable address text, per `ValidatesBranchAddress`. */
export interface TenantBranchAddressLocaleFields {
  address: string;
  label: string | null;
}

/**
 * The address object either branch form request accepts.
 *
 * `address` and `label` are translatable and arrive nested under a locale key;
 * the coordinates are language-independent and stay flat. The platform reports
 * several more address fields (type, phone, city, state, country, postal code)
 * but accepts none of them from this surface (A-006), so they are absent here.
 */
export interface TenantBranchAddressPayload extends Record<string, unknown> {
  en: TenantBranchAddressLocaleFields;
  ar: TenantBranchAddressLocaleFields;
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
 *
 * `phone` and `email` are **optional** here on purpose. The platform never
 * returns them (B-001), so the edit form cannot show the operator what is
 * stored; sending `null` for a field they never saw would silently erase it.
 * The mapper omits both keys unless the operator actually typed in them, and
 * Laravel's `update()` leaves an absent key untouched.
 */
export type TenantBranchUpdatePayload = Omit<TenantBranchCreatePayload, 'tenant_id'>;
