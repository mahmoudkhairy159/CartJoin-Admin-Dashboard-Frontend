import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import {
  DataTableComponent,
  DataTableColumn,
} from '@shared/components/data-table/data-table.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ChangeDetectionStrategy, Component, HostListener, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Product, ProductVariantSummary } from '@domain/models/product.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';

import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { translationField } from '@shared/utils/translations';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { PRODUCT_PERMISSIONS } from '../../products.permissions';
import { ProductsApiService } from '../../services/products-api.service';
import { productStatusLabels, productStatusVariant, productTypeLabels } from '../product-list-view';
import { ProductReviewComponent } from './product-review/product-review.component';
import { ProductReviewDraftStore } from '../../services/product-review-draft.store';
import { ProductStatus } from '@domain/enums/product-status';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppImageComponent,
    ImagePreviewComponent,
    RelativeDateComponent,
    DetailSectionComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityLinkComponent,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityLabelComponent,
    HasPermissionDirective,
    StatusChipComponent,
    UserInfoComponent,
    DataTableComponent,
    DataTableCellDirective,
    ProductReviewComponent,
  ],
  templateUrl: './product-detail.component.html',
  providers: [ProductReviewDraftStore],
  styleUrl: './product-detail.component.scss',
})
export class ProductDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'publication-review',
      labelKey: 'productReview.title',
      icon: 'ri-file-list-3-line',
      permission: PRODUCT_PERMISSIONS.show,
    },
    { id: 'variants', labelKey: 'products.detail.variants', icon: 'ri-stack-line' },
  ];
  private readonly api = inject(ProductsApiService);
  private readonly reviewDraft = inject(ProductReviewDraftStore);

  hasUnsavedChanges(): boolean {
    return this.reviewDraft.hasDraft();
  }

  @HostListener('window:beforeunload', ['$event'])
  protectPendingReview(event: BeforeUnloadEvent): void {
    if (!this.hasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = '';
  }
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly confirm = createConfirmAction();
  readonly productStatus = ProductStatus;

  unpublish(product: Product): void {
    this.confirm.run(
      {
        title: 'productReview.withdrawTitle',
        body: 'productReview.withdrawPrompt',
        confirmLabel: 'productReview.withdraw',
        destructive: true,
      },
      () => this.api.unpublish(product.id),
      { success: 'productReview.saved', onSuccess: () => this.reload() },
    );
  }

  readonly permissions = PRODUCT_PERMISSIONS;

  private readonly detail = createDetailPage<Product>({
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

  /** Orders / inventory / reviews scoped to this product (registry-verified filters). */
  readonly relatedTabs = computed(() => relatedDetailTabs('product', this.record()?.id));
  readonly statusLabels = translatedComputed(() => productStatusLabels(this.i18n));
  /** Simple Active/Inactive pair for the variant matrix chips. */
  readonly activeLabels = translatedComputed(() => ({
    0: this.i18n.instant('products.variantStatus.inactive'),
    1: this.i18n.instant('products.variantStatus.active'),
  }));
  /** Variant matrix rendered through the shared data-table (Tagus styling). */
  readonly variantColumns = translatedComputed<readonly DataTableColumn<ProductVariantSummary>[]>(
    () => [
      { key: 'id', header: this.i18n.instant('table.columns.id') },
      { key: 'image', header: this.i18n.instant('imagePreview.column') },
      { key: 'sku', header: this.i18n.instant('products.variantColumns.sku') },
      { key: 'name', header: this.i18n.instant('products.variantColumns.name') },
      {
        key: 'price',
        header: this.i18n.instant('products.variantColumns.price'),
        cell: (row) => row.price ?? '—',
        align: 'end',
      },
      {
        key: 'compare_at_price',
        header: this.i18n.instant('products.variantColumns.compareAtPrice'),
        cell: (row) => row.compare_at_price ?? '—',
        align: 'end',
      },
      {
        key: 'cost_price',
        header: this.i18n.instant('products.variantColumns.costPrice'),
        cell: (row) => row.cost_price ?? '—',
        align: 'end',
      },
      {
        key: 'weight',
        header: this.i18n.instant('products.variantColumns.weight'),
        cell: (row) => row.weight ?? '—',
        align: 'end',
      },
      {
        key: 'sort_order',
        header: this.i18n.instant('products.variantColumns.sortOrder'),
        cell: (row) => row.sort_order ?? '—',
        align: 'end',
      },
      { key: 'is_active', header: this.i18n.instant('products.variantColumns.status') },
    ],
  );
  readonly variantRows = computed(() =>
    (this.record()?.variants ?? []).map((v) => ({
      ...v,
      price: v.price ?? '—',
      compare_at_price: v.compare_at_price ?? '—',
      status: this.i18n.instant(
        v.is_active ? 'products.variantStatus.active' : 'products.variantStatus.inactive',
      ),
    })),
  );
  /**
   * Readable variant name: the translation name when authored, otherwise the
   * SKU-derived fallback — never a bare "—".
   */
  variantDisplayName(variant: ProductVariantSummary): string {
    return variant.name?.trim() || variant.sku || `#${variant.id}`;
  }
  /** Whole-row click target: the owning product (variants have no own page). */
  readonly variantRowLink = () => ['/products', this.record()?.id ?? 0];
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
}
