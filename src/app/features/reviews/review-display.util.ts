import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { I18nService } from '@core/i18n/i18n.service';
import { ReviewStatus } from '@domain/enums/review-status';
import { Review } from '@domain/models/review.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Chip label maps and polarity, built from the **generated** enum
 * (`@domain/enums/review-status`, generated from
 * `Modules/Review/App/Enums/ReviewStatus.php`). Never hand-write a value
 * (CLAUDE.md hard rule 7).
 *
 * The resource also emits `status_label`, but that is the PHP `label()` return
 * value — a translation *key* like `review::app.review-status.hidden`, not
 * copy — so it is only ever a last-resort fallback for a status int this build
 * does not know about. Real en/ar wording is owned by the i18n catalogue.
 *
 * Lives at the feature root rather than under `pages/` so the list, the detail
 * page and any future embedder share one source (mirrors
 * `orders/order-display.util.ts`).
 */
export function reviewStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return withEnumColors(ReviewStatus, {
    [ReviewStatus.PENDING]: i18n.instant('reviews.status.pending'),
    [ReviewStatus.APPROVED]: i18n.instant('reviews.status.approved'),
    [ReviewStatus.REJECTED]: i18n.instant('reviews.status.rejected'),
    [ReviewStatus.HIDDEN]: i18n.instant('reviews.status.hidden'),
  });
}

/**
 * The distinction this whole screen exists to make visible:
 *
 * - `REJECTED (3)` is the **tenant's** moderation outcome — the storefront
 *   owner declined the review through their own portal.
 * - `HIDDEN (4)` is the **platform's** takedown — set only by
 *   `DELETE /reviews/{review}` on this surface.
 *
 * They are separate enum members precisely so the two can be told apart
 * (`ReviewStatus.php:11-14`), so they must never collapse into one chip
 * treatment. `hidden` takes the danger colour because it is the state a
 * platform operator is accountable for; `rejected` stays neutral because it is
 * someone else's decision, merely observed here. The list and detail templates
 * additionally add a distinguishing icon and an explicit "hidden by platform" /
 * "rejected by tenant" caption, so the difference survives a monochrome print
 * and colour-vision deficiency alike.
 */
export function reviewStatusVariant(status: ReviewStatus): StatusChipVariant {
  switch (status) {
    case ReviewStatus.PENDING:
      return 'warning';
    case ReviewStatus.APPROVED:
      return 'success';
    case ReviewStatus.REJECTED:
      // A tenant decision, not a platform one: orange keeps it distinct from
      // the rose HIDDEN chip that *is* the platform's own action.
      return 'caution';
    case ReviewStatus.HIDDEN:
      return 'danger';
    default:
      return 'neutral';
  }
}

/** Remix icon per status, so the two negative states differ without colour. */
export function reviewStatusIcon(status: ReviewStatus): string {
  switch (status) {
    case ReviewStatus.PENDING:
      return 'ri-time-line';
    case ReviewStatus.APPROVED:
      return 'ri-check-double-line';
    case ReviewStatus.REJECTED:
      return 'ri-close-circle-line';
    case ReviewStatus.HIDDEN:
      return 'ri-eye-off-line';
    default:
      return 'ri-question-line';
  }
}

/**
 * Who owns the current state — the caption that keeps `rejected` and `hidden`
 * textually distinct, not merely differently coloured. Returns `null` for the
 * two states nobody has acted on yet.
 */
export function reviewStatusActorKey(status: ReviewStatus): string | null {
  switch (status) {
    case ReviewStatus.REJECTED:
      return 'reviews.statusActor.tenant';
    case ReviewStatus.HIDDEN:
      return 'reviews.statusActor.platform';
    default:
      return null;
  }
}

/** `true` once the platform takedown has already been applied. */
export function isHidden(review: Review): boolean {
  return review.status === ReviewStatus.HIDDEN;
}

/**
 * A review may have a null `title` (the column is nullable), so the list needs
 * a readable stand-in. Falls back to the body's first line, then to `#id` —
 * never to an empty cell, and never to markup.
 */
export function reviewHeadline(review: Review, dash: string): string {
  const title = review.title?.trim();
  if (title) {
    return title;
  }

  const firstLine = review.body?.trim().split(/\r?\n/, 1)[0]?.trim();
  if (firstLine) {
    return firstLine.length > 80 ? `${firstLine.slice(0, 80)}…` : firstLine;
  }

  return dash;
}

/**
 * A 1–5 star reading for assistive technology and narrow layouts.
 * `rating` is a `tinyInteger`; anything outside 1–5 would be data corruption,
 * so it is clamped for display rather than trusted into a `repeat()`.
 */
export function reviewStars(rating: number): number {
  if (!Number.isFinite(rating)) {
    return 0;
  }
  return Math.min(5, Math.max(0, Math.round(rating)));
}
