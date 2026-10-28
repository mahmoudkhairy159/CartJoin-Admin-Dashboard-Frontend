import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { DropdownOption } from '@domain/models/dropdown-option.model';
import { FaqCategoryListItem, FaqCategoryPayload } from '@domain/models/faq.model';
import { Paginated } from '@core/models/paginated.model';
import { apiUrl } from '../../../../testing/api-url';
import { FaqCategoriesApiService } from './faq-categories-api.service';

describe('FaqCategoriesApiService', () => {
  let service: FaqCategoriesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(FaqCategoriesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists with the route-file path and the whitelisted filters only', () => {
    let result: Paginated<FaqCategoryListItem> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'payment',
        tenantId: 3,
        isActive: 1,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(
      apiUrl('/faq-categories?page=2&per_page=25&search=payment&tenantId=3&isActive=1'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([categoryRow]));

    expect(result?.items[0]?.slug).toBe('payments');
  });

  it('reads the paginated dropdown from list-dropdown', () => {
    let result: Paginated<DropdownOption> | undefined;

    service.dropdown({ search: 'pay', tenantId: 3 }).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(
      apiUrl('/faq-categories/list-dropdown?search=pay&per_page=100&tenantId=3'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([{ id: 8, name: 'Payments' }]));

    expect(result?.items).toEqual([{ id: 8, name: 'Payments' }]);
  });

  it('creates with POST, updates with PUT, and never sends tenant_id on update', () => {
    service.createRecord(payload).subscribe();
    const create = http.expectOne(apiUrl('/faq-categories'));
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(payload);
    create.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );

    service.updateRecord(8, updatePayload).subscribe();
    const update = http.expectOne(apiUrl('/faq-categories/8'));
    expect(update.request.method).toBe('PUT');
    expect(update.request.body.tenant_id).toBeUndefined();
    update.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('toggles with PATCH and exports synchronously', () => {
    service.toggleActive(8).subscribe();
    const toggle = http.expectOne(apiUrl('/faq-categories/8/toggle-is-active'));
    expect(toggle.request.method).toBe('PATCH');
    toggle.flush({ success: true, statusCode: 200, message: 'toggled' });

    service.exportFile({ page: 3, per_page: 25, search: 'payment', tenantId: 3 }).subscribe();
    const exportRequest = http.expectOne(
      apiUrl('/faq-categories/export?search=payment&tenantId=3'),
    );
    expect(exportRequest.request.method).toBe('GET');
    expect(exportRequest.request.responseType).toBe('blob');
    exportRequest.flush(new Blob(['xlsx']));
  });
});

const categoryRow: FaqCategoryListItem = {
  id: 8,
  name: 'Payments',
  slug: 'payments',
  tenant_id: 3,
  tenant_name: 'Palm Basket',
  sort_order: 2,
  is_active: 1,
  faqs_count: 12,
  created_at: '2026-08-01T10:00:00+00:00',
  updated_at: '2026-08-02T09:12:00+00:00',
};

const payload: FaqCategoryPayload = {
  en: { name: 'Payments' },
  ar: { name: 'المدفوعات' },
  tenant_id: 3,
  sort_order: 2,
  is_active: 1,
};

const updatePayload: FaqCategoryPayload = {
  en: { name: 'Payments' },
  ar: { name: 'المدفوعات' },
  sort_order: 4,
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
