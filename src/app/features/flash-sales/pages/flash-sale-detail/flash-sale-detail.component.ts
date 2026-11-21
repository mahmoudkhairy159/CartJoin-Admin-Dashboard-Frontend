import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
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
import { finalize } from 'rxjs';
import { PermissionKey } from '@core/authorization/permission-keys';
import { FlashSaleStatus } from '@domain/enums/flash-sale-status';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { entityCommands } from '@shared/utils/entity-destinations';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { FlashSale } from '@domain/models/flash-sale.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';

import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { translationField } from '@shared/utils/translations';
import { FLASH_SALE_PERMISSIONS } from '../../flash-sales.permissions';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import { flashSaleStatusLabels, flashSaleStatusVariant } from '../flash-sale-list-view';

@Component({
  selector: 'app-flash-sale-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppImageComponent,
    ImagePreviewComponent,
    RelativeDateComponent,
    DetailSectionComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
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
    HasPermissionDirective,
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

  private readonly destroyRef = inject(DestroyRef);
  readonly permissions = FLASH_SALE_PERMISSIONS;
  readonly moderationPermission = 'flash-sales.moderate' as PermissionKey;
  readonly moderating = signal(false);
  readonly moderationMessage = signal<string | null>(null);
  readonly activeStatus = FlashSaleStatus.ACTIVE;
  readonly draftStatus = FlashSaleStatus.DRAFT;

  moderate(record: FlashSale, action: 'end' | 'cancel', reason: string): void {
    if (
      this.moderating() ||
      !this.permissionService.has(this.session.admin()?.role, this.moderationPermission)
    )
      return;
    const explanation = reason.trim();
    if (!explanation) {
      this.moderationMessage.set('flashModeration.reasonRequired');
      return;
    }
    this.moderating.set(true);
    this.moderationMessage.set(null);
    this.api
      .moderate(record.id, action, explanation)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.moderating.set(false)),
      )
      .subscribe({
        next: () => {
          this.moderationMessage.set('flashModeration.success');
          this.reload();
        },
        error: (error) => this.moderationMessage.set(error.message || 'errors.generic'),
      });
  }

  private readonly detail = createDetailPage<FlashSale>({
    route: this.route,
    fetch: (id) => this.api.show(id),
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly statusLabels = translatedComputed(() => flashSaleStatusLabels(this.i18n));
  readonly statusVariant = flashSaleStatusVariant;

  /** Product rows open the product when the admin holds the product show key. */
  readonly productRowLink = (row: FlashSaleProduct): (string | number)[] | null =>
    this.permissionService.has(this.session.admin()?.role, PRODUCT_PERMISSIONS.show)
      ? entityCommands('product', row.product_id)
      : null;

  readonly productColumns = translatedComputed<readonly DataTableColumn<FlashSaleProduct>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'product_name',
      header: this.i18n.instant('nav.products'),
      cell: (row) => row.product_name ?? (row.product_id ? '#' + row.product_id : '—'),
      reference: (row) => ({ type: 'product', id: row.product_id }),
    },
    {
      key: 'variant_id',
      header: this.i18n.instant('relationships.variant'),
      reference: (row) => ({ type: 'product', id: row.product_id }),
    },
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
}
