import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { AuditLog } from '@domain/models/audit-log.model';
import { apiUrl } from '../../../../testing/api-url';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { AuditLogsApiService } from './audit-logs-api.service';

describe('AuditLogsApiService', () => {
  let service: AuditLogsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        // The real error interceptor, so the 404 assertion below proves the
        // contract end to end (`ApiError.statusCode`, no sign-out) rather than
        // asserting against a raw HttpErrorResponse the app never sees.
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(AuditLogsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on /audit-logs defaulting to page 1 and the controller default per_page', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/audit-logs?page=1&per_page=15'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends every filter AuditLogFilter implements, dateRange as a two-element array', () => {
    let result: Paginated<AuditLog> | undefined;

    service
      .listRecords({
        page: 3,
        per_page: 25,
        search: 'deleted',
        event: 'updated',
        subjectType: 'Modules\\Product\\App\\Models\\Product',
        subjectId: 12,
        causerType: 'Modules\\Admin\\App\\Models\\Admin',
        causerId: 1,
        dateRange: ['2026-08-01', '2026-08-31'],
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/audit-logs'));
    const params = request.request.params;
    expect(request.request.method).toBe('GET');
    expect(params.get('page')).toBe('3');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('search')).toBe('deleted');
    expect(params.get('event')).toBe('updated');
    expect(params.get('subjectType')).toBe('Modules\\Product\\App\\Models\\Product');
    expect(params.get('subjectId')).toBe('12');
    expect(params.get('causerType')).toBe('Modules\\Admin\\App\\Models\\Admin');
    expect(params.get('causerId')).toBe('1');
    // Laravel needs a real array; `AuditLogFilter::dateRange()` no-ops unless
    // `count($dates) === 2`, so a comma-joined scalar would silently do nothing.
    expect(params.get('dateRange[0]')).toBe('2026-08-01');
    expect(params.get('dateRange[1]')).toBe('2026-08-31');
    expect(params.has('dateRange')).toBe(false);

    request.flush(pageEnvelope([auditRow()]));
    expect(result?.items[0]?.id).toBe(4001);
  });

  /**
   * `Admin\AuditLogController` calls `listForAdmin($request->except(['tenant_id']))`
   * — the platform audit view is deliberately tenant-blind.
   */
  it('never sends a tenantId param, even when one rides on the query object', () => {
    service
      .listRecords({ tenantId: 4 } as unknown as Parameters<typeof service.listRecords>[0])
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/audit-logs'));
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.params.has('tenant_id')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  /** `getAllForAdmin()` pins `orderByDesc('created_at')` and reads no sort params. */
  it('never sends sortBy or sortDirection', () => {
    service.listRecords({ sort: { field: 'created_at', direction: 'asc' } }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/audit-logs'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never attaches X-Tenant-ID on any of the three routes', () => {
    service.listRecords().subscribe();
    const list = http.expectOne((candidate) => candidate.url === apiUrl('/audit-logs'));
    expect(list.request.headers.has('X-Tenant-ID')).toBe(false);
    list.flush(pageEnvelope([]));

    service.show(4001).subscribe();
    const show = http.expectOne(apiUrl('/audit-logs/4001'));
    expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
    show.flush({ success: true, statusCode: 200, data: auditRow() });

    service.loadExportRows().subscribe();
    const exported = http.expectOne((candidate) => candidate.url === apiUrl('/audit-logs/export'));
    expect(exported.request.headers.has('X-Tenant-ID')).toBe(false);
    exported.flush({ success: true, statusCode: 200, data: [] });
  });

  it('shows on /audit-logs/{id}', () => {
    let result: AuditLog | undefined;
    service.show(4001).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/audit-logs/4001'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: auditRow() });

    expect(result?.subject_type).toBe('Modules\\Product\\App\\Models\\Product');
  });

  /** The controller returns an explicit 404 envelope; it must surface as an error, never a sign-out. */
  it('surfaces a 404 on show as a 404 ApiError', () => {
    let error: ApiError | undefined;
    service.show(999999).subscribe({
      next: () => undefined,
      error: (value: ApiError) => {
        error = value;
      },
    });

    http
      .expectOne(apiUrl('/audit-logs/999999'))
      .flush(
        { success: false, statusCode: 404, message: 'Audit log not found.' },
        { status: 404, statusText: 'Not Found' },
      );

    expect(error?.statusCode).toBe(404);
  });

  describe('the export that is not a download', () => {
    it('GETs /audit-logs/export with the filters but no paging', () => {
      let rows: readonly AuditLog[] | undefined;

      service
        .loadExportRows({ page: 4, per_page: 50, event: 'deleted', dateRange: ['a', 'b'] })
        .subscribe((value) => {
          rows = value;
        });

      const request = http.expectOne((candidate) => candidate.url === apiUrl('/audit-logs/export'));
      expect(request.request.method).toBe('GET');
      expect(request.request.params.get('event')).toBe('deleted');
      expect(request.request.params.get('dateRange[0]')).toBe('a');
      // `->limit(10000)->get()` — the endpoint never paginates.
      expect(request.request.params.has('page')).toBe(false);
      expect(request.request.params.has('per_page')).toBe(false);

      request.flush({ success: true, statusCode: 200, data: [auditRow()] });
      expect(rows).toHaveLength(1);
    });

    it('resolves to an empty array when the envelope is not a row array', () => {
      let rows: readonly AuditLog[] | undefined;
      service.loadExportRows().subscribe((value) => {
        rows = value;
      });

      http
        .expectOne((candidate) => candidate.url === apiUrl('/audit-logs/export'))
        .flush({ success: true, statusCode: 200, data: null });

      expect(rows).toEqual([]);
    });
  });
});

function pageEnvelope(items: readonly AuditLog[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 15,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}

function auditRow(): AuditLog {
  return {
    id: 4001,
    tenant_id: 4,
    log_name: 'audit',
    description: 'updated',
    event: 'updated',
    batch_uuid: null,
    subject_type: 'Modules\\Product\\App\\Models\\Product',
    subject_id: 12,
    causer_type: 'Modules\\Admin\\App\\Models\\Admin',
    causer_id: 1,
    properties: { attributes: { price: '10.00' }, old: { price: '12.00' } },
    created_at: '2026-08-30T10:04:11+00:00',
    updated_at: '2026-08-30T10:04:11+00:00',
  };
}
