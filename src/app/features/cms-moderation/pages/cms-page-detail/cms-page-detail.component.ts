import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { CmsStorefrontPreviewComponent } from '../../components/cms-storefront-preview/cms-storefront-preview.component';
import { CmsHistoryComponent } from '../../components/cms-history/cms-history.component';
import { CmsPublicationStateComponent } from '../../components/cms-publication-state/cms-publication-state.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { CmsPage, CmsPageTranslationFields } from '@domain/models/cms.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ContentViewerComponent } from '@shared/components/content-viewer/content-viewer.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { translationField } from '@shared/utils/translations';
import { createCmsModerationAction } from '../../cms-moderation.actions';
import { CMS_PAGE_PERMISSIONS } from '../../cms-moderation.permissions';
import { CmsPagesApiService } from '../../services/cms-pages-api.service';
import { CMS_OVERVIEW_TAB, cmsLocaleTabs, localeDirection } from '../cms-detail-view';
import { cmsPageStatusLabels, cmsPageStatusVariant } from '../cms-list-view';

/**
 * One tenant-authored CMS page, read-only plus the single moderate action.
 *
 * **No related tabs.** The repo's relationship-navigation rules require a
 * related list tab for every implemented resource with a verified parent
 * filter — and the Cms module has none. Nothing in
 * `Modules/Cms/App/Filters/*.php` accepts a `cmsPageId`, and no other module's
 * filter accepts one either, so a "menus linking to this page" tab would have
 * to be built on a query parameter that does not exist. Recorded as an open
 * question in the feature doc instead of shipped as a guess.
 *
 * **No edit, delete, publish, restore or upload.** All five need a write route.
 * The route file's own comment (`:13-16`) explains why there is none.
 *
 * The moderate button hides once `status === ARCHIVED` as a courtesy: the call
 * is idempotent either way, because `moderateArchive()` passes `force: true`
 * and `transitionStatus()` short-circuits an unchanged status
 * (`CmsPageService.php:110-114,138-141`).
 */
@Component({
  selector: 'app-cms-page-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppImageComponent,
    ImagePreviewComponent,
    CmsHistoryComponent,
    CmsStorefrontPreviewComponent,
    CmsPublicationStateComponent,
    RelativeDateComponent,
    SummaryStripComponent,
    NgTemplateOutlet,
    TranslatePipe,
    ActionButtonComponent,
    ContentViewerComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    InfoCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './cms-page-detail.component.html',
  styleUrl: '../cms-detail.scss',
})
export class CmsPageDetailComponent {
  private readonly api = inject(CmsPagesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly tenantLookup = inject(TenantLookup);
  /** The operator's UI locale — used only for the ambient-locale content card. */
  readonly uiLocale = this.i18n.language;

  readonly permissions = CMS_PAGE_PERMISSIONS;
  readonly statusVariant = cmsPageStatusVariant;
  readonly publishedStatus = CmsPageStatus.PUBLISHED;
  readonly direction = localeDirection;

  private readonly detail = createDetailPage<CmsPage>({
    route: this.route,
    fetch: (id) => this.api.show(id),
    // Pre-controller behavior: a failed refresh replaces the visible record
    // with the error state instead of keeping stale content.
    errorReplacesContent: true,
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  private readonly moderation = createCmsModerationAction(
    (id, reason) => this.api.moderate(id, reason),
    (id, reason) => this.api.release(id, reason),
  );
  readonly moderatingId = this.moderation.moderatingId;

  readonly statusLabels = translatedComputed(() => cmsPageStatusLabels(this.i18n));

  /** Overview first, then one tab per locale the payload actually carries. */
  readonly tabs = computed(() => [CMS_OVERVIEW_TAB, ...cmsLocaleTabs(this.record()?.translations)]);

  backToList(): void {
    void this.router.navigate(['/cms/pages']);
  }

  tenantName(record: CmsPage): string {
    return this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`;
  }

  /** One stored translation field; `''` when that locale has no row. */
  field(locale: string, key: keyof CmsPageTranslationFields & string): string {
    return translationField(this.record()?.translations, locale, key);
  }

  confirmRelease(record: CmsPage): void {
    this.moderation.confirmRelease(
      'page',
      { id: record.id, label: record.title ?? record.slug },
      {
        onSuccess: () => this.reload(),
      },
    );
  }

  canModerate(record: CmsPage): boolean {
    if (record.moderation_held_at) return false;
    return record.status !== CmsPageStatus.ARCHIVED;
  }

  confirmModerate(record: CmsPage): void {
    this.moderation.confirmModerate(
      'page',
      { id: record.id, label: record.title },
      {
        // Re-fetch. The moderate response is message-only, so the resulting
        // status can only be learned by asking again (Constraint 4).
        onSuccess: () => this.reload(),
        onError: (error) => this.handleModerateNotFound(error),
      },
    );
  }

  emptyValue(): string {
    return this.i18n.instant('cms.emptyValue');
  }

  private handleModerateNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.detail.markNotFound();
      return true;
    }
    return false;
  }
}
