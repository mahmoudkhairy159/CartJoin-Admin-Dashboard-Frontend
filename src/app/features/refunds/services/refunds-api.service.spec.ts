import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { RefundStatus } from '@domain/enums/refund-status';
import { RefundDestination } from '@domain/enums/refund-destination';
import { Refund } from '@domain/models/refund.model';
import { apiUrl } from '../../../../testing/api-url';
import { RefundsApiService } from './refunds-api.service';

describe('RefundsApiService', () => {
  let service: RefundsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(RefundsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on /refunds defaulting to page 1 and the server default per_page', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/refunds?page=1&per_page=15'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends every filter RefundFilter implements — status as a raw int', () => {
    let result: Paginated<Refund> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'ignored-by-filter',
        tenantId: 4,
        orderId: 367,
        paymentId: 173,
        status: RefundStatus.SUCCEEDED,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/refunds'));
    const params = request.request.params;
    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('tenantId')).toBe('4');
    expect(params.get('orderId')).toBe('367');
    expect(params.get('paymentId')).toBe('173');
    expect(params.get('status')).toBe('3');

    request.flush(pageEnvelope([refundRow()]));
    expect(result?.items[0]?.provider_refund_id).toBe('SEED-REF-1');
  });

  /**
   * The repository path applies `filter()` + `latest()` and never reads sort params.
   */
  it('never sends sortBy or sortDirection', () => {
    service.listRecords({ sort: { field: 'amount', direction: 'asc' } }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/refunds'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never attaches X-Tenant-ID — cross-tenant scoping is ?tenantId= only', () => {
    service.listRecords({ tenantId: 4 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/refunds'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope([]));

    service.show(9001).subscribe();
    const show = http.expectOne(apiUrl('/refunds/9001'));
    expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
    show.flush({ success: true, statusCode: 200, data: refundRow() });
  });

  it('shows on /refunds/{id}', () => {
    let result: Refund | undefined;
    service.show(9001).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/refunds/9001'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: refundRow() });

    expect(result?.id).toBe(9001);
  });

  /**
   * `findGlobal()` eager-loads the whole detail screen, so the show envelope
   * carries readable labels — not just foreign keys. The invoice arrives
   * through `orders.invoice_id`; there is no `refunds.invoice_id`.
   */
  it('passes the show response embeds through untouched', () => {
    let result: Refund | undefined;
    service.show(9001).subscribe((value) => {
      result = value;
    });

    http
      .expectOne(apiUrl('/refunds/9001'))
      .flush({ success: true, statusCode: 200, data: refundRow() });

    expect(result?.order?.order_number).toBe('ORD-2026-000367');
    expect(result?.invoice?.invoice_number).toBe('INV-2026-000512');
    expect(result?.payment?.provider).toBe(PaymentGatewayProvider.BANK_TRANSFER);
    expect(result?.tenant?.name).toBe('Northwind Retail');
    expect(result?.user?.name).toBe('Layla Hassan');
    expect(result?.vendor?.name).toBe('Cairo Crafts');
    expect(result?.items?.[0]?.product_name).toBe('Hand-woven rug');
    // Money stays a string end-to-end.
    expect(result?.amount).toBe('220.10');
  });

  it('accepts a show response whose order was never invoiced', () => {
    let result: Refund | undefined;
    service.show(9002).subscribe((value) => {
      result = value;
    });

    http
      .expectOne(apiUrl('/refunds/9002'))
      .flush({ success: true, statusCode: 200, data: { ...refundRow(), invoice: null } });

    expect(result?.invoice).toBeNull();
  });
});

function pageEnvelope(items: readonly Refund[]) {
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

function refundRow(): Refund {
  return {
    id: 9001,
    tenant_id: 4,
    order_id: 367,
    payment_id: 173,
    amount: '220.10',
    currency_id: 1,
    status: RefundStatus.SUCCEEDED,
    status_label: 'refund::app.refund-status.succeeded',
    destination: RefundDestination.ORIGINAL_PAYMENT,
    destination_label: 'refund::app.refund-destination.original-payment',
    reason: 'Customer returned the goods',
    provider_refund_id: 'SEED-REF-1',
    initiated_by: null,
    settled_at: '2026-08-02T10:04:11.000000Z',
    settled_by: null,
    failure_reason: null,
    withdrawn_at: null,
    withdrawn_by: null,
    tenant: { id: 4, name: 'Northwind Retail', code: 'NWR' },
    order: { id: 367, order_number: 'ORD-2026-000367' },
    invoice: { id: 512, invoice_number: 'INV-2026-000512' },
    user: { id: 88, name: 'Layla Hassan', email: 'layla@example.test' },
    vendor: { id: 21, name: 'Cairo Crafts', slug: 'cairo-crafts' },
    payment: {
      id: 173,
      provider: PaymentGatewayProvider.BANK_TRANSFER,
      provider_transaction_id: 'txn-9f3a',
    },
    items: [
      {
        order_item_id: 19,
        quantity: 2,
        amount: '220.10',
        tax_amount: '0.00',
        product_id: 640,
        product_name: 'Hand-woven rug',
        variant_name: 'Large / Indigo',
        sku: 'RUG-L-IND',
      },
    ],
    status_history: [
      {
        from_status: null,
        to_status: RefundStatus.SUCCEEDED,
        comment: 'Seed: refund settled',
        changed_by: null,
        created_at: '2026-08-02T10:04:11.000000Z',
      },
    ],
    created_at: '2026-08-01T10:03:58.000000Z',
    updated_at: '2026-08-02T08:12:40.000000Z',
  };
}
