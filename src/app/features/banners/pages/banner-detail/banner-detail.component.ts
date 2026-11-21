import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Banner } from '@domain/models/banner.model';
import { BannerPlacement } from '@domain/enums/banner-placement';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';

import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { createResourceActions } from '@shared/utils/resource-actions';
import { translationField } from '@shared/utils/translations';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { BANNER_PERMISSIONS } from '../../banners.permissions';
import { BannersApiService } from '../../services/banners-api.service';
import {
  bannerModerationFlag,
  bannerPlacementLabels,
  bannerStatusLabels,
  bannerTitle,
} from '../banner-list-view';

@Component({
  selector: 'app-banner-detail',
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
    HasPermissionDirective,
    StatusChipComponent,
  ],
  templateUrl: './banner-detail.component.html',
  styleUrl: './banner-detail.component.scss',
})
export class BannerDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly api = inject(BannersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly tenantLookup = inject(TenantLookup);

  readonly permissions = BANNER_PERMISSIONS;
  private readonly actions = createResourceActions({
    i18nPrefix: 'banners',
    mutations: {
      destroy: (id) => this.api.destroy(id),
      toggleActive: (id) => this.api.toggleActive(id),
    },
  });

  private readonly detail = createDetailPage<Banner>({
    route: this.route,
    fetch: (id) => this.api.show(id),
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;
  readonly reload = this.detail.reload;
  readonly togglingId = this.actions.togglingId;
  readonly moderationFlag = bannerModerationFlag;
  readonly statusLabels = translatedComputed(() => bannerStatusLabels(this.i18n));
  readonly placementLabels = translatedComputed(() => bannerPlacementLabels(this.i18n));

  readonly tenantName = computed(() => {
    const current = this.record();
    return current ? (this.tenantLookup.nameFor(current.tenant_id) ?? null) : null;
  });

  backToList(): void {
    void this.router.navigate(['/banners']);
  }

  editLink(record: Banner): (string | number)[] {
    return ['/banners', record.id, 'edit'];
  }

  toggleActive(record: Banner): void {
    this.actions.toggleActive(this.actionTarget(record), {
      onSuccess: () => this.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  confirmDelete(record: Banner): void {
    this.actions.confirmDelete(this.actionTarget(record), {
      onSuccess: () => this.backToList(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  title(record: Banner): string | null {
    return bannerTitle(record, this.i18n.language());
  }

  private actionTarget(record: Banner) {
    return {
      id: record.id,
      label: this.title(record),
      is_active: this.moderationFlag(record),
    };
  }

  translation(
    record: Banner,
    locale: 'en' | 'ar',
    field: 'title' | 'subtitle' | 'description' | 'slug',
  ): string {
    return translationField(record.translations, locale, field) || '—';
  }

  /**
   * Explicit `| null` return: a stale frontend can meet a backend placement
   * outside its generated enum, where the finite-key record lookup is
   * `undefined` at runtime despite typing as `string`.
   */
  placementLabel(placement: BannerPlacement): string | null {
    return this.placementLabels()[placement] ?? null;
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.detail.markNotFound();
      return true;
    }
    return false;
  }
}
