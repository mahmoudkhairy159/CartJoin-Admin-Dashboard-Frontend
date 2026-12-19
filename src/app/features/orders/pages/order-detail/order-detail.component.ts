import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { OrderMoneyDetailsComponent } from './order-money-details.component';
import { OrderDetailSummaryComponent } from './order-detail-summary.component';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatExpansionModule } from '@angular/material/expansion';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import {
  Order,
  OrderAddress,
  OrderItem,
  OrderNote,
  OrderStatusHistoryEntry,
} from '@domain/models/order.model';
import { Payment } from '@domain/models/payment.model';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { ActorReferenceComponent } from '@shared/components/actor-reference/actor-reference.component';

import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import {
  StatusTimelineComponent,
  StatusTimelineEntry,
} from '@shared/components/status-timeline/status-timeline.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';

import { ENTITY_DESTINATIONS, EntityType, entityCommands } from '@shared/utils/entity-destinations';
import { createDetailPage } from '@shared/utils/detail-page';
import { downloadBlob } from '@shared/utils/download-blob';
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import { SHIPMENT_PERMISSIONS } from '@features/shipments/shipments.permissions';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PAYMENT_PERMISSIONS } from '@features/payments/payments.permissions';
import {
  paymentProviderLabels,
  paymentStatusLabels,
  paymentStatusVariant as paymentStatusChipVariant,
} from '@features/payments/payment-display.util';
import { orderActorEntityType, orderActorLabelKey } from '../order-actors';
import { OrdersApiService } from '../../services/orders-api.service';
import {
  orderInvoiceLabel,
  orderItemCount,
  orderPaymentStatusLabels,
  orderPaymentStatusVariant,
  orderShippingStatusLabels,
  orderShippingStatusVariant,
  orderStatusLabels,
  orderStatusVariant,
  orderVendorLabel,
} from '../order-list-view';

/**
 * Read-only order detail. `GET /orders/{id}` eager-loads
 * `user, items, addresses, statusHistory, notes`, so every tab renders from the
 * **one** show response — these are complete embedded collections, not partial
 * API pages, and are therefore rendered whole rather than fake-paginated
 * (CLAUDE.md "Relationship navigation").
 *
 * There is no admin status-transition, note or refund endpoint, so the header
 * carries navigation only.
 */
