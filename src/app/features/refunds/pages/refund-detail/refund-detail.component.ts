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
import { MatExpansionModule } from '@angular/material/expansion';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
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
  refundOrderLabel,
  refundStatusLabels,
  refundStatusVariant,
  refundTenantLabel,
} from '@features/refunds/refund-display.util';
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
import { actorLabelKey, resolveActorEntityType } from '@shared/utils/actor-label';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { EntityType } from '@shared/utils/entity-destinations';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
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
 * There is no admin settle/withdraw endpoint (tenant-guard operations), so
 * the header carries navigation only.
 */
@Component({
  selector: 'app-refund-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    TranslatePipe,
    MatExpansionModule,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    EntityLinkComponent,
    LocalDateTimePipe,
    StatusChipComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './refund-detail.component.html',
  styleUrl: './refund-detail.component.scss',
})
export class RefundDetailComponent {
  private readonly api = inject(RefundsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);
  readonly currencyLookup = inject(CurrencyLookup);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = REFUND_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Refund | null>(null);

  readonly statusLabels = translatedComputed(() => refundStatusLabels(this.i18n));
  readonly destinationLabels = translatedComputed(() => refundDestinationLabels(this.i18n));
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
    void this.router.navigate(['/refunds']);
  }

  /**
   * Embedded tenant name first (`whenLoaded('tenant')`, translatable), then the
   * cached session-wide lookup, then the tenant's plain `code` column, then the
   * raw id.
   */
  tenantName(record: Refund): string {
    return refundTenantLabel(record, (id) => this.tenantLookup.nameFor(id));
  }

  /** Real order number from the `order` embed; `#<id>` only when unloaded. */
  orderLabel(record: Refund): string {
    return refundOrderLabel(record);
  }

  /**
   * Gateway name from the generated `PaymentGatewayProvider` map, never the raw
   * enum value. Falls back to `#<id>` for a payment the API left unloaded, and
   * to the dash when the refund has no payment at all (`payment_id` is
   * nullable — a wallet refund has none).
   */
  paymentLabel(record: Refund): string {
    if (!record.payment_id) {
      return this.emptyValue();
    }
    const provider = record.payment?.provider;
    return (provider ? this.providerLabels()[provider] : null) ?? `#${record.payment_id}`;
  }

  /** The gateway's own transaction reference, shown as secondary meta. */
  paymentReference(record: Refund): string | null {
    return record.payment?.provider_transaction_id?.trim() || null;
  }

  /**
   * The umbrella invoice number, reached through `orders.invoice_id`. That
   * column is NULLABLE and there is no `refunds.invoice_id`, so "no invoice" is
   * a real state — rendered as the dash, never as a link to `/invoices/null`.
   */
  invoiceLabel(record: Refund): string {
    return record.invoice?.invoice_number?.trim() || this.emptyValue();
  }

  /** Buyer name from the `order.user` embed; email is the fallback label. */
  customerLabel(record: Refund): string {
    return record.user?.name?.trim() || record.user?.email?.trim() || `#${record.user?.id}`;
  }

  /** Vendor name (translatable) with the plain `slug` column as fallback. */
  vendorLabel(record: Refund): string {
    return record.vendor?.name?.trim() || record.vendor?.slug?.trim() || `#${record.vendor?.id}`;
  }

  /** Line label: the denormalised product name, `#<order_item_id>` when absent. */
  itemLabel(item: RefundItemLine): string {
    return item.product_name?.trim() || `#${item.order_item_id}`;
  }

  /** Variant + SKU, joined for the line's secondary row; null when neither exists. */
  itemMeta(item: RefundItemLine): string | null {
    return [item.variant_name?.trim(), item.sku?.trim()].filter(Boolean).join(' · ') || null;
  }

  destinationLabel(record: Refund): string {
    return this.destinationLabels()[record.destination] ?? String(record.destination ?? '—');
  }

  historyStatusLabel(value: number | null): string {
    if (value === null || value === undefined) {
      return this.emptyValue();
    }
    return this.statusLabels()[value] ?? String(value);
  }

  /**
   * `changed_by.type`/`initiated_by.type`/etc. arrive as a raw PHP
   * fully-qualified class name or bare morph alias (mirrors Orders' actor
   * payload) — only the four kinds with an implemented detail route become
   * links; the raw class name is never rendered (CLAUDE.md, `actor-label`).
   */
  actorType(actor: RefundActorRef | null | undefined): EntityType | null {
    return resolveActorEntityType(actor?.type);
  }

  /**
   * The show payload now carries the actor's `name` whenever the morph target
   * was loaded **and** has one — that is the label. The morph is unconstrained
   * (a target can be missing, or be a model with no `name` at all), so the
   * original "kind #id" fallback stays for every nameless or system actor, and
   * an unrecognised kind still degrades to a neutral string rather than
   * echoing the PHP namespace.
   */
  actorLabel(actor: RefundActorRef | null | undefined): string {
    if (!actor) {
      return this.i18n.instant('refunds.detail.timeline.systemActor');
    }
    const actorName = actor.name?.trim();
    if (actorName) {
      return actorName;
    }
    const labelKey = actorLabelKey(actor.type, 'refunds.actors');
    if (!labelKey) {
      return actor.id
        ? `${this.i18n.instant('refunds.actors.unknown')} #${actor.id}`
        : this.i18n.instant('refunds.detail.timeline.systemActor');
    }
    const name = this.i18n.instant(labelKey);
    return actor.id ? `${name} #${actor.id}` : name;
  }

  historyActorLabel(entry: RefundStatusHistoryEntry): string {
    return this.actorLabel(entry.changed_by);
  }

  /**
   * `RefundRepository::findGlobal()` now eager-loads `currency` as well, so
   * detail rows carry the same three-field embed the list has. The embed has no
   * `name`, so the cached `CurrencyLookup` is still the preferred *name*
   * source, with the embedded `code` as the offline fallback and the raw id
   * last.
   */
  currencyName(record: Refund): string {
    return (
      this.currencyLookup.nameFor(record.currency_id)?.trim() ||
      record.currency?.code?.trim() ||
      `#${record.currency_id}`
    );
  }

  emptyValue(): string {
    return this.i18n.instant('refunds.emptyValue');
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
        // 404 is the contract (`abort(404)` in the controller). 500 also means
        // "no such refund" on this guard today; both render the not-found
        // state instead of a crash screen.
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
