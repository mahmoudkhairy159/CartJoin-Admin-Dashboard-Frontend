import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap, merge } from 'rxjs';

import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ReviewStatus } from '@domain/enums/review-status';
import { Review, ReviewImage, ReviewResponse } from '@domain/models/review.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';

import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { EntityType } from '@shared/utils/entity-destinations';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import {
  actorLabelText,
  responderDestination as resolveResponderDestination,
} from '../../review-response.util';
import {
  isHidden,
  reviewHeadline,
  reviewStars,
  reviewStatusActorKey,
  reviewStatusIcon,
  reviewStatusLabels,
  reviewStatusVariant,
} from '../../review-display.util';
import { ReviewsApiService } from '../../services/reviews-api.service';
import { REVIEW_PERMISSIONS } from '../../reviews.permissions';

/**
 * One review, read-only apart from the platform hide.
 *
 * `GET /reviews/{review}` (`Admin/ReviewController.php:51-63`) returns a single
 * `ReviewResource` with `images` and `responses` eager-loaded
 * (`->load(['images', 'responses'])`). Both collections render **exactly as the
 * endpoint supplies them** — complete, unpaginated, and with no mutation
 * control of any kind, because the module publishes no image or response route
 * on the admin guard.
 *
 * **There are no related list tabs.** A "reviews by this reviewer" or "…on this
 * product" tab would need a *child* list scoped by this record, but a review has
 * no children on this surface; `images[]` and `responses[]` arrive complete
 * inside the show response and are rendered directly rather than simulated as
 * paginated tables (CLAUDE.md relationship-navigation). The tabs that do exist
 * are Overview plus the two embedded collections, so the page keeps the shared
 * horizontal `app-detail-tabs` chrome starting with Overview.
 *
 * An unknown id is a 404 — `findGlobal()` returning null then
 * `abort(404, …)` (`Admin/ReviewController.php:53-57`). 404 renders the
 * not-found state and never signs the operator out (CLAUDE.md hard rule 3);
 * a 403 is toasted by the confirm pipeline and likewise never ends the session.
 */
@Component({
  selector: 'app-review-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppImageComponent,
    ImagePreviewComponent,
    AlertComponent,
    RelativeDateComponent,
    DetailSectionComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    TranslatePipe,
    HasPermissionDirective,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    EntityLinkComponent,
    InfoCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './review-detail.component.html',
  styleUrl: './review-detail.component.scss',
})
export class ReviewDetailComponent {
  private readonly api = inject(ReviewsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly confirm = createConfirmAction();

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = REVIEW_PERMISSIONS;
  readonly reviewStatus = ReviewStatus;

  readonly statusIcon = reviewStatusIcon;
  readonly statusVariant = reviewStatusVariant;
  readonly statusActorKey = reviewStatusActorKey;
  readonly isHidden = isHidden;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Review | null>(null);

  /** Keep the failed URL so a refreshed signed URL can be tried again. */
  private readonly brokenImages = signal<ReadonlyMap<number, string>>(new Map());

  readonly statusLabels = translatedComputed(() => reviewStatusLabels(this.i18n));

  readonly title = translatedComputed(() => {
    const current = this.record();
    return current ? reviewHeadline(current, this.i18n.instant('reviews.untitled')) : '';
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    return current ? `#${current.id}` : '';
  });

  readonly images = computed<readonly ReviewImage[]>(() => this.record()?.images ?? []);
  readonly responses = computed<readonly ReviewResponse[]>(() => this.record()?.responses ?? []);

  /**
   * Overview first, then one tab per embedded collection. Counts come from the
   * arrays themselves — the show response carries them complete, so the number
   * is exact rather than a page total.
   */
  readonly tabs = translatedComputed<readonly DetailTabDescriptor[]>(() => [
    {
      id: 'overview',
      labelKey: 'reviews.tabs.overview',
      icon: 'ri-file-text-line',
      permission: REVIEW_PERMISSIONS.show,
    },
    {
      id: 'images',
      labelKey: 'reviews.tabs.images',
      icon: 'ri-image-line',
      permission: REVIEW_PERMISSIONS.show,
      count: this.images().length,
    },
    {
      id: 'responses',
      labelKey: 'reviews.tabs.responses',
      icon: 'ri-reply-line',
      permission: REVIEW_PERMISSIONS.show,
      count: this.responses().length,
    },
  ]);

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            this.status.set('not-found');
            this.refreshing.set(false);
            this.record.set(null);
            return EMPTY;
          }

