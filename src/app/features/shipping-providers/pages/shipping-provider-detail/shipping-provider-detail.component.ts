import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { ShippingProviderDetailSummaryComponent } from './shipping-provider-detail-summary.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
  DetailTabDescriptor,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import {
  ShippingProvider,
  ShippingProviderRecentLabel,
  ShippingProviderRecentRateQuote,
  ShippingProviderTenantBinding,
} from '@domain/models/shipping-provider.model';
// The labelled-shipment breakdown is the Shipping module's own enum, so it
// renders from that feature's generated map rather than a local copy.
import { shipmentMoney, shipmentStatusLabels } from '@features/shipments/shipment-display.util';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { createDetailPage } from '@shared/utils/detail-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { ShippingProviderTenantsSummaryComponent } from '../../components/shipping-provider-tenants-summary/shipping-provider-tenants-summary.component';
import { createShippingProviderActions } from '../../shipping-provider-actions';
import { SHIPPING_PROVIDER_PERMISSIONS } from '../../shipping-providers.permissions';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import {
  shippingProviderBooleanLabels,
  shippingProviderCapabilityVariant,
  shippingProviderStatusLabels,
} from '../shipping-provider-list-view';

/** A shipment-status tally row, zero-filled by the backend. */
export interface ShipmentStatusBreakdownRow {
  status: number;
  count: number;
}

/**
 * `relatedTabs` stays **none**. No admin list endpoint accepts a `providerId`
 * filter — `ShipmentFilter` has no such method (and `shipments` has no
 * `provider_id` column at all), and there is no admin list surface for
 * `shipment_labels` or `provider_rate_quotes`. Rather than an unfiltered
 * table or a guessed endpoint (CLAUDE.md "Relationship navigation"), the
 * **embedded** sets the show response already returns take their place: the
 * Labels and Rate quotes tabs render the complete payload the API sent.
 *
 * Those two sets are hard-capped at 10 rows, newest first, and are NOT
 * paginated — so each tab states the cap rather than simulating paging over a
 * partial page. Full history would need new admin list endpoints
 * (SHIPPROV-OPEN follow-up).
 */
@Component({
  selector: 'app-shipping-provider-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    RelativeDateComponent,
    TechnicalDetailsComponent,
    ShippingProviderDetailSummaryComponent,
    NgTemplateOutlet,
    DetailTabsComponent,
    DetailTabContentDirective,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EmptyStateComponent,
    EntityLabelComponent,
    HasPermissionDirective,
    InfoCardComponent,
    ShippingProviderTenantsSummaryComponent,
    StatCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './shipping-provider-detail.component.html',
  styleUrl: './shipping-provider-detail.component.scss',
})
export class ShippingProviderDetailComponent {
  private readonly api = inject(ShippingProvidersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  readonly tenantLookup = inject(TenantLookup);

  readonly permissions = SHIPPING_PROVIDER_PERMISSIONS;

  private readonly detail = createDetailPage<ShippingProvider>({
    route: this.route,
    fetch: (id) => this.api.show(id),
    // Pre-controller behavior: a failed refresh replaces the visible record
    // with the error state instead of keeping stale content.
    errorReplacesContent: true,
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  private readonly actions = createShippingProviderActions({
    destroy: (id) => this.api.destroy(id),
  });

  readonly statusLabels = translatedComputed(() => shippingProviderStatusLabels(this.i18n));
  readonly booleanLabels = translatedComputed(() => shippingProviderBooleanLabels(this.i18n));
  readonly shipmentStatusLabels = translatedComputed(() => shipmentStatusLabels(this.i18n));
  /** A capability a carrier simply lacks is gray, not an error. */
  readonly capabilityVariant = shippingProviderCapabilityVariant;
  readonly emptyValue = translatedComputed(() => this.i18n.instant('shippingProviders.emptyValue'));

  readonly tenantBindings = computed<readonly ShippingProviderTenantBinding[]>(
    () => this.record()?.tenant_bindings ?? [],
  );
  readonly recentLabels = computed<readonly ShippingProviderRecentLabel[]>(
    () => this.record()?.recent_labels ?? [],
  );
  readonly recentRateQuotes = computed<readonly ShippingProviderRecentRateQuote[]>(
    () => this.record()?.recent_rate_quotes ?? [],
  );

  /**
   * Zero-filled by the backend across every `ShipmentStatus` case, so the row
   * set is stable regardless of activity.
   */
  readonly shipmentBreakdown = computed<readonly ShipmentStatusBreakdownRow[]>(() => {
    const breakdown = this.record()?.shipment_status_breakdown ?? {};
    return Object.keys(breakdown)
      .map((key) => ({ status: Number(key), count: breakdown[key] ?? 0 }))
      .sort((a, b) => a.status - b.status);
  });

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'labels',
      labelKey: 'shippingProviders.detail.tabs.labels',
      icon: 'ri-price-tag-3-line',
      count: this.recentLabels().length,
    },
    {
      id: 'rate-quotes',
      labelKey: 'shippingProviders.detail.tabs.rateQuotes',
      icon: 'ri-money-dollar-circle-line',
      count: this.recentRateQuotes().length,
    },
  ]);

