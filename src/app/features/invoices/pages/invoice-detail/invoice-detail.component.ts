import { formatMoney } from '@shared/utils/money-format';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { InvoiceDetailSummaryComponent } from './invoice-detail-summary.component';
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

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import {
  Invoice,
  InvoiceItemLine,
  InvoiceOrderLine,
  InvoiceSnapshot,
} from '@domain/models/invoice.model';
// The embedded `orders[]` rows render with the Orders feature's own chip maps
// rather than a second transcription of the same generated enums (CLAUDE.md
// rule 7). They come from its feature-root display util — the public surface
// other features may depend on — not from a `pages/` module.
import {
  orderShippingStatusLabels as buildOrderShippingStatusLabels,
  orderStatusLabels as buildOrderStatusLabels,
  orderStatusVariant as resolveOrderStatusVariant,
} from '@features/orders/order-display.util';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import {
  ENTITY_DESTINATIONS,
  EntityReference,
  EntityType,
  entityCommands,
} from '@shared/utils/entity-destinations';
import { createDetailPage } from '@shared/utils/detail-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  invoiceCanonicalStatus,
  invoiceSeriesLabels,
  invoiceDocumentTitleKey,
  invoiceStatusLabels,
  invoiceStatusVariant,
} from '../../invoice-display.util';
import { INVOICE_PERMISSIONS } from '../../invoices.permissions';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';

/** One flattened `billing_snapshot` / `issuer_snapshot` key-value row. */
export interface InvoiceSnapshotEntry {
  key: string;
  value: string;
}

/**
 * Read-only invoice detail. `GET /invoices/{invoice}` eager-loads `items` and
 * `orders`, so every tab renders from the **one** show response — complete
 * embedded collections, not partial API pages (CLAUDE.md "Relationship
 * navigation").
 *
 * **No mutating affordance exists here by contract.** `InvoiceController`'s
 * docblock is explicit that no admin surface issues or cancels an invoice, and
 * the admin route file has exactly three GET routes: no cancel, no `/pdf`, no
 * `/export`, no credit note, no edit. The header therefore carries navigation
 * only, and `pdf_ready` renders as an informational badge rather than a
 * download link.
 */
