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
import { Brand } from '@domain/models/brand.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';

import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { createResourceActions } from '@shared/utils/resource-actions';
import { translationField } from '@shared/utils/translations';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { BRAND_PERMISSIONS } from '../../brands.permissions';
import { BrandsApiService } from '../../services/brands-api.service';
import { brandStatusLabels } from '../brand-list-view';

@Component({
  selector: 'app-brand-detail',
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
  templateUrl: './brand-detail.component.html',
  styleUrl: './brand-detail.component.scss',
})
export class BrandDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  readonly relatedTabs = computed(() => relatedDetailTabs('brand', this.record()?.id));
  private readonly api = inject(BrandsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly tenantLookup = inject(TenantLookup);

  readonly permissions = BRAND_PERMISSIONS;
  private readonly actions = createResourceActions({
    i18nPrefix: 'brands',
    mutations: {
      destroy: (id) => this.api.destroy(id),
      toggleActive: (id) => this.api.toggleActive(id),
    },
  });

  private readonly detail = createDetailPage<Brand>({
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
  readonly statusLabels = translatedComputed(() => brandStatusLabels(this.i18n));

  /** Owning tenant name resolved client-side — `tenant` never arrives. */
  readonly tenantName = computed(() => {
    const current = this.record();
    return current ? (this.tenantLookup.nameFor(current.tenant_id) ?? null) : null;
  });

  backToList(): void {
    void this.router.navigate(['/brands']);
  }

  editLink(record: Brand): (string | number)[] {
    return ['/brands', record.id, 'edit'];
  }

  toggleActive(record: Brand): void {
    this.actions.toggleActive(
      { id: record.id, label: record.name, is_active: record.is_active },
      {
        onSuccess: () => this.reload(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  confirmDelete(record: Brand): void {
    this.actions.confirmDelete(
      { id: record.id, label: record.name, is_active: record.is_active },
      {
        onSuccess: () => this.backToList(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  translation(record: Brand, locale: 'en' | 'ar', field: 'name' | 'slug' | 'description'): string {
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
