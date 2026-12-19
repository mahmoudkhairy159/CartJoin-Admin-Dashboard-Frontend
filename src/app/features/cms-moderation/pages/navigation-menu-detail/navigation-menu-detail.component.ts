import { CmsStorefrontPreviewComponent } from '../../components/cms-storefront-preview/cms-storefront-preview.component';
import { CmsHistoryComponent } from '../../components/cms-history/cms-history.component';
import { CmsPublicationStateComponent } from '../../components/cms-publication-state/cms-publication-state.component';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { NavigationMenu, NavigationMenuTranslationFields } from '@domain/models/cms.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
import {
  MenuItemTreeComponent,
  isBrokenMenuLink,
} from '../../components/menu-item-tree/menu-item-tree.component';
import { createCmsModerationAction } from '../../cms-moderation.actions';
import { NAVIGATION_MENU_PERMISSIONS } from '../../cms-moderation.permissions';
import { NavigationMenusApiService } from '../../services/navigation-menus-api.service';
import { CMS_OVERVIEW_TAB, cmsLocaleTabs, localeDirection } from '../cms-detail-view';
import { activeStatusLabels, navigationLinkTypeLabels } from '../cms-list-view';

/**
 * One tenant-authored navigation menu, read-only plus the single moderate
 * action.
 *
 * This is the **only** screen in the feature where `link_target` is worth
 * showing. `NavigationMenuController::show()` is hand-written precisely so it
 * can run `resolveItemTargets($menu)` before serialising
 * (`NavigationMenuController.php:79-95`); the inherited `index()` never does.
 * Consequently a `null` `link_target` on *this* payload, for an item whose
 * `link_type` is `CMS_PAGE` or `CATEGORY`, is a real signal — the linked entity
 * has been deleted (`NavigationMenuItemResource.php:12-17`) — and is badged as
 * a broken link rather than left as an empty cell.
 *
 * **No related tabs**, for the same reason as the page detail: no module's
 * filter accepts a `navigationMenuId`, so a related list would need an endpoint
 * that does not exist.
 *
 * **No item CRUD, no reorder, no edit, no delete.** The admin guard exposes
 * nine routes and none of them writes.
 */
@Component({
  selector: 'app-navigation-menu-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmsHistoryComponent,
    CmsStorefrontPreviewComponent,
    CmsPublicationStateComponent,
    BidiTranslateComponent,
    RelativeDateComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    NgTemplateOutlet,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    InfoCardComponent,
    MenuItemTreeComponent,
    StatusChipComponent,
  ],
  templateUrl: './navigation-menu-detail.component.html',
  styleUrl: '../cms-detail.scss',
})
export class NavigationMenuDetailComponent {
  private readonly api = inject(NavigationMenusApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly tenantLookup = inject(TenantLookup);

  readonly permissions = NAVIGATION_MENU_PERMISSIONS;
  readonly direction = localeDirection;

  private readonly detail = createDetailPage<NavigationMenu>({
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

  readonly statusLabels = translatedComputed(() => activeStatusLabels(this.i18n));
  readonly linkTypeLabels = translatedComputed(() => navigationLinkTypeLabels(this.i18n));

  readonly tabs = computed(() => [CMS_OVERVIEW_TAB, ...cmsLocaleTabs(this.record()?.translations)]);

  /** Surfaced as a summary line so a long tree does not hide the finding. */
  readonly brokenLinkCount = computed(
    () => (this.record()?.items ?? []).filter(isBrokenMenuLink).length,
  );

  backToList(): void {
    void this.router.navigate(['/cms/navigation-menus']);
  }

  tenantName(record: NavigationMenu): string {
    return this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`;
  }

  field(locale: string, key: keyof NavigationMenuTranslationFields & string): string {
    return translationField(this.record()?.translations, locale, key);
  }

  /** Courtesy: the controller's `if ($menu->is_active)` makes this a no-op. */
  confirmRelease(record: NavigationMenu): void {
    this.moderation.confirmRelease(
      'menu',
      { id: record.id, label: record.name ?? record.location },
      {
        onSuccess: () => this.reload(),
      },
    );
  }

  canModerate(record: NavigationMenu): boolean {
    if (record.moderation_held_at) return false;
    return record.is_active === 1;
  }

  confirmModerate(record: NavigationMenu): void {
    this.moderation.confirmModerate(
      'menu',
      { id: record.id, label: record.name },
      {
        // Message-only response + a non-atomic read-then-toggle server side:
        // re-fetching is the only way to know what actually happened.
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
