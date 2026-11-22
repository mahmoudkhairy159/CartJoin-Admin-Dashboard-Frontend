import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ReviewStatus } from '@domain/enums/review-status';
import { Review } from '@domain/models/review.model';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { UsersApiService } from '@features/users/services/users-api.service';

import { canHideReview, createReviewModerationAction } from '../../review-moderation-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  REVIEW_FILTER_SPEC,
  REVIEW_PAGE_SIZE,
  REVIEW_PAGE_SIZE_OPTIONS,
  ReviewFilters,
  ReviewListQuery,
} from '../../models/review-filters.model';
import {
  isHidden,
  reviewHeadline,
  reviewStars,
  reviewStatusActorKey,
  reviewStatusIcon,
} from '../../review-display.util';
import { ReviewsApiService } from '../../services/reviews-api.service';
import { REVIEW_PERMISSIONS } from '../../reviews.permissions';
import {
  reviewColumns,
  reviewFilters,
  reviewStatusLabels,
  reviewStatusVariant,
} from '../review-list-view';

/**
 * Cross-tenant review oversight. Platform staff can hide reviews and restore
 * them to the store's moderation queue.
 *
 * `title` and `body` are untrusted shopper input: both render through Angular
 * interpolation inside `<bdi dir="auto">`, never `innerHTML`.
 */
@Component({
  selector: 'app-review-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    HasPermissionDirective,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    MatTooltipModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './review-list.component.html',
  styleUrl: './review-list.component.scss',
})
export class ReviewListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(ReviewsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly usersApi = inject(UsersApiService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly moderate = createReviewModerationAction();

  readonly permissions = REVIEW_PERMISSIONS;
  readonly pageSizeOptions = REVIEW_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = REVIEW_PAGE_SIZE;
  readonly reviewStatus = ReviewStatus;

  readonly statusIcon = reviewStatusIcon;
  readonly statusVariant = reviewStatusVariant;
  readonly statusActorKey = reviewStatusActorKey;
  readonly isHidden = isHidden;
  readonly canHide = canHideReview;

  private list!: ListPageController<Review, ReviewFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<Review, ReviewFilters>(
      {
        // A Product or Customer detail page injects `{ productId }` /
        // `{ userId }` here; the scope then overrides the URL on every fetch.
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: ReviewListQuery) => this.api.listRecords(query),
        filters: REVIEW_FILTER_SPEC,
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
  }

  get query() {
    return this.list.query;
  }
  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }

  readonly columns = translatedComputed(() => reviewColumns(this.i18n, this.locale));

  readonly statusLabels = translatedComputed(() => reviewStatusLabels(this.i18n));

  /**
   * A filter whose key is fixed by an embedding detail page is hidden: the
   * parent scope is immutable, so its control would be a dead input.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return reviewFilters(this.i18n, {
      tenant: tenantPicker(this.tenantsApi),
      user: (query) => this.usersApi.listDropdown(query.search, query.per_page, query.page),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  /**
   * The owning tenant's name, for the toolbar chip that replaces the missing
   * per-row tenant column. `ReviewResource` emits no `tenant_id`, so the only
   * tenant this screen can name is the one the operator filtered to.
   */
  readonly scopedTenantName = computed(() => {
    const tenantId = this.query().tenantId;
    return tenantId === undefined ? null : (this.tenantLookup.nameFor(tenantId) ?? `#${tenantId}`);
  });

  headline(review: Review): string {
    return reviewHeadline(review, this.emptyValue());
  }

  stars(review: Review): number {
    return reviewStars(review.rating);
  }

  bodyText(review: Review): string {
    return review.body?.trim() || this.emptyValue();
  }

  emptyValue(): string {
    return this.i18n.instant('reviews.emptyValue');
  }

  /** Whole-row destination; null when the admin lacks the show permission that gates View. */
  readonly rowLinkFor = (row: Review): (string | number)[] | null =>
    this.permissionService.has(this.session.admin()?.role, this.permissions.show)
      ? ['/reviews', row.id]
      : null;

  openDetail(review: Review): void {
    void this.router.navigate(['/reviews', review.id]);
  }

  confirmHide(review: Review): void {
    this.moderate('hide', review, () => this.list.reload());
  }

  confirmRestore(review: Review): void {
    this.moderate('restore', review, () => this.list.reload());
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }
}
