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
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Shipment, ShipmentEvent } from '@domain/models/shipment.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { SHIPMENT_PERMISSIONS } from '../../shipments.permissions';
import { ShipmentsApiService } from '../../services/shipments-api.service';
import {
  shipmentStatusLabels,
  shipmentStatusVariant,
  shippingMethodTypeLabels,
} from '../../shipment-display.util';

/**
 * Read-only outbound-shipment detail. `GET /shipments/{shipment}` inherits
 * `BaseController`'s default `showWith()` (`['tenant']` only) —
 * `ShipmentController` never overrides it, unlike `indexWith()`
 * (`['tenant','shippingMethod','vendor','events']`). SHIP-OPEN-2: the detail
 * payload is therefore **thinner** than a list row — `shipping_method`,
 * `vendor` and `events` are typically **absent** here even though a list row
 * for the same shipment carries all three. Every optional relation below
 * renders conditionally; nothing assumes presence on either screen.
 *
 * There is no admin create/update/append-event endpoint (tenant/vendor-guard
 * operations), so the header carries navigation only — no action buttons.
 */
@Component({
  selector: 'app-shipment-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    EntityLinkComponent,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  templateUrl: './shipment-detail.component.html',
  styleUrl: './shipment-detail.component.scss',
})
export class ShipmentDetailComponent {
  private readonly api = inject(ShipmentsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = SHIPMENT_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Shipment | null>(null);

  readonly statusLabels = translatedComputed(() => shipmentStatusLabels(this.i18n));
  readonly methodTypeLabels = translatedComputed(() => shippingMethodTypeLabels(this.i18n));
  readonly statusVariant = shipmentStatusVariant;

  readonly title = computed(() => {
    const current = this.record();
    if (!current) return '';
    return current.tracking_number ?? `#${current.id}`;
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    if (!current) return '';
    return current.tenant?.name ?? `#${current.tenant_id}`;
  });

  /**
   * `events` (SHIP-OPEN-2: show-response usually omits it) arrives
   * pre-ordered by the relation's default scope when it is present — sort
   * client-side by `occurred_at`, newest first, as with the order status
   * timeline.
   */
  readonly events = computed<readonly ShipmentEvent[]>(() =>
    [...(this.record()?.events ?? [])].sort((a, b) => {
      const byDate = (b.occurred_at ?? '').localeCompare(a.occurred_at ?? '');
      return byDate !== 0 ? byDate : b.id - a.id;
    }),
  );

  readonly hasEvents = computed(() => this.events().length > 0);

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => {
    const base: DetailTabDescriptor[] = [
      { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    ];
    if (this.hasEvents()) {
      base.push({
        id: 'events',
        labelKey: 'shipments.detail.tabs.events',
        icon: 'ri-time-line',
        count: this.events().length,
      });
    }
    return base;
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
    void this.router.navigate(['/shipments']);
  }

  tenantName(record: Shipment): string {
    return record.tenant?.name ?? `#${record.tenant_id}`;
  }

  methodTypeLabel(record: Shipment): string | null {
    const type = record.shipping_method?.type;
    if (type === null || type === undefined) {
      return null;
    }
    return this.methodTypeLabels()[type] ?? String(type);
  }

  eventStatusLabel(value: ShipmentEvent['status']): string {
    return this.statusLabels()[value] ?? String(value);
  }

  emptyValue(): string {
    return this.i18n.instant('shipments.emptyValue');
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
        // Unlike Orders/Payments, this surface has no 500-for-missing-id
        // quirk (shipments.md) — `BaseController::handleNotFoundException`
        // maps an unknown id to a clean 404, so only 404 renders not-found.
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
