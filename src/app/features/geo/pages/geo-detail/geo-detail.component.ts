import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { KeyValuePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, finalize, of, startWith, switchMap, tap, merge } from 'rxjs';

import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { City, Country, State } from '@domain/models/geo.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { LocationMapComponent } from '@shared/components/location-picker/location-map.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TAX_FILTER_SPEC } from '@features/taxes/models/tax-filters.model';
import { TAX_PERMISSIONS } from '@features/taxes/taxes.permissions';
import { CITY_FILTER_SPEC, STATE_FILTER_SPEC } from '../../models/geo-filters.model';
import { CITY_PERMISSIONS, STATE_PERMISSIONS } from '../../geo.permissions';
import { GeoLevelConfig, geoLevelConfig } from '../../geo-level.config';
import { createGeoActions } from '../../geo-actions';
import { GeoRecord, GeoResourceService } from '../../services/geo-resource.service';
import { countryCurrencyLabel, geoStatusLabels } from '../geo-list-view';
import { GeoCitiesTabComponent } from './tabs/geo-cities-tab/geo-cities-tab.component';
import { GeoStatesTabComponent } from './tabs/geo-states-tab/geo-states-tab.component';
import { GeoTaxesTabComponent } from './tabs/geo-taxes-tab/geo-taxes-tab.component';

/**
 * The single-record screen for all three geo levels.
 *
 * All levels wrap the overview in {@link DetailTabsComponent} so
 * related children can be browsed without leaving the parent — the same shell
 * tenant detail uses for branches/admins/roles. Cities have only Overview.
 */
@Component({
  selector: 'app-geo-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    EntityLinkComponent,
    RouterLink,
    TranslatePipe,
    KeyValuePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    HasPermissionDirective,
    InfoCardComponent,
    LocationMapComponent,
    StatusChipComponent,
    GeoStatesTabComponent,
    GeoCitiesTabComponent,
    GeoTaxesTabComponent,
  ],
  templateUrl: './geo-detail.component.html',
  styleUrl: './geo-detail.component.scss',
})
export class GeoDetailComponent {
  readonly relatedTabs = computed(() => relatedDetailTabs(this.config.level, this.record()?.id));
  private readonly geoApi = inject(GeoResourceService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly reloadRequest = new Subject<void>();

  readonly config: GeoLevelConfig = geoLevelConfig(this.route.snapshot.data['geoLevel'] as string);

  private readonly actions = createGeoActions(
    this.config.level,
    this.geoApi.mutationsFor(this.config.level),
  );

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<GeoRecord | null>(null);

  readonly statusLabels = translatedComputed(() => geoStatusLabels(this.i18n));
  readonly togglingId = computed(() => this.actions.togglingId());

  /** Present only on states and cities; `undefined` collapses the row away. */
  readonly countryName = computed(() => (this.record() as Partial<State>)?.country_name ?? null);
  readonly stateName = computed(() => (this.record() as Partial<City>)?.state_name ?? null);
  readonly code = computed(() => (this.record() as Partial<Country & State>)?.code ?? null);
  readonly phoneCode = computed(() => (this.record() as Partial<Country>)?.phone_code ?? null);
  readonly timezone = computed(() => (this.record() as Partial<Country>)?.timezone ?? null);
  readonly currency = computed(() => (this.record() as Partial<Country>)?.currency ?? null);
  readonly currencyLabel = computed(() => countryCurrencyLabel(this.currency(), this.i18n));
  readonly countryId = computed(() => (this.record() as Partial<State | City>)?.country_id ?? null);
  readonly stateId = computed(() => (this.record() as Partial<City>)?.state_id ?? null);

  readonly detailTabs = computed<readonly DetailTabDescriptor[]>(() => {
    const overview: DetailTabDescriptor = {
      id: 'overview',
      labelKey: 'geo.tabs.overview',
      icon: this.config.icon,
    };

    if (this.config.level === 'country') {
      return [
        overview,
        {
          id: 'states',
          labelKey: 'geo.tabs.states',
          icon: 'ri-map-2-line',
          permission: STATE_PERMISSIONS.show,
        },
        {
          id: 'cities',
          labelKey: 'geo.tabs.cities',
          icon: 'ri-building-2-line',
          permission: CITY_PERMISSIONS.show,
        },
        {
          id: 'taxes',
          labelKey: 'geo.tabs.taxes',
          icon: 'ri-percent-line',
          permission: TAX_PERMISSIONS.show,
        },
      ];
    }

    if (this.config.level === 'state') {
      return [
        overview,
        {
          id: 'cities',
          labelKey: 'geo.tabs.cities',
          icon: 'ri-building-2-line',
          permission: CITY_PERMISSIONS.show,
        },
      ];
    }

    return [overview];
  });

  readonly embeddedListFilterSpecs = computed(() => {
    if (this.config.level === 'country') {
      return [STATE_FILTER_SPEC, CITY_FILTER_SPEC, TAX_FILTER_SPEC];
    }
    if (this.config.level === 'state') {
      return [CITY_FILTER_SPEC];
    }
    return [];
  });

  /**
   * The map is rendered only for a complete, finite pair. Coordinates are
   * nullable columns and arrive as decimal strings; `google.maps.Map` accepts a
   * string silently and then renders nothing, so they are coerced here.
   */
  readonly coordinates = computed<{ latitude: string; longitude: string } | null>(() => {
    const current = this.record();
    if (!current?.latitude || !current.longitude) {
      return null;
    }
    return { latitude: current.latitude, longitude: current.longitude };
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

          return merge(this.reloadRequest, dashboardLanguageChanges).pipe(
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
    void this.router.navigate(['/geo', this.config.route]);
  }

  editLink(record: GeoRecord): (string | number)[] {
    return ['/geo', this.config.route, record.id, 'edit'];
  }

  toggleActive(record: GeoRecord): void {
    this.actions.toggleActive(record, {
      // Message-only response: the new status is read back, never assumed.
      onSuccess: () => this.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  confirmDelete(record: GeoRecord): void {
    this.actions.confirmDelete(record, {
      onSuccess: () => this.backToList(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  private load(id: number) {
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    return this.geoApi.show(this.config.level, id).pipe(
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

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.status.set('not-found');
      this.record.set(null);
      return true;
    }
    return false;
  }
}
