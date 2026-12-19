import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { Component, Input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { ApiError } from '@core/models/api-error.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { ChartComponent } from '@shared/components/chart/chart.component';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { DashboardComponent } from './dashboard.component';
import {
  DASHBOARD_WIDGET_KEYS,
  DashboardWidget,
  DashboardWidgetDataByKey,
  DashboardWidgetKey,
  DashboardWidgetPeriod,
} from './models/dashboard-widget.model';
import { DashboardWidgetsApiService } from './services/dashboard-widgets-api.service';

type WidgetResponse = Observable<DashboardWidget | undefined>;
type ResponseFactory = (key: DashboardWidgetKey) => WidgetResponse;

/**
 * ApexCharts draws SVG through layout APIs jsdom does not implement, so the
 * shared chart wrapper is stubbed: the specs assert the series/labels the
 * component derives, which is the whole contract between the data and the
 * chart. The wrapper's own option building is covered by its own spec.
 */
@Component({
  selector: 'app-chart',
  standalone: true,
  template: '<span class="apx-stub"></span>',
})
class ChartStubComponent {
  @Input() type: unknown;
  @Input() series: unknown;
  @Input() labels: unknown;
  @Input() categories: unknown;
  @Input() height: unknown;
  @Input() colors: unknown;
  @Input() yFormatter: unknown;
  @Input() tooltipFormatter: unknown;
  @Input() yAxis: unknown;
  @Input() secondaryYAxis: unknown;
  @Input() legend: unknown;
  @Input() horizontal: unknown;
  @Input() distributed: unknown;
  @Input() donutTotalLabel: unknown;
  @Input() tickAmount: unknown;
  @Input() strokeCurve: unknown;
}

describe('DashboardComponent', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  let api: { widget: ReturnType<typeof vi.fn> };
  let calls: { key: DashboardWidgetKey; period: DashboardWidgetPeriod }[];

  /**
   * `permission_type: 1` is ALL (contract correction C2 — an int on read), so
   * by default every gated element renders. Individual tests narrow to a
   * CUSTOM role with an explicit key list.
   */
  function configure(
    respond: ResponseFactory = (key) => of(widget(key)),
    permissions: readonly PermissionKey[] | 'all' = 'all',
  ) {
    TestBed.resetTestingModule();
    calls = [];

    api = {
      widget: vi.fn((key: DashboardWidgetKey, period: DashboardWidgetPeriod) => {
        calls.push({ key, period });
        return respond(key);
      }),
    };

    const admin = signal({
      name: 'Mona Platform',
      role:
        permissions === 'all'
          ? { permission_type: RolePermissionType.ALL, permissions: null }
          : { permission_type: RolePermissionType.CUSTOM, permissions: [...permissions] },
    });

    TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: DashboardWidgetsApiService, useValue: api },
        { provide: SessionStore, useValue: { admin } },
      ],
    });
    TestBed.overrideComponent(DashboardComponent, {
      remove: { imports: [ChartComponent] },
      add: { imports: [ChartStubComponent] },
    });
    TestBed.compileComponents();

    fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function testId(id: string): Element | null {
    return host().querySelector(`[data-testid="${id}"]`);
  }

  // ---------------------------------------------------------------------
  // Fetching
  // ---------------------------------------------------------------------

  it('requests every registry key in parallel on open, with the default period', () => {
    configure();

    expect(api.widget).toHaveBeenCalledTimes(DASHBOARD_WIDGET_KEYS.length);
    expect(calls.map((call) => call.key)).toEqual([...DASHBOARD_WIDGET_KEYS]);
    expect(calls.every((call) => call.period === 'today')).toBe(true);
  });

  it('re-requests every key when the period changes, and only for allowed values', () => {
    configure();
    const count = DASHBOARD_WIDGET_KEYS.length;

    fixture.componentInstance['selectPeriod']('30d');
    fixture.detectChanges();

    expect(api.widget).toHaveBeenCalledTimes(count * 2);
    expect(calls.slice(count).every((call) => call.period === '30d')).toBe(true);

    // Re-selecting the current period is a no-op — no redundant round trip.
    fixture.componentInstance['selectPeriod']('30d');
    expect(api.widget).toHaveBeenCalledTimes(count * 2);
  });

  it('offers exactly the three backend periods in the segmented control', () => {
    configure();

    const toggles = host().querySelectorAll('[data-testid^="dashboard-period-"]');
    expect([...toggles].map((node) => node.getAttribute('data-testid'))).toEqual([
      'dashboard-period-today',
      'dashboard-period-7d',
      'dashboard-period-30d',
    ]);
  });

  it('refreshes every widget in the background so the global loading bar stays quiet', () => {
    configure();

    fixture.componentInstance['refreshAll']();

    expect(api.widget).toHaveBeenCalledTimes(DASHBOARD_WIDGET_KEYS.length * 2);
    expect(api.widget).toHaveBeenLastCalledWith('customers', 'today', { background: true });
  });

  it('keeps a loaded widget visible and announces refresh without showing its skeleton', () => {
    const pending = new Subject<DashboardWidget | undefined>();
    let refreshing = false;
    configure((key) => (key === 'payment_health' && refreshing ? pending : of(widget(key))));

    refreshing = true;
    fixture.componentInstance['refreshAll']();
    fixture.detectChanges();

    const card = testId('dashboard-widget-payment_health');
    expect(card?.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(testId('dashboard-metric-payment_health')).not.toBeNull();
    expect(testId('dashboard-widget-skeleton-payment_health')).toBeNull();

    pending.next(widget('payment_health'));
    fixture.detectChanges();
    expect(card?.querySelector('[aria-busy="true"]')).toBeNull();
    pending.complete();
  });

  // ---------------------------------------------------------------------
  // Independent per-tile states
  // ---------------------------------------------------------------------

  it('shows an independent skeleton per widget while each is in flight', () => {
    const pending = new Subject<DashboardWidget | undefined>();
    configure((key) => (key === 'top_tenants' ? pending : of(widget(key))));

    expect(testId('dashboard-widget-skeleton-top_tenants')).not.toBeNull();
    expect(testId('dashboard-widget-skeleton-recent_orders')).toBeNull();
    expect(testId('dashboard-top-tenants')).toBeNull();
    expect(testId('dashboard-metric-payment_health')).not.toBeNull();

    pending.complete();
  });

  /** 404 = the key left `DashboardService::KEYS`. Hide that tile; never crash. */
  it('hides a widget that 404s while the others still render', () => {
    configure((key) =>
      key === 'top_vendors'
        ? throwError(() => ({ statusCode: 404, message: 'errors.notFound' }) as ApiError)
        : of(widget(key)),
    );

    expect(testId('dashboard-widget-top_vendors')).toBeNull();
    expect(testId('dashboard-widget-top_tenants')).not.toBeNull();
    expect(testId('dashboard-widget-payment_health')).not.toBeNull();
    expect(host().querySelectorAll('app-error-state').length).toBe(0);
  });

  it('shows a per-widget error with retry for a non-404 failure', () => {
    let fail = true;
    configure((key) => {
      if (key === 'payment_health' && fail) {
        return throwError(() => ({ statusCode: 500, message: 'errors.server' }) as ApiError);
      }
      return of(widget(key));
    });

    expect(testId('dashboard-widget-error-payment_health')).not.toBeNull();
    expect(host().querySelectorAll('app-error-state').length).toBe(1);

    fail = false;
    fixture.componentInstance['retry']('payment_health');
    fixture.detectChanges();

    expect(api.widget).toHaveBeenLastCalledWith('payment_health', 'today', { background: true });
    expect(testId('dashboard-widget-error-payment_health')).toBeNull();
    expect(testId('dashboard-metric-payment_health')).not.toBeNull();
  });

  it('renders the unavailable state for available:false', () => {
    configure((key) =>
      key === 'orders_trend' ? of({ ...widget(key), available: false }) : of(widget(key)),
    );

    expect(testId('dashboard-widget-unavailable-orders_trend')).not.toBeNull();
    expect(testId('dashboard-chart-trend')).toBeNull();
    expect(host().querySelectorAll('app-error-state').length).toBe(0);
  });

  it('hides the whole widget section only when every key 404s, keeping the shortcuts', () => {
    configure(() => throwError(() => ({ statusCode: 404, message: 'x' }) as ApiError));

    expect(testId('dashboard-period')).not.toBeNull();
    expect(host().querySelector('.dashboard-kpis')).toBeNull();
    expect(host().querySelector('.dashboard-jump')).not.toBeNull();
  });

  // ---------------------------------------------------------------------
  // Values
  // ---------------------------------------------------------------------

  it('digit-groups revenue and totals as text, keeping every decimal of the money string', () => {
    configure((key) =>
      of(
        widget(key, {
          overview: { revenue: '98765432.10', orders: 42 },
          recent_orders: { items: [recentOrder({ grand_total: '99999.99' })] },
          top_tenants: {
            items: [{ tenant_id: 4, name: 'Acme', revenue: '1234567.80', orders: 3 }],
          },
        }),
      ),
    );

    const text = host().textContent ?? '';
    expect(text).toContain('98,765,432.10');
    expect(text).not.toContain('98765432.10');
    expect(text).toContain('99,999.99');
    expect(testId('dashboard-top-tenants')?.textContent).toContain('1,234,567.80');
    expect(fixture.componentInstance['revenue']('overview')).toBe('98,765,432.10');
  });

  it('falls back to the empty placeholder for a missing metric rather than coercing it', () => {
    configure((key) => of(widget(key, { overview: {} })));

    expect(fixture.componentInstance['revenue']('overview')).toBe(
      'page.dashboard.widgets.emptyValue',
    );
    expect(fixture.componentInstance['counter']('overview', 'orders')).toBe(
      'page.dashboard.widgets.emptyValue',
    );
  });

  it.each([
    ['2026-09-11T12:00:00Z', 'shortTime'],
    ['2026-09-12T12:00:00Z', 'short'],
  ] as const)('uses the appropriate update label on %s', (now, format) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(now));
    try {
      configure();
      expect(fixture.componentInstance['generatedAt']()).toBe(
        formatBackendUtcDateTime('2026-09-11T10:00:00+00:00', 'en', format),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('names the marketplace context without a personal greeting', () => {
    configure();
    expect(host().querySelector('#dashboard-title')?.textContent).toContain('page.dashboard.title');
    expect(host().querySelector('#dashboard-title')?.textContent).not.toContain('Mona');
  });

  // ---------------------------------------------------------------------
  // Charts and lists derived from the composite widgets
  // ---------------------------------------------------------------------

  it('derives the trend series from the zero-filled buckets, coercing revenue only to plot it', () => {
    configure((key) =>
      of(
        widget(key, {
          orders_trend: {
            granularity: 'day',
            points: [
              { bucket: '2026-09-09', orders: 3, revenue: '120.00' },
              { bucket: '2026-09-10', orders: 5, revenue: '0.00' },
            ],
          },
        }),
      ),
    );

    const series = fixture.componentInstance['trendSeries']();
    expect(series[0]).toMatchObject({ type: 'line', data: [120, 0] });
    expect(series[1]).toMatchObject({ type: 'column', data: [3, 5] });
    expect(
      fixture.componentInstance['trendTooltip'](120, { seriesIndex: 0, dataPointIndex: 0 }),
    ).toBe('120.00');
    expect(
      fixture.componentInstance['trendTooltip'](3, { seriesIndex: 1, dataPointIndex: 0 }),
    ).toBe('3');
    expect(fixture.componentInstance['compactRevenue'](800000)).toBe('800K');
    expect(fixture.componentInstance['compactRevenue'](1200000)).toBe('1.2M');
    expect(fixture.componentInstance['trendCategories']()).toHaveLength(2);
    expect(testId('dashboard-chart-trend')).not.toBeNull();
  });

  it('keeps exact decimal money in the grouped trend tooltip even above number precision', () => {
    configure((key) =>
      of(
        widget(key, {
          orders_trend: {
            points: [{ bucket: '2026-09-09', orders: 1, revenue: '123456789012345678.90' }],
          },
        }),
      ),
    );
    expect(
      fixture.componentInstance['trendTooltip'](0, { seriesIndex: 0, dataPointIndex: 0 }),
    ).toBe('123,456,789,012,345,678.90');
  });

  it('maps order status buckets to generated labels and a ranked list', () => {
    configure((key) =>
      of(
        widget(key, {
          orders_by_status: {
            items: [
              { status: 'delivered', count: 7 },
              { status: 'cancelled', count: 2 },
            ],
          },
        }),
      ),
    );

    expect(fixture.componentInstance['orderStatusSeries']()).toEqual([7, 2]);
    expect(fixture.componentInstance['orderStatusLabelsList']()).toEqual([
      'orders.status.delivered',
      'orders.status.cancelled',
    ]);
    expect(fixture.componentInstance['orderStatusTotal']()).toBe(9);
    expect(testId('dashboard-chart-status')!.querySelectorAll('li').length).toBe(2);
  });

  it('renders the recent orders through the shared table with status chips and order links', () => {
    configure((key) =>
      of(
        widget(key, {
          recent_orders: {
            items: [recentOrder({ id: 501, order_number: 'ORD-501', status: 'delivered' })],
          },
        }),
      ),
    );

    const table = testId('dashboard-recent-orders');
    expect(table).not.toBeNull();
    expect(table?.querySelectorAll('tbody tr').length).toBe(1);
    expect(table?.querySelector('a[href="/orders/501"]')).not.toBeNull();
    expect(table?.querySelector('app-status-chip .delivered')).not.toBeNull();
  });

  it('ranks top tenants with a share bar and links each to its tenant', () => {
    configure((key) =>
      of(
        widget(key, {
          top_tenants: {
            items: [
              { tenant_id: 4, name: 'Acme', revenue: '200.00', orders: 3 },
              { tenant_id: 9, name: 'Beta', revenue: '50.00', orders: 1 },
            ],
          },
        }),
      ),
    );

    const rows = fixture.componentInstance['topTenants']();
    expect(fixture.componentInstance['share'](rows[0]!, rows)).toBe(100);
    expect(fixture.componentInstance['share'](rows[1]!, rows)).toBe(25);
    expect(testId('dashboard-top-tenants')?.querySelector('a[href="/tenants/4"]')).not.toBeNull();
    // The shared readable name reference: the name leads, the id is a muted suffix.
    expect(host().textContent).toContain('Acme');
    expect(host().textContent).not.toContain('#4');
    expect(host().textContent).toContain('200.00');
  });

  it('shows an empty state instead of a chart when a period has no data', () => {
    configure((key) => of(widget(key, { orders_trend: { granularity: 'day', points: [] } })));

    expect(testId('dashboard-chart-trend')).toBeNull();
    expect(
      testId('dashboard-widget-orders_trend')?.querySelector('app-empty-state'),
    ).not.toBeNull();
  });

  // ---------------------------------------------------------------------
  // Attention queue and drill-down gating
  // ---------------------------------------------------------------------

  it('lists the attention queue with counts and highlights non-zero danger/warning rows', () => {
    configure((key) =>
      of(
        widget(key, {
          overview: { failed_payments: 3, open_support_tickets: 0 },
          customers: { pending_vendor_approvals: 2 },
          catalog: { products_under_review: 1, pending_reviews: 4 },
        }),
      ),
    );

    expect(testId('dashboard-attention-failed_payments')?.classList).toContain('is-danger');
    expect(testId('dashboard-attention-pending_vendor_approvals')?.classList).toContain(
      'is-warning',
    );
    expect(testId('dashboard-attention-open_support_tickets')?.classList).not.toContain(
      'is-warning',
    );
    expect(testId('dashboard-attention-pending_reviews')?.textContent).toContain('4');
  });

  it('links failed payments to /payments?status=failed and products under review to the catalog', () => {
    configure();

    expect(testId('dashboard-link-failed_payments')?.getAttribute('href')).toBe(
      '/payments?status=failed',
    );
    expect(testId('dashboard-link-products_under_review')?.getAttribute('href')).toBe(
      '/products?status=5',
    );
    expect(testId('dashboard-link-pending_vendor_approvals')?.getAttribute('href')).toBe(
      '/tenant-vendors?status=1',
    );
  });

  it('hides every drill-down from a role holding only dashboard.show', () => {
    configure(undefined, ['dashboard.show']);

    expect(host().querySelectorAll('[data-testid^="dashboard-link-"]').length).toBe(0);
    // The queue still reports the counts; only the navigation is withheld.
    expect(testId('dashboard-attention')).not.toBeNull();
  });

  it('offers only the destinations the role actually holds', () => {
    configure(undefined, ['dashboard.show', 'payments.transactions.show', 'orders.show']);

    expect(testId('dashboard-link-payments')).not.toBeNull();
    expect(testId('dashboard-link-failed_payments')).not.toBeNull();
    expect(testId('dashboard-link-all-orders')).not.toBeNull();
    expect(testId('dashboard-link-pending_vendor_approvals')).toBeNull();
    expect(testId('dashboard-link-users')).toBeNull();
  });

  it('hides the widget section entirely from a role without dashboard.show', () => {
    configure(undefined, ['payments.transactions.show']);

    expect(testId('dashboard-period')).toBeNull();
    expect(host().querySelector('.dashboard-kpis')).toBeNull();
    expect(api.widget).toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------
  // Shortcuts strip
  // ---------------------------------------------------------------------

  it('renders the permission-filtered shortcuts as a chip strip, never linking back to /dashboard', () => {
    configure(undefined, ['payments.transactions.show']);
    const permitted = fixture.componentInstance['jumpLinks']();

    expect(permitted.length).toBeGreaterThan(0);
    expect(permitted.every((link) => link.route !== '/dashboard')).toBe(true);
    expect(permitted.length).toBeLessThanOrEqual(8);
    expect(host().querySelectorAll('.dashboard-jump__chip').length).toBe(permitted.length);
  });

  it('leaves only the ungated inbox for a role with no accessible module', () => {
    configure(undefined, ['dashboard.show']);

    // `/notifications/inbox` carries no permission by design — `GET
    // /me/notifications` is absent from every `->only([...])` in the backend
    // controller, so every authenticated operator reaches their own messages.
    // It is therefore the one shortcut a dashboard-only role still sees.
    const permitted = fixture.componentInstance['jumpLinks']();

    expect(permitted.map((link) => link.route)).toEqual(['/notifications/inbox']);
    expect(host().querySelector('.dashboard-jump')).not.toBeNull();
  });

  // ---------------------------------------------------------------------

  function widget(
    key: DashboardWidgetKey,
    overrides: Partial<DashboardWidgetDataByKey> = {},
    period: DashboardWidgetPeriod = 'today',
  ): DashboardWidget {
    const data = (overrides as Record<string, unknown>)[key] ?? defaultData(key);
    return {
      key,
      period,
      available: true,
      data: data as DashboardWidgetDataByKey[typeof key],
      generated_at: '2026-09-11T10:00:00+00:00',
      cache_ttl_seconds: 300,
    } as DashboardWidget;
  }

  function defaultData(key: DashboardWidgetKey): unknown {
    switch (key) {
      case 'overview':
        return {
          revenue: '10.00',
          orders: 1,
          tenants: 2,
          vendors: 3,
          failed_payments: 1,
          pending_vendor_approvals: 1,
          open_support_tickets: 1,
        };
      case 'payment_health':
        return { failed_payments: 1 };
      case 'vendor_approvals':
        return { pending_vendor_approvals: 1 };
      case 'support':
        return { open_support_tickets: 1 };
      case 'orders_trend':
        return { granularity: 'day', points: [] };
      case 'orders_by_status':
      case 'payments_by_status':
      case 'top_tenants':
      case 'top_vendors':
      case 'recent_orders':
        return { items: [] };
      case 'catalog':
        return {
          products: 5,
          active_products: 4,
          products_under_review: 1,
          categories: 2,
          brands: 1,
          pending_reviews: 0,
        };
      case 'customers':
        return {
          users: 40,
          new_users: 4,
          active_tenants: 2,
          active_vendors: 3,
          approved_vendor_links: 3,
          pending_vendor_approvals: 1,
        };
    }
  }

  function recentOrder(
    overrides: Partial<
      DashboardWidgetDataByKey['recent_orders']['items'] extends readonly (infer R)[] | undefined
        ? R
        : never
    > = {},
  ) {
    return {
      id: 1,
      order_number: 'ORD-1',
      tenant_id: 4,
      tenant: 'Acme',
      vendor_id: null,
      customer: 'Jane',
      status: 'pending',
      payment_status: 'paid',
      grand_total: '10.00',
      created_at: '2026-09-11T09:00:00+00:00',
      ...overrides,
    };
  }
});
