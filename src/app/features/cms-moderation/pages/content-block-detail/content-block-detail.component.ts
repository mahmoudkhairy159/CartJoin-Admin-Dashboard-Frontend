import { CmsStorefrontPreviewComponent } from '../../components/cms-storefront-preview/cms-storefront-preview.component';
import { CmsHistoryComponent } from '../../components/cms-history/cms-history.component';
import { CmsPublicationStateComponent } from '../../components/cms-publication-state/cms-publication-state.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ContentBlockType } from '@domain/enums/content-block-type';
import { ContentBlock } from '@domain/models/cms.model';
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
import { CONTENT_BLOCK_PERMISSIONS } from '../../cms-moderation.permissions';
import { ContentBlocksApiService } from '../../services/content-blocks-api.service';
import { CMS_OVERVIEW_TAB, cmsLocaleTabs } from '../cms-detail-view';
import { activeStatusLabels, contentBlockTypeLabels } from '../cms-list-view';

/**
 * One tenant-authored content block, read-only plus the single moderate action.
 *
 * The body is the whole point of the screen and it is the most hostile input on
 * this surface: an `HTML` block is raw tenant markup, and even a `TEXT` block's
 * `type` is only a hint the tenant set. `app-content-viewer` therefore escapes
 * unconditionally, defaults to raw source, and puts the optional preview in a
 * fully sandboxed frame.
 *
 * **No related tabs** — no filter anywhere in the backend accepts a
 * `contentBlockId`. **No edit/delete/duplicate/export** — no such route.
 */
@Component({
  selector: 'app-content-block-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
  templateUrl: './content-block-detail.component.html',
  styleUrl: '../cms-detail.scss',
})
export class ContentBlockDetailComponent {
  private readonly api = inject(ContentBlocksApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly tenantLookup = inject(TenantLookup);
  readonly uiLocale = this.i18n.language;

  readonly permissions = CONTENT_BLOCK_PERMISSIONS;

  private readonly detail = createDetailPage<ContentBlock>({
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
  readonly imageCtaType = ContentBlockType.IMAGE_CTA;
  readonly productListType = ContentBlockType.PRODUCT_LIST;
  readonly configuredProducts = computed(() => {
    const record = this.record();
    const available = new Map((record?.products ?? []).map((product) => [product.id, product]));
    return (record?.product_ids ?? [...available.keys()]).map((id) => ({
      id,
      available: available.has(id),
      title: available.get(id)?.title,
    }));
  });

  reload(): void {
    this.detail.reload();
  }

  private readonly moderation = createCmsModerationAction(
    (id, reason) => this.api.moderate(id, reason),
    (id, reason) => this.api.release(id, reason),
  );
  readonly moderatingId = this.moderation.moderatingId;

  readonly statusLabels = translatedComputed(() => activeStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => contentBlockTypeLabels(this.i18n));

  readonly tabs = computed(() => [CMS_OVERVIEW_TAB, ...cmsLocaleTabs(this.record()?.translations)]);

  backToList(): void {
    void this.router.navigate(['/cms/content-blocks']);
  }

  tenantName(record: ContentBlock): string {
    return this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`;
  }

  /** Generated label first; the server's `type_label` is only the fallback. */
  typeLabel(record: ContentBlock): string {
    if (record.type === null || record.type === undefined) {
      return record.type_label ?? this.emptyValue();
    }
    return this.typeLabels()[record.type] ?? record.type_label ?? this.emptyValue();
  }

  /** `ContentBlock`'s only translated attribute is `content`. */
  field(locale: string): string {
    return translationField(this.record()?.translations, locale, 'content');
  }

  confirmRelease(record: ContentBlock): void {
    this.moderation.confirmRelease(
      'block',
      { id: record.id, label: record.key },
      {
        onSuccess: () => this.reload(),
      },
    );
  }

  canModerate(record: ContentBlock): boolean {
    if (record.moderation_held_at) return false;
    return record.is_active === 1;
  }

  confirmModerate(record: ContentBlock): void {
    this.moderation.confirmModerate(
      'block',
      { id: record.id, label: record.key },
      {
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
