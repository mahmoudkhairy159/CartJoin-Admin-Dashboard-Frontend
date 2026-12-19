import { WebhookEventLabelPipe } from '../../webhook-event-label.pipe';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { WebhookDelivery, WebhookMetrics } from '@domain/models/webhook.model';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';

import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PathCellComponent } from '@shared/components/path-cell/path-cell.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  WEBHOOK_DELIVERY_FILTER_SPEC,
  WEBHOOK_DELIVERY_PAGE_SIZE,
  WEBHOOK_DELIVERY_PAGE_SIZE_OPTIONS,
  WebhookDeliveryFilters,
  WebhookDeliveryListQuery,
} from '../../models/webhook-delivery-filters.model';
import { WebhooksApiService } from '../../services/webhooks-api.service';
import { WEBHOOK_PERMISSIONS } from '../../webhooks.permissions';
import { isAwaitingRetrySweep } from '../../webhook-display.util';
import {
  shortDeliveryId,
  webhookDeliveryColumns,
  webhookDeliveryFilters,
  webhookDeliveryStatusLabels,
  webhookDeliveryStatusVariant,
} from '../webhook-delivery-list-view';

/**
 * Cross-tenant delivery queue — `GET /webhooks/deliveries`.
 *
 * Read-only by contract. The only writes on this surface are the registration
 * kill-switch pair; **there is no admin replay/resend route**, so this screen
 * offers none and instead says where redelivery lives (the tenant app) — the
 * `manual_replay_count` column is the evidence that a tenant already retried.
 *
 * A delivery `id` is the model's UUID `public_id`, kept as a `string`
 * everywhere: in the row, in the `deliveryId` filter, and in the two-id detail
 * link. Nothing here coerces it to a number.
 *
 * The controller reads `per_page` explicitly and nothing is sortable
 * (`queryForAdmin()` is `filter()` + `latest()`).
 */
@Component({
  selector: 'app-webhook-delivery-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    WebhookEventLabelPipe,
    ActionButtonComponent,
    FilterBarComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatTooltipModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityLabelComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    PathCellComponent,
    StatusChipComponent,
  ],
  templateUrl: './webhook-delivery-list.component.html',
  styleUrl: './webhook-delivery-list.component.scss',
})
export class WebhookDeliveryListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(WebhooksApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissions = WEBHOOK_PERMISSIONS;
  readonly pageSizeOptions = WEBHOOK_DELIVERY_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = WEBHOOK_DELIVERY_PAGE_SIZE;

  readonly metrics = signal<WebhookMetrics | null>(null);
  readonly eventNames = signal<readonly string[]>([]);

  loadMetrics(): void {
    this.api
      .deliveryMetrics(this.query().tenantId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (metrics) => this.metrics.set(metrics ?? null),
        error: () => this.metrics.set(null),
      });
  }

  private list!: ListPageController<WebhookDelivery, WebhookDeliveryFilters>;

  ngOnInit(): void {
    this.api
      .eventCatalog()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (catalog) => this.eventNames.set(catalog?.events.map((event) => event.name) ?? []),
        error: () => this.eventNames.set([]),
      });
    this.list = new ListPageController<WebhookDelivery, WebhookDeliveryFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: WebhookDeliveryListQuery) => this.api.listDeliveries(query),
        filters: WEBHOOK_DELIVERY_FILTER_SPEC,
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
  }

  get query() {
    return this.list.query;
  }
  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }

  readonly statusLabels = translatedComputed(() => webhookDeliveryStatusLabels(this.i18n));
  readonly columns = translatedComputed(() =>
    webhookDeliveryColumns(this.i18n, this.locale, this.tenantLookup),
  );

  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return webhookDeliveryFilters(this.i18n, {
      tenant: tenantPicker(this.tenantsApi),
      events: this.eventNames(),
    }).filter((definition) => !(definition.key in scoped));
  });

  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  /** The webhook id currently narrowing the queue, if any. */
  readonly scopedWebhookId = computed(() => this.query().tenantWebhookId);

  readonly scopeChipLabels = translatedComputed((): Readonly<Record<string, string>> => {
    const id = this.scopedWebhookId();
    if (!id) return {};
    const url = this.page()?.items.find((row) => row.webhook_id === Number(id))?.webhook_url;
    let label = this.i18n.instant('webhooks.deliveries.list.webhookScope', { id });
    if (url) {
      try {
        const endpoint = new URL(url);
        label = endpoint.host + endpoint.pathname;
      } catch {
        label = url;
      }
    }
    return { tenantWebhookId: label };
  });

  statusVariant = webhookDeliveryStatusVariant;
  shortId = shortDeliveryId;

  /**
   * `FAILED` with a `next_retry_at` already in the past is **not** a fault:
   * `DeliverWebhookJob` has `tries = 1`, so nothing retries in-process, and
   * `RetryFailedWebhookDeliveriesJob` only sweeps every five minutes. The row
   * gets a quiet note rather than an error treatment.
   */
  awaitingSweep = isAwaitingRetrySweep;

  /** Both ids — the endpoint scopes by `tenant_webhook_id` AND `public_id`. */
  /** Whole-row destination for the shared data table; mirrors the row's View link. */
  readonly rowLinkFor = (row: WebhookDelivery): (string | number)[] => this.detailLink(row);

  detailLink(row: WebhookDelivery): (string | number)[] {
    return ['/webhooks', row.webhook_id, 'deliveries', row.id];
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }
}
