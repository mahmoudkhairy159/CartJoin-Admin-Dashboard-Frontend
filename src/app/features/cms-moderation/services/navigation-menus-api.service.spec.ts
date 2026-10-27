import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { NavigationMenu } from '@domain/models/cms.model';
import { apiUrl } from '../../../../testing/api-url';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { NavigationMenusApiService } from './navigation-menus-api.service';

describe('NavigationMenusApiService', () => {
  let service: NavigationMenusApiService;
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

    service = TestBed.inject(NavigationMenusApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on cms/navigation-menus with the controller default per_page of 10', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/cms/navigation-menus?page=1&per_page=10'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends exactly the whitelisted filters, dateRange as a two-element array', () => {
    service
      .listRecords({
        tenantId: 3,
        // A free-form string column, not an enum — sent verbatim.
        location: 'header',
        isActive: 1,
        dateRange: ['2026-08-01', '2026-08-31'],
      })
      .subscribe();

    const request = http.expectOne(
      (candidate) => candidate.url === apiUrl('/cms/navigation-menus'),
    );
    const params = request.request.params;
    expect(params.get('per_page')).toBe('10');
    expect(params.get('tenantId')).toBe('3');
    expect(params.get('location')).toBe('header');
    expect(params.get('isActive')).toBe('1');
    expect(params.get('dateRange[0]')).toBe('2026-08-01');
    expect(params.get('dateRange[1]')).toBe('2026-08-31');
    expect(params.has('dateRange')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('drops an out-of-whitelist sortBy and keeps a supported one', () => {
    service.listRecords({ sort: { field: 'location', direction: 'asc' } }).subscribe();
    const dropped = http.expectOne(
      (candidate) => candidate.url === apiUrl('/cms/navigation-menus'),
    );
    expect(dropped.request.params.has('sortBy')).toBe(false);
    dropped.flush(pageEnvelope([]));

    service.listRecords({ sort: { field: 'created_at', direction: 'asc' } }).subscribe();
    const kept = http.expectOne((candidate) => candidate.url === apiUrl('/cms/navigation-menus'));
    expect(kept.request.params.get('sortBy')).toBe('created_at');
    kept.flush(pageEnvelope([]));
  });

  it('shows one menu on cms/navigation-menus/{id}', () => {
    service.show(4).subscribe();
    const request = http.expectOne(apiUrl('/cms/navigation-menus/4'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: menuRow() });
  });

  describe('moderate', () => {
    it('POSTs cms/navigation-menus/{id}/moderate with an empty body and no query params', () => {
      service.moderate(4).subscribe();
      const request = http.expectOne(apiUrl('/cms/navigation-menus/4/moderate'));
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({});
      expect(request.request.params.keys()).toEqual([]);
      expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
      request.flush(messageEnvelope());
    });

    it('treats a message-only response as success', () => {
      let value: unknown = 'untouched';
      let failed = false;

      service.moderate(4).subscribe({
        next: (result) => {
          value = result;
        },
        error: () => {
          failed = true;
        },
      });

      http.expectOne(apiUrl('/cms/navigation-menus/4/moderate')).flush(messageEnvelope());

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
        .expectOne(apiUrl('/cms/navigation-menus/99/moderate'))
        .flush(
          { success: false, statusCode: 404, message: 'Navigation menu not found' },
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
    message: 'Navigation menu deactivated by platform moderation',
  };
}

function pageEnvelope(items: readonly NavigationMenu[]) {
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

function menuRow(): NavigationMenu {
  return {
    id: 4,
    tenant_id: 3,
    location: 'header',
    is_active: 1,
    name: 'Main menu',
    slug: 'main-menu',
    items: [],
    translations: { en: { name: 'Main menu', slug: 'main-menu' } },
    created_at: '2026-06-20T10:00:00+00:00',
    updated_at: '2026-07-01T09:00:00+00:00',
  };
}
