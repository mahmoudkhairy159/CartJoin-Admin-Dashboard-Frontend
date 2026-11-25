import { formatMoney } from '@shared/utils/money-format';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { PaymentDetailSummaryComponent } from './payment-detail-summary.component';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import {
  Payment,
  PaymentActorRef,
  PaymentAffectedOrder,
  PaymentRefundLine,
} from '@domain/models/payment.model';
import { RefundStatus } from '@domain/enums/refund-status';
// The embedded rows render with the owning features' own generated chip maps
// rather than a second transcription of the same enums (CLAUDE.md rule 7).
import {
  orderPaymentStatusLabels as buildOrderPaymentStatusLabels,
  orderStatusLabels as buildOrderStatusLabels,
  orderPaymentStatusVariant as resolveOrderPaymentStatusVariant,
  orderStatusVariant as resolveOrderStatusVariant,
} from '@features/orders/order-display.util';
import {
  refundStatusLabels as buildRefundStatusLabels,
  refundStatusVariant as resolveRefundStatusVariant,
} from '@features/refunds/refund-display.util';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { actorLabelKey, resolveActorEntityType } from '@shared/utils/actor-label';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { VendorNamePipe } from '@shared/pipes/vendor-name.pipe';
import { createDetailPage } from '@shared/utils/detail-page';
import { ENTITY_DESTINATIONS, EntityType, entityCommands } from '@shared/utils/entity-destinations';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { PAYMENT_PERMISSIONS } from '../../payments.permissions';
import { PaymentsApiService } from '../../services/payments-api.service';
import {
  paymentIntentStatusLabels,
  paymentIntentStatusVariant,
  paymentIsInvoiceLevel,
  paymentOrderLabel,
  paymentProviderLabels,
  paymentStatusLabels,
  paymentStatusVariant,
} from '../../payment-display.util';

/**
 * Read-only payment detail. `GET /payments/{payment}` returns
 * `PaymentDetailResource` — a show-only projection that eager-loads the owning
 * tenant, the order, the umbrella invoice, the currency, the gateway intent,
 * the manual confirmer and the complete refund set, and computes
 * `affected_orders` / `net_amount` server-side. The whole overview therefore
 * renders from the **one** show response.
 *
 * There is no admin approve/reject/refund endpoint (those live on the tenant
 * guard), so the header carries navigation only.
 */
@Component({
  selector: 'app-payment-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    TechnicalDetailsComponent,
    PaymentDetailSummaryComponent,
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
    EntityLinkComponent,
    InfoCardComponent,
    JsonViewerComponent,
    StatCardComponent,
    StatusChipComponent,
    VendorNamePipe,
  ],
  templateUrl: './payment-detail.component.html',
  styleUrl: './payment-detail.component.scss',
})
export class PaymentDetailComponent {
  readonly formatMoney = formatMoney;
  private readonly api = inject(PaymentsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly tenantLookup = inject(TenantLookup);

  readonly permissions = PAYMENT_PERMISSIONS;

  private readonly detail = createDetailPage<Payment>({
    route: this.route,
    fetch: (id) => this.api.show(id),
    // 404 is the contract; 500 is what the backend actually returns today for
    // an unknown id (`findOrFail`'s ModelNotFoundException has no renderer in
    // `bootstrap/app.php` for this guard). Both mean "no such payment" here,
    // so both render the not-found state instead of a crash screen. See
    // admin-dashboard-frontend-documentation/features/payments.md.
    notFoundOn: [404, 500],
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly statusLabels = translatedComputed(() => paymentStatusLabels(this.i18n));
  readonly providerLabels = translatedComputed(() => paymentProviderLabels(this.i18n));
  readonly intentStatusLabels = translatedComputed(() => paymentIntentStatusLabels(this.i18n));
  readonly orderStatusLabels = translatedComputed(() => buildOrderStatusLabels(this.i18n));
  readonly orderPaymentStatusLabels = translatedComputed(() =>
    buildOrderPaymentStatusLabels(this.i18n),
  );
  readonly refundStatusLabels = translatedComputed(() => buildRefundStatusLabels(this.i18n));

  readonly statusVariant = paymentStatusVariant;
  readonly intentStatusVariant = paymentIntentStatusVariant;

  readonly title = computed(() => {
    const current = this.record();
    return current ? current.provider_transaction_id?.trim() || `#${current.id}` : '';
  });

  /**
   * Name the owning order, or the umbrella invoice for an invoice-level payment.
   */
  readonly subtitle = computed(() => {
    const current = this.record();
    if (!current) return '';
    if (current.order_id) return current.order?.order_number?.trim() || `#${current.order_id}`;
    return current.invoice_id
      ? current.invoice?.invoice_number?.trim() || `#${current.invoice_id}`
      : paymentOrderLabel(current, this.i18n);
  });

  /**
   * Scoped on the **payment itself**, not on its order: `RefundFilter`
   * implements `paymentId()`, so the server-paginated Refunds list is always
   * reachable — including for an invoice-level payment whose `order_id` is
   * null, which previously produced no tabs at all.
   *
   * The order-scoped set is appended when this payment does target a single
   * order, so its siblings (shipments, order refunds, …) stay one hop away.
   */
  readonly relatedTabs = computed(() => {
    const current = this.record();
    return [
      ...relatedDetailTabs('payment', current?.id),
      ...relatedDetailTabs('order', current?.order_id),
    ];
  });

  /** Orders this payment settles — one row, or every child of the invoice. */
  readonly affectedOrders = computed<readonly PaymentAffectedOrder[]>(
    () => this.record()?.affected_orders ?? [],
  );

  /** The complete refund set embedded by the show resource, newest first. */
  readonly refunds = computed<readonly PaymentRefundLine[]>(() => this.record()?.refunds ?? []);

  /**
   * Overview plus an "Orders settled" tab. The embedded refund set stays in
   * the Overview accordion rather than becoming a second local tab, because
   * `relatedTabs` already contributes the canonical server-paginated Refunds
   * list for this payment and two identically-named tabs would be a defect.
   * `affected_orders` has no such equivalent — no admin order filter selects
   * by payment — so it earns a tab of its own.
   */
  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'settled-orders',
      labelKey: 'payments.detail.settledOrders.title',
      icon: 'ri-shopping-bag-line',
      count: this.affectedOrders().length,
    },
  ]);

