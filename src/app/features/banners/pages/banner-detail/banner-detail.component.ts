import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Banner } from '@domain/models/banner.model';
import { BannerPlacement } from '@domain/enums/banner-placement';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { createResourceActions } from '@shared/utils/resource-actions';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { BANNER_PERMISSIONS } from '../../banners.permissions';
import { BannersApiService } from '../../services/banners-api.service';
import { bannerPlacementLabels, bannerStatusLabels } from '../banner-list-view';

@Component({
  selector: 'app-banner-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityLinkComponent,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    HasPermissionDirective,
    LocalDateTimePipe,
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
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = BANNER_PERMISSIONS;
  private readonly actions = createResourceActions({
    i18nPrefix: 'banners',
    mutations: {
      destroy: (id) => this.api.destroy(id),
      toggleActive: (id) => this.api.toggleActive(id),
    },
  });

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Banner | null>(null);
  readonly togglingId = this.actions.togglingId;
  readonly statusLabels = translatedComputed(() => bannerStatusLabels(this.i18n));
  readonly placementLabels = translatedComputed(() => bannerPlacementLabels(this.i18n));

  readonly tenantName = computed(() => {
    const current = this.record();
    return current ? (this.tenantLookup.nameFor(current.tenant_id) ?? null) : null;
  });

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

  private actionTarget(record: Banner) {
    return {
      id: record.id,
      label: record.translations?.['en']?.title ?? record.translations?.['ar']?.title ?? null,
      is_active: record.is_active,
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
      this.status.set('not-found');
      return true;
    }
    return false;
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
          this.refreshing.set(false);
          return;
        }
        this.record.set(record);
        this.status.set('ready');
        this.refreshing.set(false);
      }),
      catchError((error: ApiError) => {
        this.refreshing.set(false);
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.record.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        if (!isRefresh) {
          this.status.set('error');
        }
        return of(undefined);
      }),
    );
  }
}
