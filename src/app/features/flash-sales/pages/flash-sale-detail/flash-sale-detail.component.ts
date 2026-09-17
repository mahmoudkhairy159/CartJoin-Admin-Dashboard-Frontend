import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import {
  DataTableComponent,
  DataTableColumn,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { FlashSaleProduct } from '@domain/models/flash-sale.model';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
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
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { entityCommands } from '@shared/utils/entity-destinations';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { FlashSale } from '@domain/models/flash-sale.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { FLASH_SALE_PERMISSIONS } from '../../flash-sales.permissions';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import { flashSaleStatusLabels, flashSaleStatusVariant } from '../flash-sale-list-view';

@Component({
  selector: 'app-flash-sale-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DataTableComponent,
    EmptyStateComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityLinkComponent,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    HasPermissionDirective,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  templateUrl: './flash-sale-detail.component.html',
  styleUrl: './flash-sale-detail.component.scss',
})
export class FlashSaleDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'products',
      labelKey: 'nav.products',
      icon: 'ri-shopping-bag-line',
      permission: PRODUCT_PERMISSIONS.show,
    },
  ];
  private readonly api = inject(FlashSalesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = FLASH_SALE_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<FlashSale | null>(null);
  readonly statusLabels = translatedComputed(() => flashSaleStatusLabels(this.i18n));
  readonly statusVariant = flashSaleStatusVariant;

  /** Product rows open the product when the admin holds the product show key. */
  readonly productRowLink = (row: FlashSaleProduct): (string | number)[] | null =>
    this.permissionService.has(this.session.admin()?.role, PRODUCT_PERMISSIONS.show)
      ? entityCommands('product', row.product_id)
      : null;

  readonly productColumns = translatedComputed<readonly DataTableColumn<FlashSaleProduct>[]>(() => [
    {
      key: 'product_name',
      header: this.i18n.instant('nav.products'),
      cell: (row) => row.product_name ?? (row.product_id ? '#' + row.product_id : '—'),
      reference: (row) => ({ type: 'product', id: row.product_id }),
    },
    { key: 'variant_id', header: this.i18n.instant('relationships.variant') },
    { key: 'sale_price', header: this.i18n.instant('relationships.salePrice') },
    { key: 'stock_limit', header: this.i18n.instant('relationships.stockLimit') },
    { key: 'sold_count', header: this.i18n.instant('relationships.soldCount') },
  ]);
  readonly productPage = computed(() => {
    const items = this.record()?.products ?? [];
    return {
      items,
      pagination: {
        total: items.length,
        per_page: Math.max(items.length, 1),
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    };
  });

  readonly tenantLabel = computed(() => {
    const current = this.record();
    return current ? (current.tenant?.name ?? `#${current.tenant_id}`) : null;
  });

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

          return this.reloadRequest.pipe(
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
    void this.router.navigate(['/flash-sales']);
  }

  editLink(record: FlashSale): (string | number)[] {
    return ['/flash-sales', record.id, 'edit'];
  }

  translation(
    record: FlashSale,
    locale: 'en' | 'ar',
    field: 'name' | 'description' | 'slug',
  ): string {
    return translationField(record.translations, locale, field) || '—';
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
