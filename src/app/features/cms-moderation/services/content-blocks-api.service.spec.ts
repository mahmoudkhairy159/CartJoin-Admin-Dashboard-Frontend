import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { ContentBlockType } from '@domain/enums/content-block-type';
import { ContentBlock } from '@domain/models/cms.model';
import { apiUrl } from '../../../../testing/api-url';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { ContentBlocksApiService } from './content-blocks-api.service';

describe('ContentBlocksApiService', () => {
  let service: ContentBlocksApiService;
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

    service = TestBed.inject(ContentBlocksApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on cms/content-blocks with the controller default per_page of 10', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/cms/content-blocks?page=1&per_page=10'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends exactly the whitelisted filters, dateRange as a two-element array', () => {
    service
      .listRecords({
        tenantId: 3,
        type: ContentBlockType.MARKDOWN,
        isActive: 0,
        dateRange: ['2026-08-01', '2026-08-31'],
      })
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/cms/content-blocks'));
    const params = request.request.params;
    expect(params.get('per_page')).toBe('10');
    expect(params.get('tenantId')).toBe('3');
    expect(params.get('type')).toBe('3');
    expect(params.get('isActive')).toBe('0');
    expect(params.get('dateRange[0]')).toBe('2026-08-01');
    expect(params.get('dateRange[1]')).toBe('2026-08-31');
    expect(params.has('dateRange')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('drops an out-of-whitelist sortBy', () => {
    service.listRecords({ sort: { field: 'key', direction: 'asc' } }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/cms/content-blocks'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('shows one block on cms/content-blocks/{id}', () => {
    service.show(7).subscribe();
    const request = http.expectOne(apiUrl('/cms/content-blocks/7'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: blockRow() });
  });

  describe('moderate', () => {
    it('POSTs cms/content-blocks/{id}/moderate with an empty body and no query params', () => {
      service.moderate(7).subscribe();
      const request = http.expectOne(apiUrl('/cms/content-blocks/7/moderate'));
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({});
      expect(request.request.params.keys()).toEqual([]);
      expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
      request.flush(messageEnvelope());
    });

    it('treats a message-only response as success', () => {
      let value: unknown = 'untouched';
      let failed = false;

      service.moderate(7).subscribe({
        next: (result) => {
          value = result;
        },
        error: () => {
          failed = true;
        },
      });

      http.expectOne(apiUrl('/cms/content-blocks/7/moderate')).flush(messageEnvelope());

      expect(failed).toBe(false);
      expect(value).toBeUndefined();
    });

    it('surfaces an unknown id as a 404 ApiError', () => {
      let error: ApiError | undefined;
      service.moderate(99).subscribe({
        next: () => undefined,
        error: (value: ApiError) => {
          error = value;
        },
      });

      http
        .expectOne(apiUrl('/cms/content-blocks/99/moderate'))
        .flush(
          { success: false, statusCode: 404, message: 'Content block not found' },
          { status: 404, statusText: 'Not Found' },
        );

      expect(error?.statusCode).toBe(404);
    });
  });
});

function messageEnvelope() {
  return {
    success: true,
    statusCode: 200,
    message: 'Content block deactivated by platform moderation',
  };
}

function pageEnvelope(items: readonly ContentBlock[]) {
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

function blockRow(): ContentBlock {
  return {
    id: 7,
    tenant_id: 3,
    key: 'homepage-hero',
    type: ContentBlockType.HTML,
    type_label: 'HTML',
    is_active: 1,
    content: '<section>Hero</section>',
    translations: { en: { content: '<section>Hero</section>' } },
    created_at: '2026-06-20T10:00:00+00:00',
    updated_at: '2026-07-01T09:00:00+00:00',
  };
}
