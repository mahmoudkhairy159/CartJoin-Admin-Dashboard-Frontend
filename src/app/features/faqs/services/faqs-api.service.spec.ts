import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { FaqListItem, FaqPayload } from '@domain/models/faq.model';
import { apiUrl } from '../../../../testing/api-url';
import { FaqsApiService } from './faqs-api.service';

describe('FaqsApiService', () => {
  let service: FaqsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(FaqsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists with the route-file path and only the controller-whitelisted filters', () => {
    let result: Paginated<FaqListItem> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'refund',
        tenantId: 3,
        faqCategoryId: 8,
        isActive: 1,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(
      apiUrl('/faqs?page=2&per_page=25&search=refund&tenantId=3&faqCategoryId=8&isActive=1'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([faqRow]));

    expect(result?.items[0]?.faq_category?.name).toBe('Payments');
  });

  it('sends the sort fields the controller allowlists', () => {
    service.listRecords({ sort: { field: 'created_at', direction: 'desc' } }).subscribe();
    http.expectOne(apiUrl('/faqs?sortBy=created_at&sortDirection=desc')).flush(pageEnvelope([]));

    // `sort_order` is what the reorder endpoint writes; the list must be able
    // to sort by it or a reorder has no visible effect.
    service.listRecords({ sort: { field: 'sort_order', direction: 'asc' } }).subscribe();
    http.expectOne(apiUrl('/faqs?sortBy=sort_order&sortDirection=asc')).flush(pageEnvelope([]));
  });

  it('drops unsupported sort fields instead of sending them', () => {
    service.listRecords({ sort: { field: 'answer', direction: 'asc' } }).subscribe();
    const request = http.expectOne(apiUrl('/faqs'));
    expect(request.request.params.has('sortBy')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('creates with POST, updates with PUT, and omits absent optional fields', () => {
    service.createRecord(payload).subscribe();
    const create = http.expectOne(apiUrl('/faqs'));
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(payload);
    create.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );

    service.updateRecord(41, updatePayload).subscribe();
    const update = http.expectOne(apiUrl('/faqs/41'));
    expect(update.request.method).toBe('PUT');
    expect(update.request.body.tenant_id).toBeUndefined();
    expect(update.request.body.faq_category_id).toBeUndefined();
    update.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('uses the dedicated reorder and toggle routes', () => {
    service.reorder([41, 7, 12]).subscribe();
    const reorder = http.expectOne(apiUrl('/faqs/reorder'));
    expect(reorder.request.method).toBe('PUT');
    expect(reorder.request.body).toEqual({ ids: [41, 7, 12] });
    reorder.flush({ success: true, statusCode: 200, message: 'reordered' });

    service.toggleActive(41).subscribe();
    const toggle = http.expectOne(apiUrl('/faqs/41/toggle-is-active'));
    expect(toggle.request.method).toBe('PATCH');
    toggle.flush({ success: true, statusCode: 200, message: 'toggled' });
  });

  it('exports synchronously, carrying filters but not paging', () => {
    service.exportFile({ page: 3, per_page: 25, search: 'refund', tenantId: 3 }).subscribe();

    const request = http.expectOne(apiUrl('/faqs/export?search=refund&tenantId=3'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    expect(request.request.params.has('page')).toBe(false);
    expect(request.request.params.has('per_page')).toBe(false);
    request.flush(new Blob(['xlsx']));
  });
});

const faqRow: FaqListItem = {
  id: 41,
  faq_category_id: 8,
  question: 'How do I request a refund?',
  answer: '<p>Open a support ticket.</p>',
  sort_order: 3,
  faq_category: { id: 8, name: 'Payments' },
  tenant_id: 3,
  tenant_name: 'Palm Basket',
  is_active: 1,
  created_at: '2026-08-01T10:00:00+00:00',
  updated_at: '2026-08-02T09:12:00+00:00',
};

const payload: FaqPayload = {
  en: { question: 'How do I request a refund?', answer: '<p>Open a support ticket.</p>' },
  ar: { question: 'كيف أطلب استرداد المبلغ؟', answer: '<p>افتح تذكرة دعم.</p>' },
  tenant_id: 3,
  faq_category_id: 8,
  sort_order: 3,
  is_active: 1,
};

const updatePayload: FaqPayload = {
  en: { question: 'How do I request a refund?', answer: '<p>Updated.</p>' },
  ar: { question: 'كيف أطلب استرداد المبلغ؟', answer: '<p>تم التحديث.</p>' },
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
