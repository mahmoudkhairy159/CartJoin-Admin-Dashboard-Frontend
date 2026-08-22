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
import { EMPTY, Subject, catchError, finalize, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { City, Country, State } from '@domain/models/geo.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { LocationMapComponent } from '@shared/components/location-picker/location-map.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { GeoLevelConfig, geoLevelConfig } from '../../geo-level.config';
import { createGeoActions } from '../../geo-actions';
import { GeoRecord, GeoResourceService } from '../../services/geo-resource.service';
import { geoStatusLabels } from '../geo-list-view';

/**
 * The single-record screen for all three geo levels.
 *
 * Reads its level from the route's `geoLevel` data, like the list and the form.
 * Everything the platform stores is shown here — including both language
 * variants of the name side by side, so an operator can see at a glance that
 * the Arabic name was actually filled in rather than only the English one.
 */
@Component({
  selector: 'app-geo-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    KeyValuePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    HasPermissionDirective,
    InfoCardComponent,
    LocationMapComponent,
    StatusChipComponent,
  ],
  templateUrl: './geo-detail.component.html',
  styleUrl: './geo-detail.component.scss',
})
export class GeoDetailComponent {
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
