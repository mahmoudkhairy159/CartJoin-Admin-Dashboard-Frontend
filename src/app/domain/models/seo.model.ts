import { SeoRedirectType } from '@domain/enums/seo-redirect-type';
import { SeoEntityTypeSlug } from '@features/seo/models/seo-entity-type.map';

/**
 * `Modules/Seo/App/Http/Resources/Admin/Seo/SeoRedirectResource.php:17-28` —
 * every field the admin guard exposes, and nothing else.
 *
 * Two things about this resource break repo-wide assumptions:
 *
 * - **`type` is the HTTP status code itself**, `301 | 302`, not a 1-based
 *   ordinal (`Modules/Seo/App/Enums/SeoRedirectType.php:15-18`, a documented
 *   deliberate exception at `:8-14`). Any "enum value − 1 = index" helper is
 *   wrong here; use the generated `SeoRedirectType` union.
 * - **`is_active` is a real JSON boolean**, cast in the resource
 *   (`SeoRedirectResource.php:24`) even though the column is an
 *   `unsignedTinyInteger` and the model declares no boolean cast. Do not run
 *   the shared `0|1 → boolean` DTO converter over it.
 *
 * `type`/`type_label` are nullable only because the resource null-safes the
 * cast (`$this->type?->value`); the column is `NOT NULL DEFAULT 301`.
 */
export interface SeoRedirect {
  id: number;
  /** No nested tenant object is serialised — resolve the name via `TenantLookup`. */
  tenant_id: number;
  from_path: string;
  to_path: string;
  type: SeoRedirectType | null;
  /** Server-localised, and it **embeds the numeral** — "Moved Permanently (301)". */
  type_label: string | null;
  is_active: boolean;
  /** How many times the redirect fired. The only live-traffic signal on this screen. */
  hit_count: number;
  created_at: string;
  updated_at: string;
}

/**
 * `Modules/Seo/App/Http/Resources/Admin/Seo/SeoMetaResource.php:13-25`.
 *
 * `entity_type` is the **string slug**, not the int the filter expects — see
 * `features/seo/models/seo-entity-type.map.ts`. A null `noindex` inherits
 * indexing, and the shared locale preserves overrides created before localization.
 *
 * Deliberately absent, because the admin resource does not emit them:
 * `keywords`, `og_image` and the model's appended `og_image_url`
 * (`Modules/Seo/App/Models/SeoMetaOverride.php:35-36,44`). There is no way to
 * review a tenant's OG image or keyword list from this guard.
 */
export interface SeoMeta {
  id: number;
  tenant_id: number;
  entity_type: SeoEntityTypeSlug | null;
  entity_type_label: string | null;
  /** Id inside the owning module. Not resolvable to a name from this endpoint. */
  entity_id: number;
  locale?: 'all' | 'en' | 'ar';
  title: string | null;
  description: string | null;
  /** Tenant-authored URL — always render LTR-isolated. */
  canonical_url: string | null;
  noindex: boolean | null;
  created_at: string;
  updated_at: string;
}
