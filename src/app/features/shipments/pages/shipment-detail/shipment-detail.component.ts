import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { ShipmentDetailSummaryComponent } from './shipment-detail-summary.component';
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
  Shipment,
  ShipmentAddress,
  ShipmentEvent,
  ShipmentLabel,
  ShipmentOrderItem,
  ShipmentRateQuote,
} from '@domain/models/shipment.model';
// The embedded `order` projection carries the **Orders** module's enums, so
// its chips reuse that feature's generated label maps rather than a second
// transcription of the same enums (CLAUDE.md rule 7).
import {
  orderShippingStatusLabels as buildOrderShippingStatusLabels,
  orderShippingStatusVariant as resolveOrderShippingStatusVariant,
} from '@features/orders/order-display.util';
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
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import {
  StatusTimelineComponent,
  StatusTimelineEntry,
} from '@shared/components/status-timeline/status-timeline.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { ENTITY_DESTINATIONS, EntityType, entityCommands } from '@shared/utils/entity-destinations';
import { SHIPMENT_PERMISSIONS } from '../../shipments.permissions';
import { ShipmentsApiService } from '../../services/shipments-api.service';
import {
  shipmentActorEntityType,
  shipmentActorLabelKey,
  shipmentMoney,
  shipmentStatusLabels,
  shipmentStatusVariant,
  shippingMethodTypeLabels,
} from '../../shipment-display.util';

/**
 * Read-only outbound-shipment detail.
 *
 * `GET /shipments/{shipment}` now declares its own `showWith()` — tenant,
 * vendor, shipping method (+ its zone), events, the owning order with its
 * currency/customer/invoice/addresses/items, the carrier labels, the rate
 * quotes and the `created_by` actor — plus `withCount('events')`. The detail
 * payload is therefore a **superset** of a list row, not the thinner
 * `['tenant']`-only inheritance it used to be. Every relation is still
 * optional on the interface (the list projection shares it) and every block
 * renders conditionally.
 *
 * Deliberately absent, because the columns do not exist anywhere in the
 * `shipments` migration: weight, dimensions, package contents, origin
 * address, shipment-level cost, carrier service level, and any per-shipment
 * split of the order's lines. No ETA is computed either — the shipping
 * method's `estimated_days` is rendered as a transit estimate, nothing more.
 *
 * A `rate_quote` is an **indicative carrier price**, never a charged cost,
 * and is labelled as such.
 *
 * There is no admin create/update/append-event endpoint (tenant/vendor-guard
 * operations), so the header carries navigation only — no action buttons.
 */