@Component({
  selector: 'app-order-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HasPermissionDirective,
    DetailSectionComponent,
    RelativeDateComponent,
    OrderMoneyDetailsComponent,
    OrderDetailSummaryComponent,
    NgTemplateOutlet,
    TranslatePipe,
    MatExpansionModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    ActorReferenceComponent,
    EntityLinkComponent,
    InfoCardComponent,
    StatusChipComponent,
    StatusTimelineComponent,
    UserInfoComponent,
  ],
  templateUrl: './order-detail.component.html',
  styleUrl: './order-detail.component.scss',
})
export class OrderDetailComponent {
  private readonly api = inject(OrdersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  readonly permissions = ORDER_PERMISSIONS;
  readonly packingPermissions = SHIPMENT_PERMISSIONS;
  readonly confirmationBusy = signal(false);

  private readonly detail = createDetailPage<Order>({
    route: this.route,
    fetch: (id) => this.api.show(id),
    // 404 is the contract; 500 is what the backend actually returns today for
    // an unknown id (`Admin\OrderController::show` has no try/catch and
    // `BaseService::findOneById` throws a bare \Exception, which has no
    // renderer in `bootstrap/app.php`). Both mean "no such order" here, so
    // both render the not-found state instead of a crash screen. See
    // admin-dashboard-frontend-documentation/features/orders.md, Constraint 8.
    notFoundOn: [404, 500],
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  downloadConfirmation(): void {
    const order = this.record();
    const admin = this.session.admin();
    if (
      !order ||
      !admin ||
      this.confirmationBusy() ||
      !this.permissionService.has(admin.role, this.permissions.show)
    )
      return;

    this.confirmationBusy.set(true);
    this.api
      .confirmation(order.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.confirmationBusy.set(false)),
      )
      .subscribe({
        next: (blob) => {
          if (
            this.record()?.id !== order.id ||
            this.session.admin()?.id !== admin.id ||
            !this.permissionService.has(this.session.admin()?.role, this.permissions.show)
          )
            return;
          if (!blob.size || !blob.type.startsWith('text/html')) {
            this.toast.error('orders.actions.confirmationFailed');
            return;
          }
          downloadBlob(blob, `order-${order.id}-confirmation.html`, this.document);
        },
        error: () => this.toast.error('orders.actions.confirmationFailed'),
      });
  }

  reload(): void {
    this.detail.reload();
  }

  readonly statusLabels = translatedComputed(() => orderStatusLabels(this.i18n));
  readonly paymentStatusLabels = translatedComputed(() => orderPaymentStatusLabels(this.i18n));
  readonly shippingStatusLabels = translatedComputed(() => orderShippingStatusLabels(this.i18n));
  readonly paymentStatusChipLabels = translatedComputed(() => paymentStatusLabels(this.i18n));
  readonly paymentProviderChipLabels = translatedComputed(() => paymentProviderLabels(this.i18n));

  /** Provider display name for the embedded payments tab. */
  providerLabel(provider: string | null): string {
    return provider
      ? (this.paymentProviderChipLabels()[provider] ?? provider)
      : this.i18n.instant('orders.emptyValue');
  }

  readonly statusVariant = orderStatusVariant;
  readonly paymentStatusVariant = orderPaymentStatusVariant;
  readonly paymentChipVariant = paymentStatusChipVariant;
  readonly shippingStatusVariant = orderShippingStatusVariant;

  readonly items = computed<readonly OrderItem[]>(() => this.record()?.items ?? []);

  /**
   * Embedded line items on the shared Tagus table (mobile card collapse and
   * entity links included). Money stays a DECIMAL string end-to-end.
   */
  /** Line-item rows open the product; payment rows open the payment — each gated on its own show key. */
  readonly itemRowLink = (item: OrderItem): (string | number)[] | null =>
    this.canOpen('product') ? entityCommands('product', item.product_id) : null;
  readonly paymentRowLink = (payment: Payment): (string | number)[] | null =>
    this.canOpen('payment') ? entityCommands('payment', payment.id) : null;

  private canOpen(type: EntityType): boolean {
    return this.permissionService.has(
      this.session.admin()?.role,
      ENTITY_DESTINATIONS[type].permission,
    );
  }

  readonly itemColumns = translatedComputed<readonly DataTableColumn<OrderItem>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    { key: 'image', header: this.i18n.instant('imagePreview.column') },
    {
      reference: (item) => ({ type: 'product' as const, id: item.product_id }),
      key: 'product',
      header: this.i18n.instant('orders.items.columns.product'),
    },
    {
      key: 'sku',
      header: this.i18n.instant('orders.items.columns.sku'),
      reference: (item) => ({ type: 'product', id: item.product_id }),
    },
    {
      key: 'unit_price',
      header: this.i18n.instant('orders.items.columns.unitPrice'),
      align: 'end',
    },
    {
      key: 'unit_discount',
      header: this.i18n.instant('orders.items.columns.unitDiscount'),
      align: 'end',
    },
    { key: 'tax_amount', header: this.i18n.instant('orders.items.columns.tax'), align: 'end' },
    { key: 'quantity', header: this.i18n.instant('orders.items.columns.quantity'), align: 'end' },
    {
      key: 'line_total',
      header: this.i18n.instant('orders.items.columns.lineTotal'),
      align: 'end',
    },
  ]);

