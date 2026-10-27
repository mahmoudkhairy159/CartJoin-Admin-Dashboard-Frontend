import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TaxListItem, TaxPayload } from '@domain/models/tax.model';
import { apiUrl } from '../../../../testing/api-url';
import { TaxesApiService } from './taxes-api.service';

describe('TaxesApiService', () => {
  let service: TaxesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(TaxesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists with the route-file path and only the filters the controller whitelists', () => {
    let result: Paginated<TaxListItem> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'vat',
        isActive: 0,
        tenantId: 3,
        countryId: 4,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(
      apiUrl('/taxes?page=2&per_page=25&search=vat&isActive=0&tenantId=3&countryId=4'),
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('isActive')).toBe('0');
    request.flush(pageEnvelope([taxRow]));

    expect(result?.items[0]?.rate).toBe('15.0000');
    expect(result?.items[0]?.tenant_name).toBe('Acme');
  });

  it('never sends a filter the platform does not implement', () => {
    const hostile = { page: 1, code: 'VAT', name: 'value added' } as never;

    service.listRecords(hostile).subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/taxes'));
    expect(request.request.params.has('code')).toBe(false);
    expect(request.request.params.has('name')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('drops a sort field the backend cannot order by', () => {
    service.listRecords({ sort: { field: 'created_at', direction: 'asc' } }).subscribe();
    http.expectOne(apiUrl('/taxes?sortBy=created_at&sortDirection=asc')).flush(pageEnvelope([]));

    service.listRecords({ sort: { field: 'name', direction: 'asc' } }).subscribe();
    const dropped = http.expectOne(apiUrl('/taxes'));
    expect(dropped.request.params.has('sortBy')).toBe(false);
    expect(dropped.request.params.has('sortDirection')).toBe(false);
    dropped.flush(pageEnvelope([]));
  });

  it('reads the dropdown from this resource, not an invented country feed', () => {
    let result: Paginated<DropdownOption> | undefined;

    service.dropdown({ search: 'vat', isActive: 1, countryId: 4 }).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(
      apiUrl('/taxes/list-dropdown?search=vat&per_page=100&isActive=1&countryId=4'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([{ id: 1, name: 'VAT' }]));

    expect(result?.items).toEqual([{ id: 1, name: 'VAT' }]);
  });

  it('creates with POST and updates with PUT, sending the JSON payload verbatim', () => {
    service.createRecord(payload).subscribe();
    const create = http.expectOne(apiUrl('/taxes'));
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(payload);
    create.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );

    service.updateRecord(1, payload).subscribe();
    const update = http.expectOne(apiUrl('/taxes/1'));
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(payload);
    update.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('toggles with PATCH and deletes with DELETE', () => {
    service.toggleActive(1).subscribe();
    const toggle = http.expectOne(apiUrl('/taxes/1/toggle-is-active'));
    expect(toggle.request.method).toBe('PATCH');
    toggle.flush({ success: true, statusCode: 200, message: 'toggled' });

    service.destroy(1).subscribe();
    const destroy = http.expectOne(apiUrl('/taxes/1'));
    expect(destroy.request.method).toBe('DELETE');
    destroy.flush({ success: true, statusCode: 200, message: 'deleted' });
  });

  it('exports synchronously, carrying the filters but not the paging', () => {
    service.exportFile({ page: 3, per_page: 25, search: 'vat', countryId: 4 }).subscribe();

    const request = http.expectOne(apiUrl('/taxes/export?search=vat&countryId=4'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    expect(request.request.params.has('page')).toBe(false);
    expect(request.request.params.has('per_page')).toBe(false);
    request.flush(new Blob(['id,code\n']));
  });
});

const taxRow: TaxListItem = {
  id: 1,
  tenant_id: 3,
  tenant_name: 'Acme',
  code: 'VAT-SA',
  name: 'Value Added Tax',
  rate: '15.0000',
  country_id: 4,
  country_name: 'Saudi Arabia',
  is_active: 1,
  created_at: '2026-08-01T10:00:00+00:00',
  updated_at: '2026-08-01T10:00:00+00:00',
  translations: {},
};

const payload: TaxPayload = {
  en: { name: 'Value Added Tax' },
  ar: { name: 'ضريبة القيمة المضافة' },
  tenant_id: 3,
  code: 'VAT-SA',
  rate: '15.0000',
  country_id: 4,
  is_active: 1,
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