@Component({
  selector: 'app-shipment-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    RelativeDateComponent,
    TechnicalDetailsComponent,
    ShipmentDetailSummaryComponent,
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
    EmptyStateComponent,
    EntityLabelComponent,
    EntityLinkComponent,
    InfoCardComponent,
    StatCardComponent,
    StatusChipComponent,
    StatusTimelineComponent,
  ],
  templateUrl: './shipment-detail.component.html',
  styleUrl: './shipment-detail.component.scss',
})
export class ShipmentDetailComponent {
  private readonly api = inject(ShipmentsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly permissions = SHIPMENT_PERMISSIONS;

  private readonly detail = createDetailPage<Shipment>({
    route: this.route,
    fetch: (id) => this.api.show(id),
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly statusLabels = translatedComputed(() => shipmentStatusLabels(this.i18n));
  readonly methodTypeLabels = translatedComputed(() => shippingMethodTypeLabels(this.i18n));
  readonly orderShippingStatusLabels = translatedComputed(() =>
    buildOrderShippingStatusLabels(this.i18n),
  );
  readonly statusVariant = shipmentStatusVariant;
  readonly orderShippingStatusVariant = resolveOrderShippingStatusVariant;

  /**
   * The header title is the shipment's most readable reference: its tracking
   * number, then the owning order's human number, and only when neither
   * exists the muted `#id`.
   */
  readonly title = computed(() => {
    const current = this.record();
    if (!current) return '';
    return current.tracking_number ?? current.order?.order_number ?? `#${current.id}`;
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    if (!current) return '';
    return current.tenant?.name ?? `#${current.tenant_id}`;
  });

  /**
   * `events` arrives pre-ordered by the relation's default scope — sort
   * client-side by `occurred_at`, newest first, as with the order timeline.
   */
  readonly events = computed<readonly ShipmentEvent[]>(() =>
    [...(this.record()?.events ?? [])].sort((a, b) => {
      const byDate = (b.occurred_at ?? '').localeCompare(a.occurred_at ?? '');
      return byDate !== 0 ? byDate : b.id - a.id;
    }),
  );

  readonly hasEvents = computed(() => this.events().length > 0);

  /**
   * The shared timeline owns the presentation only — the feature maps its
   * event shape onto it here: the translated status label and chip tone from
   * the generated enum maps, the UTC instant, and the location plus the
   * carrier's free-text description joined into one note line.
   */
  readonly timelineEntries = computed<readonly StatusTimelineEntry[]>(() =>
    this.events().map((event) => ({
      label: this.statusLabels()[event.status] ?? String(event.status),
      at: event.occurred_at,
      variant: shipmentStatusVariant(event.status),
      note:
        [
          event.location,
          event.description,
          event.is_test
            ? this.i18n.instant('deliveryOperations.testEvent')
            : event.is_verified
              ? this.i18n.instant('deliveryOperations.verifiedEvent')
              : null,
        ]
          .map((part) => part?.trim())
          .filter((part): part is string => !!part)
          .join(' · ') || null,
    })),
  );

  /**
   * `withCount('events')` when present, otherwise the embedded collection's
   * own length — the two agree, and the count survives a payload that
   * embedded the rows but not the aggregate.
   */
  readonly eventsCount = computed(() => this.record()?.events_count ?? this.events().length);

  readonly orderItems = computed<readonly ShipmentOrderItem[]>(
    () => this.record()?.order_items ?? [],
  );
  readonly labels = computed<readonly ShipmentLabel[]>(() => this.record()?.labels ?? []);
  readonly rateQuotes = computed<readonly ShipmentRateQuote[]>(
    () => this.record()?.rate_quotes ?? [],
  );

  readonly destinationAddress = computed<ShipmentAddress | null>(
    () => this.record()?.destination_address ?? null,
  );
  readonly billingAddress = computed<ShipmentAddress | null>(
    () => this.record()?.billing_address ?? null,
  );

  /** ISO code of the owning order's currency — the only code on this payload. */
  readonly orderCurrencyCode = computed(() => this.record()?.order?.currency?.code ?? null);

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => {
    const base: DetailTabDescriptor[] = [
      { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    ];
    if (this.hasEvents()) {
      base.push({
        id: 'timeline',
        labelKey: 'shipments.detail.tabs.events',
        icon: 'ri-time-line',
        count: this.eventsCount(),
      });
    }
    if (this.orderItems().length > 0) {
      base.push({
        id: 'items',
        labelKey: 'shipments.detail.tabs.items',
        icon: 'ri-list-check-2',
        count: this.orderItems().length,
      });
    }
    if (this.labels().length > 0) {
      base.push({
        id: 'labels',
        labelKey: 'shipments.detail.tabs.labels',
        icon: 'ri-price-tag-3-line',
        count: this.labels().length,
      });
    }
    if (this.rateQuotes().length > 0) {
      base.push({
        id: 'quotes',
        labelKey: 'shipments.detail.tabs.quotes',
        icon: 'ri-price-tag-line',
        count: this.rateQuotes().length,
      });
    }
    return base;
  });

  /**
   * Related lists hang off the **order**, not the shipment: no admin list
   * filter accepts a `shipmentId`, so there is no `'shipment'` case in the
   * registry to add. The order's verified related tabs are the correct set.
   */
  readonly relatedTabs = computed(() => relatedDetailTabs('order', this.record()?.order_id));

  /* ---- embedded tables ------------------------------------------------ */

  readonly itemColumns = translatedComputed<readonly DataTableColumn<ShipmentOrderItem>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'sku',
      header: this.i18n.instant('shipments.detail.items.sku'),
      reference: (row) => ({ type: 'product' as const, id: row.product_id ?? 0 }),
    },
    { key: 'product_name', header: this.i18n.instant('shipments.detail.items.name') },
    { key: 'quantity', header: this.i18n.instant('shipments.detail.items.quantity'), align: 'end' },
    {
      key: 'unit_price',
      header: this.i18n.instant('shipments.detail.items.unitPrice'),
      align: 'end',
    },
    {
      key: 'line_total',
      header: this.i18n.instant('shipments.detail.items.lineTotal'),
      align: 'end',
    },
  ]);

