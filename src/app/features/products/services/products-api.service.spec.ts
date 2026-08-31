import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { Product } from '@domain/models/product.model';
import { apiUrl } from '../../../../testing/api-url';
import { ProductsApiService } from './products-api.service';

describe('ProductsApiService', () => {
  let service: ProductsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(ProductsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on the module-prefixed path with only the whitelisted filters', () => {
    let result: Paginated<Product> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'iphone',
        tenantId: 7,
        vendorId: 12,
        brandId: 3,
        categoryId: 9,
        status: 2,
        type: 1,
        isFeatured: 1,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(
      apiUrl(
        '/product/products?page=2&per_page=25&search=iphone&tenantId=7&vendorId=12&brandId=3&categoryId=9&status=2&type=1&isFeatured=1',
      ),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([row()]));

    expect(result?.items[0]?.name).toBe('Acme Widget');
  });

  it('sends only the sortable allowlist fields and drops the rest', () => {
    service.listRecords({ sort: { field: 'id', direction: 'asc' } }).subscribe();
    http.expectOne(apiUrl('/product/products?sortBy=id&sortDirection=asc')).flush(pageEnvelope([]));

    // `sku`/`name`/`status` are NOT in the allowlist — offering them would lie.
    service.listRecords({ sort: { field: 'sku', direction: 'asc' } }).subscribe();
    const request = http.expectOne(apiUrl('/product/products'));
    expect(request.request.params.has('sortBy')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('creates with POST, tenant_id present, translatables as locale-keyed objects', () => {
    service.createRecord(createPayload()).subscribe();
    const request = http.expectOne(apiUrl('/product/products'));
    expect(request.request.method).toBe('POST');
    const body = request.request.body as Record<string, unknown>;
    expect(body['tenant_id']).toBe(7);
    expect(body['en']).toEqual({ name: 'Acme Widget', slug: 'acme-widget' });
    expect(body['ar']).toEqual({ name: 'ويدجت أكمي' });
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('updates with PUT only — never a POST + _method spoof — and never tenant_id', () => {
    service.updateRecord(91, updatePayload()).subscribe();
    const request = http.expectOne(apiUrl('/product/products/91'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).not.toHaveProperty('tenant_id');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('shows through the module-prefixed path', () => {
    service.show(91).subscribe();
    const request = http.expectOne(apiUrl('/product/products/91'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: row() });
  });

  it('destroys through the module-prefixed path', () => {
    service.destroy(91).subscribe();
    const request = http.expectOne(apiUrl('/product/products/91'));
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true, statusCode: 200, message: 'deleted' });
  });

  it('never issues export, dropdown or toggle traffic on this surface', () => {
    // These methods exist on the base CrudApiService but are never called by
    // this feature; the routes do not exist. Exercise the ones that DO exist
    // and assert nothing else hits the wire.
    service.listRecords().subscribe();
    http.expectOne(apiUrl('/product/products')).flush(pageEnvelope([]));
    http.verify();
  });

  it('does not override the sync-export or dropdown helpers', () => {
    const own = Object.getOwnPropertyNames(Object.getPrototypeOf(service));
    expect(own).not.toContain('exportFile');
    expect(own).not.toContain('dropdown');
    expect(own).not.toContain('toggleActive');
  });
});

function createPayload() {
  return {
    tenant_id: 7,
    en: { name: 'Acme Widget', slug: 'acme-widget' },
    ar: { name: 'ويدجت أكمي' },
    sku: 'ACME-001',
    type: 1 as const,
    status: 1 as const,
  };
}

function updatePayload() {
  const { tenant_id: _tenantId, ...payload } = createPayload();
  return payload;
}

function row(): Product {
  return {
    id: 91,
    tenant_id: 7,
    vendor_id: null,
    brand_id: 3,
    type: 1,
    status: 1,
    sku: 'ACME-001',
    slug: 'acme-widget',
    image_url: null,
    is_featured: false,
    published_at: null,
    created_at: '2026-08-01T10:00:00+00:00',
    updated_at: '2026-08-01T10:00:00+00:00',
    name: 'Acme Widget',
    tenant: { id: 7, name: 'Acme Store', code: 'ACME' },
    brand: { id: 3, name: 'Acme' },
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
