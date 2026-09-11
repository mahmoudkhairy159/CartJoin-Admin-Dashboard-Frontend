import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import {
  ApexAxisChartSeries,
  ApexChart,
  ApexDataLabels,
  ApexFill,
  ApexGrid,
  ApexLegend,
  ApexNonAxisChartSeries,
  ApexPlotOptions,
  ApexStroke,
  ApexTooltip,
  ApexXAxis,
  ApexYAxis,
  NgApexchartsModule,
} from 'ng-apexcharts';
import { catchError, of, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ThemeService } from '@core/preferences/theme.service';
import { OrderStatus } from '@domain/enums/order-status';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { ProductStatus } from '@domain/enums/product-status';
import { ReviewStatus } from '@domain/enums/review-status';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { orderPaymentStatusLabels, orderStatusLabels, orderStatusVariant } from '@features/orders/order-display.util';
import { paymentStatusLabels } from '@features/payments/payment-display.util';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { FlatNavLink, flattenNavLinks } from '@layout/navigation/nav-tree.utils';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { DashboardTileComponent, DashboardTileStatus } from './components/dashboard-tile/dashboard-tile.component';
import { DASHBOARD_PERMISSIONS } from './dashboard.permissions';
import {
  DASHBOARD_WIDGET_KEYS,
  DASHBOARD_WIDGET_PERIODS,
  DEFAULT_DASHBOARD_WIDGET_PERIOD,
  DashboardRecentOrder,
  DashboardStatusBucket,
  DashboardTopRow,
  DashboardTrendPoint,
  DashboardWidget,
  DashboardWidgetCounter,
  DashboardWidgetDataByKey,
  DashboardWidgetKey,
  DashboardWidgetPeriod,
} from './models/dashboard-widget.model';
import { DashboardWidgetsApiService } from './services/dashboard-widgets-api.service';

/**
 * Per-tile lifecycle. Every widget owns its own instance, so one slow or
 * failing call never blocks or breaks the others.
 *
 * - `loading` — the tile's own skeleton.
 * - `ready` — `available: true`, data rendered.
 * - `unavailable` — `available: false`, an **in-band** state, not an error.
 * - `hidden` — a **404**: the server-side key registry no longer lists this
 *   key. Degrade to nothing at all, never a crashed dashboard.
 * - `error` — anything else: the tile's own inline error and retry.
 */
interface DashboardWidgetState {
  readonly status: DashboardTileStatus;
  readonly widget: DashboardWidget | null;
  readonly errorMessage: string;
}

/** One row of the "needs attention" queue: a counter that leads somewhere. */
interface AttentionItem {
  readonly id: string;
  readonly icon: string;
  readonly labelKey: string;
  readonly count: number | null;
  readonly tone: 'danger' | 'warning' | 'neutral';
  readonly link: readonly string[];
  readonly query: Record<string, string | number>;
  readonly permission: (typeof DASHBOARD_PERMISSIONS)[keyof typeof DASHBOARD_PERMISSIONS];
}

const JUMP_LINK_LIMIT = 8;

const INITIAL_STATE: DashboardWidgetState = {
  status: 'loading',
  widget: null,
  errorMessage: 'errors.generic',
};

/** Icon per counter, so the KPI tiles and the attention queue agree visually. */
const COUNTER_ICONS: Record<DashboardWidgetCounter, string> = {
  orders: 'ri-shopping-bag-3-line',
  tenants: 'ri-community-line',
  vendors: 'ri-store-2-line',
  failed_payments: 'ri-bank-card-line',
  pending_vendor_approvals: 'ri-user-follow-line',
  open_support_tickets: 'ri-customer-service-2-line',
};

/**
 * Tagus chart palette (dashboard/ecommerce, dashboard/crypto), read from the
 * theme's custom properties at runtime so the charts follow `_tokens.scss`
 * and fall back to the same literals Tagus ships.
 */
