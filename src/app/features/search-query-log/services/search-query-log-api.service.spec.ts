import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { SearchQueryLog } from '@domain/models/search-query-log.model';
import { apiUrl } from '../../../../testing/api-url';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { SearchQueryLogApiService } from './search-query-log-api.service';

describe('SearchQueryLogApiService', () => {
  let service: SearchQueryLogApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        // The real error interceptor, so the 404 assertion below proves the
        // contract end to end (ApiError.statusCode, no sign-out).
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(SearchQueryLogApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on the nested /search/query-log path with the controller default per_page', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/search/query-log?page=1&per_page=15'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends exactly the keys the controller copies, dateRange as a two-element array', () => {
    let result: Paginated<SearchQueryLog> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        tenantId: 4,
        zeroResultsOnly: 1,
        dateRange: ['2026-08-01', '2026-08-31'],
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/search/query-log'));
    const params = request.request.params;
    expect(request.request.method).toBe('GET');
    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('tenantId')).toBe('4');
    // The param name is `zeroResultsOnly`, read via `$request->boolean(...)`.
    expect(params.get('zeroResultsOnly')).toBe('1');
    expect(params.get('dateRange[0]')).toBe('2026-08-01');
    expect(params.get('dateRange[1]')).toBe('2026-08-31');
    expect(params.has('dateRange')).toBe(false);

    request.flush(pageEnvelope([queryRow()]));
    expect(result?.items[0]?.query).toBe('حذاء رياضي');
  });

  it('omits zeroResultsOnly entirely when the toggle is off', () => {
    service.listRecords({ tenantId: 4 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/search/query-log'));
    expect(request.request.params.has('zeroResultsOnly')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('omits a malformed range instead of sending half of it', () => {
    service.listRecords({ dateRange: undefined }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/search/query-log'));
    expect(request.request.params.has('dateRange[0]')).toBe(false);
    expect(request.request.params.has('dateRange[1]')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  /** `getQueryLog()` paginates a fixed `latest()` builder. */
  it('never sends sortBy or sortDirection', () => {
    service.listRecords({ sort: { field: 'result_count', direction: 'desc' } }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/search/query-log'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never attaches X-Tenant-ID — ?tenantId= is the only tenant narrowing', () => {
    service.listRecords({ tenantId: 4 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/search/query-log'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  /**
   * `search` **is** implemented, despite the feature guide's filter list
   * omitting it: `SearchController::queryLog` forwards it in its first
   * `$request->filled()` branch (`SearchController.php:45-47`) and
   * `SearchQueryLogFilter::search()` matches `query` LIKE plus the owning
   * tenant's translated `name`/`code`. Asserted because the guide is wrong here
   * and a future reader is more likely to trust it than to re-read the
   * controller.
   */
  it('sends search when the operator types a term', () => {
    service.listRecords({ search: 'shoes' }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/search/query-log'));
    expect(request.request.params.get('search')).toBe('shoes');
    request.flush(pageEnvelope([]));
  });

  it('omits search entirely when no term is set', () => {
    service.listRecords({}).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/search/query-log'));
    expect(request.request.params.has('search')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('surfaces a 404 as a 404 ApiError rather than a session error', () => {
    let error: ApiError | undefined;
    service.listRecords().subscribe({
      next: () => undefined,
      error: (value: ApiError) => {
        error = value;
      },
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/search/query-log'))
      .flush(
        { success: false, statusCode: 404, message: 'Not found.' },
        { status: 404, statusText: 'Not Found' },
      );

    expect(error?.statusCode).toBe(404);
  });
});

function pageEnvelope(items: readonly SearchQueryLog[]) {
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

function queryRow(): SearchQueryLog {
  return {
    id: 501,
    tenant_id: 4,
    query: 'حذاء رياضي',
    result_count: 0,
    filters: { categoryId: 7, inStock: true },
    created_at: '2026-08-30T10:04:11+00:00',
  };
}
