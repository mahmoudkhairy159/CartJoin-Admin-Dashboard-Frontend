import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ReviewStatus } from '@domain/enums/review-status';
import { Review } from '@domain/models/review.model';
import { filter, switchMap } from 'rxjs';
import {
  PlatformReviewAction,
  ReviewModerationDialogComponent,
} from './review-moderation-dialog.component';
import { ReviewsApiService } from './services/reviews-api.service';

export function canHideReview(review: Review): boolean {
  return (
    review.status === ReviewStatus.PENDING ||
    review.status === ReviewStatus.APPROVED ||
    review.status === ReviewStatus.REJECTED
  );
}

export function createReviewModerationAction() {
  const api = inject(ReviewsApiService);
  const dialog = inject(MatDialog);
  const destroyRef = inject(DestroyRef);
  const toast = inject(ToastService);

  return (
    action: PlatformReviewAction,
    review: Review,
    refresh: (status?: number) => void,
  ): void => {
    const allowed =
      action === 'hide' ? canHideReview(review) : review.status === ReviewStatus.HIDDEN;
    if (!Number.isInteger(review.revision) || !allowed) return;

    dialog
      .open<ReviewModerationDialogComponent, PlatformReviewAction, string>(
        ReviewModerationDialogComponent,
        { data: action, panelClass: 'app-dialog-panel' },
      )
      .afterClosed()
      .pipe(
        filter(
          (reason): reason is string => typeof reason === 'string' && reason.trim().length > 0,
        ),
        switchMap((reason) =>
          api[action](review.id, { expected_revision: review.revision, reason }),
        ),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe({
        next: () => {
          toast.success(`reviews.${action}.success`);
          refresh();
        },
        error: (error: ApiError) => {
          if (error.statusCode === 409 || error.statusCode === 404) refresh(error.statusCode);
          toast.error(error.message || 'errors.generic');
        },
      });
  };
}
