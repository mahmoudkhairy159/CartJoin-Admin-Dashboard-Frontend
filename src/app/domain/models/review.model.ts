import { ReviewStatus } from '@domain/enums/review-status';

/**
 * `Modules/Review/App/Http/Resources/User/Review/ReviewImageResource.php:12-19`
 * — four keys, no alt text, no dimensions.
 *
 * `path` is the stored object path exactly as the column holds it. The resource
 * applies **no** URL accessor (unlike, say, `image_url` elsewhere), so it may be
 * a bare key rather than a browsable URL — the detail page renders it inside a
 * plain `<img>` with a broken-image fallback rather than pretending it always
 * resolves.
 */
export interface ReviewImage {
  id: number;
  path: string | null;
  sort_order: number;
  created_at: string | null;
}

/**
 * `Modules/Review/App/Http/Resources/User/Review/ReviewResponseResource.php:12-21`
 * — a tenant/vendor reply to a review.
 *
 * `replier_type` is a raw polymorphic morph string and `body` is free text
 * authored by a tenant or vendor operator: both are untrusted for rendering
 * purposes and must go through interpolation, never `innerHTML`.
 *
 * The platform admin surface has **no** response route of any kind (the Review
 * module's `admin-api.php` has exactly three routes), so these are read-only
 * here — no authoring, no editing, no deletion.
 */
export interface ReviewResponse {
  id: number;
  review_id: number;
  /** Raw morph alias (e.g. `tenant_admin`, `vendor_admin`); never route from it blindly. */
  replier_type: string | null;
  replier_id: number | null;
  body: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `Modules/Review/App/Http/Resources/User/Review/ReviewResource.php:13-28` —
 * the complete field set. The platform-admin controller reuses this
 * **User-namespace** resource verbatim
 * (`Admin/ReviewController.php:14-15`), so nothing admin-specific is added.
 *
 * Two consequences worth stating loudly, both verified against the resource:
 *
 * - **There is no `tenant_id` and no embedded tenant object.** The column
 *   exists on the table (`create_reviews_table.php:14-15`) and `?tenantId=` is
 *   a working filter (`ReviewFilter::tenantId()`), but the resource never emits
 *   it. A per-row owning-tenant column is therefore impossible on this screen;
 *   the tenant scope is communicated through the active filter instead
 *   (REVIEW-OPEN-1).
 * - **There is no rejection/hide reason.** `ReviewModerationService::transition()`
 *   comments that the schema has no `rejection_reason` column, so no reason
 *   field can be displayed or captured.
 *
 * `images`/`responses` are `whenLoaded` and only the show route eager-loads
 * them (`Admin/ReviewController.php:60`), so they are absent on list rows.
 */
export interface Review {
  id: number;
  /**
   * Soft reference — `reviews.product_id` has no FK constraint
   * (`Review.php:63-71`), so the product may no longer exist.
   */
  product_id: number;
  user_id: number;
  /**
   * Display-only `whenLoaded` references — the admin list AND show endpoints
   * eager-load `product.translations`/`user` (`ReviewRepository::listGlobal`
   * and the show controller), so both responses carry readable names; absent
   * (null) for a soft-deleted product or a pre-refresh payload.
   */
  product_name?: string | null;
  user_name?: string | null;
  /** `tinyInteger('rating')`, 1–5, cast to `integer` on the model. */
  rating: number;
  /**
   * Shopper-authored, nullable (`$table->string('title')->nullable()`).
   * Untrusted: interpolate inside `<bdi dir="auto">`, never `innerHTML`.
   */
  title: string | null;
  /** Shopper-authored `text` column, nullable. Same rendering rule as `title`. */
  body: string | null;
  /** Int-backed `ReviewStatus`; `4 = HIDDEN` is the platform takedown state. */
  status: ReviewStatus;
  /**
   * The PHP `label()` return value — a **translation key**, not copy
   * (`ReviewStatus.php:16-24`). Real en/ar text is owned by the frontend i18n
   * catalogue; this is a last-resort fallback only.
   */
  status_label: string | null;
  /** `(bool)` cast in the resource over a `unsignedTinyInteger` column — a real boolean. */
  is_verified_purchase: boolean;
  /** `(int)` cast in the resource. */
  helpful_count: number;
  /** Present on `GET /reviews/{review}` only (`whenLoaded('images')`). */
  images?: readonly ReviewImage[];
  /** Present on `GET /reviews/{review}` only (`whenLoaded('responses')`). */
  responses?: readonly ReviewResponse[];
  created_at: string | null;
  updated_at: string | null;
}
