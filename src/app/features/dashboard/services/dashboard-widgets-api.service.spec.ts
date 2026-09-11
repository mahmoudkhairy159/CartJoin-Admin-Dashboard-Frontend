import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { apiUrl } from '../../../../testing/api-url';
import {
  DASHBOARD_WIDGET_KEYS,
  DASHBOARD_WIDGET_PERIODS,
  DashboardWidget,
  DashboardWidgetKey,
  DashboardWidgetPeriod,
} from '../models/dashboard-widget.model';
import { DashboardWidgetsApiService } from './dashboard-widgets-api.service';

/**
 * Asserted against `Modules/Dashboard/routes/admin-api.php` — one route:
 *
 * ```php
 * GET dashboard/widgets/{key}   dashboard.show
 * ```
 *
 * plus `DashboardService::KEYS['admin-api']` (four keys),
 * `DashboardService::PERIODS` and `WidgetRequest` (`in:today,7d,30d`).
 */
describe('DashboardWidgetsApiService', () => {
  let service: DashboardWidgetsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(DashboardWidgetsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GETs dashboard/widgets/{key} with the period query param', () => {
    service.widget('payment_health', '7d').subscribe();

    const request = http.expectOne(
      (candidate) => candidate.url === apiUrl('/dashboard/widgets/payment_health'),
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('period')).toBe('7d');
    request.flush(envelope(widget('payment_health', '7d')));
  });

  /** `period` is `sometimes`, but the controller's default is `today`. */
  it('defaults the period to today', () => {
    service.widget('overview').subscribe();

    const request = http.expectOne(
      (candidate) => candidate.url === apiUrl('/dashboard/widgets/overview'),
    );
    expect(request.request.params.get('period')).toBe('today');
    request.flush(envelope(widget('overview', 'today')));
  });

  /** The twelve hardcoded keys — there is no key-registry endpoint to discover. */
  it('requests each admin key at its own path', () => {
    expect(DASHBOARD_WIDGET_KEYS).toEqual([
      'overview',
      'payment_health',
      'vendor_approvals',
      'support',
      'orders_trend',
      'orders_by_status',
      'payments_by_status',
      'top_tenants',
      'top_vendors',
      'recent_orders',
      'catalog',
      'customers',
    ]);

    for (const key of DASHBOARD_WIDGET_KEYS) {
      service.widget(key).subscribe();
      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl(`/dashboard/widgets/${key}`),
      );
      request.flush(envelope(widget(key, 'today')));
    }
  });

  it('accepts each of the three periods', () => {
    expect(DASHBOARD_WIDGET_PERIODS).toEqual(['today', '7d', '30d']);

    for (const period of DASHBOARD_WIDGET_PERIODS) {
      service.widget('support', period).subscribe();
      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/dashboard/widgets/support'),
      );
      expect(request.request.params.get('period')).toBe(period);
      request.flush(envelope(widget('support', period)));
    }
  });

  /**
   * Anything outside the two constants is a guaranteed 404 server-side, so the
   * request is never issued: `http.verify()` in `afterEach` proves it.
   */
  it('issues no request for a key outside the registry, erroring 404 instead', () => {
    let error: ApiError | undefined;
    service.widget('revenue' as DashboardWidgetKey).subscribe({
      error: (caught: ApiError) => {
        error = caught;
      },
    });

    expect(error?.statusCode).toBe(404);
  });

  it('issues no request for a period outside the allowed set, erroring 404 instead', () => {
    let error: ApiError | undefined;
    service.widget('overview', '90d' as DashboardWidgetPeriod).subscribe({
      error: (caught: ApiError) => {
        error = caught;
      },
    });

    expect(error?.statusCode).toBe(404);
  });

  /** Hard rule: `X-Tenant-ID` belongs to the vendor portal, never here. */
  it('never sends X-Tenant-ID', () => {
    service.widget('overview').subscribe();

    const request = http.expectOne(
      (candidate) => candidate.url === apiUrl('/dashboard/widgets/overview'),
    );
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(envelope(widget('overview', 'today')));
  });

  /**
   * The server caches for `cache_ttl_seconds`; a background top-up must not
   * drive the global loading bar.
   */
  it('opts a background request out of the global loading bar', () => {
    service.widget('support', 'today', { background: true }).subscribe();

    const request = http.expectOne(
      (candidate) => candidate.url === apiUrl('/dashboard/widgets/support'),
    );
    expect(request.request.context.get(SKIP_GLOBAL_LOADING)).toBe(true);
    request.flush(envelope(widget('support', 'today')));
  });

  it('leaves a foreground request on the global loading bar', () => {
    service.widget('support').subscribe();

    const request = http.expectOne(
      (candidate) => candidate.url === apiUrl('/dashboard/widgets/support'),
    );
    expect(request.request.context.get(SKIP_GLOBAL_LOADING)).toBe(false);
    request.flush(envelope(widget('support', 'today')));
  });

  /** Flat envelope: no `data[]`, no `items[]`, no `pagination` to normalize. */
  it('unwraps the flat widget envelope with revenue untouched', () => {
    let result: DashboardWidget | undefined;
    service.widget('overview').subscribe((value) => {
      result = value;
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/dashboard/widgets/overview'))
      .flush(
        envelope({
          ...widget('overview', 'today'),
          data: { revenue: '1234.50', orders: 12 },
        }),
      );

    expect((result?.data as { revenue?: string }).revenue).toBe('1234.50');
    expect(result?.cache_ttl_seconds).toBe(300);
  });

  function widget(key: DashboardWidgetKey, period: DashboardWidgetPeriod): DashboardWidget {
    return {
      key,
      period,
      available: true,
      data: {},
      generated_at: '2026-09-05T10:00:00+00:00',
      cache_ttl_seconds: 300,
    };
  }

  function envelope(data: DashboardWidget) {
    return { success: true, statusCode: 200, data };
  }
});
