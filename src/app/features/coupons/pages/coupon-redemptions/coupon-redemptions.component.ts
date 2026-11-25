import { formatMoney } from '@shared/utils/money-format';
import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
  signal,
} from '@angular/core';
import { tap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { CouponRedemption } from '@domain/models/coupon.model';
import { CouponRedemptionStatus } from '@domain/enums/coupon-redemption-status';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime, LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { ListPageController } from '@shared/utils/list-page';
import { PageStatus } from '@shared/utils/page-status';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { numericRouteId } from '@shared/utils/route-params';
import { COUPON_PERMISSIONS } from '../../coupons.permissions';
import {
  COUPON_REDEMPTION_FILTER_SPEC,
  CouponRedemptionFilters,
  CouponRedemptionListQuery,
} from '../../models/coupon-redemption-filters.model';
import { CouponsApiService } from '../../services/coupons-api.service';

/**
 * Redemption history for one coupon. Independently permission-guarded by
 * `coupons.redemptions.show`. Backend-ordered newest-first, NOT sortable, so
 * no sort control and no sortable headers.
 */
@Component({
  selector: 'app-coupon-redemptions',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    FilterBarComponent,

    LoadingBlockComponent,
    NotFoundStateComponent,
    StatusChipComponent,
    LocalDateTimePipe,
  ],
  templateUrl: './coupon-redemptions.component.html',
  styleUrl: './coupon-redemptions.component.scss',
})
export class CouponRedemptionsComponent implements OnInit {
  readonly formatMoney = formatMoney;
  /**
   * Present only when the coupon detail page mounts this as its Redemptions
   * tab. That host already resolved and rendered the coupon, so the embedded
   * copy skips the duplicate `show` request and the standalone page chrome
   * (coupon code badge, back-to-coupon button pointing at the current page).
   */
  readonly embedded = inject(RELATED_LIST_SCOPE, { optional: true }) !== null;
  private readonly api = inject(CouponsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = COUPON_PERMISSIONS;

  /** Coupon lookup state — the list page links here by id. */
  readonly couponStatus = signal<PageStatus>('loading');
  readonly couponError = signal('errors.generic');
  readonly couponCode = signal<string | null>(null);
  readonly couponId = signal<number | null>(null);

  private list!: ListPageController<CouponRedemption, CouponRedemptionFilters>;

  ngOnInit(): void {
    const id = numericRouteId(this.route.snapshot.paramMap.get('id'));
    this.couponId.set(id);

    if (id === null) {
      this.couponStatus.set('not-found');
      return;
    }

    if (this.embedded) {
      this.couponStatus.set('ready');
    } else {
      this.loadCoupon(id);
    }

    this.list = new ListPageController<CouponRedemption, CouponRedemptionFilters>(
      {
        fetch: (query: CouponRedemptionListQuery) =>
          this.api.listRedemptions(id, query).pipe(
            tap({
              error: (error: ApiError) => {
                if (this.embedded && error.statusCode === 404) {
                  this.couponStatus.set('not-found');
                }
              },
            }),
          ),
        filters: COUPON_REDEMPTION_FILTER_SPEC,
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

  readonly statusLabels = translatedComputed(() =>
    withEnumColors(CouponRedemptionStatus, {
      [CouponRedemptionStatus.PENDING]: this.i18n.instant('coupons.redemptions.status.pending'),
      [CouponRedemptionStatus.CONFIRMED]: this.i18n.instant('coupons.redemptions.status.confirmed'),
      [CouponRedemptionStatus.RELEASED]: this.i18n.instant('coupons.redemptions.status.released'),
    }),
  );

  /** String-backed enum, so the chip cannot derive a tone: pending amber, confirmed green, released gray. */
  statusVariant(status: CouponRedemption['status'] | null | undefined): StatusChipVariant {
    switch (status) {
      case CouponRedemptionStatus.PENDING:
        return 'warning';
      case CouponRedemptionStatus.CONFIRMED:
        return 'neutral';
      case CouponRedemptionStatus.RELEASED:
        return 'muted';
      default:
        return 'neutral';
    }
  }

  readonly columns = translatedComputed(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' as const },
    { key: 'created_at', header: this.i18n.instant('coupons.redemptions.columns.createdAt') },
    {
      reference: (row: CouponRedemption) => ({ type: 'user' as const, id: row.user_id }),
      key: 'user_id',
      referenceName: (row: CouponRedemption) =>
        row.user_id === null
          ? this.i18n.instant('coupons.redemptions.noUser')
          : row.user?.name?.trim() || row.user?.email?.trim() || null,
      header: this.i18n.instant('coupons.redemptions.columns.user'),
    },
    {
      key: 'order_id',
      header: this.i18n.instant('coupons.redemptions.columns.purchase'),
    },
    {
      key: 'discount_amount',
      header: this.i18n.instant('coupons.redemptions.columns.discountAmount'),
      align: 'end' as const,
    },
    { key: 'status', header: this.i18n.instant('coupons.redemptions.columns.status') },
    {
      key: 'confirmed_at',
      header: this.i18n.instant('coupons.redemptions.columns.confirmedAt'),
    },
  ]);

  readonly filterDefinitions = translatedComputed(() => [
    {
      kind: 'text' as const,
      key: 'userId',
      label: this.i18n.instant('coupons.redemptions.filters.userId'),
      dir: 'ltr' as const,
    },
    {
      kind: 'text' as const,
      key: 'orderId',
      label: this.i18n.instant('coupons.redemptions.filters.orderId'),
      dir: 'ltr' as const,
    },
    {
      key: 'status',
      label: this.i18n.instant('coupons.redemptions.filters.status'),
      options: [
        {
          label: this.i18n.instant('coupons.redemptions.status.pending'),
          value: CouponRedemptionStatus.PENDING,
        },
        {
          label: this.i18n.instant('coupons.redemptions.status.confirmed'),
          value: CouponRedemptionStatus.CONFIRMED,
        },
        {
          label: this.i18n.instant('coupons.redemptions.status.released'),
          value: CouponRedemptionStatus.RELEASED,
        },
      ],
    },
    {
      kind: 'text' as const,
      key: 'amountRange',
      label: this.i18n.instant('coupons.redemptions.filters.amountRange'),
      placeholder: this.i18n.instant('coupons.filters.rangePlaceholder'),
      dir: 'ltr' as const,
    },
    {
      kind: 'text' as const,
      key: 'dateRange',
      label: this.i18n.instant('coupons.redemptions.filters.dateRange'),
      placeholder: this.i18n.instant('coupons.filters.dateRangePlaceholder'),
      dir: 'ltr' as const,
    },
  ]);

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  private loadCoupon(id: number): void {
    this.couponStatus.set('loading');
    this.api
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (coupon) => {
          if (!coupon) {
            this.couponStatus.set('not-found');
            return;
          }
          this.couponCode.set(coupon.code);
          this.couponStatus.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.couponStatus.set('not-found');
            return;
          }
          this.couponError.set(error.message || 'errors.generic');
          this.couponStatus.set('error');
        },
      });
  }

  retryCoupon(): void {
    const id = this.couponId();
    if (id !== null) this.loadCoupon(id);
  }

  retry(): void {
    this.list.retry();
  }

  backToCoupon(): (string | number)[] {
    return ['/coupons', this.couponId() ?? ''];
  }

  backToList(): void {
    void this.router.navigate(['/coupons']);
  }

  formatCreatedAt(row: CouponRedemption): string {
    return row.created_at
      ? formatBackendUtcDateTime(row.created_at, this.locale, 'medium', '—')
      : '—';
  }

  formatConfirmedAt(row: CouponRedemption): string {
    return row.confirmed_at
      ? formatBackendUtcDateTime(row.confirmed_at, this.locale, 'medium', '—')
      : '—';
  }

  formatReleasedAt(row: CouponRedemption): string {
    return row.released_at
      ? formatBackendUtcDateTime(row.released_at, this.locale, 'medium', '—')
      : '—';
  }
}
