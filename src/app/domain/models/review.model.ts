import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { ReviewStatus } from '@domain/enums/review-status';

export interface ReviewImage {
  id: number;
  /** Stored object path, used as a fallback for older API responses. */
  path: string | null;
  /** Temporary URL for the original review image. */
  url?: string | null;
  variants?: readonly ImageSource[];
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
 * Replies are read-only on the platform admin surface.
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

export interface ReviewModerationEvent {
  action: string;
  previous_status: number | null;
  status: number | null;
  actor_type: string | null;
  actor_id: number | null;
  reason: string | null;
  revision: number;
  created_at: string | null;
}

export interface Review {
  id: number;
  revision: number;
  moderation_history?: readonly ReviewModerationEvent[];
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
