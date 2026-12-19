import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../testing/api-url';
import { ServiceCaseStatus } from '@domain/enums/service-case-status';
import { OperationsApiService } from './operations-api.service';

describe('Platform operations API contract', () => {
  let api: OperationsApiService;
  let http: HttpTestingController;
  const command = {
    idempotency_key: 'ec4f53bd-273d-4347-9d67-2539f94ec58e',
    expected_revision: 5,
    message: 'Review the recorded evidence',
  };
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(OperationsApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses a query filter for platform summaries and queues, without a tenant header', () => {
    api.summary(3).subscribe();
    api.queue('required-evidence', 2, 3).subscribe();
    for (const request of http.match((r) => r.url.includes('/marketplace-operations/'))) {
      expect(request.request.params.get('tenantId')).toBe('3');
      expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
      expect(request.request.body).toBeNull();
      if (request.request.url.endsWith('/required-evidence'))
        expect(request.request.params.get('page')).toBe('2');
      request.flush({ data: null, success: true, statusCode: 200 });
    }
  });

  it('reads the reconciliation history scoped to the row tenant', () => {
    const id = '5c2aadce-1725-4db4-8051-eefc1802d888';
    const item = { id, tenant_id: 3, events: [{ type: 'opened' }] };
    api
      .reconciliationDetail({ queue: 'refund-reconciliation', id, tenantId: 3 })
      .subscribe((record) => expect(record).toEqual(item));
    const detail = http.expectOne(
      (request) => request.url === apiUrl('/refund-reconciliation/' + id),
    );
    expect(detail.request.method).toBe('GET');
    expect(detail.request.params.get('tenant_id')).toBe('3');
    expect(detail.request.headers.has('X-Tenant-ID')).toBe(false);
    detail.flush({ data: item, success: true, statusCode: 200 });
  });

  it('reads saved COD exceptions with an explicit tenant scope and without a mutation', () => {
    api.codStatementExceptions(7, 2).subscribe();
    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipping-providers/bosta/statement-exceptions'),
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('tenant_id')).toBe('7');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('per_page')).toBe('15');
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    expect(request.request.body).toBeNull();
    request.flush({
      data: { items: [], pagination: { total: 0, current_page: 2, per_page: 15, last_page: 1 } },
      success: true,
      statusCode: 200,
    });
  });
  it('retains populated cases and sends only supported list filters', () => {
    api
      .listRecords({ page: 2, per_page: 500, tenantId: 3, search: '  parcel ', case_status: 2 })
      .subscribe((result) => expect(result?.items).toEqual([{ id: 7 }]));
    const request = http.expectOne((r) => r.url === apiUrl('/marketplace-operations/cases'));
    expect(request.request.params.get('per_page')).toBe('100');
    expect(request.request.params.get('search')).toBe('parcel');
    expect(request.request.params.get('case_status')).toBe('2');
    request.flush({
      data: {
        data: [{ id: 7 }],
        pagination: { total: 21, current_page: 2, per_page: 20, last_page: 2 },
      },
      success: true,
      statusCode: 200,
    });
  });
  it('requires an explicit review outcome and sends no store identity in mutations', () => {
    api.review(7, { ...command, outcome: ServiceCaseStatus.DISMISSED }).subscribe();
    const request = http.expectOne(apiUrl('/marketplace-operations/cases/7/review'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ ...command, outcome: ServiceCaseStatus.DISMISSED });
    request.flush({ data: null, success: true, statusCode: 200 });
  });
  it('preserves an omitted deadline and sends explicit null only when clearing', () => {
    api.assign(7, { ...command, owner_id: 4 }).subscribe();
    const unchanged = http.expectOne(apiUrl('/marketplace-operations/cases/7/assignment'));
    expect(unchanged.request.method).toBe('PUT');
    expect(unchanged.request.body).not.toHaveProperty('due_at');
    unchanged.flush({ data: null, success: true, statusCode: 200 });
    api.assign(7, { ...command, owner_id: 4, due_at: null }).subscribe();
    const cleared = http.expectOne(apiUrl('/marketplace-operations/cases/7/assignment'));
    expect(cleared.request.body.due_at).toBeNull();
    cleared.flush({ data: null, success: true, statusCode: 200 });
  });
  it('loads reviewers from the owning case and older immutable events by cursor', () => {
    api.reviewers(7).subscribe();
    api.events(7, 100).subscribe();
    const roster = http.expectOne(apiUrl('/marketplace-operations/cases/7/reviewers'));
    expect(roster.request.params.keys()).toEqual([]);
    roster.flush({ data: [], success: true, statusCode: 200 });
    const events = http.expectOne(
      (r) => r.url === apiUrl('/marketplace-operations/cases/7/events'),
    );
    expect(events.request.params.get('before_id')).toBe('100');
    expect(events.request.params.has('tenantId')).toBe(false);
    events.flush({ data: { items: [], next_before_id: null }, success: true, statusCode: 200 });
  });
});
