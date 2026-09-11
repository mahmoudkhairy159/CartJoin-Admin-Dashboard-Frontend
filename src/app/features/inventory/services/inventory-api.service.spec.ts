import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { InventoryBalance } from '@domain/models/inventory-balance.model';
import { Paginated } from '@core/models/paginated.model';
import { apiUrl } from '../../../../testing/api-url';
import { InventoryApiService } from './inventory-api.service';

describe('InventoryApiService', () => {
  let service: InventoryApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(InventoryApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on /inventory/balances defaulting to page 1 and perPage 15', () => {
    service.listRecords().subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/inventory/balances'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('perPage')).toBe('15');
    request.flush(pageEnvelope([]));
  });

  it('remaps per_page to the wire param perPage (camelCase) — never per_page', () => {
    let result: Paginated<InventoryBalance> | undefined;

    service
      .listRecords({ page: 2, per_page: 25 })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/inventory/balances'));
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('perPage')).toBe('25');
    expect(request.request.params.has('per_page')).toBe(false);

    request.flush(pageEnvelope([balanceRow()]));
    expect(result?.items[0]?.id).toBe(501);
  });

  it('sends every filter the controller whitelists — tenantId/variantId/locationId/lowStock', () => {
    service
      .listRecords({
        tenantId: 4,
        variantId: 900,
        locationId: 12,
        lowStock: 1,
      })
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/inventory/balances'));
    const params = request.request.params;
    expect(params.get('tenantId')).toBe('4');
    expect(params.get('variantId')).toBe('900');
    expect(params.get('locationId')).toBe('12');
    expect(params.get('lowStock')).toBe('1');
    request.flush(pageEnvelope([]));
  });

  /** `InventoryBalanceController::index` now whitelists `search` (INV2-OPEN-2 resolved). */
  it('sends a search param', () => {
    service.listRecords({ search: 'anything' } as never).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/inventory/balances'));
    expect(request.request.params.get('search')).toBe('anything');
    request.flush(pageEnvelope([]));
  });

  /** `vendorId`/`productId` are whitelisted since 2026-09-11; `dateRange` still is not. */
  it('sends vendorId and productId scopes, never dateRange', () => {
    service.listRecords({ vendorId: 3, productId: 7, dateRange: ['2026-08-01', '2026-08-31'] } as never).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/inventory/balances'));
    expect(request.request.params.get('vendorId')).toBe('3');
    expect(request.request.params.get('productId')).toBe('7');
    expect(request.request.params.has('dateRange[0]')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  /** The repository path applies `filter()->paginate()` and never reads sort params. */
  it('never sends sortBy or sortDirection', () => {
    service.listRecords({ sort: { field: 'id', direction: 'asc' } }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/inventory/balances'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never attaches X-Tenant-ID — cross-tenant scoping is ?tenantId= only', () => {
    service.listRecords({ tenantId: 4 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/inventory/balances'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never calls a mutator or show endpoint from listRecords — none exist on this admin surface', () => {
    service.listRecords().subscribe();
    http
      .expectOne((candidate) => candidate.url === apiUrl('/inventory/balances'))
      .flush(pageEnvelope([]));
  });
});

function pageEnvelope(items: readonly InventoryBalance[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        count: items.length,
        per_page: 15,
        current_page: 1,
        total_pages: 1,
      },
    },
  };
}

function balanceRow(): InventoryBalance {
  return {
    id: 501,
    tenant_id: 4,
    variant_id: 900,
    location_id: 12,
    on_hand: 40,
    reserved: 10,
    available: 30,
    low_stock_threshold: 5,
    is_low_stock: false,
    created_at: '2026-08-04T18:40:11.000000Z',
    updated_at: '2026-08-05T09:12:00.000000Z',
  };
}
