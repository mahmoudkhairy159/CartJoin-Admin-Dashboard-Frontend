import { BranchAddressType } from '@domain/enums/branch-address-type';
import { TranslationMap } from '@shared/utils/translations';

export interface BranchWorkingHours {
  day: number;
  opens_at: string;
  closes_at: string;
}

export interface BranchLifecyclePreview {
  status: number;
  status_label: string;
  can_archive: boolean;
  can_delete: boolean;
  allowed_transitions: { status: number; label: string }[];
  dependencies: Record<string, number | boolean>;
}

export interface BranchLifecycleChange {
  status: number;
  reason: string;
  is_default?: true;
  is_pickup_point: boolean;
  working_hours: BranchWorkingHours[];
}

/** One locale's branch text. Keyed by locale in {@link TenantBranchTranslations}. */
interface TenantBranchTranslationFields {
  name: string | null;
  slug: string | null;
}

/**
 * `{"en": {"name": …, "slug": …}, "ar": {…}}`.
 *
 * A locale-keyed **object**, not a list — this is what Astrotomic's
 * `getTranslationsArray()` emits and what every branch resource returns. Read
 * it with `translationField()`, never `Array.find`.
 */
type TenantBranchTranslations = TranslationMap<TenantBranchTranslationFields>;

/** One locale's address text. */
interface BranchAddressTranslationFields {
  address: string | null;
}

type BranchAddressTranslations = TranslationMap<BranchAddressTranslationFields>;

/** Audit attribution, eager-loaded on both list and detail. */
interface BranchAuditActor {
  id: number;
  name: string;
  type: string;
}

/**
 * The owning tenant, embedded on every branch row. `indexWith()` eager-loads
 * the `tenant` relation and `BaseTenantBranchResource` emits it in full, so the
 * owning-tenant column (FR-012) costs no extra request.
 */
interface BranchOwningTenant {
  id: number;
  name: string;
  slug: string;
  email: string | null;
  phone: string | null;
  image_url: string | null;
}

/**
 * A branch's address.
 *
 * `address` is translatable. The top-level field carries the value resolved for
 * the request locale, while `translations` carries every locale for editing.
 * The complete metadata payload is writable, and eager-loaded country, state,
 * and city relations arrive as nested resources for display.
 */
interface BranchAddressGeo {
  id: number;
  name: string;
}

interface BranchAddress {
  id: number;
  tenant_id: number;
  branch_id: number;
  /** Current-locale value; may be null before any translation is saved. */
  address: string | null;
  /**
   * `DECIMAL(10,7)` — serialised as a **string** by Laravel's `decimal:7` cast
   * (`"30.0131000"`, trailing zeros and all), exactly like money. Typing these
   * as `number` is what silently broke the map: `google.maps.Map` rejects a
   * string `lat`/`lng` without throwing and simply renders no tiles. Coerce at
   * the point of use.
   */
  latitude: string | null;
  longitude: string | null;
  translations: BranchAddressTranslations;
  type: BranchAddressType | null;
  type_label: string | null;
  phone: string | null;
  city_id: number | null;
  state_id: number | null;
  country_id: number | null;
  city?: BranchAddressGeo | null;
  state?: BranchAddressGeo | null;
  country?: BranchAddressGeo | null;
  postal_code: string | null;
  created_at: string;
  updated_at: string;
}

/** Admin branch resources include audit dates; older payloads may omit them. */
export interface TenantBranchListItem {
  id: number;
  status?: number;
  status_label?: string;
  is_default?: boolean;
  is_pickup_point?: boolean | 0 | 1;
  working_hours?: BranchWorkingHours[];
  tenant_id: number;
  name: string;
  slug: string;
  address: BranchAddress | null;
  tenant: BranchOwningTenant;
  translations: TenantBranchTranslations;
  created_at?: string | null;
  updated_at?: string | null;
  created_by: BranchAuditActor | null;
  updated_by: BranchAuditActor | null;
}

/** Detail uses the same resource fields as the index. */
export type TenantBranch = TenantBranchListItem;
