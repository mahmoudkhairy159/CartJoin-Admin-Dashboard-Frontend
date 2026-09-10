import { TranslationMap } from '@shared/utils/translations';

/**
 * `BrandTranslation` fields — `Modules/Brand/App/Models/Brand.php`
 * `$translatedAttributes`. The slug is **server-generated** by
 * eloquent-sluggable and never accepted from the client (it appears in
 * `translations` on read only).
 */
export interface BrandTranslationFields {
  name: string | null;
  slug: string | null;
  description: string | null;
}

export type BrandTranslations = TranslationMap<BrandTranslationFields>;

/**
 * One row shape for list **and** detail — both resolve to `BrandResource`.
 * `tenant {id, name, code}` is eager-loaded on both surfaces since the
 * 2026-09-10 backend pass (BRAND-OPEN-2 closed); `created_by`/`updated_by`
 * remain declared-but-unloaded. `updated_at` serialises `null` on list rows
 * (the index `select()` omits it).
 */
export interface BrandTenantRef {
  id: number;
  name: string | null;
  code: string | null;
}

export interface Brand {
  id: number;
  /** Current-locale projection; bind forms from `translations` instead. */
  name: string | null;
  slug: string | null;
  description: string | null;
  image_url: string | null;
  website_url: string | null;
  sort_order: number | null;
  tenant_id: number;
  tenant?: BrandTenantRef | null;
  /** Raw S3 storage key — never render as a URL (signed `image_url` exists). */
  image?: string | null;
  is_active: 0 | 1;
  /** ISO-8601 with offset (`toISO8601String()`); `null` on list rows. */
  updated_at: string | null;
  created_at: string | null;
  translations?: BrandTranslations;
}

export interface BrandDropdownOption {
  id: number;
  name: string;
  image_url: string | null;
}

export interface BrandLocalePayload {
  name: string;
  description?: string | null;
  // NEVER a slug key — server-generated (brands.md Constraint 3).
}

/**
 * `tenant_id` is required on create (admin surface, plan §5.1) and absent on
 * update — `UpdateBrandRequest` has no rule for it, so a client-supplied
 * value would be silently dropped, not rejected.
 */
export interface BrandCreatePayload {
  en: BrandLocalePayload;
  ar: BrandLocalePayload;
  tenant_id: number;
  website_url?: string | null;
  sort_order?: number | null;
  is_active: 0 | 1;
  image?: File;
}

export type BrandUpdatePayload = Omit<BrandCreatePayload, 'tenant_id'>;
