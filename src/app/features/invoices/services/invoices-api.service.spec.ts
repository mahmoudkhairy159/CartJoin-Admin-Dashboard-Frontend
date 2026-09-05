import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { InvoiceSeries } from '@domain/enums/invoice-series';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { Invoice, InvoiceSequenceIntegrityRow } from '@domain/models/invoice.model';
import { apiUrl } from '../../../../testing/api-url';
import { InvoicesApiService } from './invoices-api.service';

describe('InvoicesApiService', () => {
  let service: InvoicesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(InvoicesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on /invoices defaulting to page 1 and the server default per_page', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/invoices?page=1&per_page=15'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends every filter InvoiceFilter implements — status as a raw int', () => {
    let result: Paginated<Invoice> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        status: InvoiceStatus.PAID,
        invoiceableType: 'Modules\\Order\\App\\Models\\Order',
        issuedAtRange: ['2026-01-01', '2026-12-31'],
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/invoices'));
    const params = request.request.params;
    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('status')).toBe('3');
    expect(params.get('invoiceableType')).toBe('Modules\\Order\\App\\Models\\Order');
    expect(params.get('issuedAtRange[0]')).toBe('2026-01-01');
    expect(params.get('issuedAtRange[1]')).toBe('2026-12-31');

    request.flush(pageEnvelope([invoiceRow()]));
    expect(result?.items[0]?.invoice_number).toBe('INV-2026-000123');
  });

  /**
   * `InvoiceFilter` implements no `tenantId()` (INV-OPEN-1), and
   * `Admin\InvoiceController::index` forwards `$request->query()` wholesale
   * with no whitelist — an unimplemented key is silently ignored rather than
   * rejected, which would quietly return the unfiltered cross-tenant book. So
   * `tenantId` may never reach the wire. `search` now has a matching
   * `InvoiceFilter::search()` method, so it is forwarded like every other
   * list.
   */
  it('sends search but never tenantId', () => {
    service
      .listRecords({ search: 'INV-2026', tenantId: 4 } as never)
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/invoices'));
    expect(request.request.params.get('search')).toBe('INV-2026');
    expect(request.request.params.has('tenantId')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  /** `InvoiceRepository::listGlobal` applies `filter()` + `latest()` only. */
  it('never sends sortBy or sortDirection', () => {
    service.listRecords({ sort: { field: 'grand_total', direction: 'asc' } }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/invoices'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('emits exactly the params invoiceListParams declares', () => {
    service.listRecords({ page: 3, per_page: 50, status: InvoiceStatus.ISSUED }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/invoices'));
    expect(request.request.params.keys().sort()).toEqual(['page', 'per_page', 'status']);
    request.flush(pageEnvelope([]));
  });

  it('never attaches X-Tenant-ID', () => {
    service.listRecords().subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/invoices'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope([]));

    service.show(5501).subscribe();
    const show = http.expectOne(apiUrl('/invoices/5501'));
    expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
    show.flush({ success: true, statusCode: 200, data: invoiceRow() });
  });

  it('shows on /invoices/{id}', () => {
    let result: Invoice | undefined;
    service.show(5501).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/invoices/5501'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: invoiceRow() });

    expect(result?.id).toBe(5501);
    expect(result?.grand_total).toBe('1240.50');
  });

  describe('sequenceIntegrity', () => {
    /**
     * A sibling path, not a sub-resource of `invoices`, and its tenant param is
     * **snake_case** (`$request->query('tenant_id')`) because the controller
     * reads it off the request rather than through `EloquentFilter`.
     */
    it('hits invoice-sequences/integrity with a snake_case tenant_id', () => {
      service.sequenceIntegrity(4).subscribe();
      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/invoice-sequences/integrity'),
      );
      expect(request.request.method).toBe('GET');
      expect(request.request.params.get('tenant_id')).toBe('4');
      expect(request.request.params.has('tenantId')).toBe(false);
      request.flush({ success: true, statusCode: 200, data: [] });
    });

    it('omits tenant_id entirely when no tenant is supplied', () => {
      service.sequenceIntegrity().subscribe();
      const request = http.expectOne(apiUrl('/invoice-sequences/integrity'));
      expect(request.request.params.has('tenant_id')).toBe(false);
      request.flush({ success: true, statusCode: 200, data: [] });
    });

    /** A bare array, not a paginated envelope — it must arrive unpaged. */
    it('passes the bare integrity array through untouched', () => {
      let result: InvoiceSequenceIntegrityRow[] | undefined;
      service.sequenceIntegrity().subscribe((value) => {
        result = value;
      });

      const rows: InvoiceSequenceIntegrityRow[] = [
        {
          tenant_id: 4,
          series: InvoiceSeries.STANDARD,
          period: '202608',
          last_number: 123,
          expected_count: 123,
          gap: false,
        },
      ];

      http
        .expectOne(apiUrl('/invoice-sequences/integrity'))
        .flush({ success: true, statusCode: 200, data: rows });

      expect(result).toEqual(rows);
    });
  });
});

function pageEnvelope(items: readonly Invoice[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 15,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}

function invoiceRow(): Invoice {
  return {
    id: 5501,
    tenant_id: 4,
    invoice_number: 'INV-2026-000123',
    series: InvoiceSeries.STANDARD,
    invoiceable_type: null,
    invoiceable_id: null,
    user_id: 77,
    currency_id: 1,
    subtotal: '1100.00',
    discount_total: '0.00',
    tax_total: '90.50',
    shipping_total: '50.00',
    grand_total: '1240.50',
    tax_rate: '8.23',
    status: InvoiceStatus.ISSUED,
    status_label: 'invoice::app.invoice-status.issued',
    issued_at: '2026-08-02T10:04:11.000000Z',
    due_at: '2026-08-16T10:04:11.000000Z',
    paid_at: null,
    pdf_ready: true,
    created_at: '2026-08-02T10:03:58.000000Z',
  };
}
