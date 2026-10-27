import { RelatedIdsTableComponent } from '@shared/components/related-ids-table/related-ids-table.component';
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
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Product } from '@domain/models/product.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { PRODUCT_PERMISSIONS } from '../../products.permissions';
import { ProductsApiService } from '../../services/products-api.service';
import { productStatusLabels, productStatusVariant, productTypeLabels } from '../product-list-view';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelatedIdsTableComponent,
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
  templateUrl: './product-detail.component.html',
  styleUrl: './product-detail.component.scss',
})
export class ProductDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly api = inject(ProductsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = PRODUCT_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Product | null>(null);
  /** Orders / inventory / reviews scoped to this product (registry-verified filters). */
  readonly relatedTabs = computed(() => relatedDetailTabs('product', this.record()?.id));
  readonly statusLabels = translatedComputed(() => productStatusLabels(this.i18n));
  /** Simple Active/Inactive pair for the variant matrix chips. */
  readonly activeLabels = translatedComputed(() => ({
    0: this.i18n.instant('products.variantStatus.inactive'),
    1: this.i18n.instant('products.variantStatus.active'),
  }));
  readonly statusVariant = productStatusVariant;
  readonly typeLabels = translatedComputed(() => productTypeLabels(this.i18n));

  readonly tenantLabel = computed(() => {
    const current = this.record();
    if (!current) {
      return null;
    }
    return current.tenant
      ? `${current.tenant.name} (${current.tenant.code})`
      : `#${current.tenant_id}`;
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
    void this.router.navigate(['/products']);
  }

  editLink(record: Product): (string | number)[] {
    return ['/products', record.id, 'edit'];
  }

  translation(
    record: Product,
    locale: 'en' | 'ar',
    field: 'name' | 'slug' | 'description',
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
