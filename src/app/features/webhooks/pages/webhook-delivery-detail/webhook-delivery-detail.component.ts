import { WebhookEventLabelPipe } from '../../webhook-event-label.pipe';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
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
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { WebhookDelivery, WebhookDeliveryAttempt } from '@domain/models/webhook.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { PathCellComponent } from '@shared/components/path-cell/path-cell.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  isAwaitingRetrySweep,
  webhookAttemptTriggerLabels,
  webhookDeliveryStatusLabels,
  webhookDeliveryStatusVariant,
} from '../../webhook-display.util';
import { WEBHOOK_PERMISSIONS } from '../../webhooks.permissions';
import { WebhooksApiService } from '../../services/webhooks-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';

/**
 * One delivery — `GET /webhooks/{webhook}/deliveries/{delivery}`.
 *
 * **Both ids are required.** The repository scopes by `tenant_webhook_id` and
 * then matches `public_id`, so the route carries `:webhookId/:deliveryId` and a
 * UUID on its own cannot resolve a record. `webhookId` must be a positive
 * integer (`->whereNumber('webhook')`); `deliveryId` is a **UUID string** and
 * is never numeric-coerced or validated with `numericRouteId`.
 *
 * `findForAdmin()` eager-loads `attempts`, so the whole attempt ladder arrives
 * with the one show response — a complete embedded collection, never a partial
 * API page, so it renders as a plain table rather than a paginated one.
 *
 * **No replay and no secret.** There is no admin resend route (redelivery is a
 * tenant-guard operation, and `manual_replay_count` shows the tenant already
 * used it) and the signing secret is never serialized, so neither affordance
 * exists on this page.
 */
@Component({
  selector: 'app-webhook-delivery-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    WebhookEventLabelPipe,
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
    EntityLabelComponent,
    EntityLinkComponent,
    InfoCardComponent,
    JsonViewerComponent,
    PathCellComponent,
    StatusChipComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './webhook-delivery-detail.component.html',
  styleUrl: './webhook-delivery-detail.component.scss',
})
export class WebhookDeliveryDetailComponent {
  private readonly api = inject(WebhooksApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = WEBHOOK_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<WebhookDelivery | null>(null);

  readonly statusLabels = translatedComputed(() => webhookDeliveryStatusLabels(this.i18n));
  readonly triggerLabels = translatedComputed(() => webhookAttemptTriggerLabels(this.i18n));

  readonly statusVariant = webhookDeliveryStatusVariant;

  /**
   * Oldest first — the ladder reads as a sequence. The eager-load imposes no
   * order, so it is imposed here (mirrors OrderDetail's history handling).
   */
  readonly attempts = computed<readonly WebhookDeliveryAttempt[]>(() =>
    [...(this.record()?.attempts ?? [])].sort((a, b) => a.attempt_number - b.attempt_number),
  );

  readonly attemptColumns = translatedComputed<readonly DataTableColumn<WebhookDeliveryAttempt>[]>(
    () => [
      { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
      {
        key: 'attempt_number',
        header: this.i18n.instant('webhooks.deliveries.detail.attempts.number'),
        align: 'end',
      },
      { key: 'trigger', header: this.i18n.instant('webhooks.deliveries.detail.attempts.trigger') },
      {
        key: 'http_status_code',
        header: this.i18n.instant('webhooks.deliveries.detail.attempts.httpStatusCode'),
        align: 'end',
      },
      { key: 'destination_origin', header: this.i18n.instant('webhooks.columns.url') },
      { key: 'duration_ms', header: this.i18n.instant('webhooks.metrics.latency') },
      { key: 'requested_by_id', header: this.i18n.instant('webhooks.metrics.actor') },
      { key: 'signed_at', header: this.i18n.instant('webhooks.retention.signedAt') },
      {
        key: 'signing_key_version',
        header: this.i18n.instant('webhooks.retention.signingKeyVersion'),
      },
      { key: 'error', header: this.i18n.instant('webhooks.deliveries.detail.attempts.error') },
      {
        key: 'started_at',
        header: this.i18n.instant('webhooks.deliveries.detail.attempts.startedAt'),
      },
      {
        key: 'completed_at',
        header: this.i18n.instant('webhooks.deliveries.detail.attempts.completedAt'),
      },
    ],
  );

  /** See `isAwaitingRetrySweep` — a due retry is expected, not a fault. */
  readonly awaitingSweep = computed(() => {
    const current = this.record();
    return current ? isAwaitingRetrySweep(current) : false;
  });

  readonly title = computed(() => this.record()?.event_type ?? '');

  readonly subtitle = computed(() => {
    const current = this.record();
    if (!current) return '';
    const tenant = this.tenantLookup.nameFor(current.tenant_id) ?? `#${current.tenant_id}`;
    return `${tenant} · #${current.webhook_id}`;
  });

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'attempts',
      labelKey: 'webhooks.deliveries.detail.tabs.attempts',
      icon: 'ri-repeat-line',
      count: this.attempts().length,
    },
    {
      id: 'payload',
      labelKey: 'webhooks.deliveries.detail.tabs.payload',
      icon: 'ri-braces-line',
    },
  ]);

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const webhookId = numericRouteId(params.get('webhookId'));
          // The delivery segment is a UUID `public_id`: validated as a
          // non-empty string only, never parsed as a number.
          const deliveryId = params.get('deliveryId')?.trim() ?? '';

          if (webhookId === null || deliveryId === '') {
            this.status.set('not-found');
            this.refreshing.set(false);
            this.record.set(null);
            return EMPTY;
          }

          return this.reloadRequest.pipe(
            startWith(undefined),
            switchMap(() => this.load(webhookId, deliveryId)),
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
    void this.router.navigate(['/webhooks', 'deliveries']);
  }

  /** Session-cached tenant name; `null` hands the link the muted `#id`. */
  tenantLabel(record: WebhookDelivery): string | null {
    return this.tenantLookup.nameFor(record.tenant_id) ?? null;
  }

  triggerLabel(attempt: WebhookDeliveryAttempt): string {
    if (!attempt.trigger) {
      return this.emptyValue();
    }
    return this.triggerLabels()[attempt.trigger] ?? attempt.trigger;
  }

  emptyValue(): string {
    return this.i18n.instant('webhooks.emptyValue');
  }

  private load(webhookId: number, deliveryId: string) {
    const isRefresh = this.record()?.id === deliveryId;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    return this.api.showDelivery(webhookId, deliveryId).pipe(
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
        // 404 is the contract: the controller returns `not-found` for an
        // unknown webhook/delivery pair, including a delivery that belongs to a
        // different webhook. It renders a not-found state and never signs the
        // operator out.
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
