import {
  DetailTabsComponent,
  DetailTabContentDirective,
  DetailTabDescriptor,
} from '@shared/components/detail-tabs/detail-tabs.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, finalize, of, startWith, switchMap, tap } from 'rxjs';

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
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe, formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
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
    HasPermissionDirective,
    InfoCardComponent,
    LocalDateTimePipe,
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
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = SHIPPING_PROVIDER_PERMISSIONS;
  private readonly actions = createShippingProviderActions({
    destroy: (id) => this.api.destroy(id),
  });

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<ShippingProvider | null>(null);

  readonly statusLabels = translatedComputed(() => shippingProviderStatusLabels(this.i18n));
  readonly booleanLabels = translatedComputed(() => shippingProviderBooleanLabels(this.i18n));
  readonly shipmentStatusLabels = translatedComputed(() => shipmentStatusLabels(this.i18n));
  /** A capability a carrier simply lacks is gray, not an error. */
  readonly capabilityVariant = shippingProviderCapabilityVariant;
  readonly emptyValue = translatedComputed(() =>
    this.i18n.instant('shippingProviders.emptyValue'),
  );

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
    },
    {
      key: 'shipment_id',
      header: this.i18n.instant('shippingProviders.detail.labels.shipment'),
      reference: (row) => ({ type: 'shipment' as const, id: row.shipment_id }),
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
    },
    {
      key: 'shipment_id',
      header: this.i18n.instant('shippingProviders.detail.rateQuotes.shipment'),
      // `shipment_id` is nullable on a rate quote; EntityReference tolerates a
      // null id and falls back to plain text.
      reference: (row) => ({ type: 'shipment' as const, id: row.shipment_id }),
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
          return;
        }
        this.record.set(record);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.record.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        this.status.set('error');
        return of(undefined);
      }),
      finalize(() => this.refreshing.set(false)),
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
      this.status.set('not-found');
      this.record.set(null);
      return true;
    }
    return false;
  }
}