@Component({
  selector: 'app-invoice-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    InvoiceDetailSummaryComponent,
    NgTemplateOutlet,
    TranslatePipe,
    MatExpansionModule,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityLinkComponent,
    InfoCardComponent,
    VendorNamePipe,
    StatusChipComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './invoice-detail.component.html',
  styleUrl: './invoice-detail.component.scss',
})
export class InvoiceDetailComponent {
  readonly formatMoney = formatMoney;
  private readonly api = inject(InvoicesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  readonly tenantLookup = inject(TenantLookup);
  readonly currencyLookup = inject(CurrencyLookup);
  private readonly currencyCodesLookup = inject(CurrencyLookupService);

  /** ISO-code map for the summary figures (`EGP 1,000`) — one shared request. */
  readonly currencyCodes = signal<ReadonlyMap<number, string>>(new Map());

  readonly permissions = INVOICE_PERMISSIONS;

  private readonly detail = createDetailPage<Invoice>({
    route: this.route,
    fetch: (id) => this.api.show(id),
    // 404 is the contract (`abort(404)` in the controller). 500 also means
    // "no such invoice" on this guard today; both render the not-found state
    // instead of a crash screen. Never a logout (CLAUDE.md rule 3).
    notFoundOn: [404, 500],
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly statusLabels = translatedComputed(() => invoiceStatusLabels(this.i18n));
  readonly seriesLabels = translatedComputed(() => invoiceSeriesLabels(this.i18n));
  /**
   * The embedded `orders[]` projection carries the **Orders** module's enums,
   * so its chips reuse the Orders feature's generated label maps rather than a
   * second transcription (CLAUDE.md rule 7).
   */
  readonly orderStatusLabels = translatedComputed(() => buildOrderStatusLabels(this.i18n));
  readonly orderShippingStatusLabels = translatedComputed(() =>
    buildOrderShippingStatusLabels(this.i18n),
  );

  readonly statusVariant = invoiceStatusVariant;
  readonly documentTitleKey = invoiceDocumentTitleKey;
  readonly orderStatusVariant = resolveOrderStatusVariant;

  readonly items = computed<readonly InvoiceItemLine[]>(() => this.record()?.items ?? []);

  /**
   * spec `079-multi-vendor-checkout`: **1..N orders per invoice**, one per
   * vendor in the cart. This set is *not* a related-list tab — `OrderFilter`
   * implements no `invoiceId()` method, so a server-filtered orders list is
   * impossible — and the show response embeds the set **complete**, so it is
   * rendered directly instead of simulating pagination over a partial page.
   */
  readonly orders = computed<readonly InvoiceOrderLine[]>(() => this.record()?.orders ?? []);

  /** Item rows open the product; order rows open the order — each gated on its own show key. */
  readonly itemRowLink = (row: InvoiceItemLine): (string | number)[] | null =>
    this.canOpen('product') ? entityCommands('product', row.product_id) : null;
  readonly orderRowLink = (row: InvoiceOrderLine): (string | number)[] | null =>
    this.canOpen('order') ? entityCommands('order', row.id) : null;

  private canOpen(type: EntityType): boolean {
    return this.permissionService.has(
      this.session.admin()?.role,
      ENTITY_DESTINATIONS[type].permission,
    );
  }

  /** Embedded line items — a complete set, rendered through the shared table. */
  readonly itemColumns = translatedComputed<readonly DataTableColumn<InvoiceItemLine>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'sku',
      header: this.i18n.instant('invoices.detail.items.sku'),
      reference: (row) => ({ type: 'product' as const, id: row.product_id }),
    },
    { key: 'name', header: this.i18n.instant('invoices.detail.items.name') },
    {
      key: 'vendor_id',
      header: this.i18n.instant('invoices.detail.items.vendor'),
      reference: (row) => ({ type: 'vendor' as const, id: row.vendor_id }),
    },
    { key: 'quantity', header: this.i18n.instant('invoices.detail.items.quantity'), align: 'end' },
    {
      key: 'unit_price',
      header: this.i18n.instant('invoices.detail.items.unitPrice'),
      align: 'end',
    },
    {
      key: 'discount_amount',
      header: this.i18n.instant('invoices.detail.items.discount'),
      align: 'end',
    },
    { key: 'tax_amount', header: this.i18n.instant('invoices.detail.items.tax'), align: 'end' },
    {
      key: 'line_total',
      header: this.i18n.instant('invoices.detail.items.lineTotal'),
      align: 'end',
    },
  ]);

