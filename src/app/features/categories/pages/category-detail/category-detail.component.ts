import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Category } from '@domain/models/category.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';

import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { createResourceActions } from '@shared/utils/resource-actions';
import { translationField } from '@shared/utils/translations';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { CATEGORY_PERMISSIONS } from '../../categories.permissions';
import { CategoriesApiService } from '../../services/categories-api.service';
import { categoryStatusLabels } from '../category-list-view';

@Component({
  selector: 'app-category-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppImageComponent,
    ImagePreviewComponent,
    RelativeDateComponent,
    DetailSectionComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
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
  templateUrl: './category-detail.component.html',
  styleUrl: './category-detail.component.scss',
})
export class CategoryDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  readonly relatedTabs = computed(() => relatedDetailTabs('category', this.record()?.id));
  private readonly api = inject(CategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly tenantLookup = inject(TenantLookup);

  readonly permissions = CATEGORY_PERMISSIONS;
  private readonly actions = createResourceActions({
    i18nPrefix: 'categories',
    mutations: {
      destroy: (id) => this.api.destroy(id),
      toggleActive: (id) => this.api.toggleActive(id),
    },
  });

  private readonly detail = createDetailPage<Category>({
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

  readonly togglingId = this.actions.togglingId;
  readonly statusLabels = translatedComputed(() => categoryStatusLabels(this.i18n));

  readonly tenantName = computed(() => {
    const current = this.record();
    if (!current) {
      return null;
    }
    return current.tenant?.name ?? this.tenantLookup.nameFor(current.tenant_id) ?? null;
  });

  backToList(): void {
    void this.router.navigate(['/categories']);
  }

  treeLink(_record: Category): (string | number)[] {
    return ['/categories/tree'];
  }

  editLink(record: Category): (string | number)[] {
    return ['/categories', record.id, 'edit'];
  }

  toggleActive(record: Category): void {
    this.actions.toggleActive(
      { id: record.id, label: record.name, is_active: record.is_active },
      {
        onSuccess: () => this.reload(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  confirmDelete(record: Category): void {
    this.actions.confirmDelete(
      { id: record.id, label: record.name, is_active: record.is_active },
      {
        onSuccess: () => this.backToList(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  translation(
    record: Category,
    locale: 'en' | 'ar',
    field: 'name' | 'slug' | 'description' | 'meta_title' | 'meta_description',
  ): string {
    return translationField(record.translations, locale, field) || '—';
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.detail.markNotFound();
      return true;
    }
    return false;
  }
}
