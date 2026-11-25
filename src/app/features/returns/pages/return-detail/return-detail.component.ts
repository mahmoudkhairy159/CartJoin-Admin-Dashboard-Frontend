import { formatMoney } from '@shared/utils/money-format';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { ReturnDetailSummaryComponent } from './return-detail-summary.component';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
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
import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import {
  StatusTimelineComponent,
  StatusTimelineEntry,
} from '@shared/components/status-timeline/status-timeline.component';
import { actorLabelKey, resolveActorEntityType } from '@shared/utils/actor-label';
import { createDetailPage } from '@shared/utils/detail-page';
import { EntityType } from '@shared/utils/entity-destinations';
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
 * The overview is ordered as four `app-info-card` cards — identity/decision,
 * related records, order snapshot, lifecycle — followed by an accordion that
 * re-projects the three dedicated tabs, matching the Orders/Refunds detail
 * pattern. Timestamps live in the lifecycle card so their dashes stop
 * diluting the summary; the section counts themselves are rendered by the
 * `app-detail-tabs` labels, not re-implemented as accordion pills.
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
    RelativeDateComponent,
    TechnicalDetailsComponent,
    ReturnDetailSummaryComponent,
    NgTemplateOutlet,
    MatExpansionModule,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    EntityLabelComponent,
    EntityLinkComponent,
    InfoCardComponent,
    StatusChipComponent,
    StatusTimelineComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './return-detail.component.html',
  styleUrl: './return-detail.component.scss',
})
export class ReturnDetailComponent {
  readonly formatMoney = formatMoney;
  private readonly api = inject(ReturnsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  readonly permissions = RETURN_PERMISSIONS;

  private readonly detail = createDetailPage<ReturnRequest>({
    route: this.route,
    fetch: (id) => this.api.show(id),
    // 404 is the contract — either the plain `abort(404)` body (Constraint 6,
    // no envelope) or the route-not-found envelope from a non-numeric segment
    // (Constraint 9). 500 also means "no such return" on this guard today. All
    // render not-found, never a crash screen and never a logout.
    notFoundOn: [404, 500],
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly statusLabels = translatedComputed(() => returnStatusLabels(this.i18n));
  readonly refundMethodLabels = translatedComputed(() => returnRefundMethodLabels(this.i18n));
  readonly conditionLabels = translatedComputed(() => returnItemConditionLabels(this.i18n));
  readonly vendorRecommendationLabels = translatedComputed(() =>
    vendorReturnRecommendationLabels(this.i18n),
  );
  /** The two-gate restock flag as a `0|1` chip vocabulary (no enum exists). */
  readonly restockLabels = translatedComputed<Readonly<Record<string | number, string>>>(() => ({
    1: this.i18n.instant('returns.detail.items.restockYes'),
    0: this.i18n.instant('returns.detail.items.restockNo'),
  }));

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
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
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
    {
      key: 'stock_disposition',
      header: this.i18n.instant('returnOperations.stockDisposition'),
    },
    { key: 'condition', header: this.i18n.instant('returns.detail.items.condition') },
    { key: 'restock', header: this.i18n.instant('returns.detail.items.restock') },
    {
      key: 'vendor_recommendation',
      header: this.i18n.instant('returns.detail.items.vendorRecommendation'),
    },
  ]);

  readonly shipments = computed<readonly ReturnShipment[]>(() => this.record()?.shipments ?? []);

  /** One shared table per shipment set — carrier, tracking link and the two instants. */
  readonly shipmentColumns = translatedComputed<readonly DataTableColumn<ReturnShipment>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'carrier',
      header: this.i18n.instant('returns.detail.shipments.carrier'),
      cell: (row) => row.carrier ?? this.emptyValue(),
    },
    { key: 'tracking', header: this.i18n.instant('returns.detail.shipments.tracking') },
    { key: 'shipped_at', header: this.i18n.instant('returns.detail.shipments.shippedAt') },
    { key: 'received_at', header: this.i18n.instant('returns.detail.shipments.receivedAt') },
  ]);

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
   * The status history mapped onto the shared timeline shape in TypeScript:
   * the chip shows the transition (arrival status when it is the first one),
   * the tone comes from the arrival status's variant, the comment rides the
   * note slot and the resolved actor is rendered by `app-actor-reference`.
   */
  readonly timelineEntries = computed<readonly StatusTimelineEntry[]>(() =>
    this.history().map((entry) => ({
      label: this.transitionLabel(entry),
      at: entry.created_at,
      actor: this.timelineActor(entry),
      variant: returnStatusVariant(entry.to_status),
      note: entry.comment,
    })),
  );

  private transitionLabel(entry: ReturnStatusHistoryEntry): string {
    const to = this.statusLabels()[entry.to_status] ?? String(entry.to_status);
    if (entry.from_status === null || entry.from_status === undefined) {
      return to;
    }
    const from = this.statusLabels()[entry.from_status] ?? String(entry.from_status);
    return `${from} → ${to}`;
  }

  /**
   * `changed_by_name` is the point of the resolved embed; the translated
   * actor *kind* covers a nameless actor (rendered `Kind · #id` by the shared
   * label treatment) and the neutral unknown string covers an unmapped morph —
   * a raw PHP class name never reaches the screen (CLAUDE.md, `actor-label`).
   */
  private timelineActor(entry: ReturnStatusHistoryEntry): StatusTimelineEntry['actor'] {
    if (entry.changed_by_id === null || entry.changed_by_id === undefined) {
      return null;
    }
    const kind = this.actorKindLabel(entry.changed_by_type);
    const name =
      entry.changed_by_name?.trim() ||
      kind ||
      (entry.changed_by_type ? this.i18n.instant('returns.actors.unknown') : null);
    return { id: entry.changed_by_id, name, type: entry.changed_by_type };
  }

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

  /** The return number is this record's own readable identity. */
  readonly title = computed(() => {
    const current = this.record();
    if (!current) return '';
    return current.return_number;
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    return current ? this.tenantName(current) : '';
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

  backToList(): void {
    void this.router.navigate(['/returns']);
  }

  /**
   * The show payload embeds the full `tenant` relation (so the translatable
   * name resolves); `TenantLookup` stays the fallback for a `whenLoaded`
   * elision, and `null` hands the shared link the muted `#id`.
   */
  tenantName(record: ReturnRequest): string {
    return (
      record.tenant?.name ?? this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`
    );
  }

  /** `null` when no name is resolvable — the muted `#id` fallback takes over. */
  tenantLabel(record: ReturnRequest): string | null {
    return record.tenant?.name ?? this.tenantLookup.nameFor(record.tenant_id) ?? null;
  }

  /** `order_number` when the order is embedded; `null` → muted `#id`. */
  orderLabel(record: ReturnRequest): string | null {
    return record.order?.order_number ?? null;
  }

  /** `invoice_number`, or `null` → muted `#id` for a number-less invoice. */
  invoiceLabel(record: ReturnRequest): string | null {
    return record.invoice?.invoice_number ?? null;
  }

  /** Buyer name; `null` → muted `#user_id` via the shared label treatment. */
  customerLabel(record: ReturnRequest): string | null {
    return record.customer?.name ?? null;
  }

  /**
   * A null vendor means the order holds tenant/platform-owned products — say
   * so explicitly rather than rendering a dash of ambiguous meaning.
   */
  vendorLabel(record: ReturnRequest): string {
    return record.vendor?.name ?? this.i18n.instant('returns.detail.related.platformOwned');
  }

  /** ISO code; `null` → muted `#id` via the shared label treatment. */
  currencyLabel(record: ReturnRequest): string | null {
    return record.currency?.code ?? null;
  }

  /** Exchange order number; `null` → muted `#id` fallback. */
  exchangeOrderLabel(record: ReturnRequest): string | null {
    return record.exchange_order?.order_number ?? null;
  }

  /**
   * The purchase snapshot is the readable name of a return line; `null`
   * hands the shared label the muted `#order_item_id` as meta.
   */
  productName(item: ReturnItem): string | null {
    return item.product_name?.trim() || item.variant_name?.trim() || null;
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

  /**
   * `approved_by_type` arrives as a raw PHP fully-qualified class name
   * (mirrors Orders/Refunds actor payloads) — only the four kinds with an
   * implemented detail route become links; the raw class name is never
   * rendered (CLAUDE.md, `actor-label`).
   */
  actorType(type: string | null | undefined): EntityType | null {
    return resolveActorEntityType(type);
  }

  /**
   * The show payload resolves the approver's real `name` — prefer it. The
   * "kind #id" fallback stays for a nameless actor and for any payload where
   * the relation was not loaded; an unrecognised or absent kind degrades to a
   * neutral string rather than echoing the backend namespace.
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

  emptyValue(): string {
    return this.i18n.instant('returns.emptyValue');
  }
}
