/**
 * Pure presentation helpers for the storefront-settings viewer. Kept out of the
 * component so the security-critical bits (what may become an `src`, what may
 * become an `href`) are directly unit-testable without a fixture.
 */

/** The three asset accessors on `StorefrontSettingsResource:31-33`. */
export type StorefrontAssetKey = 'favicon_url' | 'logo_url' | 'og_default_image_url';

export const STOREFRONT_ASSET_KEYS: readonly StorefrontAssetKey[] = [
  'logo_url',
  'favicon_url',
  'og_default_image_url',
];

/**
 * Window, in milliseconds, in which a `updated_at` timestamp is treated as
 * "this row was almost certainly created by the request we just made".
 *
 * This is a *hint*, not a fact, and the UI labels it as one. It exists because
 * `StorefrontSettingsService::get()` upserts a default row for any positive
 * tenant id (`App/Services/StorefrontSettingsService.php:27-36`), so a 200 can
 * mean either "here are the tenant's settings" or "there were none, so we made
 * some". The response carries nothing that distinguishes the two — no
 * `created_at`, no `tenant_id` — and `updated_at ≈ request time` is the only
 * tell available.
 */
export const STOREFRONT_UPSERT_HINT_WINDOW_MS = 60_000;

/**
 * Returns the URL only when it is safe to hand to an `img[src]` / `a[href]`.
 *
 * The `*_url` values are produced by `UploadFileTrait::getFileUrl()` over a
 * database-stored path (`App/Models/StorefrontSettings.php:60-73`); nothing in
 * the model, the resource or a FormRequest constrains the scheme on the way in,
 * and this dashboard displays *other tenants'* data. So the rule here is an
 * allow-list, not a deny-list: absolute `http:`/`https:`, or a same-origin root
 * relative path. Everything else — `javascript:`, `data:`, `vbscript:`,
 * `file:`, protocol-relative `//evil.example`, or anything unparseable —
 * returns `null` and the caller renders the unavailable-asset fallback instead.
 */
export function safeAssetUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }

  const value = raw.trim();
  if (value === '') {
    return null;
  }

  // Protocol-relative URLs inherit the page scheme and point off-origin; they
  // are also the classic way to slip past a naive "starts with /" check.
  if (value.startsWith('//')) {
    return null;
  }

  if (value.startsWith('/')) {
    return value;
  }

  try {
    // A base is required so a bare relative path parses; it is never used for
    // an absolute URL, which is the only kind that can reach the checks below.
    const parsed = new URL(value, 'https://storefront-settings.invalid/');
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    // A relative value that resolved against the sentinel base is not an
    // absolute URL and must not be presented as one.
    return parsed.origin === 'https://storefront-settings.invalid' ? null : value;
  } catch {
    return null;
  }
}

/**
 * True when `updated_at` sits within {@link STOREFRONT_UPSERT_HINT_WINDOW_MS}
 * of the moment the request went out — see the constant for why this is a hint.
 */
export function looksJustUpserted(
  updatedAt: string | null | undefined,
  requestedAtMs: number,
): boolean {
  if (!updatedAt) {
    return false;
  }

  const parsed = Date.parse(updatedAt);
  if (Number.isNaN(parsed)) {
    return false;
  }

  return Math.abs(parsed - requestedAtMs) <= STOREFRONT_UPSERT_HINT_WINDOW_MS;
}

/** `?tenant=` → a usable tenant id, or `null` for anything the backend would 422. */
export function parseTenantQueryParam(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined || raw.trim() === '') {
    return null;
  }

  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}
