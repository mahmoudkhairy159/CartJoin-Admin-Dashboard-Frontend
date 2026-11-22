import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { FULFILLMENT_COPY } from './fulfillment-copy';
import { packingReadinessMessages, packingBlockedMessage } from './packing.model';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { I18nService } from '@core/i18n/i18n.service';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { PackingManifestState } from '@domain/enums/packing-manifest-state';
import { PackingManifestAction } from '@domain/enums/packing-manifest-action';
import { FulfillmentActorType } from '@domain/enums/fulfillment-actor-type';
import { PackingApiService } from './packing-api.service';
import { PackingEvent, PackingState } from './packing.model';

@Component({
  selector: 'app-packing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LoadingBlockComponent,
    ActionButtonComponent,
    MatButtonModule,
    TranslatePipe,
    DetailHeaderComponent,
    EntityCardComponent,
    HasPermissionDirective,
  ],
  templateUrl: './packing-page.component.html',
  styleUrl: './packing-page.component.scss',
})
export class PackingPageComponent {
  private readonly api = inject(PackingApiService);
  private readonly i18n = inject(I18nService);
  private readonly destroy = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  orderId = Number(this.route.snapshot.paramMap.get('id'));
  readonly state = signal<PackingState | null>(null);
  readonly history = signal<PackingEvent[]>([]);
  readonly historyBefore = signal<number | null>(null);
  readonly loading = signal(false);
  readonly historyBusy = signal(false);
  readonly error = signal('');
  readonly physicalCopy = computed(() => FULFILLMENT_COPY[this.i18n.language()]);
  readonly readinessMessages = packingReadinessMessages;
  readonly blockedMessage = packingBlockedMessage;
  readonly manifestState = PackingManifestState;
  readonly orderPermissions = ORDER_PERMISSIONS;
  private sequence = 0;
  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((params) => {
      this.orderId = Number(params.get('id'));
      this.state.set(null);
      this.history.set([]);
      this.refresh();
    });
  }
  hasUnsavedChanges() {
    return false;
  }
  refresh() {
    const sequence = ++this.sequence;
    if (!Number.isSafeInteger(this.orderId) || this.orderId < 1) {
      this.error.set('packing.notFound');
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.api
      .show(this.orderId)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (state) => {
          if (this.sequence !== sequence) return;
          this.loading.set(false);
          if (!state) {
            this.error.set('packing.loadError');
            return;
          }
          this.state.set(state);
          this.history.set(state.events);
          this.historyBefore.set(state.history_before_id);
        },
        error: (error: ApiError) => {
          if (this.sequence !== sequence) return;
          this.loading.set(false);
          this.error.set(error.statusCode === 404 ? 'packing.notFound' : 'packing.loadError');
        },
      });
  }
  assigned(id: number) {
    return (
      this.state()
        ?.allocations.filter((row) => row.order_item_id === id)
        .reduce((sum, row) => sum + row.quantity, 0) ?? 0
    );
  }
  moreHistory() {
    const before = this.historyBefore();
    if (!before || this.historyBusy() || this.loading()) return;
    const sequence = this.sequence;
    this.historyBusy.set(true);
    this.api
      .events(this.orderId, before)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (page) => {
          this.historyBusy.set(false);
          if (this.sequence !== sequence || !page) return;
          this.history.update((events) =>
            [...page.items]
              .reverse()
              .filter((event) => !events.some((existing) => existing.id === event.id))
              .concat(events),
          );
          this.historyBefore.set(page.next_before_id);
        },
        error: () => {
          this.historyBusy.set(false);
          this.error.set('packing.historyError');
        },
      });
  }
  physicalBlockers(): string[] {
    const progress = this.state()?.physical_progress;
    return [...new Set([...(progress?.blockers ?? []), ...(progress?.projection?.blockers ?? [])])];
  }
  physicalBlockerMessage(code: string): string {
    const copy = this.physicalCopy();
    if (['packing_not_sealed', 'packing_changed', 'allocation_incomplete'].includes(code))
      return copy.packingBlock;
    if (['invalid_evidence_time', 'contradictory_evidence'].includes(code)) return copy.timeBlock;
    if (code === 'order_not_ready') return copy.paymentBlock;
    if (code === 'awaiting_physical_evidence') return copy.awaitingBlock;
    return copy.proofBlock;
  }

  eventTime(value: string) {
    return formatBackendUtcDateTime(value, this.i18n.language());
  }

  actionKey(action: PackingManifestAction) {
    return (
      {
        [PackingManifestAction.SAVED]: 'packing.eventSaved',
        [PackingManifestAction.SEALED]: 'packing.eventSealed',
        [PackingManifestAction.REOPENED]: 'packing.eventReopened',
        [PackingManifestAction.PARCEL_VOIDED]: 'packing.eventVoided',
      }[action] ?? 'packing.eventUnknown'
    );
  }
  actorKey(actor: FulfillmentActorType) {
    return (
      {
        [FulfillmentActorType.PLATFORM]: 'packing.actorPlatform',
        [FulfillmentActorType.TENANT]: 'packing.actorTenant',
        [FulfillmentActorType.VENDOR]: 'packing.actorVendor',
        [FulfillmentActorType.SYSTEM]: 'packing.actorSystem',
        [FulfillmentActorType.UNKNOWN]: 'packing.actorUnknown',
      }[actor] ?? 'packing.actorUnknown'
    );
  }
}
