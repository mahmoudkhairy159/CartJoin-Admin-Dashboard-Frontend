import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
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
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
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
    LocalDateTimePipe,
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
  readonly uiLocale = inject(LOCALE_ID);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = CMS_PAGE_PERMISSIONS;
  readonly statusVariant = cmsPageStatusVariant;
  readonly direction = localeDirection;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<CmsPage | null>(null);

  private readonly moderation = createCmsModerationAction((id) => this.api.moderate(id));
  readonly moderatingId = this.moderation.moderatingId;

  readonly statusLabels = translatedComputed(() => cmsPageStatusLabels(this.i18n));

  /** Overview first, then one tab per locale the payload actually carries. */
  readonly tabs = computed(() => [CMS_OVERVIEW_TAB, ...cmsLocaleTabs(this.record()?.translations)]);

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
    void this.router.navigate(['/cms/pages']);
  }

  tenantName(record: CmsPage): string {
    return this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`;
  }

  /** One stored translation field; `''` when that locale has no row. */
  field(locale: string, key: keyof CmsPageTranslationFields & string): string {
    return translationField(this.record()?.translations, locale, key);
  }

  canModerate(record: CmsPage): boolean {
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
        // 404 means "not found", never a session error (CLAUDE.md hard rule 3).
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
