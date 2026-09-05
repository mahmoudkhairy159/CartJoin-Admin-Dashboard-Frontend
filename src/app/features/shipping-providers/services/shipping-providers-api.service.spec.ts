import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { ShippingProvider, ShippingProviderPayload } from '@domain/models/shipping-provider.model';
import { apiUrl } from '../../../../testing/api-url';
import { ShippingProvidersApiService } from './shipping-providers-api.service';

describe('ShippingProvidersApiService', () => {
  let service: ShippingProvidersApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(ShippingProvidersApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on /shipping-providers defaulting to page 1 and per_page 10', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/shipping-providers?page=1&per_page=10'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends exactly the whitelisted filters — search, supportsLabels, supportsTracking, dateRange', () => {
    let result: Paginated<ShippingProvider> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'manual',
        supportsLabels: 1,
        supportsTracking: 0,
        dateRange: ['2026-01-01', '2026-01-31'],
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/shipping-providers'));
    const params = request.request.params;
    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('search')).toBe('manual');
    expect(params.get('supportsLabels')).toBe('1');
    expect(params.get('supportsTracking')).toBe('0');
    expect(params.get('dateRange[0]')).toBe('2026-01-01');
    expect(params.get('dateRange[1]')).toBe('2026-01-31');

    request.flush(pageEnvelope([providerRow()]));
    expect(result?.items[0]?.code).toBe('manual');
  });

  it('never sends a status filter — ShippingProviderFilter::status is not whitelisted', () => {
    service.listRecords().subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/shipping-providers'));
    expect(request.request.params.has('status')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('forwards a sort on the default allowlist as sortBy/sortDirection', () => {
    service.listRecords({ sort: { field: 'created_at', direction: 'desc' } }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/shipping-providers'));
    expect(request.request.params.get('sortBy')).toBe('created_at');
    expect(request.request.params.get('sortDirection')).toBe('desc');
    request.flush(pageEnvelope([]));
  });

  it('drops a sort field outside the allowlist', () => {
    service.listRecords({ sort: { field: 'code', direction: 'asc' } }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/shipping-providers'));
    expect(request.request.params.has('sortBy')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never attaches X-Tenant-ID — this is a global registry, not tenant-owned', () => {
    service.listRecords().subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/shipping-providers'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('shows on /shipping-providers/{id}', () => {
    let result: ShippingProvider | undefined;
    service.show(7).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/shipping-providers/7'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: providerRow() });

    expect(result?.id).toBe(7);
  });

  it('creates and updates with JSON payloads, resolving to undefined on a message-only response', () => {
    let createResult: unknown = 'pending';
    let updateResult: unknown = 'pending';

    service.createRecord(payload).subscribe((value) => {
      createResult = value;
    });
    const create = http.expectOne(apiUrl('/shipping-providers'));
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(payload);
    create.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
    expect(createResult).toBeUndefined();

    service.updateRecord(7, payload).subscribe((value) => {
      updateResult = value;
    });
    const update = http.expectOne(apiUrl('/shipping-providers/7'));
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(payload);
    update.flush({ success: true, statusCode: 200, message: 'updated' });
    expect(updateResult).toBeUndefined();
  });

  it('deletes on /shipping-providers/{id}', () => {
    service.destroy(7).subscribe();
    const destroy = http.expectOne(apiUrl('/shipping-providers/7'));
    expect(destroy.request.method).toBe('DELETE');
    destroy.flush({ success: true, statusCode: 200, message: 'deleted' });
  });
});

const payload: ShippingProviderPayload = {
  code: 'manual',
  name: 'Manual carrier',
  status: 1,
  supports_labels: 0,
  supports_tracking: 0,
};

function providerRow(): ShippingProvider {
  return {
    id: 7,
    code: 'manual',
    name: 'Manual carrier',
    status: 1,
    supports_labels: 0,
    supports_tracking: 0,
    created_at: '2026-08-01T10:00:00+00:00',
    updated_at: '2026-08-01T10:00:00+00:00',
  };
}

function pageEnvelope<T>(items: readonly T[]) {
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
