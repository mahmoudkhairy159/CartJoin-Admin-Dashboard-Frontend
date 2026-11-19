import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { apiUrl } from '../../../../testing/api-url';
import { ReportsApiService } from './reports-api.service';

/**
 * Pinned against `Modules/Reports/routes/admin-api.php` — four routes, no more:
 *
 * ```php
 * Route::get ('reports/{type}',                     'show');
 * Route::post('reports/{type}/export',              'export');
 * Route::get ('reports/exports/{jobId}',            'exportStatus');
 * Route::get ('reports/exports/{jobId}/download',   'download');
 * ```
 */
describe('ReportsApiService', () => {
  let service: ReportsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(ReportsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('GET /reports/{type}', () => {
    it('reads the snapshot on the verified path with GET', () => {
      service.read('revenue').subscribe();

      const request = http.expectOne((candidate) => candidate.url === apiUrl('/reports/revenue'));
      expect(request.request.method).toBe('GET');
      request.flush(envelope({ report_type: 'revenue', available: true, data: {} }));
    });

    it('serializes only period, from and to', () => {
      service
        .read('profit', { period: 'monthly', from: '2026-08-01', to: '2026-08-31' })
        .subscribe();

      const request = http.expectOne((candidate) => candidate.url === apiUrl('/reports/profit'));
      expect(request.request.params.get('period')).toBe('monthly');
      expect(request.request.params.get('from')).toBe('2026-08-01');
      expect(request.request.params.get('to')).toBe('2026-08-31');
      // No tenant scoping exists on this surface at all.
      expect(request.request.params.get('tenantId')).toBeNull();
      expect(request.request.params.get('page')).toBeNull();
      expect(request.request.params.keys()).toEqual(['period', 'from', 'to']);
      request.flush(envelope({ report_type: 'profit', available: true, data: {} }));
    });

    it('never sends X-Tenant-ID', () => {
      service.read('orders').subscribe();
      const request = http.expectOne((candidate) => candidate.url === apiUrl('/reports/orders'));
      expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
      request.flush(envelope({ report_type: 'orders', available: true, data: {} }));
    });

    it('validates the type against the ten-type union before issuing a request', () => {
      let error: ApiError | undefined;
      // Cast: the point of the test is that a value outside the union never
      // reaches the network, which is exactly what a route param can be.
      service.read('nonsense' as never).subscribe({ error: (e: ApiError) => (error = e) });

      expect(error?.statusCode).toBe(404);
      expect(error?.message).toBe('reports.errors.unknownType');
      http.expectNone(() => true);
    });

    it('rejects an inverted range client-side rather than provoking a 422', () => {
      let error: ApiError | undefined;
      service
        .read('revenue', { from: '2026-08-31', to: '2026-08-01' })
        .subscribe({ error: (e: ApiError) => (error = e) });

      expect(error?.statusCode).toBe(422);
      http.expectNone(() => true);
    });

    it('surfaces available:false as an unavailable state, not an error', () => {
      let result: unknown;
      let errored = false;
      service.read('inventory').subscribe({
        next: (value) => (result = value),
        error: () => (errored = true),
      });

      http
        .expectOne((candidate) => candidate.url === apiUrl('/reports/inventory'))
        // HTTP 200 — an ungenerated snapshot is in-band, never a 404.
        .flush(
          envelope({ report_type: 'inventory', available: false, reason: 'not_yet_available' }),
          { status: 200, statusText: 'OK' },
        );

      expect(errored).toBe(false);
      expect(result).toEqual({
        report_type: 'inventory',
        available: false,
        reason: 'not_yet_available',
      });
    });

    it('unwraps the nested aggregate and keeps money as strings', () => {
      let result: unknown;
      service.read('revenue').subscribe((value) => (result = value));

      http
        .expectOne((candidate) => candidate.url === apiUrl('/reports/revenue'))
        .flush(
          envelope({
            report_type: 'revenue',
            available: true,
            period_start: '2026-08-01',
            period_end: '2026-08-31',
            data: { paid_total: '1200.50', refunded_total: '10.00', payment_count: 4 },
          }),
        );

      expect(result).toEqual({
        report_type: 'revenue',
        available: true,
        period_start: '2026-08-01',
        period_end: '2026-08-31',
        data: { paid_total: '1200.50', refunded_total: '10.00', payment_count: 4 },
      });
    });
  });

  describe('export lifecycle', () => {
    it('POSTs the export with the same three params and reads back job_id', () => {
      let dispatch: unknown;
      service
        .startExport('coupons', { period: 'weekly', from: '2026-08-01', to: '2026-08-07' })
        .subscribe((value) => (dispatch = value));

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/reports/coupons/export'),
      );
      expect(request.request.method).toBe('POST');
      expect(request.request.params.keys()).toEqual(['period', 'from', 'to']);
      request.flush(envelope({ job_id: 'a1b2c3d4' }));

      expect(dispatch).toEqual({ job_id: 'a1b2c3d4' });
    });

    it('polls the status route and parses the LOWERCASE statuses', () => {
      let status: unknown;
      service.exportStatus('a1b2c3d4').subscribe((value) => (status = value));

      const request = http.expectOne(apiUrl('/reports/exports/a1b2c3d4'));
      expect(request.request.method).toBe('GET');
      request.flush(envelope({ status: 'processing', actor_type: 'admin-api', actor_id: 7 }));

      expect(status).toEqual({
        status: 'processing',
        actor_type: 'admin-api',
        actor_id: 7,
        expires_at: undefined,
        reason: undefined,
      });
    });

    it('opts the status poll out of the global loading bar', () => {
      service.exportStatus('a1b2c3d4').subscribe();
      const request = http.expectOne(apiUrl('/reports/exports/a1b2c3d4'));
      expect(request.request.context.get(SKIP_GLOBAL_LOADING)).toBe(true);
      request.flush(envelope({ status: 'queued', actor_type: 'admin-api', actor_id: 7 }));
    });

    it('reads expires_at when ready and never a download_url', () => {
      let status: { expires_at?: string; reason?: string } | undefined;
      service.exportStatus('ready-job').subscribe((value) => (status = value));

      http.expectOne(apiUrl('/reports/exports/ready-job')).flush(
        envelope({
          status: 'ready',
          actor_type: 'admin-api',
          actor_id: 7,
          expires_at: '2026-09-06T10:00:00+00:00',
        }),
      );

      expect(status?.expires_at).toBe('2026-09-06T10:00:00+00:00');
      // The durable contract has no download_url: the artifact is fetched by
      // job id on the fixed download path, so nothing URL-shaped is parsed.
      expect(status && 'download_url' in status).toBe(false);
    });

    it('parses a failure reason when the export failed', () => {
      let status: { reason?: string } | undefined;
      service.exportStatus('broken-job').subscribe((value) => (status = value));

      http.expectOne(apiUrl('/reports/exports/broken-job')).flush(
        envelope({
          status: 'failed',
          actor_type: 'admin-api',
          actor_id: 7,
          reason: 'definition_changed',
        }),
      );

      expect(status?.reason).toBe('definition_changed');
    });

    it('rejects an uppercase §6.5-A status rather than coercing it', () => {
      let errored = false;
      service.exportStatus('a1b2c3d4').subscribe({ error: () => (errored = true) });
      http
        .expectOne(apiUrl('/reports/exports/a1b2c3d4'))
        .flush(envelope({ status: 'COMPLETED', actor_type: 'admin-api', actor_id: 7 }));

      expect(errored).toBe(true);
    });

    it('propagates a 404 status lookup so callers can render expired + re-run', () => {
      // The error interceptor is not installed here, so the raw
      // `HttpErrorResponse` is what reaches the subscriber; the adapter spec
      // covers the mapped `ApiError` shape.
      let status: number | undefined;
      service
        .exportStatus('gone')
        .subscribe({ error: (e: HttpErrorResponse) => (status = e.status) });

      http.expectOne(apiUrl('/reports/exports/gone')).flush(
        { success: false, statusCode: 404, message: 'Not Found' },
        {
          status: 404,
          statusText: 'Not Found',
        },
      );

      expect(status).toBe(404);
    });

    it('downloads the private artifact on the fixed authenticated path, by job id only', () => {
      let blob: Blob | undefined;
      const jobId = '11111111-1111-4111-8111-111111111111';
      service.download(jobId).subscribe((value) => (blob = value));

      // The path lives under the versioned API root, guarded by the same
      // auth + `reports.export` middleware — not a storage URL off the API host.
      const request = http.expectOne(apiUrl(`/reports/exports/${jobId}/download`));
      expect(request.request.method).toBe('GET');
      expect(request.request.responseType).toBe('blob');
      request.flush(new Blob(['{}'], { type: 'application/json' }));

      expect(blob).toBeInstanceOf(Blob);
    });

    it('rejects a non-UUID or foreign-URL job reference before issuing any request', () => {
      expect(() => service.download('../../storage/reports/leak.json')).toThrow();
      expect(() => service.download('https://evil.example/reports/x.json')).toThrow();
      expect(() => service.download('')).toThrow();
      http.expectNone(() => true);
    });
  });
});

function envelope(data: unknown) {
  return { success: true, statusCode: 200, data };
}