  readonly labelColumns = translatedComputed<readonly DataTableColumn<ShipmentLabel>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    { key: 'provider', header: this.i18n.instant('shipments.detail.labels.provider') },
    { key: 'tracking_number', header: this.i18n.instant('shipments.columns.trackingNumber') },
    { key: 'created_at', header: this.i18n.instant('shipments.columns.createdAt') },
    { key: 'label_url', header: this.i18n.instant('shipments.detail.labels.document') },
  ]);

  readonly quoteColumns = translatedComputed<readonly DataTableColumn<ShipmentRateQuote>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    { key: 'provider', header: this.i18n.instant('shipments.detail.quotes.provider') },
    { key: 'amount', header: this.i18n.instant('shipments.detail.quotes.amount'), align: 'end' },
    { key: 'expires_at', header: this.i18n.instant('shipments.detail.quotes.expiresAt') },
  ]);

  /** Item rows open the product, each gated on the product show key. */
  readonly itemRowLink = (row: ShipmentOrderItem): (string | number)[] | null =>
    row.product_id && this.canOpen('product') ? entityCommands('product', row.product_id) : null;

  private canOpen(type: EntityType): boolean {
    return this.permissionService.has(
      this.session.admin()?.role,
      ENTITY_DESTINATIONS[type].permission,
    );
  }

  backToList(): void {
    void this.router.navigate(['/shipments']);
  }

  methodTypeLabel(record: Shipment): string | null {
    const type = record.shipping_method?.type;
    if (type === null || type === undefined) {
      return null;
    }
    return this.methodTypeLabels()[type] ?? String(type);
  }

  /**
   * Money: the ISO code and the DECIMAL string, **concatenated**. Never
   * `Number()` / `parseFloat` (CLAUDE.md rule 6).
   */
  money(amount: string | null | undefined, code: string | null | undefined): string {
    return shipmentMoney(amount, code) ?? this.emptyValue();
  }

  orderMoney(amount: string | null | undefined): string {
    return this.money(amount, this.orderCurrencyCode());
  }

  /** A quote carries its own currency — never the order's. */
  quoteAmount(quote: ShipmentRateQuote): string {
    return this.money(quote.amount, quote.currency?.code ?? null);
  }

  /** Transit estimate in days; `null` when the method declares none. */
  estimatedTransitDays(record: Shipment): number | null {
    return record.shipping_method?.estimated_days ?? null;
  }

  /** Recipient's display name from the shipping address, or `null`. */
  addressName(address: ShipmentAddress | null): string | null {
    if (!address) return null;
    const name = [address.first_name, address.last_name].filter(Boolean).join(' ').trim();
    return name || null;
  }

  /** The postal block the way an envelope reads, city line compacted. */
  addressLines(address: ShipmentAddress | null): readonly string[] {
    if (!address) return [];
    const lines: string[] = [];
    for (const value of [address.address_line_1, address.address_line_2]) {
      if (value) lines.push(value);
    }
    const cityLine = [address.postal_code, address.city].filter(Boolean).join(' ');
    const locality = [cityLine, address.state].filter(Boolean).join(', ');
    if (locality) lines.push(locality);
    if (address.country) lines.push(address.country);
    return lines;
  }

  actorType(type: string | null | undefined): EntityType | null {
    return shipmentActorEntityType(type);
  }

  /**
   * Mirrors the Orders timeline actor resolver. `created_by_*` is never
   * written by `ShipmentService` today, so this is only reachable once the
   * backend starts recording it; an unrecognised class name degrades to a
   * neutral "unknown actor" string rather than leaking the namespace.
   */
  actorLabel(type: string | null | undefined, id: number | null | undefined): string {
    const labelKey = shipmentActorLabelKey(type);
    if (!labelKey) {
      return id
        ? `${this.i18n.instant('shipments.actors.unknown')} #${id}`
        : this.i18n.instant('shipments.actors.system');
    }
    const name = this.i18n.instant(labelKey);
    return id ? `${name} #${id}` : name;
  }

  emptyValue(): string {
    return this.i18n.instant('shipments.emptyValue');
  }
}
