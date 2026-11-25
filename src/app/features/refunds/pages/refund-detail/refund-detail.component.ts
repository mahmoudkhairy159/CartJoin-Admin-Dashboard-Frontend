import { formatMoney } from '@shared/utils/money-format';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatExpansionModule } from '@angular/material/expansion';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { RefundStatus } from '@domain/enums/refund-status';
import {
  Refund,
  RefundActorRef,
  RefundItemLine,
  RefundStatusHistoryEntry,
} from '@domain/models/refund.model';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { paymentProviderLabels } from '@features/payments/payment-display.util';
import {
  refundDestinationLabels,
  refundFundingRailLabels,
  refundStatusLabels,
  refundStatusVariant,
  refundTenantLabel,
} from '@features/refunds/refund-display.util';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ActorReferenceComponent } from '@shared/components/actor-reference/actor-reference.component';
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
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import {
  StatusTimelineComponent,
  StatusTimelineEntry,
} from '@shared/components/status-timeline/status-timeline.component';
import { actorLabelKey } from '@shared/utils/actor-label';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { createDetailPage } from '@shared/utils/detail-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { REFUND_PERMISSIONS } from '../../refunds.permissions';
import { RefundsApiService } from '../../services/refunds-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';

/**
 * Read-only refund detail. `GET /refunds/{refund}` eager-loads the whole
 * screen — `order` (+ its `invoice`, `user`, `vendor`), `payment`, `tenant`,
 * `currency`, the three morph actors, `items` (+ their `orderItem` snapshot)
 * and `statusHistory` (+ `changedBy`) — so every tab renders from the **one**
 * show response: complete embedded collections, not partial API pages
 * (CLAUDE.md "Relationship navigation"). Every related fact is therefore a
 * readable label linked by real model id, never a bare `#<fk>`.
 *
 * The body is the shared `app-info-card` skeleton — summary (money and
 * intent), related records, lifecycle (timestamps and actors) — with the
 * status history mapped onto `app-status-timeline` and the three polymorphic
 * actors rendered through `app-actor-reference`.
 *
 * There is no admin settle/withdraw endpoint (tenant-guard operations), so
 * the header carries navigation only.
 */
@Component({
  selector: 'app-refund-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    NgTemplateOutlet,
    TranslatePipe,
    MatExpansionModule,
    ActionButtonComponent,
    ActorReferenceComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityLabelComponent,
    EntityLinkComponent,
    InfoCardComponent,
    StatusChipComponent,
    StatusTimelineComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './refund-detail.component.html',
  styleUrl: './refund-detail.component.scss',
})
export class RefundDetailComponent {
  readonly formatMoney = formatMoney;
  private readonly api = inject(RefundsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);
  readonly currencyLookup = inject(CurrencyLookup);

  readonly permissions = REFUND_PERMISSIONS;