  readonly labelColumns = translatedComputed<
    readonly DataTableColumn<ShippingProviderRecentLabel>[]
  >(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id') },
    {
      key: 'tenant_name',
      header: this.i18n.instant('shippingProviders.detail.labels.tenant'),
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      // Payload name first, session-cached dropdown second, muted `#id` last.
      referenceName: (row) => row.tenant_name ?? this.tenantLookup.nameFor(row.tenant_id) ?? null,
    },
    {
      key: 'shipment_id',
      header: this.i18n.instant('shippingProviders.detail.labels.shipment'),
      reference: (row) => ({ type: 'shipment' as const, id: row.shipment_id }),
      // The link destination is the shipment; the readable text is the order
      // it belongs to (`shipment.order` rides the nested load). A row with no
      // order number degrades to the muted `#shipment_id`.
      referenceName: (row) => row.order_number ?? null,
    },
    {
      key: 'tracking_number',
      header: this.i18n.instant('shippingProviders.detail.labels.trackingNumber'),
    },
    { key: 'created_at', header: this.i18n.instant('shippingProviders.detail.labels.createdAt') },
  ]);

  readonly rateQuoteColumns = translatedComputed<
    readonly DataTableColumn<ShippingProviderRecentRateQuote>[]
  >(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id') },
    {
      key: 'tenant_name',
      header: this.i18n.instant('shippingProviders.detail.rateQuotes.tenant'),
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      referenceName: (row) => row.tenant_name ?? this.tenantLookup.nameFor(row.tenant_id) ?? null,
    },
    {
      key: 'shipment_id',
      header: this.i18n.instant('shippingProviders.detail.rateQuotes.shipment'),
      // `shipment_id` is nullable on a rate quote; EntityReference tolerates a
      // null id and falls back to plain text.
      reference: (row) => ({ type: 'shipment' as const, id: row.shipment_id }),
      referenceName: (row) => row.order_number ?? null,
    },
    {
      key: 'amount',
      header: this.i18n.instant('shippingProviders.detail.rateQuotes.amount'),
      align: 'end',
    },
    {
      key: 'expires_at',
      header: this.i18n.instant('shippingProviders.detail.rateQuotes.expiresAt'),
    },
    {
      key: 'created_at',
      header: this.i18n.instant('shippingProviders.detail.rateQuotes.createdAt'),
    },
  ]);

  backToList(): void {
    void this.router.navigate(['/shipping-providers']);
  }

  editLink(record: ShippingProvider): (string | number)[] {
    return ['/shipping-providers', record.id, 'edit'];
  }

  confirmDelete(record: ShippingProvider): void {
    this.actions.confirmDelete(record, {
      onSuccess: () => this.backToList(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  /** `app-stat-card.value` is `input.required<string>` — counts are stringified. */
  count(value: number | null | undefined): string {
    return String(value ?? 0);
  }

  shipmentStatusLabel(status: number): string {
    return this.shipmentStatusLabels()[status] ?? String(status);
  }

  /**
   * Delegates to the Shipping feature's `shipmentMoney()` rather than
   * re-joining the code and amount here: a carrier rate quote is the same
   * money shape that helper already owns (ISO code + DECIMAL string, thin
   * space, pure concatenation, never arithmetic — CLAUDE.md hard rule 6),
   * and two copies of that join drift apart on the separator alone.
   */
  quoteAmount(quote: ShippingProviderRecentRateQuote): string {
    return shipmentMoney(quote.amount, quote.currency_code) ?? this.emptyValue();
  }

  /** KPI hints render a short date rather than a full timestamp. */
  shortDate(value: string | null | undefined): string | null {
    if (!value) {
      return null;
    }
    return formatBackendUtcDateTime(value, this.locale, 'mediumDate');
  }

  tenantsHint(record: ShippingProvider): string {
    return this.i18n.instant('shippingProviders.detail.kpis.tenantsHint', {
      count: record.active_tenant_bindings_count ?? 0,
    });
  }

  labelsHint(record: ShippingProvider): string {
    const last = this.shortDate(record.last_label_at);
    return last
      ? this.i18n.instant('shippingProviders.detail.kpis.labelsHint', { date: last })
      : this.i18n.instant('shippingProviders.detail.kpis.labelsNone');
  }

  rateQuotesHint(record: ShippingProvider): string {
    return this.i18n.instant('shippingProviders.detail.kpis.rateQuotesHint', {
      count: record.active_rate_quotes_count ?? 0,
    });
  }

  lastUsedValue(record: ShippingProvider): string {
    return (
      this.shortDate(record.last_used_at) ??
      this.i18n.instant('shippingProviders.detail.kpis.neverUsed')
    );
  }

  /**
   * SHIPPROV-OPEN-2: `destroy` on an unknown id returns 500, not 404 — the
   * repository's `findOrFail` is swallowed into `false`, so the service
   * throws a message `handleNotFoundException` never recognises. A 500 here
   * follows a successful `GET`, so it reads as "someone else deleted it —
   * refresh" rather than a genuine server failure.
   */
  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404 || error.statusCode >= 500) {
      this.detail.markNotFound();
      return true;
    }
    return false;
  }
}
