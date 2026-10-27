import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { CurrencyListItem } from '@domain/models/currency.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { apiUrl } from '../../../../testing/api-url';
import { CurrenciesApiService } from './currencies-api.service';

describe('CurrenciesApiService', () => {
  let service: CurrenciesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(CurrenciesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists currencies with only contract-backed filters and numeric isActive', () => {
    let result: Paginated<CurrencyListItem> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'dollar',
        code: 'US',
        isActive: 0,
        createdBy: 7,
        updatedBy: 8,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(
      apiUrl(
        '/currencies?page=2&per_page=25&search=dollar&code=US&isActive=0&createdBy=7&updatedBy=8',
      ),
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('isActive')).toBe('0');
    request.flush(pageEnvelope([currencyRow]));

    expect(result?.items[0]?.exchange_rate).toBe('1.000000');
  });

  it('drops unsupported sort fields before they reach the backend', () => {
    service.listRecords({ sort: { field: 'created_at', direction: 'asc' } }).subscribe();
    http
      .expectOne(apiUrl('/currencies?sortBy=created_at&sortDirection=asc'))
      .flush(pageEnvelope([]));

    service.listRecords({ sort: { field: 'code', direction: 'asc' } }).subscribe();
    const request = http.expectOne(apiUrl('/currencies'));
    expect(request.request.params.has('sortBy')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('loads the paginated dropdown and can request active records explicitly', () => {
    let result: Paginated<DropdownOption> | undefined;

    service.dropdown({ search: 'usd', isActive: 1 }).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(
      apiUrl('/currencies/list-dropdown?search=usd&per_page=100&isActive=1'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([{ id: 1, name: 'US Dollar' }]));

    expect(result?.items).toEqual([{ id: 1, name: 'US Dollar' }]);
  });

  it('creates and updates with JSON payloads and message-only success', () => {
    let createResult: unknown = 'pending';
    let updateResult: unknown = 'pending';

    service.createRecord(payload).subscribe((value) => {
      createResult = value;
    });
    const create = http.expectOne(apiUrl('/currencies'));
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(payload);
    create.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
    expect(createResult).toBeUndefined();

    service.updateRecord(1, payload).subscribe((value) => {
      updateResult = value;
    });
    const update = http.expectOne(apiUrl('/currencies/1'));
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(payload);
    update.flush({ success: true, statusCode: 200, message: 'updated' });
    expect(updateResult).toBeUndefined();
  });

  it('deletes and uses separate empty-body POST requests for absolute status actions', () => {
    service.destroy(1).subscribe();
    const destroy = http.expectOne(apiUrl('/currencies/1'));
    expect(destroy.request.method).toBe('DELETE');
    destroy.flush({ success: true, statusCode: 200, message: 'deleted' });

    service.activate(1).subscribe();
    const activate = http.expectOne(apiUrl('/currencies/1/activate'));
    expect(activate.request.method).toBe('POST');
    expect(activate.request.body).toBeNull();
    activate.flush({ success: true, statusCode: 200, message: 'activated' });

    service.deactivate(1).subscribe();
    const deactivate = http.expectOne(apiUrl('/currencies/1/deactivate'));
    expect(deactivate.request.method).toBe('POST');
    expect(deactivate.request.body).toBeNull();
    deactivate.flush({ success: true, statusCode: 200, message: 'deactivated' });
  });
});

const currencyRow: CurrencyListItem = {
  id: 1,
  name: 'US Dollar',
  code: 'USD',
  symbol: '$',
  exchange_rate: '1.000000',
  is_active: 1,
  created_at: '2026-08-01T10:00:00+00:00',
  updated_at: '2026-08-01T10:00:00+00:00',
};

const payload = {
  en: { name: 'US Dollar' },
  ar: { name: 'دولار أمريكي' },
  code: 'USD',
  symbol: '$',
  exchange_rate: '1.000000',
  is_active: 1 as const,
};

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