  private readonly detail = createDetailPage<Refund>({
    route: this.route,
    fetch: (id) => this.api.show(id),
    // 404 is the contract (`abort(404)` in the controller). 500 also means
    // "no such refund" on this guard today; both render the not-found state
    // instead of a crash screen.
    notFoundOn: [404, 500],
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly statusLabels = translatedComputed(() => refundStatusLabels(this.i18n));
  readonly destinationLabels = translatedComputed(() => refundDestinationLabels(this.i18n));
  readonly fundingRailLabels = translatedComputed(() => refundFundingRailLabels(this.i18n));
  /**
   * The gateway is a Payments concept and its copy already exists there —
   * reusing the map keeps one source of truth for provider names (same
   * cross-feature dependency Orders already takes on Payments).
   */
  readonly providerLabels = translatedComputed(() => paymentProviderLabels(this.i18n));

  readonly statusVariant = refundStatusVariant;

  readonly items = computed<readonly RefundItemLine[]>(() => this.record()?.items ?? []);

  readonly itemColumns = translatedComputed<readonly DataTableColumn<RefundItemLine>[]>(() => [
    { key: 'order_item_id', header: this.i18n.instant('refunds.detail.items.product') },
    { key: 'quantity', header: this.i18n.instant('refunds.detail.items.quantity'), align: 'end' },
    { key: 'amount', header: this.i18n.instant('refunds.detail.items.amount'), align: 'end' },
    { key: 'tax_amount', header: this.i18n.instant('refunds.detail.items.tax'), align: 'end' },
  ]);
  /**
   * Newest first. The backend applies no ordering to the eager-load, so the
   * order is imposed here (mirrors OrderDetail's history handling).
   */
  readonly history = computed<readonly RefundStatusHistoryEntry[]>(() =>
    [...(this.record()?.status_history ?? [])].sort((a, b) =>
      (b.created_at ?? '').localeCompare(a.created_at ?? ''),
    ),
  );

  /**
   * The status history mapped onto the shared timeline shape: the chip shows
   * the transition (arrival status alone for the first entry), the tone comes
   * from the arrival status's variant, and the comment rides the note slot.
   */
  readonly timelineEntries = computed<readonly StatusTimelineEntry[]>(() =>
    this.history().map((entry) => ({
      label: this.transitionLabel(entry),
      at: entry.created_at,
      actor: this.actorReference(entry.changed_by),
      variant: refundStatusVariant(entry.to_status as RefundStatus),
      note: entry.comment,
    })),
  );

  private transitionLabel(entry: RefundStatusHistoryEntry): string {
    const to = this.statusLabels()[entry.to_status] ?? String(entry.to_status);
    if (entry.from_status === null || entry.from_status === undefined) {
      return to;
    }
    const from = this.statusLabels()[entry.from_status] ?? String(entry.from_status);
    return `${from} → ${to}`;
  }

  readonly title = computed(() => {
    const current = this.record();
    if (!current) return '';
    return current.provider_refund_id ?? `#${current.id}`;
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    if (!current) return '';
    return this.tenantName(current);
  });

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: 'refunds.detail.tabs.items',
      icon: 'ri-shopping-bag-line',
      count: this.items().length,
    },
    {
      id: 'timeline',
      labelKey: 'refunds.detail.tabs.timeline',
      icon: 'ri-time-line',
      count: this.history().length,
    },
  ]);

  readonly relatedTabs = computed(() => relatedDetailTabs('order', this.record()?.order_id));

  backToList(): void {
    void this.router.navigate(['/refunds']);
  }

  /**
   * Embedded tenant name first (`whenLoaded('tenant')`, translatable), then the
   * cached session-wide lookup, then the tenant's plain `code` column, then the
   * raw id. Used for the header subtitle, which always shows something.
   */
  tenantName(record: Refund): string {
    return refundTenantLabel(record, (id) => this.tenantLookup.nameFor(id));
  }

  /** Link name for the tenant fact; `null` → muted `#id` via the shared label. */
  tenantLabel(record: Refund): string | null {
    return (
      record.tenant?.name?.trim() ||
      this.tenantLookup.nameFor(record.tenant_id)?.trim() ||
      record.tenant?.code?.trim() ||
      null
    );
  }

  /** Real order number from the `order` embed; `null` → muted `#id`. */
  orderName(record: Refund): string | null {
    return record.order?.order_number?.trim() || null;
  }

  /**
   * Gateway name from the generated `PaymentGatewayProvider` map, never the raw
   * enum value. `null` for a payment the API left unloaded, and for a refund
   * with no payment at all (`payment_id` is nullable — a wallet refund has
   * none): the shared label then renders the muted `#id` fallback.
   */
  paymentLabel(record: Refund): string | null {
    const provider = record.payment?.provider;
    return (provider ? this.providerLabels()[provider] : null) ?? null;
  }

  /** The gateway's own transaction reference, shown as secondary meta. */
  paymentReference(record: Refund): string | null {
    return record.payment?.provider_transaction_id?.trim() || null;
  }

  /**
   * The umbrella invoice number, reached through `orders.invoice_id`. That
   * column is NULLABLE and there is no `refunds.invoice_id`, so "no invoice" is
   * a real state — rendered as the dash, never as a link to `/invoices/null`.
   * `null` → muted `#id` when the invoice exists but carries no number.
   */
  invoiceName(record: Refund): string | null {
    return record.invoice?.invoice_number?.trim() || null;
  }

  /** Buyer name/email from the `order.user` embed; `null` → muted `#id`. */
  customerLabel(record: Refund): string | null {
    return record.user?.name?.trim() || record.user?.email?.trim() || null;
  }

  /** Vendor name/slug (through the order); `null` → muted `#id`. */
  vendorLabel(record: Refund): string | null {
    return record.vendor?.name?.trim() || record.vendor?.slug?.trim() || null;
  }

  /** Line label: the denormalised product name; `null` → muted `#order_item_id`. */
  itemLabel(item: RefundItemLine): string | null {
    return item.product_name?.trim() || null;
  }

  /** Variant + SKU, joined for the line's secondary row; null when neither exists. */
  itemMeta(item: RefundItemLine): string | null {
    return [item.variant_name?.trim(), item.sku?.trim()].filter(Boolean).join(' · ') || null;
  }

  destinationLabel(record: Refund): string {
    return this.destinationLabels()[record.destination] ?? String(record.destination ?? '—');
  }

  /** The settling rail's label; `null` while the leg is unassigned. */
  fundingRailLabel(record: Refund): string | null {
    return record.funding_rail === null || record.funding_rail === undefined
      ? null
      : (this.fundingRailLabels()[record.funding_rail] ?? String(record.funding_rail));
  }

  /**
   * Settlement reference for the money movement (`DECIMAL`-adjacent evidence,
   * billing-hardening contract). `null` hides the row — never an empty cell.
   */
  settlementReference(record: Refund): string | null {
    return record.settlement_reference?.trim() || null;
  }

  /**
   * Three-state proof indicator: `true` → proof on file, `false` → none
   * attached, `undefined` → the payload predates the field and the row hides
   * entirely. Read-only: the admin guard exposes no proof endpoint, so this is
   * a badge and never a link or download.
   */
  settlementProof(record: Refund): boolean | null {
    return record.has_settlement_proof === undefined ? null : record.has_settlement_proof;
  }

  /**
   * `CurrencyLookup` is the preferred *name* source (the embed carries no
   * `name`), the embedded `code` the offline fallback; `null` → muted `#id`.
   */
  currencyLabel(record: Refund): string | null {
    return (
      this.currencyLookup.nameFor(record.currency_id)?.trim() ||
      record.currency?.code?.trim() ||
      null
    );
  }

  /**
   * Currency CODE for money suffixes — amounts are quoted in codes, not
   * display names, and only the payload's embedded `code` is one. The lookup's
   * `nameFor()` returns a display *name* ("Egyptian Pound"), never a code, so
   * falling back to it would corrupt the suffix; `null` hides it entirely.
   */
  currencyCode(record: Refund): string | null {
    return record.currency?.code?.trim() || null;
  }

  /**
   * Polymorphic actors (`initiated_by`/`settled_by`/`withdrawn_by`/
   * `changed_by`) mapped onto `app-actor-reference`. The payload's `name` —
   * present only when the morph target was loaded **and** has one — is the
   * label; a nameless actor falls back to the translated *kind* (rendered
   * `Kind · #id` by the shared label treatment) and an unmapped morph to the
   * neutral unknown string, so a raw PHP class name never reaches the screen
   * (CLAUDE.md, `actor-label`). `null` (absent actor) renders nothing.
   */
  actorReference(
    actor: RefundActorRef | null | undefined,
  ): { id: number; name: string | null; type: string | null } | null {
    if (!actor || actor.id === null || actor.id === undefined) {
      return null;
    }
    const labelKey = actorLabelKey(actor.type, 'refunds.actors');
    const name =
      actor.name?.trim() ||
      (labelKey ? this.i18n.instant(labelKey) : null) ||
      (actor.type ? this.i18n.instant('refunds.actors.unknown') : null);
    return { id: actor.id, name, type: actor.type };
  }

  emptyValue(): string {
    return this.i18n.instant('refunds.emptyValue');
  }
}
