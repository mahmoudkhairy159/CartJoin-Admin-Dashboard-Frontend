import { BranchAddressType } from '@domain/enums/branch-address-type';

export interface TenantBranchTranslation {
  locale: 'en' | 'ar';
  name: string;
  slug: string;
}

/** Audit attribution, eager-loaded on both list and detail. */
export interface BranchAuditActor {
  id: number;
  name: string;
  type: string;
}

/**
 * The owning tenant, embedded on every branch row. `indexWith()` eager-loads
 * the `tenant` relation and `BaseTenantBranchResource` emits it in full, so the
 * owning-tenant column (FR-012) costs no extra request.
 */
export interface BranchOwningTenant {
  id: number;
  name: string;
  slug: string;
  email: string | null;
  phone: string | null;
  image_url: string | null;
}

/**
 * A branch's address. Only `address`, `latitude` and `longitude` are accepted
 * by either branch form request — every other field is reported by the platform
 * but cannot be set from this surface (A-006), so they are display-only.
 */
export interface BranchAddress {
  id: number;
  tenant_id: number;
  branch_id: number;
  address: string;
  latitude: number;
  longitude: number;
  /** Display-only below this line — not writable from the platform admin. */
  type: BranchAddressType | null;
  label: string | null;
  phone: string | null;
  city_id: number | null;
  state_id: number | null;
  country_id: number | null;
  postal_code: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * One row of `GET /tenant-branches`.
 *
 * Both `indexSelected()` and `showSelected()` return `['id', 'tenant_id']`, so
 * the `phone`, `email`, `created_at` and `updated_at` keys the resource emits
 * serialize as `null` on every branch — on the detail view as well as the list
 * (B-001). They are omitted from the type entirely so no component can read
 * them by accident.
 *
 * Relations are unaffected by the column select: `tenant`, `address`,
 * `createdBy` and `updatedBy` are eager-loaded and arrive populated.
 */
export interface TenantBranchListItem {
  id: number;
  tenant_id: number;
  name: string;
  slug: string;
  address: BranchAddress;
  tenant: BranchOwningTenant;
  created_by: BranchAuditActor | null;
  updated_by: BranchAuditActor | null;
}

/**
 * `GET /tenant-branches/{id}`.
 *
 * Unusually, this is no richer than a list row — `showSelected()` applies the
 * same two-column restriction (B-001). The one addition is `translations`,
 * which the detail resource builds directly rather than gating behind
 * `whenLoaded()`, and which is what lets the edit form pre-fill both locale
 * names.
 */
export interface TenantBranch extends TenantBranchListItem {
  translations: TenantBranchTranslation[];
}
