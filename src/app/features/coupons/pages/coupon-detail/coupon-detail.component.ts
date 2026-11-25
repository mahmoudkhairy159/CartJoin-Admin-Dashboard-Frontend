import { formatMoney } from '@shared/utils/money-format';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { CouponDetailSummaryComponent } from './coupon-detail-summary.component';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { CATEGORY_PERMISSIONS } from '@features/categories/categories.permissions';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap, merge } from 'rxjs';

import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Coupon } from '@domain/models/coupon.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';

import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';

import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { createCouponActions } from '../../coupon-actions';
import { COUPON_PERMISSIONS } from '../../coupons.permissions';
import { CouponsApiService } from '../../services/coupons-api.service';
import { couponStatusLabels, couponTypeLabels, formatCouponValue } from '../coupon-list-view';

/**
 * Coupon detail on the shared entity-detail composition. The show response
 * carries `redemptions_count` (showWithCount), the embedded `tenant` object,
 * and `currency` for fixed-value display; the router-state count remains as
 * a fallback for older payloads.
 */
@Component({
  selector: 'app-coupon-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    DetailSectionComponent,
    TechnicalDetailsComponent,
    CouponDetailSummaryComponent,
    NgTemplateOutlet,
    EntityLabelComponent,
    EntityLinkComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    HasPermissionDirective,

    StatusChipComponent,
  ],
  templateUrl: './coupon-detail.component.html',
  styleUrl: './coupon-detail.component.scss',
})
export class CouponDetailComponent {
  readonly formatMoney = formatMoney;
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'products',
      labelKey: 'nav.products',
      icon: 'ri-shopping-bag-line',
      permission: PRODUCT_PERMISSIONS.show,
    },
    {
      id: 'categories',
      labelKey: 'nav.categories',
      icon: 'ri-node-tree',
      permission: CATEGORY_PERMISSIONS.show,
    },
  ];
  readonly relatedTabs = computed(() => relatedDetailTabs('coupon', this.record()?.id));
  private readonly api = inject(CouponsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = COUPON_PERMISSIONS;
  private readonly actions = createCouponActions({ destroy: (id) => this.api.destroy(id) });

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Coupon | null>(null);
  /** Carried from the list row when available (router state), else null. */
  readonly carriedRedemptionsCount = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => couponStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => couponTypeLabels(this.i18n));

  readonly title = computed(() => {
    const current = this.record();
    return current ? current.code : '';
  });

  readonly valueDisplay = computed(() => {
    const current = this.record();
    return current ? formatCouponValue(current) : '—';
  });

  /**
   * Restricted products with readable names. `restricted_products` rides the
   * show response's products load; when the payload carries only the raw ids,
   * each entry degrades to the shared muted-`#id` treatment.
   */
  readonly restrictedProducts = computed<readonly { id: number; name: string | null }[]>(() => {
    const current = this.record();
    if (!current) {
      return [];
    }
    return (
      current.restricted_products ?? (current.product_ids ?? []).map((id) => ({ id, name: null }))
    );
  });

  /** Categories counterpart of `restrictedProducts`. */
  readonly restrictedCategories = computed<readonly { id: number; name: string | null }[]>(() => {
    const current = this.record();
    if (!current) {
      return [];
    }
    return (
      current.restricted_categories ??
      (current.category_ids ?? []).map((id) => ({ id, name: null }))
    );
  });

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.route.paramMap
      .pipe(
        tap(() => {
          const state = this.router.getCurrentNavigation()?.extras?.state as
            { redemptionsCount?: number } | undefined;
          this.carriedRedemptionsCount.set(
            typeof state?.redemptionsCount === 'number' ? state.redemptionsCount : null,
          );
        }),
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
    void this.router.navigate(['/coupons']);
  }

  editLink(record: Coupon): (string | number)[] {
    return ['/coupons', record.id, 'edit'];
  }

  redemptionsLink(record: Coupon): (string | number)[] {
    return ['/coupons', record.id, 'redemptions'];
  }

  tenantName(record: Coupon): string {
    return (
      record.tenant?.name ?? this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`
    );
  }

  /** Show carries redemptions_count; the carried router-state value is the fallback. */
  redemptionsCount(record: Coupon): number | null {
    return record.redemptions_count ?? this.carriedRedemptionsCount();
  }

  /** ISO code of the coupon's currency, when the show response carries one. */
  currencyCode(record: Coupon): string | null {
    return record.currency?.code ?? null;
  }

  confirmDelete(record: Coupon): void {
    this.actions.confirmDelete(
      { id: record.id, code: record.code },
      {
        onSuccess: () => this.backToList(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  translation(record: Coupon, locale: 'en' | 'ar', field: 'name' | 'description' | 'slug'): string {
    return translationField(record.translations, locale, field) || '—';
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.status.set('not-found');
      return true;
    }
    return false;
  }

  private load(id: number) {
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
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
