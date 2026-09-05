import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { ApiError } from '@core/models/api-error.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { DashboardComponent } from './dashboard.component';
import {
  DashboardWidget,
  DashboardWidgetKey,
  DashboardWidgetMetrics,
  DashboardWidgetPeriod,
} from './models/dashboard-widget.model';
import { DashboardWidgetsApiService } from './services/dashboard-widgets-api.service';

type WidgetResponse = Observable<DashboardWidget | undefined>;
type ResponseFactory = (key: DashboardWidgetKey) => WidgetResponse;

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
    respond: ResponseFactory = () => of(widget('overview')),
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
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  // ---------------------------------------------------------------------
  // Fetching
  // ---------------------------------------------------------------------

  /**
   * Four independent GETs fired in the same tick — not `forkJoin`, which would
   * make the slowest widget the deadline for all four.
   */
  it('requests all four widgets in parallel on open', () => {
    configure((key) => of(widget(key)));

    expect(api.widget).toHaveBeenCalledTimes(4);
    expect(calls.map((call) => call.key)).toEqual([
      'overview',
      'payment_health',
      'vendor_approvals',
      'support',
    ]);
    expect(calls.every((call) => call.period === 'today')).toBe(true);
  });

  it('re-requests all four when the period changes, and only for allowed values', () => {
    configure((key) => of(widget(key)));

    fixture.componentInstance['selectPeriod']('30d');
    fixture.detectChanges();

    expect(api.widget).toHaveBeenCalledTimes(8);
    expect(calls.slice(4).every((call) => call.period === '30d')).toBe(true);

    // Re-selecting the current period is a no-op — no redundant round trip.
    fixture.componentInstance['selectPeriod']('30d');
    expect(api.widget).toHaveBeenCalledTimes(8);
  });

  it('offers exactly the three backend periods in the segmented control', () => {
    configure((key) => of(widget(key)));

    const toggles = host().querySelectorAll('[data-testid^="dashboard-period-"]');
    expect([...toggles].map((node) => node.getAttribute('data-testid'))).toEqual([
      'dashboard-period-today',
      'dashboard-period-7d',
      'dashboard-period-30d',
    ]);
  });

  it('refreshes every widget in the background so the global loading bar stays quiet', () => {
    configure((key) => of(widget(key)));

    fixture.componentInstance['refreshAll']();

    expect(api.widget).toHaveBeenCalledTimes(8);
    expect(api.widget).toHaveBeenLastCalledWith('support', 'today', { background: true });
  });

  // ---------------------------------------------------------------------
  // Independent per-tile states
  // ---------------------------------------------------------------------

  /** Each tile owns its skeleton; a pending widget never blanks its siblings. */
  it('shows an independent skeleton per widget while each is in flight', () => {
    const pending = new Subject<DashboardWidget | undefined>();
    configure((key) => (key === 'support' ? pending : of(widget(key))));

    expect(host().querySelector('[data-testid="dashboard-widget-skeleton-support"]')).not.toBeNull();
    expect(
      host().querySelector('[data-testid="dashboard-widget-skeleton-overview"]'),
    ).toBeNull();
    expect(host().querySelector('[data-testid="dashboard-metric-overview"]')).toBeNull();
    expect(host().querySelector('[data-testid="dashboard-metric-payment_health"]')).not.toBeNull();

    pending.complete();
  });

  /**
   * 404 = the key left `DashboardService::KEYS`. Hide that tile; never crash
   * the dashboard and never sign the operator out (hard rule 3).
   */
  it('hides a widget that 404s while the other three still render', () => {
    configure((key) =>
      key === 'vendor_approvals'
        ? throwError(() => ({ statusCode: 404, message: 'errors.notFound' }) as ApiError)
        : of(widget(key)),
    );

    expect(host().querySelector('[data-testid="dashboard-widget-vendor_approvals"]')).toBeNull();
    expect(host().querySelector('[data-testid="dashboard-widget-overview"]')).not.toBeNull();
    expect(host().querySelector('[data-testid="dashboard-widget-payment_health"]')).not.toBeNull();
    expect(host().querySelector('[data-testid="dashboard-widget-support"]')).not.toBeNull();
    expect(host().querySelectorAll('app-error-state').length).toBe(0);
  });

  /** A non-404 failure gets that tile's own inline error and its own retry. */
  it('shows a per-widget error with retry for a non-404 failure', () => {
    let fail = true;
    configure((key) => {
      if (key === 'payment_health' && fail) {
        return throwError(() => ({ statusCode: 500, message: 'errors.server' }) as ApiError);
      }
      return of(widget(key));
    });

    const errorTile = host().querySelector('[data-testid="dashboard-widget-error-payment_health"]');
    expect(errorTile).not.toBeNull();
    expect(host().querySelector('[data-testid="dashboard-widget-payment_health"]')).not.toBeNull();
    expect(host().querySelectorAll('app-error-state').length).toBe(1);

    fail = false;
    fixture.componentInstance['retry']('payment_health');
    fixture.detectChanges();

    expect(api.widget).toHaveBeenLastCalledWith('payment_health', 'today', { background: true });
    expect(host().querySelector('[data-testid="dashboard-widget-error-payment_health"]')).toBeNull();
    expect(host().querySelector('[data-testid="dashboard-metric-payment_health"]')).not.toBeNull();
  });

  /** `available: false` is an in-band unavailable tile, not an error. */
  it('renders the unavailable state for available:false', () => {
    configure((key) =>
      key === 'support' ? of({ ...widget(key), available: false }) : of(widget(key)),
    );

    expect(
      host().querySelector('[data-testid="dashboard-widget-unavailable-support"]'),
    ).not.toBeNull();
    expect(host().querySelector('[data-testid="dashboard-metric-support"]')).toBeNull();
    expect(host().querySelectorAll('app-error-state').length).toBe(0);
  });

  it('hides the whole widget section only when every key 404s', () => {
    configure(() => throwError(() => ({ statusCode: 404, message: 'x' }) as ApiError));

    expect(host().querySelector('[data-testid="dashboard-period"]')).toBeNull();
    // The quick links below survive: they are unrelated to the widget API.
    expect(host().querySelector('.dashboard-quick-links')).not.toBeNull();
  });

  // ---------------------------------------------------------------------
  // Values
  // ---------------------------------------------------------------------

  /**
   * `revenue` is a bcmath 2dp string (hard rule 6). It reaches the DOM
   * byte-for-byte: no separators, no rounding, no locale reshaping.
   */
  it('renders revenue as the raw string, never through a number formatter', () => {
    configure((key) =>
      of(widget(key, { revenue: '1234.50', orders: 42, tenants: 7, vendors: 19 })),
    );

    const text = host().textContent ?? '';
    expect(text).toContain('1234.50');
    expect(text).not.toContain('1,234.50');
    expect(text).not.toContain('1234.5 ');
    expect(fixture.componentInstance['revenue']('overview')).toBe('1234.50');
  });

  it('renders the integer counters as their own digits', () => {
    configure((key) => of(widget(key, { orders: 42, failed_payments: 3 })));

    expect(fixture.componentInstance['counter']('overview', 'orders')).toBe('42');
    expect(fixture.componentInstance['counter']('overview', 'failed_payments')).toBe('3');
  });

  it('falls back to the empty placeholder for a missing metric rather than coercing it', () => {
    configure((key) => of(widget(key, {})));

    expect(fixture.componentInstance['revenue']('overview')).toBe(
      'page.dashboard.widgets.emptyValue',
    );
    expect(fixture.componentInstance['counter']('overview', 'orders')).toBe(
      'page.dashboard.widgets.emptyValue',
    );
  });

  // ---------------------------------------------------------------------
  // Drill-downs — gated on the DESTINATION key, not on dashboard.show
  // ---------------------------------------------------------------------

  it('offers all three drill-downs to a role holding every destination key', () => {
    configure((key) =>
      of(
        widget(key, {
          failed_payments: 4,
          pending_vendor_approvals: 2,
          open_support_tickets: 9,
        }),
      ),
    );

    expect(host().querySelector('[data-testid="dashboard-link-payments"]')).not.toBeNull();
    expect(host().querySelector('[data-testid="dashboard-link-tenant-vendors"]')).not.toBeNull();
    expect(host().querySelector('[data-testid="dashboard-link-support-tickets"]')).not.toBeNull();
  });

  it('links failed payments to /payments?status=failed', () => {
    configure((key) => of(widget(key, { failed_payments: 4 })));

    const link = host().querySelector<HTMLAnchorElement>(
      '[data-testid="dashboard-link-payments"]',
    );
    expect(link?.getAttribute('href')).toBe('/payments?status=failed');
  });

  it('links pending vendor approvals to the tenant-vendors screen', () => {
    configure((key) => of(widget(key, { pending_vendor_approvals: 2 })));

    const link = host().querySelector<HTMLAnchorElement>(
      '[data-testid="dashboard-link-tenant-vendors"]',
    );
    expect(link?.getAttribute('href')).toBe('/tenant-vendors?status=1');
  });

  it('links open support tickets to /support-tickets', () => {
    configure((key) => of(widget(key, { open_support_tickets: 9 })));

    const link = host().querySelector<HTMLAnchorElement>(
      '[data-testid="dashboard-link-support-tickets"]',
    );
    expect(link?.getAttribute('href')).toBe('/support-tickets');
  });

  /**
   * `dashboard.show` alone must not offer a link that would 403 at its
   * destination — each is gated on the destination's own generated show key.
   */
  it('hides every drill-down from a role holding only dashboard.show', () => {
    configure(
      (key) =>
        of(
          widget(key, {
            failed_payments: 4,
            pending_vendor_approvals: 2,
            open_support_tickets: 9,
          }),
        ),
      ['dashboard.show'],
    );

    expect(host().querySelector('[data-testid="dashboard-metric-payment_health"]')).not.toBeNull();
    expect(host().querySelector('[data-testid="dashboard-link-payments"]')).toBeNull();
    expect(host().querySelector('[data-testid="dashboard-link-tenant-vendors"]')).toBeNull();
    expect(host().querySelector('[data-testid="dashboard-link-support-tickets"]')).toBeNull();
  });

  it('offers only the destination the role actually holds', () => {
    configure(
      (key) =>
        of(
          widget(key, {
            failed_payments: 4,
            pending_vendor_approvals: 2,
            open_support_tickets: 9,
          }),
        ),
      ['dashboard.show', 'payments.transactions.show'],
    );

    expect(host().querySelector('[data-testid="dashboard-link-payments"]')).not.toBeNull();
    expect(host().querySelector('[data-testid="dashboard-link-tenant-vendors"]')).toBeNull();
    expect(host().querySelector('[data-testid="dashboard-link-support-tickets"]')).toBeNull();
  });

  it('hides the widget section entirely from a role without dashboard.show', () => {
    configure((key) => of(widget(key)), ['payments.transactions.show']);

    expect(host().querySelector('[data-testid="dashboard-period"]')).toBeNull();
    expect(host().querySelector('[data-testid="dashboard-widget-overview"]')).toBeNull();
  });

  // ---------------------------------------------------------------------
  // Pre-existing behaviour that must survive the widget layer
  // ---------------------------------------------------------------------

  it('keeps the hero, the three shell signals and the quick-links block', () => {
    configure((key) => of(widget(key)));

    expect(host().querySelector('.dashboard-hero')).not.toBeNull();
    expect(host().querySelectorAll('.single-stats-box').length).toBeGreaterThanOrEqual(3);
    expect(host().querySelector('.dashboard-quick-links')).not.toBeNull();
    expect(host().querySelectorAll('.dashboard-quick-link').length).toBeGreaterThan(0);
    expect(fixture.componentInstance['signals']().length).toBe(3);
  });

  it('still filters quick links by permission and never links back to /dashboard', () => {
    configure((key) => of(widget(key)), ['payments.transactions.show']);
    const permitted = fixture.componentInstance['quickLinks']();

    expect(permitted.length).toBeGreaterThan(0);
    expect(permitted.every((link) => link.route !== '/dashboard')).toBe(true);
    expect(permitted.length).toBeLessThanOrEqual(8);
  });

  it('renders the empty quick-links copy for a role with no accessible module', () => {
    configure((key) => of(widget(key)), ['dashboard.show']);

    expect(fixture.componentInstance['quickLinks']().length).toBe(0);
    expect(host().textContent).toContain('page.dashboard.quickLinks.empty');
  });

  function widget(
    key: DashboardWidgetKey,
    data: DashboardWidgetMetrics = {},
    period: DashboardWidgetPeriod = 'today',
  ): DashboardWidget {
    return {
      key,
      period,
      available: true,
      data,
      generated_at: '2026-09-05T10:00:00+00:00',
      cache_ttl_seconds: 300,
    };
  }
});
