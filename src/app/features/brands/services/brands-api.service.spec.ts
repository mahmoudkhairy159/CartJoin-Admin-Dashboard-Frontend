import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { Brand } from '@domain/models/brand.model';
import { apiUrl } from '../../../../testing/api-url';
import { BrandsApiService } from './brands-api.service';

describe('BrandsApiService', () => {
  let service: BrandsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(BrandsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on the bare /brands path with only the whitelisted filters', () => {
    let result: Paginated<Brand> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'nike',
        tenantId: 3,
        isActive: 0,
        websiteUrl: 'nike.com',
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(
      apiUrl('/brands?page=2&per_page=25&search=nike&tenantId=3&isActive=0&websiteUrl=nike.com'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([row()]));

    expect(result?.items[0]?.name).toBe('Nike');
  });

  it('sends only the sortable allowlist fields and drops the rest', () => {
    service.listRecords({ sort: { field: 'updated_at', direction: 'desc' } }).subscribe();
    http.expectOne(apiUrl('/brands?sortBy=updated_at&sortDirection=desc')).flush(pageEnvelope([]));

    // `sort_order` and `name` are NOT in the default allowlist.
    service.listRecords({ sort: { field: 'name', direction: 'asc' } }).subscribe();
    const request = http.expectOne(apiUrl('/brands'));
    expect(request.request.params.has('sortBy')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('creates with JSON when no image is present and keeps tenant_id', () => {
    service.createRecord(createPayload()).subscribe();
    const request = http.expectOne(apiUrl('/brands'));
    expect(request.request.method).toBe('POST');
    expect((request.request.body as Record<string, unknown>)['tenant_id']).toBe(3);
    expect(request.request.body instanceof FormData).toBe(false);
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('creates with multipart FormData when an image is present', () => {
    const payload = { ...createPayload(), image: imageFile('logo.png') };
    service.createRecord(payload).subscribe();
    const request = http.expectOne(apiUrl('/brands'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body instanceof FormData).toBe(true);
    expect((request.request.body as FormData).get('image')).toBeInstanceOf(File);
    expect((request.request.body as FormData).get('en[name]')).toBe('Nike');
    expect((request.request.body as FormData).get('tenant_id')).toBe('3');
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('updates with PUT JSON and never sends tenant_id or slug', () => {
    service.updateRecord(7, updatePayload()).subscribe();
    const request = http.expectOne(apiUrl('/brands/7'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).not.toHaveProperty('tenant_id');
    expect(request.request.body).not.toHaveProperty('slug');
    expect((request.request.body as { en: Record<string, unknown> }).en).not.toHaveProperty('slug');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('updates with POST + _method=PUT FormData when an image is present', () => {
    // PHP does not populate $_FILES for a PUT body — without the spoof the
    // logo is silently dropped while everything else saves.
    const payload = { ...updatePayload(), image: imageFile('logo.png') };
    service.updateRecord(7, payload).subscribe();
    const request = http.expectOne(apiUrl('/brands/7'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body instanceof FormData).toBe(true);
    expect((request.request.body as FormData).get('_method')).toBe('PUT');
    expect((request.request.body as FormData).get('image')).toBeInstanceOf(File);
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('toggles active state with PATCH, not PUT', () => {
    service.toggleActive(7).subscribe();
    const request = http.expectOne(apiUrl('/brands/7/toggle-is-active'));
    expect(request.request.method).toBe('PATCH');
    request.flush({ success: true, statusCode: 200, message: 'toggled' });
  });

  it('exports synchronously, carrying filters but not paging', () => {
    service.exportFile({ page: 3, per_page: 25, search: 'nike', tenantId: 3 }).subscribe();

    const request = http.expectOne(apiUrl('/brands/export?search=nike&tenantId=3'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    request.flush(
      new Blob(['xlsx'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );
  });

  it('feeds the dropdown with its paginated source and can pin active-only', () => {
    service.dropdown({ search: 'ni', tenantId: 3, isActive: 1, per_page: 10 }).subscribe();
    const request = http.expectOne(
      apiUrl('/brands/list-dropdown?search=ni&per_page=10&tenantId=3&isActive=1'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([{ id: 7, name: 'Nike', image_url: null }]));
  });
});

function createPayload() {
  return {
    en: { name: 'Nike', description: 'Sportswear' },
    ar: { name: 'نايكي', description: null },
    tenant_id: 3,
    website_url: 'https://nike.com',
    sort_order: 1,
    is_active: 1 as const,
  };
}

function updatePayload() {
  const { tenant_id: _tenantId, ...payload } = createPayload();
  return payload;
}

function imageFile(name: string): File {
  return new File(['x'], name, { type: 'image/png' });
}

function row(): Brand {
  return {
    id: 7,
    name: 'Nike',
    slug: 'nike',
    description: 'Sportswear',
    image_url: null,
    website_url: 'https://nike.com',
    sort_order: 1,
    tenant_id: 3,
    is_active: 1,
    updated_at: null,
    created_at: '2026-08-01T10:00:00+00:00',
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