  readonly settledOrderRowLink = (row: PaymentAffectedOrder): (string | number)[] | null =>
    this.canOpen('order') ? entityCommands('order', row.id) : null;

  readonly refundRowLink = (row: PaymentRefundLine): (string | number)[] | null =>
    this.canOpen('refund') ? entityCommands('refund', row.id) : null;

  private canOpen(type: EntityType): boolean {
    return this.permissionService.has(
      this.session.admin()?.role,
      ENTITY_DESTINATIONS[type].permission,
    );
  }

  readonly settledOrderColumns = translatedComputed<
    readonly DataTableColumn<PaymentAffectedOrder>[]
  >(() => [
    {
      key: 'order_number',
      header: this.i18n.instant('payments.detail.settledOrders.orderNumber'),
      reference: (row) => ({ type: 'order' as const, id: row.id }),
      referenceName: (row) => row.order_number,
    },
    { key: 'status', header: this.i18n.instant('payments.detail.settledOrders.status') },
    {
      key: 'payment_status',
      header: this.i18n.instant('payments.detail.settledOrders.paymentStatus'),
    },
    {
      key: 'vendor_id',
      header: this.i18n.instant('payments.detail.settledOrders.vendor'),
      reference: (row) => ({ type: 'vendor' as const, id: row.vendor_id }),
    },
    {
      key: 'grand_total',
      header: this.i18n.instant('payments.detail.settledOrders.grandTotal'),
      align: 'end',
    },
  ]);

  readonly refundColumns = translatedComputed<readonly DataTableColumn<PaymentRefundLine>[]>(() => [
    {
      key: 'id',
      header: this.i18n.instant('table.columns.id'),
      reference: (row) => ({ type: 'refund' as const, id: row.id }),
    },
    { key: 'status', header: this.i18n.instant('payments.detail.refunds.status') },
    {
      key: 'amount',
      header: this.i18n.instant('payments.detail.refunds.amount'),
      align: 'end',
    },
    { key: 'created_at', header: this.i18n.instant('payments.detail.refunds.createdAt') },
  ]);

  backToList(): void {
    void this.router.navigate(['/payments']);
  }

  /**
   * The show payload now embeds the owning tenant, so its translated name is
   * available without the session-cached lookup. Both fall back before the
   * bare id: embedded name → embedded code → lookup → `#id`.
   */
  tenantName(record: Payment): string {
    return (
      record.tenant?.name?.trim() ||
      record.tenant?.code?.trim() ||
      this.tenantLookup.nameFor(record.tenant_id) ||
      `#${record.tenant_id}`
    );
  }

  /**
   * A money figure for display: the DECIMAL **string** and the ISO code,
   * concatenated. Never arithmetic and never `parseFloat` (CLAUDE.md rule 6).
   */
  money(record: Payment, value: string | null | undefined): string {
    if (value === null || value === undefined || value === '') {
      return this.emptyValue();
    }
    const code = record.currency?.code?.trim();
    return code ? `${value} ${code}` : value;
  }

  /** `net_amount` is computed server-side; fall back to the gross figure. */
  netAmount(record: Payment): string {
    return this.money(record, record.net_amount ?? record.amount);
  }

