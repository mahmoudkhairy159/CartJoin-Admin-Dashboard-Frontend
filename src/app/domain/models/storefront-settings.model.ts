/**
 * `Modules/Storefront/App/Http/Resources/Admin/Storefront/StorefrontSettingsResource.php:21-36`
 * — typed key-for-key off the resource, which is the *only* contract for this
 * surface. Notes on the shape, all verified in source:
 *
 * - **`tenant_id` is deliberately absent** (resource docblock `:11-13`). The
 *   platform admin knows the tenant from the `?tenant_id=` query it sent, never
 *   from the body, so the viewer labels the record from the dropdown selection.
 * - **The three flags are real booleans**, not the usual `0|1` tinyints: the
 *   resource casts each with `(bool)` on the way out (`:22`, `:25`, `:27`)
 *   even though the columns are `unsignedTinyInteger`
 *   (`Database/Migrations/2026_06_20_301400_create_storefront_settings_table.php:17,21,24`).
 * - **`social_links` and `home_config` are untyped JSON.** The model casts both
 *   to `array` (`App/Models/StorefrontSettings.php:44-47`) and no Resource,
 *   FormRequest or enum constrains their keys on this guard, so `unknown` is
 *   the honest type — they render through the schema-free `app-json-viewer`.
 * - **`custom_css` is tenant-authored CSS** (`longText`, migration `:31`).
 *   It is inert display text here and nothing else — see the viewer component.
 * - The `*_url` fields are model accessors over stored file keys
 *   (`App/Models/StorefrontSettings.php:60-73`); each is `null` when no file is
 *   set, and the scheme is not guaranteed, so the viewer validates it before
 *   binding an `src`.
 * - `updated_at` is an ISO-8601 string or `null` (`:35`).
 */
export interface StorefrontSettings {
  guest_checkout_enabled?: boolean;
  announcement_bar_enabled: boolean;
  announcement_bar_text: string | null;
  announcement_bar_url: string | null;
  maintenance_mode: boolean;
  maintenance_message: string | null;
  cookie_consent_enabled: boolean;
  footer_copyright_text: string | null;
  social_links: unknown;
  custom_css: string | null;
  favicon_url: string | null;
  logo_url: string | null;
  og_default_image_url: string | null;
  home_config: unknown;
  updated_at: string | null;
}
