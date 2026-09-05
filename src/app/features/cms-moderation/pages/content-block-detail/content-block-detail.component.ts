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
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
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
  templateUrl: './content-block-detail.component.html',
  styleUrl: '../cms-detail.scss',
})
export class ContentBlockDetailComponent {
  private readonly api = inject(ContentBlocksApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly tenantLookup = inject(TenantLookup);
  readonly uiLocale = inject(LOCALE_ID);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = CONTENT_BLOCK_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<ContentBlock | null>(null);

  private readonly moderation = createCmsModerationAction((id) => this.api.moderate(id));
  readonly moderatingId = this.moderation.moderatingId;

  readonly statusLabels = translatedComputed(() => activeStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => contentBlockTypeLabels(this.i18n));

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

  canModerate(record: ContentBlock): boolean {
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