  readonly paymentColumns = translatedComputed<readonly DataTableColumn<Payment>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (payment) => ({ type: 'payment' as const, id: payment.id }),
      key: 'provider',
      header: this.i18n.instant('payments.columns.provider'),
      cell: (payment) => this.providerLabel(payment.provider),
    },
    {
      key: 'provider_transaction_id',
      header: this.i18n.instant('payments.columns.transaction'),
      cell: (payment) => payment.provider_transaction_id ?? this.emptyValue(),
    },
    { key: 'amount', header: this.i18n.instant('payments.columns.amount'), align: 'end' },
    { key: 'status', header: this.i18n.instant('payments.columns.status') },
    {
      key: 'refunded_amount',
      header: this.i18n.instant('payments.columns.refundedAmount'),
      align: 'end',
    },
    { key: 'paid_at', header: this.i18n.instant('payments.columns.paidAt'), align: 'end' },
  ]);
  readonly addresses = computed<readonly OrderAddress[]>(() => this.record()?.addresses ?? []);
  readonly notes = computed<readonly OrderNote[]>(() => this.record()?.notes ?? []);
  /**
   * The show endpoint eager-loads `payments` (embedded via the Payment
   * module's admin resource) — a complete embedded collection, not a partial
   * API page (CLAUDE.md "Relationship navigation").
   */
  readonly payments = computed<readonly Payment[]>(() => this.record()?.payments ?? []);
  /**
   * Newest first. `OrderStatusHistory` disables `updated_at` and the backend
   * applies no ordering to the eager-load, so the order is imposed here.
   */
  readonly history = computed<readonly OrderStatusHistoryEntry[]>(() =>
    [...(this.record()?.status_history ?? [])].sort(
      (a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id - a.id,
    ),
  );

  /**
   * The shared timeline's entries, mapped from the newest-first history: the
   * chip reads the from → to transition (a null from-status is the origin),
   * the timestamp and the reduced actor ride the timeline's own slots, and
   * the operator's comment becomes the note.
   */
  readonly timelineEntries = computed<readonly StatusTimelineEntry[]>(() =>
    this.history().map((entry) => ({
      label: this.timelineLabel(entry),
      at: entry.created_at,
      actor: this.timelineActor(entry),
      variant: this.statusVariant((entry.to_status ?? null) as never),
      note: entry.comment ?? null,
    })),
  );

  /** "From → To" like the old timeline head; a null from-status is the origin. */
  timelineLabel(entry: OrderStatusHistoryEntry): string {
    const to = this.historyStatusLabel(entry.to_status);
    return entry.from_status ? `${this.historyStatusLabel(entry.from_status)} → ${to}` : to;
  }

  /**
   * The reduced actor kind ("Admin") rides the name slot so the shared label
   * keeps the kind + muted `#id` treatment — the raw FQCN never renders.
   * A row with no actor id at all contributes no actor line.
   */
  private timelineActor(entry: OrderStatusHistoryEntry): StatusTimelineEntry['actor'] {
    if (!entry.changed_by_id) {
      return null;
    }
    const labelKey = orderActorLabelKey(entry.changed_by_type);
    return {
      id: entry.changed_by_id,
      name:
        (labelKey ? this.i18n.instant(labelKey) : this.i18n.instant('orders.actors.unknown')) ||
        null,
      type: entry.changed_by_type ?? null,
    };
  }

  /**
   * The buyer as a polymorphic actor reference — `user` is one of the four
   * resolvable actor kinds, so the reference links through `users.show` and
   * keeps the name + muted-`#id` treatment. `null` (no buyer id) renders the
   * translated dash.
   */
  customerActor(record: Order): { id: number; name: string | null; type: string } | null {
    if (!record.user_id) {
      return null;
    }
    return { id: record.user_id, name: record.user?.name ?? null, type: 'user' };
  }

  readonly title = computed(() => this.record()?.order_number ?? '');
  readonly unitCount = computed(() => {
    const current = this.record();
    return current ? orderItemCount(current) : null;
  });

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: 'orders.detail.tabs.items',
      icon: 'ri-shopping-bag-line',
      count: this.items().length,
    },
    {
      id: 'addresses',
      labelKey: 'orders.detail.tabs.addresses',
      icon: 'ri-map-pin-line',
      count: this.addresses().length,
    },
    {
      id: 'timeline',
      labelKey: 'orders.detail.tabs.timeline',
      icon: 'ri-time-line',
      count: this.history().length,
    },
    {
      id: 'payments',
      labelKey: 'payments.title',
      icon: 'ri-bank-card-line',
      count: this.payments().length,
      permission: PAYMENT_PERMISSIONS.show,
    },
    {
      id: 'notes',
      labelKey: 'orders.detail.tabs.notes',
      icon: 'ri-sticky-note-line',
      count: this.notes().length,
    },
  ]);

  readonly relatedTabs = computed(() => relatedDetailTabs('order', this.record()?.id));

  backToList(): void {
    void this.router.navigate(['/orders']);
  }

  tenantName(record: Order): string {
    return record.tenant?.name?.trim() || `#${record.tenant_id}`;
  }

  customerName(record: Order): string {
    return record.user?.name ?? (record.user_id ? `#${record.user_id}` : this.emptyValue());
  }

  addressLabel(address: OrderAddress): string {
    return address.type === 'billing'
      ? this.i18n.instant('orders.detail.addresses.billing')
      : this.i18n.instant('orders.detail.addresses.shipping');
  }

  addressName(address: OrderAddress): string {
    return [address.first_name, address.last_name].filter(Boolean).join(' ') || this.emptyValue();
  }

  /** Street → city → state → postcode → country, skipping the blank parts. */
  addressLines(address: OrderAddress): readonly string[] {
    return [
      address.address_line_1,
      address.address_line_2,
      [address.city, address.state, address.postal_code].filter(Boolean).join(', '),
      address.country,
    ].filter((line): line is string => Boolean(line && line.trim()));
  }

  /**
   * `changed_by_type` / `created_by_type` arrive as PHP fully-qualified class
   * names (the module's morph map covers only `order`). Only the four kinds
   * with an implemented detail route become links; the raw class name is never
   * rendered.
   */
  actorType(type: string | null | undefined): EntityType | null {
    return orderActorEntityType(type);
  }

  /**
   * The payload carries the actor's **id only** — no name — so the best
   * available label is "kind #id". An unrecognised or absent kind degrades to
   * a neutral string rather than echoing the namespace.
   */
  actorLabel(type: string | null | undefined, id: number | null | undefined): string {
    const labelKey = orderActorLabelKey(type);
    if (!labelKey) {
      return id
        ? `${this.i18n.instant('orders.actors.unknown')} #${id}`
        : this.i18n.instant('orders.detail.timeline.systemActor');
    }
    const name = this.i18n.instant(labelKey);
    return id ? `${name} #${id}` : name;
  }

  /**
   * The umbrella invoice's number (079-multi-vendor-checkout). `show`
   * eager-loads `invoice`, so `invoice_number` is present whenever
   * `invoice_id` is; `#id` is the defensive fallback and the dash covers a
   * pre-invoice-module order.
   */
  invoiceLabel(record: Order): string {
    return orderInvoiceLabel(record, this.emptyValue());
  }

  /**
   * The vendor whose products this order holds. `show` eager-loads `vendor`,
   * so the name is present whenever `vendor_id` is; `#id` is the defensive
   * fallback. A null `vendor_id` is a tenant/platform-owned order and reads
   * the explicit "platform-owned" label rather than a dash, so the absence is
   * a statement and not a missing value.
   */
  vendorLabel(record: Order): string {
    return orderVendorLabel(record, this.i18n.instant('orders.detail.platformOwned'));
  }

  currencyName(record: Order): string {
    return (
      record.currency?.name?.trim() ||
      (record.currency_id ? `#${record.currency_id}` : this.emptyValue())
    );
  }

  historyStatusLabel(value: string | null): string {
    return value ? (this.statusLabels()[value] ?? value) : this.emptyValue();
  }

  emptyValue(): string {
    return this.i18n.instant('orders.emptyValue');
  }
}
