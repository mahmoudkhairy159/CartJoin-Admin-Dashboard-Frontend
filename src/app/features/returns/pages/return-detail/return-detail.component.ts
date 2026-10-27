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
import { MatExpansionModule } from '@angular/material/expansion';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Refund } from '@domain/models/refund.model';
import {
  ReturnItem,
  ReturnRequest,
  ReturnShipment,
  ReturnStatusHistoryEntry,
} from '@domain/models/return.model';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import {
  orderPaymentStatusLabels,
  orderPaymentStatusVariant,
  orderShippingStatusLabels,
  orderShippingStatusVariant,
  orderStatusLabels,
  orderStatusVariant,
} from '@features/orders/order-display.util';
import { refundStatusLabels, refundStatusVariant } from '@features/refunds/refund-display.util';
import {
  returnItemConditionLabels,
  returnRefundMethodLabels,
  returnStatusLabels,
  returnStatusVariant,
  vendorRecommendationVariant,
  vendorReturnRecommendationLabels,
} from '@features/returns/return-display.util';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { actorLabelKey, resolveActorEntityType } from '@shared/utils/actor-label';
import { EntityType } from '@shared/utils/entity-destinations';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { RETURN_PERMISSIONS } from '../../returns.permissions';
import { ReturnsApiService } from '../../services/returns-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';

/**
 * Read-only return-request (RMA) detail.
 *
 * `GET /returns/{return}` eager-loads the whole commercial context —
 * `tenant`, `items.orderItem`, `shipments`, `statusHistory.changedBy`,
 * `order` (+ vendor/currency/user/payments/invoice), `invoice`,
 * `exchangeOrder`, `approvedBy` and `refunds` — so every tab and every
 * related link renders from the **one** show response: complete embedded
 * collections, never a partial API page (CLAUDE.md "Relationship
 * navigation"). No relation here is reachable through a filtered admin list,
 * so nothing is a lazy related tab.
 *
 * The overview is ordered as four fact-grid cards — identity/decision,
 * related records, order snapshot, lifecycle — followed by an accordion that
 * re-projects the three dedicated tabs, matching the Orders/Refunds detail
 * pattern. Timestamps live in the lifecycle card so their dashes stop
 * diluting the summary.
 *
 * **No money arithmetic.** Every figure is a verbatim string from the row
 * that owns it; order/invoice money is labelled as the order's, and the
 * actually-refunded figures come from the embedded `refunds[]`.
 *
 * There is no admin approve/reject/receive/restock/refund endpoint
 * (tenant-guard operations), so the header carries navigation only —
 * **no action buttons of any kind**.
 */
