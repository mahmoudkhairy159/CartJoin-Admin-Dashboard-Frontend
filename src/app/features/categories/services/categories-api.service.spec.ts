import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { Category } from '@domain/models/category.model';
import { apiUrl } from '../../../../testing/api-url';
import { CategoriesApiService } from './categories-api.service';

describe('CategoriesApiService', () => {
  let service: CategoriesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(CategoriesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on the module-prefixed path with only the whitelisted filters', () => {
    let result: Paginated<Category> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'electron',
        tenantId: 3,
        parentId: 8,
        isActive: 0,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(
      apiUrl(
        '/category/categories?page=2&per_page=25&search=electron&tenantId=3&parentId=8&isActive=0',
      ),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([row()]));

    expect(result?.items[0]?.name).toBe('Electronics');
  });

  it('sends only the sortable allowlist fields and drops the rest', () => {
    service.listRecords({ sort: { field: 'created_at', direction: 'asc' } }).subscribe();
    http
      .expectOne(apiUrl('/category/categories?sortBy=created_at&sortDirection=asc'))
      .flush(pageEnvelope([]));

    // `sort_order` and `name` are NOT in the default allowlist — sending them
    // would silently degrade server-side.
    service.listRecords({ sort: { field: 'sort_order', direction: 'asc' } }).subscribe();
    const request = http.expectOne(apiUrl('/category/categories'));
    expect(request.request.params.has('sortBy')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('creates with JSON when no file is present and keeps tenant_id', () => {
    service.createRecord(createPayload()).subscribe();
    const request = http.expectOne(apiUrl('/category/categories'));
    expect(request.request.method).toBe('POST');
    expect((request.request.body as Record<string, unknown>)['tenant_id']).toBe(3);
    expect(request.request.body instanceof FormData).toBe(false);
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('creates with multipart FormData when an image is present', () => {
    const payload = { ...createPayload(), image: imageFile() };
    service.createRecord(payload).subscribe();
    const request = http.expectOne(apiUrl('/category/categories'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body instanceof FormData).toBe(true);
    expect((request.request.body as FormData).get('image')).toBeInstanceOf(File);
    expect((request.request.body as FormData).get('en[name]')).toBe('Electronics');
    expect((request.request.body as FormData).get('tenant_id')).toBe('3');
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('updates with PUT JSON and never sends tenant_id', () => {
    service.updateRecord(12, updatePayload()).subscribe();
    const request = http.expectOne(apiUrl('/category/categories/12'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).not.toHaveProperty('tenant_id');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('updates with POST + _method=PUT FormData when a file is present', () => {
    // PHP does not populate $_FILES for a PUT body — without the spoof the
    // file is silently dropped while everything else saves.
    const payload = { ...updatePayload(), icon: imageFile('icon.png') };
    service.updateRecord(12, payload).subscribe();
    const request = http.expectOne(apiUrl('/category/categories/12'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body instanceof FormData).toBe(true);
    expect((request.request.body as FormData).get('_method')).toBe('PUT');
    expect((request.request.body as FormData).get('icon')).toBeInstanceOf(File);
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('toggles active state with PATCH, not PUT', () => {
    service.toggleActive(12).subscribe();
    const request = http.expectOne(apiUrl('/category/categories/12/toggle-is-active'));
    expect(request.request.method).toBe('PATCH');
    request.flush({ success: true, statusCode: 200, message: 'toggled' });
  });

  it('loads one scoped tree level with the parent and page', () => {
    service.tree(3, { parentId: 8, page: 2, per_page: 10 }).subscribe();
    const request = http.expectOne(
      apiUrl('/category/categories/tree?tenant_id=3&parent_id=8&page=2&per_page=10'),
    );
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: [] });
  });

  it('exports synchronously, carrying filters but not paging', () => {
    service.exportFile({ page: 3, per_page: 25, search: 'electron', tenantId: 3 }).subscribe();

    const request = http.expectOne(
      apiUrl('/category/categories/export?search=electron&tenantId=3'),
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    request.flush(
      new Blob(['xlsx'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );
  });

  it('feeds the dropdown with its paginated active-only source', () => {
    service.dropdown({ search: 'elect', tenantId: 3, per_page: 10 }).subscribe();
    const request = http.expectOne(
      apiUrl('/category/categories/list-dropdown?search=elect&per_page=10&tenantId=3'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([{ id: 12, name: 'Electronics', image_url: null }]));
  });
});

function createPayload() {
  return {
    en: {
      name: 'Electronics',
      slug: 'electronics',
      meta_title: null,
      meta_description: null,
      description: null,
    },
    ar: {
      name: 'إلكترونيات',
      slug: 'electronics-ar',
      meta_title: null,
      meta_description: null,
      description: null,
    },
    tenant_id: 3,
    parent_id: null,
    sort_order: 1,
    is_active: 1 as const,
  };
}

function updatePayload() {
  const { tenant_id: _tenantId, ...payload } = createPayload();
  return payload;
}

function imageFile(name = 'image.png'): File {
  return new File(['x'], name, { type: 'image/png' });
}

function row(): Category {
  return {
    id: 12,
    parent_id: null,
    name: 'Electronics',
    slug: 'electronics',
    description: null,
    image_url: null,
    icon_url: null,
    sort_order: 1,
    tenant_id: 3,
    is_active: 1,
    updated_at: null,
    created_at: '2026-08-01T10:00:00+00:00',
    parent: null,
  };
}

function pageEnvelope(items: unknown[]): object {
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