  /**
   * Refunded money that has actually **settled**: `refunded_amount` is the
   * server's settled-only sum (bcmath) and is the same figure `net_amount`
   * subtracts, so the two KPIs always reconcile. `refunds_total` deliberately
   * sums *every* embedded refund — pending and failed included — so preferring
   * it made "Refunded" disagree with "Net retained" whenever a non-succeeded
   * refund existed (audit F3). It is never used as money here again; the
   * outstanding legs are shown as labelled counts below.
   */
  refundedTotal(record: Payment): string {
    return this.money(record, record.refunded_amount ?? record.refunds_total);
  }

  /**
   * Refund requests still in flight, labelled separately from settled money:
   * `PENDING` (gateway leg outstanding) plus `MANUAL_PENDING` (awaiting a
   * human). Counts only — no money is summed client-side (CLAUDE.md rule 6).
   */
  pendingRefundCount(record: Payment): number {
    return this.countRefundsByStatus(record, [RefundStatus.PENDING, RefundStatus.MANUAL_PENDING]);
  }

  /** Refund requests that failed at the gateway, labelled separately. */
  failedRefundCount(record: Payment): number {
    return this.countRefundsByStatus(record, [RefundStatus.FAILED]);
  }

  private countRefundsByStatus(record: Payment, statuses: readonly RefundStatus[]): number {
    return (record.refunds ?? []).filter(
      (refund) =>
        refund.status !== null && (statuses as readonly unknown[]).includes(refund.status),
    ).length;
  }

  /** Counts are stringified for `app-stat-card`, whose `value` is a string. */
  refundCount(record: Payment): string {
    return String(record.refunds_count ?? this.refunds().length);
  }

  intentStatusLabel(status: string | null | undefined): string {
    if (!status) {
      return this.emptyValue();
    }
    return this.intentStatusLabels()[status] ?? status;
  }

  orderStatusLabel(status: string | null | undefined): string {
    if (!status) {
      return this.emptyValue();
    }
    return this.orderStatusLabels()[status] ?? status;
  }

  orderPaymentStatusLabel(status: string | null | undefined): string {
    if (!status) {
      return this.emptyValue();
    }
    return this.orderPaymentStatusLabels()[status] ?? status;
  }

  refundStatusLabel(status: number | string | null | undefined): string {
    if (status === null || status === undefined) {
      return this.emptyValue();
    }
    return this.refundStatusLabels()[status] ?? String(status);
  }

  /**
   * The chip helpers are typed against their own feature's generated enum
   * union; embedded rows carry the raw wire value, so the cast is confined to
   * these three wrappers rather than sprayed across the template.
   */
  orderStatusVariant(status: string | null | undefined) {
    return resolveOrderStatusVariant((status ?? null) as never);
  }

  orderPaymentStatusVariant(status: string | null | undefined) {
    return resolveOrderPaymentStatusVariant((status ?? null) as never);
  }

  refundStatusVariant(status: number | string | null | undefined) {
    return resolveRefundStatusVariant((status ?? null) as never);
  }

  /**
   * `confirmed_by.type` is a raw PHP fully-qualified class name — the Payment
   * module installs no morph map — so only the four kinds with an implemented,
   * independently guarded detail route become links, and the class name is
   * never rendered (mirrors the refund detail; see `@shared/utils/actor-label`).
   */
  actorType(actor: PaymentActorRef | null | undefined): EntityType | null {
    return resolveActorEntityType(actor?.type);
  }

  actorLabel(actor: PaymentActorRef | null | undefined): string {
    if (!actor) {
      return this.i18n.instant('payments.actors.system');
    }
    const name = actor.name?.trim();
    if (name) {
      return name;
    }
    const labelKey = actorLabelKey(actor.type, 'payments.actors');
    if (!labelKey) {
      return actor.id
        ? `${this.i18n.instant('payments.actors.unknown')} #${actor.id}`
        : this.i18n.instant('payments.actors.system');
    }
    const kind = this.i18n.instant(labelKey);
    return actor.id ? `${kind} #${actor.id}` : kind;
  }

  /** True when `metadata` carries anything worth opening the viewer for. */
  hasMetadata(record: Payment): boolean {
    const metadata = record.metadata;
    return !!metadata && typeof metadata === 'object' && Object.keys(metadata).length > 0;
  }

  /** True when the payment charges the umbrella invoice, not a single order. */
  isInvoiceLevel = paymentIsInvoiceLevel;

  orderNumber(record: Payment): string {
    return paymentOrderLabel(record, this.i18n);
  }

  providerLabel(record: Payment): string {
    return this.providerLabels()[record.provider] ?? record.provider;
  }

  currencyName(record: Payment): string {
    return (
      record.currency?.name?.trim() ||
      record.currency?.code?.trim() ||
      (record.currency_id ? `#${record.currency_id}` : this.emptyValue())
    );
  }

  emptyValue(): string {
    return this.i18n.instant('payments.emptyValue');
  }
}
