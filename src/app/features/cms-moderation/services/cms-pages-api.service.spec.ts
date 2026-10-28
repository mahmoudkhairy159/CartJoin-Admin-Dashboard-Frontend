import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { CmsPage } from '@domain/models/cms.model';
import { apiUrl } from '../../../../testing/api-url';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { CmsPagesApiService } from './cms-pages-api.service';

describe('CmsPagesApiService', () => {
  let service: CmsPagesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(CmsPagesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** The `cms/` module prefix is the trap here — the resource is `pages`. */
  it('lists on cms/pages with the controller default per_page of 10', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/cms/pages?page=1&per_page=10'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends exactly the whitelisted filters, dateRange as a two-element array', () => {
    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'returns',
        tenantId: 3,
        status: CmsPageStatus.PUBLISHED,
        dateRange: ['2026-08-01', '2026-08-31'],
      })
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/cms/pages'));
    const params = request.request.params;
    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('search')).toBe('returns');
    expect(params.get('tenantId')).toBe('3');
    expect(params.get('status')).toBe('2');
    // `CmsPageFilter::dateRange()` requires count($dates) === 2.
    expect(params.get('dateRange[0]')).toBe('2026-08-01');
    expect(params.get('dateRange[1]')).toBe('2026-08-31');
    expect(params.has('dateRange')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('sends a whitelisted sortBy and drops one the backend would ignore', () => {
    service.listRecords({ sort: { field: 'updated_at', direction: 'desc' } }).subscribe();
    const sortable = http.expectOne((candidate) => candidate.url === apiUrl('/cms/pages'));
    expect(sortable.request.params.get('sortBy')).toBe('updated_at');
    expect(sortable.request.params.get('sortDirection')).toBe('desc');
    sortable.flush(pageEnvelope([]));

    // `indexSortableColumns()` is not overridden, so `title` is coerced to null
    // server-side; sending it would show a sort that never happened.
    service.listRecords({ sort: { field: 'title', direction: 'asc' } }).subscribe();
    const dropped = http.expectOne((candidate) => candidate.url === apiUrl('/cms/pages'));
    expect(dropped.request.params.has('sortBy')).toBe(false);
    expect(dropped.request.params.has('sortDirection')).toBe(false);
    dropped.flush(pageEnvelope([]));
  });

  it('shows one page on cms/pages/{id}', () => {
    service.show(12).subscribe();
    const request = http.expectOne(apiUrl('/cms/pages/12'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: pageRow() });
  });

  describe('moderate', () => {
    it('POSTs cms/pages/{id}/moderate with an empty body and no query params', () => {
      service.moderate(12).subscribe();

      const request = http.expectOne(apiUrl('/cms/pages/12/moderate'));
      expect(request.request.method).toBe('POST');
      // The controller takes only `int $id` and never reads the Request.
      expect(request.request.body).toEqual({});
      expect(request.request.params.keys()).toEqual([]);
      request.flush(messageEnvelope());
    });

    /** `messageResponse(...)` carries no `data`; undefined must read as success. */
    it('treats a message-only response as success, not as a failure', () => {
      let completed = false;
      let value: unknown = 'untouched';
      let failed = false;

      service.moderate(12).subscribe({
        next: (result) => {
          value = result;
        },
        error: () => {
          failed = true;
        },
        complete: () => {
          completed = true;
        },
      });

      http.expectOne(apiUrl('/cms/pages/12/moderate')).flush(messageEnvelope());

      expect(failed).toBe(false);
      expect(completed).toBe(true);
      expect(value).toBeUndefined();
    });

    it('never attaches X-Tenant-ID', () => {
      service.moderate(12).subscribe();
      const request = http.expectOne(apiUrl('/cms/pages/12/moderate'));
      expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
      request.flush(messageEnvelope());
    });

    it('surfaces an unknown id as a 404 ApiError rather than a session error', () => {
      let error: ApiError | undefined;
      service.moderate(99).subscribe({
        next: () => undefined,
        error: (value: ApiError) => {
          error = value;
        },
      });

      http
        .expectOne(apiUrl('/cms/pages/99/moderate'))
        .flush(
          { success: false, statusCode: 404, message: 'CMS page not found' },
          { status: 404, statusText: 'Not Found' },
        );

      expect(error?.statusCode).toBe(404);
    });
  });

  it('never attaches X-Tenant-ID to a list request either', () => {
    service.listRecords({ tenantId: 3 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/cms/pages'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope([]));
  });
});

function messageEnvelope() {
  return {
    success: true,
    statusCode: 200,
    message: 'CMS page archived by platform moderation',
  };
}

function pageEnvelope(items: readonly CmsPage[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 10,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}

function pageRow(): CmsPage {
  return {
    id: 12,
    tenant_id: 3,
    slug: 'returns-policy',
    status: CmsPageStatus.PUBLISHED,
    status_label: 'Published',
    published_at: '2026-07-01T09:00:00+00:00',
    sort_order: 1,
    title: 'Returns Policy',
    content: '<p>Body</p>',
    meta_title: 'Returns',
    meta_description: null,
    media: [],
    translations: {
      en: {
        title: 'Returns Policy',
        content: '<p>Body</p>',
        meta_title: null,
        meta_description: null,
      },
    },
    created_at: '2026-06-20T10:00:00+00:00',
    updated_at: '2026-07-01T09:00:00+00:00',
  };
}