  readonly orderColumns = translatedComputed<readonly DataTableColumn<InvoiceOrderLine>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'order_number',
      header: this.i18n.instant('invoices.detail.orders.orderNumber'),
      reference: (row) => ({ type: 'order' as const, id: row.id }),
    },
    { key: 'status', header: this.i18n.instant('invoices.detail.orders.status') },
    { key: 'shipping_status', header: this.i18n.instant('invoices.detail.orders.shippingStatus') },
    { key: 'subtotal', header: this.i18n.instant('invoices.detail.orders.subtotal'), align: 'end' },
    { key: 'tax_total', header: this.i18n.instant('invoices.detail.orders.tax'), align: 'end' },
    {
      key: 'shipping_total',
      header: this.i18n.instant('invoices.detail.orders.shipping'),
      align: 'end',
    },
    {
      key: 'grand_total',
      header: this.i18n.instant('invoices.detail.orders.grandTotal'),
      align: 'end',
    },
  ]);

  readonly billingSnapshot = computed<readonly InvoiceSnapshotEntry[]>(() =>
    this.snapshotEntries(this.record()?.billing_snapshot),
  );
  readonly issuerSnapshot = computed<readonly InvoiceSnapshotEntry[]>(() =>
    this.snapshotEntries(this.record()?.issuer_snapshot),
  );

  /** A raw snapshot field by key; `null` when absent or blank. */
  snapshotField(snapshot: InvoiceSnapshot | null | undefined, key: string): string | null {
    const value = (snapshot as Record<string, unknown> | null | undefined)?.[key];
    if (value === null || value === undefined || value === '') {
      return null;
    }
    return typeof value === 'string' ? value : String(value);
  }

  billingSnapshotValue(key: string): string | null {
    return this.snapshotField(this.record()?.billing_snapshot, key);
  }

  issuerSnapshotValue(key: string): string | null {
    return this.snapshotField(this.record()?.issuer_snapshot, key);
  }

  /**
   * Issuer contact lines for the "Bill from" card — email, then phone.
   * Address/Tax-ID/logo are separate (address goes to the print sheet's
   * meta line; the rest render conditionally in the template).
   */
  readonly issuerParty = computed<readonly { key: string; value: string }[]>(() => {
    const lines: { key: string; value: string }[] = [];
    for (const key of ['email', 'phone'] as const) {
      const value = this.issuerSnapshotValue(key);
      if (value) {
        lines.push({ key, value });
      }
    }
    return lines;
  });

  /** Billing contact lines for the "Bill to" card — the postal address block. */
  readonly billingParty = computed<readonly { key: string; value: string }[]>(() => {
    const lines: { key: string; value: string }[] = [];
    for (const key of [
      'address_line_1',
      'address_line_2',
      'city',
      'state',
      'country',
      'postal_code',
    ] as const) {
      const value = this.billingSnapshotValue(key);
      if (value) {
        lines.push({ key, value });
      }
    }
    return lines;
  });

  /** The postal address joined the way an envelope reads, city line compacted. */
  readonly billingAddressLines = computed<readonly string[]>(() => {
    const get = (key: string) => this.billingSnapshotValue(key);
    const lines: string[] = [];
    for (const key of ['address_line_1', 'address_line_2'] as const) {
      const value = get(key);
      if (value) {
        lines.push(value);
      }
    }
    const city = get('city');
    const state = get('state');
    const postal = get('postal_code');
    const cityLine = [postal, city].filter(Boolean).join(' ');
    const locality = [cityLine, state].filter(Boolean).join(', ');
    if (locality) {
      lines.push(locality);
    }
    const country = get('country');
    if (country) {
      lines.push(country);
    }
    return lines;
  });

  /**
   * Print: the browser's own print pipeline over a dedicated `@media print`
   * stylesheet that hides the dashboard chrome and lays the invoice out as a
   * single A4 page. No server render exists on this guard (no `/pdf` route),
   * and `window.print()` needs no new contract.
   */
  printInvoice(): void {
    window.print();
  }

  /**
   * Download = print-to-PDF: `window.print()` with guidance, since browsers
   * expose "Save as PDF" as a destination in the same dialog. The admin-api
   * has no invoice render route to fetch instead.
   */
  downloadInvoice(): void {
    this.toast.info('invoices.pdf.printToPdf');
    window.print();
  }

  readonly title = computed(() => {
    const current = this.record();
    if (!current) return '';
    return current.invoice_number || `#${current.id}`;
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    if (!current) return '';
    return this.tenantLookup.nameFor(current.tenant_id) ?? `#${current.tenant_id}`;
  });

  /** The owning tenant is a model reference, so the subtitle links to it. */
  readonly subtitleReference = computed<EntityReference | null>(() => {
    const current = this.record();
    return current ? { type: 'tenant', id: current.tenant_id } : null;
  });

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: 'invoices.detail.tabs.items',
      icon: 'ri-list-check-2',
      count: this.items().length,
    },
    {
      id: 'orders',
      labelKey: 'invoices.detail.tabs.orders',
      icon: 'ri-shopping-bag-line',
      count: this.orders().length,
    },
    {
      id: 'snapshots',
      labelKey: 'invoices.detail.tabs.snapshots',
      icon: 'ri-camera-lens-line',
    },
  ]);

  /** `PaymentFilter::invoiceId()` — the umbrella payment(s) for this invoice. */
  readonly relatedTabs = computed(() => relatedDetailTabs('invoice', this.record()?.id));

  constructor() {
    const destroyRef = inject(DestroyRef);

    // ISO codes for the summary figures. A failure just leaves the code
    // absent — figures still render as the bare DECIMAL string.
    this.currencyCodesLookup
      .codes()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe({ next: (codes) => this.currencyCodes.set(codes), error: () => undefined });
  }

  backToList(): void {
    void this.router.navigate(['/invoices']);
  }

  tenantName(record: Invoice): string {
    return this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`;
  }

  currencyName(record: Invoice): string {
    if (record.currency_id === null || record.currency_id === undefined) {
      return this.emptyValue();
    }
    return this.currencyLookup.nameFor(record.currency_id) ?? `#${record.currency_id}`;
  }

  /** ISO code for the invoice's currency (`EGP`), or null when unknown. */
  currencyCode(record: Invoice): string | null {
    if (record.currency_id === null || record.currency_id === undefined) {
      return null;
    }
    return this.currencyCodes().get(record.currency_id) ?? null;
  }

  /**
   * Summary figure: `code + DECIMAL string` concatenated with a thin space,
   * never arithmetic (CLAUDE.md rule 6). Falls back to the bare string when
   * the code is unknown.
   */
  money(record: Invoice, value: string): string {
    const code = this.currencyCode(record);
    return code ? `${code}\u2009${value}` : value;
  }

  /**
   * Server-computed settlement figure: what is still owed on this invoice
   * (`DECIMAL(10,2)` string, bcmath on the backend). `null` until the payload
   * carries it — the dash is rendered then, never a client-side derivation
   * (CLAUDE.md rule 6; audit F1).
   */
  amountDue(record: Invoice): string | null {
    return this.decimalOrNull(record.amount_due);
  }

  /** Server-computed captured total, or `null` before the payload carries it. */
  amountPaid(record: Invoice): string | null {
    return this.decimalOrNull(record.amount_paid);
  }

  /** Server-computed credited total (credit notes), or `null` when absent. */
  amountCredited(record: Invoice): string | null {
    return this.decimalOrNull(record.amount_credited);
  }

  private decimalOrNull(value: string | null | undefined): string | null {
    return value === null || value === undefined || value === '' ? null : value;
  }

  /** Canonical chip status: the promoted `document_status` over the raw one. */
  canonicalStatus(record: Invoice): InvoiceStatus | null | undefined {
    return invoiceCanonicalStatus(record);
  }

  seriesLabel(record: Invoice): string {
    return this.seriesLabels()[record.series] ?? String(record.series ?? this.emptyValue());
  }

  /**
   * `user_id` is the only buyer field the resource serializes (INV-OPEN-2);
   * the buyer name IS serialized — inside the frozen billing snapshot. It
   * leads when present; `null` hands the shared label the muted `#user_id`.
   */
  customerDisplayName(): string | null {
    return this.billingSnapshotValue('name') ?? null;
  }

  orderShippingStatusLabel(order: InvoiceOrderLine): string {
    if (order.shipping_status === null || order.shipping_status === undefined) {
      return this.emptyValue();
    }
    return this.orderShippingStatusLabels()[order.shipping_status] ?? String(order.shipping_status);
  }

  emptyValue(): string {
    return this.i18n.instant('invoices.emptyValue');
  }

  /**
   * `billing_snapshot` / `issuer_snapshot` are free-form JSON frozen at
   * issuance; the backend never promised a shape, so they are flattened **one
   * level** into generic key/value rows. Nested objects and arrays are shown as
   * their JSON text rather than being invented into a field list.
   */
  private snapshotEntries(
    snapshot: InvoiceSnapshot | null | undefined,
  ): readonly InvoiceSnapshotEntry[] {
    if (!snapshot || typeof snapshot !== 'object') {
      return [];
    }
    return Object.entries(snapshot).map(([key, value]) => ({
      key,
      value: this.snapshotValue(value),
    }));
  }

  private snapshotValue(value: unknown): string {
    if (value === null || value === undefined || value === '') {
      return this.emptyValue();
    }
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
    try {
      return JSON.stringify(value);
    } catch {
      return this.emptyValue();
    }
  }
}
