import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, finalize, of, startWith, switchMap, tap } from 'rxjs';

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
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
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
    LocalDateTimePipe,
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

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = NAVIGATION_MENU_PERMISSIONS;
  readonly direction = localeDirection;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<NavigationMenu | null>(null);

  private readonly moderation = createCmsModerationAction((id) => this.api.moderate(id));
  readonly moderatingId = this.moderation.moderatingId;

  readonly statusLabels = translatedComputed(() => activeStatusLabels(this.i18n));
  readonly linkTypeLabels = translatedComputed(() => navigationLinkTypeLabels(this.i18n));

  readonly tabs = computed(() => [CMS_OVERVIEW_TAB, ...cmsLocaleTabs(this.record()?.translations)]);

  /** Surfaced as a summary line so a long tree does not hide the finding. */
  readonly brokenLinkCount = computed(
    () => (this.record()?.items ?? []).filter(isBrokenMenuLink).length,
  );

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
    void this.router.navigate(['/cms/navigation-menus']);
  }

  tenantName(record: NavigationMenu): string {
    return this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`;
  }

  field(locale: string, key: keyof NavigationMenuTranslationFields & string): string {
    return translationField(this.record()?.translations, locale, key);
  }

  /** Courtesy: the controller's `if ($menu->is_active)` makes this a no-op. */
  canModerate(record: NavigationMenu): boolean {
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
          return;
        }
        this.record.set(record);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.record.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        this.status.set('error');
        return of(undefined);
      }),
      finalize(() => this.refreshing.set(false)),
    );
  }

  private handleModerateNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.status.set('not-found');
      this.record.set(null);
      return true;
    }
    return false;
  }
}
