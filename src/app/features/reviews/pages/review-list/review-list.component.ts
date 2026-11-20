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
import { tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ReviewStatus } from '@domain/enums/review-status';
import { Review } from '@domain/models/review.model';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { UsersApiService } from '@features/users/services/users-api.service';

import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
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
 * Cross-tenant product-review oversight: a read-mostly stream with exactly one
 * write — the platform **hide**.
 *
 * The backend surface is three routes
 * (`Modules/Review/routes/admin-api.php:17-21`), and the screen is shaped by
 * what is *absent* from them:
 *
 * - **No approve, no reject-as-tenant.** Approval/rejection is tenant-owned;
 *   `Admin\ReviewController` exposes no such action (the tenant guard's
 *   `RejectReviewRequest` belongs to `tenant-api`). The platform holds a
 *   visibility veto and nothing else.
 * - **No edit, no response authoring, no image mutation.** There is no POST and
 *   no PUT on this guard at all.
 * - **No bulk moderation.** `destroy` takes a single `{review}` id.
 * - **No export.** The Review module publishes no export route of either C4
 *   pattern.
 * - **No sort control.** `ReviewRepository::listGlobal()` pins `->latest()`
 *   (`ReviewRepository.php:160-162`), so `sortableColumns` is never bound and
 *   `sortBy`/`sortDirection` never leave the browser.
 *
 * **The hide keeps the row.** `DELETE /reviews/{review}` returns 200 with the
 * updated resource whose status is `HIDDEN (4)`
 * (`Admin/ReviewController.php:77-82`), so the row is patched in place from the
 * response and the list is reloaded — it is never spliced out. Nothing here is
 * deleted, and there is no admin un-hide endpoint, so the confirm dialog says
 * so.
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
  private readonly confirm = createConfirmAction();

  readonly permissions = REVIEW_PERMISSIONS;
  readonly pageSizeOptions = REVIEW_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = REVIEW_PAGE_SIZE;
  readonly reviewStatus = ReviewStatus;

  readonly statusIcon = reviewStatusIcon;
  readonly statusVariant = reviewStatusVariant;
  readonly statusActorKey = reviewStatusActorKey;
  readonly isHidden = isHidden;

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

  /**
   * The single write on this surface.
   *
   * The dialog body has to carry two facts the operator cannot recover
   * elsewhere: the review disappears from the storefront, and **no admin
   * un-hide endpoint exists** — the reversal is tenant-side only (the admin ACL
   * has exactly `reviews.show` and `reviews.reject`,
   * `Modules/Review/config/acl.php:7-16`).
   *
   * On success the response *is* the updated review, so the row is patched from
   * it before the reload — the row stays on screen and visibly flips to
   * `hidden`, rather than vanishing and leaving the operator unsure what
   * happened. `reload()` then reconciles paging and any concurrent change.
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
          // The 200 body is the authoritative post-hide resource. Patch from it
          // rather than assuming `HIDDEN`; fall back to the known transition
          // only if the envelope somehow carried no data.
          .pipe(tap((updated) => this.patchRow(review.id, updated))),
      {
        success: 'reviews.hide.success',
        onSuccess: () => this.list.reload(),
      },
    );
  }

  /**
   * Replaces one row in place. The row is **never** removed: `hide()` is a
   * status transition, and a review that vanished from the list after a
   * takedown would read as a deletion the backend did not perform.
   */
  private patchRow(id: number, updated: Review | undefined): void {
    const current = this.list.page();
    if (!current) {
      return;
    }

    this.list.page.set({
      ...current,
      items: current.items.map((row) =>
        row.id === id ? (updated ?? { ...row, status: ReviewStatus.HIDDEN }) : row,
      ),
    });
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