@Component({
  selector: 'app-return-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    MatExpansionModule,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    LocalDateTimePipe,
    StatusChipComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './return-detail.component.html',
  styleUrl: './return-detail.component.scss',
})
export class ReturnDetailComponent {
  private readonly api = inject(ReturnsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = RETURN_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<ReturnRequest | null>(null);

  readonly statusLabels = translatedComputed(() => returnStatusLabels(this.i18n));
  readonly refundMethodLabels = translatedComputed(() => returnRefundMethodLabels(this.i18n));
  readonly conditionLabels = translatedComputed(() => returnItemConditionLabels(this.i18n));
  readonly vendorRecommendationLabels = translatedComputed(() =>
    vendorReturnRecommendationLabels(this.i18n),
  );

  /** Embedded order/invoice/refund summaries carry their own modules' enums. */
  readonly orderStatusLabels = translatedComputed(() => orderStatusLabels(this.i18n));
  readonly orderPaymentStatusLabels = translatedComputed(() => orderPaymentStatusLabels(this.i18n));
  readonly orderShippingStatusLabels = translatedComputed(() =>
    orderShippingStatusLabels(this.i18n),
  );
  readonly refundStatusLabels = translatedComputed(() => refundStatusLabels(this.i18n));

  readonly statusVariant = returnStatusVariant;
  readonly recommendationVariant = vendorRecommendationVariant;
  readonly orderStatusVariant = orderStatusVariant;
  readonly orderPaymentStatusVariant = orderPaymentStatusVariant;
  readonly orderShippingStatusVariant = orderShippingStatusVariant;
  readonly refundStatusVariant = refundStatusVariant;

  /**
   * `undefined` (unloaded, list-only) vs `[]` (genuinely empty, show-only)
   * both render as "no lines" here — the detail page always issues its own
   * `show` call, so `undefined` never actually reaches this component.
   */
  readonly items = computed<readonly ReturnItem[]>(() => this.record()?.items ?? []);

  readonly itemColumns = translatedComputed<readonly DataTableColumn<ReturnItem>[]>(() => [
    { key: 'product_name', header: this.i18n.instant('returns.detail.items.product') },
    {
      key: 'line_total',
      header: this.i18n.instant('returns.detail.items.lineTotal'),
      align: 'end',
    },
    {
      key: 'quantity_requested',
      header: this.i18n.instant('returns.detail.items.requested'),
      align: 'end',
    },
    {
      key: 'quantity_received',
      header: this.i18n.instant('returns.detail.items.received'),
      align: 'end',
    },
    { key: 'condition', header: this.i18n.instant('returns.detail.items.condition') },
    { key: 'restock', header: this.i18n.instant('returns.detail.items.restock') },
    {
      key: 'vendor_recommendation',
      header: this.i18n.instant('returns.detail.items.vendorRecommendation'),
    },
  ]);
  readonly shipments = computed<readonly ReturnShipment[]>(() => this.record()?.shipments ?? []);
  /**
   * The relation carries no explicit ordering server-side — sorted here by
   * `created_at` then `id`, newest first.
   */
  readonly history = computed<readonly ReturnStatusHistoryEntry[]>(() =>
    [...(this.record()?.status_history ?? [])].sort((a, b) => {
      const byDate = (b.created_at ?? '').localeCompare(a.created_at ?? '');
      return byDate !== 0 ? byDate : b.id - a.id;
    }),
  );

  /**
   * The refunds this return produced (through
   * `refund_commands.source_type = 'return'`). These carry the **actual**
   * refunded figures — nothing on the return row does.
   */
  readonly refunds = computed<readonly Refund[]>(() => this.record()?.refunds ?? []);

  /**
   * The payment that funded the order, preferring the first one. The server
   * already falls back to the umbrella invoice's payments when the order has
   * none, so this is a plain "first of what arrived".
   */
  readonly primaryPayment = computed(() => this.record()?.payments?.[0] ?? null);

  readonly title = computed(() => {
    const current = this.record();
    if (!current) return '';
    return current.return_number;
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    if (!current) return '';
    return this.tenantLookup.nameFor(current.tenant_id) ?? `#${current.tenant_id}`;
  });

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: 'returns.detail.tabs.items',
      icon: 'ri-shopping-bag-line',
      count: this.items().length,
    },
    {
      id: 'shipments',
      labelKey: 'returns.detail.tabs.shipments',
      icon: 'ri-truck-line',
      count: this.shipments().length,
    },
    {
      id: 'timeline',
      labelKey: 'returns.detail.tabs.timeline',
      icon: 'ri-time-line',
      count: this.history().length,
    },
  ]);

  readonly relatedTabs = computed(() => relatedDetailTabs('order', this.record()?.order_id));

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
    void this.router.navigate(['/returns']);
  }

  /**
   * The show payload embeds the full `tenant` relation (so the translatable
   * name resolves); `TenantLookup` stays the fallback for a `whenLoaded`
   * elision, and the bare id is the last resort.
   */
  tenantName(record: ReturnRequest): string {
    return (
      record.tenant?.name ?? this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`
    );
  }

  /** `order_number` when the order is embedded, otherwise the bare id. */
  orderLabel(record: ReturnRequest): string {
    return record.order?.order_number ?? `#${record.order_id}`;
  }

  /** `invoice_number`, or the empty dash — an order may predate invoicing. */
  invoiceLabel(record: ReturnRequest): string {
    return (
      record.invoice?.invoice_number ??
      (record.invoice ? `#${record.invoice.id}` : this.emptyValue())
    );
  }

  customerLabel(record: ReturnRequest): string {
    return record.customer?.name ?? `#${record.user_id}`;
  }

  /**
   * A null vendor means the order holds tenant/platform-owned products — say
   * so explicitly rather than rendering a dash of ambiguous meaning.
   */
  vendorLabel(record: ReturnRequest): string {
    return record.vendor?.name ?? this.i18n.instant('returns.detail.related.platformOwned');
  }

  currencyLabel(record: ReturnRequest): string {
    return record.currency?.code ?? this.emptyValue();
  }

  exchangeOrderLabel(record: ReturnRequest): string {
    const exchange = record.exchange_order;
    if (exchange) {
      return exchange.order_number ?? `#${exchange.id}`;
    }
    return record.exchange_order_id ? `#${record.exchange_order_id}` : this.emptyValue();
  }

  /** The purchase snapshot; falls back to the order-line id when unloaded. */
  itemProductLabel(item: ReturnItem): string {
    return item.product_name ?? `#${item.order_item_id}`;
  }

  /** `Blue / M · SKU-123` — whichever parts the snapshot carries. */
  itemVariantMeta(item: ReturnItem): string | null {
    const parts = [item.variant_name, item.sku].filter(
      (part): part is string => typeof part === 'string' && part.length > 0,
    );
    return parts.length > 0 ? parts.join(' · ') : null;
  }

  refundMethodLabel(record: ReturnRequest): string {
    if (record.refund_method === null || record.refund_method === undefined) {
      return this.emptyValue();
    }
    return this.refundMethodLabels()[record.refund_method] ?? String(record.refund_method);
  }

  conditionLabel(item: ReturnItem): string {
    return this.conditionLabels()[item.condition] ?? String(item.condition);
  }

  vendorRecommendationLabel(item: ReturnItem): string | null {
    if (item.vendor_recommendation === null || item.vendor_recommendation === undefined) {
      return null;
    }
    return this.vendorRecommendationLabels()[item.vendor_recommendation] ?? null;
  }

  historyStatusLabel(value: number | null): string {
    if (value === null || value === undefined) {
      return this.emptyValue();
    }
    return this.statusLabels()[value] ?? String(value);
  }

  /**
   * `approved_by_type`/`changed_by_type` arrive as a raw PHP fully-qualified
   * class name (mirrors Orders/Refunds actor payloads) — only the four kinds
   * with an implemented detail route become links; the raw class name is
   * never rendered (CLAUDE.md, `actor-label`).
   */
  actorType(type: string | null | undefined): EntityType | null {
    return resolveActorEntityType(type);
  }

  /**
   * The show payload resolves the actor's real `name` (`approved_by.name`,
   * `status_history[].changed_by_name`) — prefer it. The "kind #id" fallback
   * stays for a nameless actor and for any payload where the relation was not
   * loaded; an unrecognised or absent kind degrades to a neutral string
   * rather than echoing the backend namespace.
   */
  actorLabel(
    type: string | null | undefined,
    id: number | null | undefined,
    name?: string | null,
  ): string {
    if (name) {
      return name;
    }
    if (!type) {
      return this.i18n.instant('returns.detail.timeline.systemActor');
    }
    const labelKey = actorLabelKey(type, 'returns.actors');
    if (!labelKey) {
      return id
        ? `${this.i18n.instant('returns.actors.unknown')} #${id}`
        : this.i18n.instant('returns.detail.timeline.systemActor');
    }
    const kind = this.i18n.instant(labelKey);
    return id ? `${kind} #${id}` : kind;
  }

  /** The actor *kind* alone — meta beside a resolved name, never a link label. */
  actorKindLabel(type: string | null | undefined): string | null {
    const labelKey = actorLabelKey(type, 'returns.actors');
    return labelKey ? this.i18n.instant(labelKey) : null;
  }

  /**
   * `approved_by` resolves the morph; the raw `approved_by_type` /
   * `approved_by_id` columns remain the fallback when it is not loaded.
   */
  approverLabel(record: ReturnRequest): string {
    return this.actorLabel(
      record.approved_by?.type ?? record.approved_by_type,
      record.approved_by?.id ?? record.approved_by_id,
      record.approved_by?.name,
    );
  }

  approverType(record: ReturnRequest): EntityType | null {
    return this.actorType(record.approved_by?.type ?? record.approved_by_type);
  }

  historyActorLabel(entry: ReturnStatusHistoryEntry): string {
    return this.actorLabel(entry.changed_by_type, entry.changed_by_id, entry.changed_by_name);
  }

  emptyValue(): string {
    return this.i18n.instant('returns.emptyValue');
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
        // 404 is the contract — either the plain `abort(404)` body
        // (Constraint 6, no envelope) or the route-not-found envelope from a
        // non-numeric segment (Constraint 9). Both render not-found, never a
        // crash screen and never a logout.
        if (error.statusCode === 404 || error.statusCode === 500) {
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