          return merge(this.reloadRequest, dashboardLanguageChanges).pipe(
            startWith(undefined),
            switchMap(() => this.load(id)),
          );
        }),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.reloadRequest.next();
  }

  backToList(): void {
    void this.router.navigate(['/reviews']);
  }

  stars(review: Review): number {
    return reviewStars(review.rating);
  }

  bodyText(review: Review): string {
    return review.body?.trim() || this.emptyValue();
  }

  titleText(review: Review): string {
    return review.title?.trim() || this.emptyValue();
  }

  /** Humanized morph alias for a reply's author; never routed from blindly. */
  responderLabel(response: ReviewResponse): string {
    return actorLabelText(this.i18n, response.replier_type, response.replier_id);
  }

  /** `null` for a morph kind with no implemented, guarded detail route. */
  responderDestination(response: ReviewResponse): EntityType | null {
    return resolveResponderDestination(response.replier_type);
  }

  responseBody(response: ReviewResponse): string {
    return response.body?.trim() || this.emptyValue();
  }

  imageUrl(image: ReviewImage): string | null {
    const path = image.path && /^https?:\/\//i.test(image.path) ? image.path : null;
    const url = image.url || path;
    return url === this.brokenImages().get(image.id) ? null : url;
  }

  onImageError(id: number, url: string): void {
    this.brokenImages.update((current) => new Map(current).set(id, url));
  }

  emptyValue(): string {
    return this.i18n.instant('reviews.emptyValue');
  }

  /**
   * The one write. Same copy as the list, including the fact that no admin
   * un-hide endpoint exists (`Modules/Review/config/acl.php` grants exactly
   * `reviews.show` and `reviews.reject`).
   *
   * The 200 body is the updated resource, so the record is replaced from it
   * immediately — the page stays on this review and its chip flips to `hidden`.
   * A 404 mid-flight (the row vanished between load and action) becomes the
   * not-found state rather than a toast, and never a sign-out.
   */
  confirmHide(review: Review): void {
    this.confirm.run(
      {
        title: 'reviews.hide.title',
        body: 'reviews.hide.prompt',
        bodyParams: { id: review.id },
        confirmLabel: 'reviews.actions.hide',
        destructive: true,
      },
      () =>
        this.api
          .hide(review.id)
          .pipe(tap((updated) => this.record.set(updated ?? this.hiddenFallback(review)))),
      {
        success: 'reviews.hide.success',
        onError: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.record.set(null);
            return true;
          }
          return false;
        },
      },
    );
  }

  private hiddenFallback(review: Review): Review {
    return { ...review, status: ReviewStatus.HIDDEN };
  }

  private load(id: number) {
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.brokenImages.set(new Map());
      this.status.set('loading');
    }

    return this.api.show(id).pipe(
      tap((record) => {
        if (!record) {
          this.status.set('not-found');
          this.record.set(null);
          this.refreshing.set(false);
          return;
        }
        this.record.set(record);
        this.status.set('ready');
        this.refreshing.set(false);
      }),
      catchError((error: ApiError) => {
        this.refreshing.set(false);
        // `findGlobal` + `abort(404, …)` for an unknown id. 404 is "not found",
        // never a session error — the operator is never signed out.
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.record.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        if (!isRefresh) {
          this.status.set('error');
        }
        return of(undefined);
      }),
    );
  }
}
