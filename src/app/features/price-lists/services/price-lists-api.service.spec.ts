import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { PriceList, PriceListItem } from '@domain/models/price-list.model';
import { apiUrl } from '../../../../testing/api-url';
import { PRICE_LIST_SORTABLE_COLUMNS } from '../models/price-list-filters.model';
import { PriceListsApiService } from './price-lists-api.service';

describe('PriceListsApiService', () => {
  let service: PriceListsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(PriceListsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** `BaseController::handleIndex` reads `(int) $request->get('per_page', 10)`. */
  it('lists on /price-lists defaulting to page 1 and the server default per_page of 10', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/price-lists?page=1&per_page=10'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends exactly the filters Admin\\PriceListController whitelists', () => {
    let result: Paginated<PriceList> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'Wholesale',
        tenantId: 4,
        userGroupId: 7,
        currencyId: 1,
        isActive: 1,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/price-lists'));
    const params = request.request.params;
    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('search')).toBe('Wholesale');
    expect(params.get('tenantId')).toBe('4');
    expect(params.get('userGroupId')).toBe('7');
    expect(params.get('currencyId')).toBe('1');
    expect(params.get('isActive')).toBe('1');

    // Nothing outside the whitelist — `only()` would drop it anyway, and
    // sending it would advertise control the endpoint does not offer.
    ['status', 'vendorId', 'orderId', 'isDefault', 'sortBy'].forEach((key) => {
      expect(params.has(key)).toBe(false);
    });

    request.flush(pageEnvelope([priceListRow()]));
    expect(result?.items[0]?.name).toBe('Wholesale EGP');
  });

  /**
   * `Admin\PriceListController` does not override `indexSortableColumns()`, so
   * only `BaseController`'s default allowlist survives `indexSortBy()`.
   */
  it('forwards only the three whitelisted sort fields', () => {
    expect(PRICE_LIST_SORTABLE_COLUMNS).toEqual(['id', 'created_at', 'updated_at']);

    PRICE_LIST_SORTABLE_COLUMNS.forEach((field) => {
      service.listRecords({ sort: { field, direction: 'desc' } }).subscribe();
      const request = http.expectOne((candidate) => candidate.url === apiUrl('/price-lists'));
      expect(request.request.params.get('sortBy')).toBe(field);
      expect(request.request.params.get('sortDirection')).toBe('desc');
      request.flush(pageEnvelope([]));
    });
  });

  it('drops a sort on any other column instead of sending a field the server ignores', () => {
    ['name', 'is_active', 'items_count', 'valid_from'].forEach((field) => {
      service.listRecords({ sort: { field, direction: 'asc' } }).subscribe();
      const request = http.expectOne((candidate) => candidate.url === apiUrl('/price-lists'));
      expect(request.request.params.has('sortBy')).toBe(false);
      expect(request.request.params.has('sortDirection')).toBe(false);
      request.flush(pageEnvelope([]));
    });
  });

  it('serializes dateRange as a real two-element query array, and omits a malformed one', () => {
    service.listRecords({ dateRange: ['2026-01-01', '2026-06-30'] }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/price-lists'));
    expect(request.request.params.get('dateRange[0]')).toBe('2026-01-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-06-30');
    request.flush(pageEnvelope([]));

    service.listRecords({ dateRange: undefined }).subscribe();
    const bare = http.expectOne((candidate) => candidate.url === apiUrl('/price-lists'));
    expect(bare.request.params.has('dateRange[0]')).toBe(false);
    bare.flush(pageEnvelope([]));
  });

  it('never attaches X-Tenant-ID — cross-tenant scoping is ?tenantId= only', () => {
    service.listRecords({ tenantId: 4 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/price-lists'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope([]));

    service.show(31).subscribe();
    const show = http.expectOne(apiUrl('/price-lists/31'));
    expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
    show.flush({ success: true, statusCode: 200, data: priceListRow() });
  });

  it('normalizes the collection envelope from data.data + data.pagination, not meta or items', () => {
    let result: Paginated<PriceList> | undefined;
    service.listRecords().subscribe((value) => {
      result = value;
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/price-lists'))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          data: [priceListRow()],
          pagination: { total: 42, per_page: 10, current_page: 1, last_page: 5, from: 1, to: 10 },
        },
      });

    expect(result?.items).toHaveLength(1);
    expect(result?.pagination.per_page).toBe(10);
    expect(result?.pagination.total).toBe(42);
  });

  it('shows on /price-lists/{id} and carries the complete embedded items set', () => {
    let result: PriceList | undefined;
    service.show(31).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/price-lists/31'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: priceListShowRow() });

    expect(result?.id).toBe(31);
    expect(result?.items).toHaveLength(2);
    // Raw model attribute — kept as the exact text the backend sent.
    expect(result?.items?.[0]?.price).toBe('129.99');
  });

  it('requests the summary without embedding items and loads a scoped page separately', () => {
    service.showSummary(31).subscribe();
    const summary = http.expectOne(apiUrl('/price-lists/31?include_items=0'));
    summary.flush({ success: true, statusCode: 200, data: priceListRow() });

    let result: Paginated<PriceListItem> | undefined;
    service.listItems(31, 21, 10).subscribe((page) => (result = page));
    const items = http.expectOne(apiUrl('/price-lists/31/items?page=21&per_page=10'));
    expect(items.request.method).toBe('GET');
    expect(items.request.headers.has('X-Tenant-ID')).toBe(false);
    items.flush({
      success: true,
      statusCode: 200,
      data: {
        data: priceListShowRow().items,
        pagination: { total: 212, per_page: 10, current_page: 21, last_page: 22 },
      },
    });
    expect(result?.pagination.current_page).toBe(21);
    expect(result?.items[0]?.price).toBe('129.99');
  });
});

function pageEnvelope(items: readonly PriceList[]) {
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

function priceListRow(): PriceList {
  return {
    id: 31,
    tenant_id: 4,
    user_group_id: 7,
    name: 'Wholesale EGP',
    currency_id: 1,
    currency_code: 'EGP',
    is_active: true,
    valid_from: '2026-01-01',
    valid_to: null,
    items_count: 2,
    created_at: '2026-01-04T09:12:44.000000Z',
    updated_at: '2026-02-11T08:01:02.000000Z',
  };
}

function priceListShowRow(): PriceList {
  return {
    ...priceListRow(),
    items: [
      { id: 501, price_list_id: 31, variant_id: 900, price: '129.99', min_quantity: 1 },
      { id: 502, price_list_id: 31, variant_id: 901, price: '119.5000', min_quantity: 10 },
    ],
  };
}