interface ChartColors {
  primary: string;
  positive: string;
  negative: string;
  info: string;
  warning: string;
  muted: string;
  grid: string;
}

const CHART_FALLBACKS: ChartColors = {
  primary: '#757fef',
  positive: '#00b69b',
  negative: '#ee368c',
  info: '#2db6f5',
  warning: '#f7931a',
  muted: '#a9a9c8',
  grid: '#edeff5',
};

/**
 * The landing screen — a Tagus `dashboard/ecommerce` composition over the
 * twelve admin widgets of `Modules/Dashboard/`:
 *
 * - **Twelve hardcoded keys, twelve independent requests.** There is no
 *   key-registry endpoint, so `DASHBOARD_WIDGET_KEYS` mirrors
 *   `DashboardService::KEYS['admin-api']`. Nothing is zipped or
 *   `forkJoin`-ed: a combinator would make the slowest widget the deadline for
 *   all and a single failure would take the screen down.
 * - **Money stays a string.** `revenue`, `grand_total` and every `amount`
 *   reach the DOM byte-for-byte (CLAUDE.md hard rule 6). The trend chart is
 *   the one place a figure is coerced — to *plot* it, never to add or
 *   display it — and that is confined to {@link trendSeries}.
 * - **No auto-refresh.** The server caches for `cache_ttl_seconds` (300);
 *   refresh is manual and opts out of the global loading bar.
 * - **Every link is gated on its destination key**, never on
 *   `dashboard.show` — the widgets are telemetry with no drill-down endpoint.
 */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    RouterLink,
    MatButtonToggleModule,
    MatProgressBarModule,
    NgApexchartsModule,
    TranslatePipe,
    HasPermissionDirective,
    DashboardTileComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    StatCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly api = inject(DashboardWidgetsApiService);
  private readonly i18n = inject(I18nService);
  private readonly theme = inject(ThemeService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly permissionKeys = DASHBOARD_PERMISSIONS;
  protected readonly periods = DASHBOARD_WIDGET_PERIODS;

  /**
   * Client-side and constrained to the three backend values. Kept in a signal
   * rather than the URL: the landing screen is not a filtered list view, and
   * `today` is the controller's own default, so there is nothing to share.
   */
  protected readonly period = signal<DashboardWidgetPeriod>(DEFAULT_DASHBOARD_WIDGET_PERIOD);

  private readonly states = signal<Record<DashboardWidgetKey, DashboardWidgetState>>(
    initialStates(),
  );

  /** True while any tile is still in flight — drives the refresh button only. */
  protected readonly isLoading = computed(() =>
    DASHBOARD_WIDGET_KEYS.some((key) => this.states()[key].status === 'loading'),
  );

  /** Every key 404-ing (a registry change) leaves nothing worth a heading. */
  protected readonly hasVisibleWidgets = computed(() =>
    DASHBOARD_WIDGET_KEYS.some((key) => this.states()[key].status !== 'hidden'),
  );

  /** The signed-in operator's first name for the greeting; falls back to the plain title. */
  protected readonly greetingName = computed(() => {
    const name = this.session.admin()?.name?.trim() ?? '';
    return name.split(/\s+/)[0] || null;
  });

  /**
   * Permission-filtered shortcuts, rendered as a compact chip strip under the
   * header instead of a card grid: one glance, one click, no scrolling.
   */
  protected readonly jumpLinks = computed(() =>
    flattenNavLinks(NAV_ITEMS)
      .filter((link) => link.route !== '/dashboard')
      .filter((link) => this.canSee(link))
      .slice(0, JUMP_LINK_LIMIT),
  );

  // ------------------------------------------------------------------
  // Labels and chip variants (generated enums → translated copy)
  // ------------------------------------------------------------------

  protected readonly orderStatusLabels = translatedComputed(() => orderStatusLabels(this.i18n));
  protected readonly orderPaymentStatusLabels = translatedComputed(() =>
    orderPaymentStatusLabels(this.i18n),
  );
  protected readonly paymentStatusLabels = translatedComputed(() => paymentStatusLabels(this.i18n));
  protected readonly orderStatusVariant = orderStatusVariant;

  // ------------------------------------------------------------------
  // Charts
  // ------------------------------------------------------------------

  private readonly colors = computed(() => {
    // Recomputed when the appearance flips so the grid rule follows the theme.
    void this.theme.state().appearance;
    return chartColors();
  });

  protected readonly trendPoints = computed<readonly DashboardTrendPoint[]>(
    () => this.data('orders_trend')?.points ?? [],
  );

  /** Orders (count) and revenue (money, coerced only to place the point). */
  protected readonly trendSeries = computed<ApexAxisChartSeries>(() => [
    {
      name: this.i18n.instant('page.dashboard.charts.orders'),
      type: 'column',
      data: this.trendPoints().map((point) => point.orders),
    },
    {
      name: this.i18n.instant('page.dashboard.charts.revenue'),
      type: 'area',
      data: this.trendPoints().map((point) => Number(point.revenue)),
    },
  ]);

  protected readonly trendChart: ApexChart = {
    type: 'line',
    height: 320,
    toolbar: { show: false },
    fontFamily: 'inherit',
    animations: { enabled: false },
  };
  protected readonly trendStroke: ApexStroke = { width: [0, 3], curve: 'smooth' };
  protected readonly trendFill = computed<ApexFill>(() => ({
    type: ['solid', 'gradient'],
    gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.02, stops: [0, 90, 100] },
  }));
  protected readonly trendColors = computed(() => [this.colors().primary, this.colors().positive]);
  protected readonly trendPlotOptions: ApexPlotOptions = {
    bar: { columnWidth: '45%', borderRadius: 3, borderRadiusApplication: 'end' },
  };
  protected readonly trendDataLabels: ApexDataLabels = { enabled: false };
  protected readonly trendGrid = computed<ApexGrid>(() => ({
    show: true,
    strokeDashArray: 5,
    borderColor: this.colors().grid,
  }));
  protected readonly trendXAxis = computed<ApexXAxis>(() => ({
    categories: this.trendPoints().map((point) => this.bucketLabel(point.bucket)),
    labels: { style: { colors: this.colors().muted, fontSize: '13px' }, rotate: 0, hideOverlappingLabels: true },
    axisBorder: { show: false },
    axisTicks: { show: false },
  }));
  protected readonly trendYAxis = computed<ApexYAxis[]>(() => [
    {
      seriesName: this.i18n.instant('page.dashboard.charts.orders'),
      labels: { style: { colors: this.colors().muted, fontSize: '13px' }, formatter: (value) => String(Math.round(value)) },
      forceNiceScale: true,
      min: 0,
    },
    {
      seriesName: this.i18n.instant('page.dashboard.charts.revenue'),
      opposite: true,
      labels: { style: { colors: this.colors().muted, fontSize: '13px' } },
      forceNiceScale: true,
      min: 0,
    },
  ]);
  protected readonly trendLegend: ApexLegend = {
    position: 'top',
    horizontalAlign: 'left',
    fontSize: '14px',
    offsetY: 0,
  };
  protected readonly trendTooltip: ApexTooltip = { shared: true, intersect: false };

  protected readonly orderStatusBuckets = computed<readonly DashboardStatusBucket[]>(
    () => this.data('orders_by_status')?.items ?? [],
  );
  protected readonly orderStatusSeries = computed<ApexNonAxisChartSeries>(() =>
    this.orderStatusBuckets().map((bucket) => bucket.count),
  );
  protected readonly orderStatusLabelsList = computed(() =>
    this.orderStatusBuckets().map((bucket) => this.orderStatusLabels()[bucket.status] ?? bucket.status),
  );
  protected readonly orderStatusColors = computed(() =>
    this.orderStatusBuckets().map((bucket) => this.statusColor(bucket.status)),
  );
  protected readonly orderStatusTotal = computed(() =>
    this.orderStatusBuckets().reduce((sum, bucket) => sum + bucket.count, 0),
  );
  protected readonly donutChart: ApexChart = {
    type: 'donut',
    height: 260,
    fontFamily: 'inherit',
    animations: { enabled: false },
  };
  protected readonly donutPlotOptions: ApexPlotOptions = { pie: { donut: { size: '78%' } } };
  protected readonly donutStroke: ApexStroke = { width: 0, show: true };
  protected readonly donutLegend: ApexLegend = { show: false };
  protected readonly donutDataLabels: ApexDataLabels = { enabled: false };

  protected readonly paymentStatusBuckets = computed<readonly DashboardStatusBucket[]>(
    () => this.data('payments_by_status')?.items ?? [],
  );
  protected readonly paymentStatusSeries = computed<ApexAxisChartSeries>(() => [
    {
      name: this.i18n.instant('page.dashboard.charts.payments'),
      data: this.paymentStatusBuckets().map((bucket) => bucket.count),
    },
  ]);
  protected readonly paymentStatusXAxis = computed<ApexXAxis>(() => ({
    categories: this.paymentStatusBuckets().map(
      (bucket) => this.paymentStatusLabels()[bucket.status] ?? bucket.status,
    ),
    labels: { style: { colors: this.colors().muted, fontSize: '13px' } },
    axisBorder: { show: false },
    axisTicks: { show: false },
  }));
  protected readonly paymentStatusColors = computed(() =>
    this.paymentStatusBuckets().map((bucket) => this.paymentColor(bucket.status)),
  );
  protected readonly barChart: ApexChart = {
    type: 'bar',
    height: 240,
    toolbar: { show: false },
    fontFamily: 'inherit',
    animations: { enabled: false },
  };
  protected readonly barPlotOptions: ApexPlotOptions = {
    bar: { horizontal: true, barHeight: '55%', borderRadius: 3, distributed: true },
  };
  protected readonly barLegend: ApexLegend = { show: false };
  protected readonly barYAxis = computed<ApexYAxis>(() => ({
    labels: { style: { colors: this.colors().muted, fontSize: '13px' } },
  }));

  // ------------------------------------------------------------------
  // Lists and tables
  // ------------------------------------------------------------------

  protected readonly topTenants = computed<readonly DashboardTopRow[]>(
    () => this.data('top_tenants')?.items ?? [],
  );
  protected readonly topVendors = computed<readonly DashboardTopRow[]>(
    () => this.data('top_vendors')?.items ?? [],
  );
  protected readonly recentOrders = computed<readonly DashboardRecentOrder[]>(
    () => this.data('recent_orders')?.items ?? [],
  );

  protected readonly recentOrderColumns = translatedComputed<
    readonly DataTableColumn<DashboardRecentOrder>[]
  >(() => [
    {
      key: 'order_number',
      header: this.i18n.instant('page.dashboard.recentOrders.columns.order'),
      reference: (row) => ({ type: 'order' as const, id: row.id }),
    },
    {
      key: 'tenant',
      header: this.i18n.instant('page.dashboard.recentOrders.columns.tenant'),
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      cell: (row) => row.tenant ?? `#${row.tenant_id}`,
    },
    {
      key: 'customer',
      header: this.i18n.instant('page.dashboard.recentOrders.columns.customer'),
      cell: (row) => row.customer ?? this.emptyValue(),
    },
    { key: 'status', header: this.i18n.instant('page.dashboard.recentOrders.columns.status') },
    {
      key: 'payment_status',
      header: this.i18n.instant('page.dashboard.recentOrders.columns.payment'),
    },
    {
      key: 'grand_total',
      header: this.i18n.instant('page.dashboard.recentOrders.columns.total'),
      align: 'end',
    },
    {
      key: 'created_at',
      header: this.i18n.instant('page.dashboard.recentOrders.columns.placed'),
      cell: (row) =>
        row.created_at
          ? formatBackendUtcDateTime(row.created_at, this.locale, 'short', this.emptyValue())
          : this.emptyValue(),
    },
  ]);

  /**
   * Counters that ask for action, each pointing at the list that resolves it.
   * A zero counter still renders — an empty queue is good news worth seeing —
   * but drops its tone.
   */
  protected readonly attention = computed<readonly AttentionItem[]>(() => {
    const overview = this.data('overview');
    const catalog = this.data('catalog');
    const customers = this.data('customers');
    const items: readonly AttentionItem[] = [
      {
        id: 'failed_payments',
        icon: COUNTER_ICONS.failed_payments,
        labelKey: 'page.dashboard.widgets.metrics.failed_payments',
        count: overview?.failed_payments ?? null,
        tone: 'danger',
        link: ['/payments'],
        query: { status: PaymentPaymentStatus.FAILED },
        permission: DASHBOARD_PERMISSIONS.payments,
      },
      {
        id: 'pending_vendor_approvals',
        icon: COUNTER_ICONS.pending_vendor_approvals,
        labelKey: 'page.dashboard.widgets.metrics.pending_vendor_approvals',
        count: customers?.pending_vendor_approvals ?? overview?.pending_vendor_approvals ?? null,
        tone: 'warning',
        link: ['/tenant-vendors'],
        query: { status: TenantVendorStatus.PENDING },
        permission: DASHBOARD_PERMISSIONS.tenantVendors,
      },
      {
        id: 'open_support_tickets',
        icon: COUNTER_ICONS.open_support_tickets,
        labelKey: 'page.dashboard.widgets.metrics.open_support_tickets',
        count: overview?.open_support_tickets ?? null,
        tone: 'warning',
        link: ['/support-tickets'],
        query: {},
        permission: DASHBOARD_PERMISSIONS.supportTickets,
      },
      {
        id: 'products_under_review',
        icon: 'ri-shopping-bag-line',
        labelKey: 'page.dashboard.attention.productsUnderReview',
        count: catalog?.products_under_review ?? null,
        tone: 'neutral',
        link: ['/products'],
        query: { status: ProductStatus.UNDER_REVIEW },
        permission: DASHBOARD_PERMISSIONS.products,
      },
      {
        id: 'pending_reviews',
        icon: 'ri-star-half-line',
        labelKey: 'page.dashboard.attention.pendingReviews',
        count: catalog?.pending_reviews ?? null,
        tone: 'neutral',
        link: ['/reviews'],
        query: { status: ReviewStatus.PENDING },
        permission: DASHBOARD_PERMISSIONS.reviews,
      },
    ];
    return items;
  });

  constructor() {
    this.loadAll();
  }

  // ------------------------------------------------------------------
  // Tile state
  // ------------------------------------------------------------------

  protected state(key: DashboardWidgetKey): DashboardWidgetState {
    return this.states()[key];
  }

  protected status(key: DashboardWidgetKey): DashboardTileStatus {
    return this.states()[key].status;
  }

  /** Typed `data` of a ready widget, or null while it is anything else. */
  protected data<K extends DashboardWidgetKey>(key: K): DashboardWidgetDataByKey[K] | null {
    const state = this.states()[key];
    return state.status === 'ready' && state.widget
      ? (state.widget.data as DashboardWidgetDataByKey[K])
      : null;
  }

  /** `mat-button-toggle` hands back the raw value; the union keeps it honest. */
  protected selectPeriod(period: DashboardWidgetPeriod): void {
    if (period === this.period()) {
      return;
    }
    this.period.set(period);
    this.loadAll();
  }

  /** Whole-screen refresh, in the background — see the class doc on the TTL. */
  protected refreshAll(): void {
    this.loadAll({ background: true });
  }

  /** A single tile's own retry, from its own inline error state. */
  protected retry(key: DashboardWidgetKey): void {
    this.load(key, { background: true });
  }

  // ------------------------------------------------------------------
  // Values
  // ------------------------------------------------------------------

  /**
   * `revenue`, verbatim. A non-string — a missing key, an upstream shape
   * change — renders the em-dash placeholder rather than `undefined`, and is
   * never coerced through a number.
   */
  protected revenue(key: DashboardWidgetKey = 'overview'): string {
    const value = (this.data(key) as Record<string, unknown> | null)?.['revenue'];
    return typeof value === 'string' && value !== '' ? value : this.emptyValue();
  }

  /** An integer counter from the overview slice, rendered as its own digits. */
  protected counter(key: DashboardWidgetKey, metric: DashboardWidgetCounter): string {
    const value = this.rawCounter(key, metric);
    return value === null ? this.emptyValue() : String(value);
  }

  /** Whether a drill-down is worth offering: a zero counter leads nowhere. */
  protected hasCounter(key: DashboardWidgetKey, metric: DashboardWidgetCounter): boolean {
    return (this.rawCounter(key, metric) ?? 0) > 0;
  }

  /** Any integer figure from a composite payload, rendered as digits. */
  protected figure(value: number | null | undefined): string {
    return typeof value === 'number' && Number.isFinite(value) ? String(value) : this.emptyValue();
  }

  protected counterIcon(metric: DashboardWidgetCounter): string {
    return COUNTER_ICONS[metric];
  }

  /**
   * Share of the best row, for the Tagus sales-by-locations progress bars.
   * Comparison only — the displayed figure is still the string.
   */
  protected share(row: DashboardTopRow, rows: readonly DashboardTopRow[]): number {
    const best = Number(rows[0]?.revenue ?? 0);
    const value = Number(row.revenue);
    if (!Number.isFinite(best) || best <= 0 || !Number.isFinite(value)) {
      return 0;
    }
    return Math.max(4, Math.round((value / best) * 100));
  }

  /** `generated_at` is an ISO-8601 UTC timestamp; render it in the local zone. */
  protected generatedAt(key: DashboardWidgetKey = 'overview'): string {
    const value = this.state(key).widget?.generated_at;
    return typeof value === 'string' && value
      ? formatBackendUtcDateTime(value, this.locale, 'short', this.emptyValue())
      : this.emptyValue();
  }

  protected emptyValue(): string {
    return this.i18n.instant('page.dashboard.widgets.emptyValue');
  }

  protected canSee(link: FlatNavLink): boolean {
    return this.permissions.hasAny(this.session.admin()?.role ?? null, link.permission);
  }

  /** Destination-key gate for links rendered inside control flow rather than a structural directive. */
  protected can(permission: PermissionKey): boolean {
    return this.permissions.hasAny(this.session.admin()?.role ?? null, permission);
  }

  // ------------------------------------------------------------------
  // Links
  // ------------------------------------------------------------------

  protected readonly paymentsLink = ['/payments'];
  protected readonly paymentsQuery = { status: PaymentPaymentStatus.FAILED };
  protected readonly tenantVendorsLink = ['/tenant-vendors'];
  protected readonly tenantVendorsQuery = { status: TenantVendorStatus.PENDING };
  protected readonly supportTicketsLink = ['/support-tickets'];
  protected readonly ordersLink = ['/orders'];
  protected readonly usersLink = ['/users'];

  // ------------------------------------------------------------------
  // Internals
  // ------------------------------------------------------------------

  private rawCounter(key: DashboardWidgetKey, metric: DashboardWidgetCounter): number | null {
    const value = (this.data(key) as Record<string, unknown> | null)?.[metric];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  /** `YYYY-MM-DD HH:00` → `HH:00`; `YYYY-MM-DD` → short localized day. */
  private bucketLabel(bucket: string): string {
    if (bucket.length > 10) {
      return bucket.slice(11);
    }
    const date = new Date(`${bucket}T00:00:00`);
    return Number.isNaN(date.getTime())
      ? bucket
      : new Intl.DateTimeFormat(this.locale, { day: 'numeric', month: 'short' }).format(date);
  }

  private statusColor(status: string): string {
    const colors = this.colors();
    switch (status) {
      case OrderStatus.DELIVERED:
        return colors.positive;
      case OrderStatus.SHIPPED:
        return colors.info;
      case OrderStatus.CANCELLED:
      case OrderStatus.REFUNDED:
      case OrderStatus.REFUND_REQUESTED:
        return colors.negative;
      case OrderStatus.PENDING:
        return colors.warning;
      default:
        return colors.primary;
    }
  }

  private paymentColor(status: string): string {
    const colors = this.colors();
    switch (status) {
      case PaymentPaymentStatus.PAID:
        return colors.positive;
      case PaymentPaymentStatus.FAILED:
        return colors.negative;
      case PaymentPaymentStatus.REFUNDED:
      case PaymentPaymentStatus.PARTIAL_REFUND:
        return colors.info;
      case PaymentPaymentStatus.PENDING:
      case PaymentPaymentStatus.AWAITING_CONFIRMATION:
      case PaymentPaymentStatus.PENDING_APPROVAL:
        return colors.warning;
      default:
        return colors.primary;
    }
  }

  private loadAll(options: { background?: boolean } = {}): void {
    // Independent subscriptions, fired in the same tick. Deliberately not
    // forkJoin/combineLatest: a combinator couples unrelated tiles to the
    // slowest — and to the first failure.
    DASHBOARD_WIDGET_KEYS.forEach((key) => this.load(key, options));
  }

  private load(key: DashboardWidgetKey, options: { background?: boolean } = {}): void {
    this.patch(key, { status: 'loading', widget: null, errorMessage: 'errors.generic' });

    this.api
      .widget(key, this.period(), options)
      .pipe(
        tap((widget) => {
          this.patch(key, {
            status: widget?.available === true ? 'ready' : 'unavailable',
            widget: widget ?? null,
            errorMessage: 'errors.generic',
          });
        }),
        catchError((error: ApiError) => {
          // 404 = the key is gone from `DashboardService::KEYS`. Hide the tile;
          // never sign the operator out (hard rule 3). 403 is toasted centrally
          // and is a permission error, not a session error (hard rule 4).
          this.patch(key, {
            status: error?.statusCode === 404 ? 'hidden' : 'error',
            widget: null,
            errorMessage: error?.message || 'errors.generic',
          });
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private patch(key: DashboardWidgetKey, state: DashboardWidgetState): void {
    this.states.update((current) => ({ ...current, [key]: state }));
  }
}

function initialStates(): Record<DashboardWidgetKey, DashboardWidgetState> {
  return DASHBOARD_WIDGET_KEYS.reduce(
    (accumulator, key) => {
      accumulator[key] = INITIAL_STATE;
      return accumulator;
    },
    {} as Record<DashboardWidgetKey, DashboardWidgetState>,
  );
}

/** Theme tokens for the charts, with Tagus's own literals as the fallback. */
function chartColors(): ChartColors {
  if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') {
    return CHART_FALLBACKS;
  }
  const style = getComputedStyle(document.body);
  const read = (name: string, fallback: string): string => style.getPropertyValue(name).trim() || fallback;
  return {
    primary: read('--heraBlueColor', CHART_FALLBACKS.primary),
    positive: read('--appPositiveColor', CHART_FALLBACKS.positive),
    negative: read('--appNegativeColor', CHART_FALLBACKS.negative),
    info: CHART_FALLBACKS.info,
    warning: CHART_FALLBACKS.warning,
    muted: read('--appMutedTextColor', CHART_FALLBACKS.muted),
    grid: read('--appBorderColor', CHART_FALLBACKS.grid),
  };
}
