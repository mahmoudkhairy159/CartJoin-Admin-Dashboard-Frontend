import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { Payment } from '@domain/models/payment.model';
import { apiUrl } from '../../../../testing/api-url';
import { PaymentsApiService } from './payments-api.service';

describe('PaymentsApiService', () => {
  let service: PaymentsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(PaymentsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on /payments defaulting to page 1 and the server default per_page', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/payments?page=1&per_page=15'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends every filter PaymentFilter implements', () => {
    let result: Paginated<Payment> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'SEED-TXN',
        tenantId: 4,
        orderId: 367,
        currencyId: 1,
        status: PaymentPaymentStatus.PAID,
        provider: PaymentGatewayProvider.PAYMOB,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/payments'));
    const params = request.request.params;
    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('search')).toBe('SEED-TXN');
    expect(params.get('tenantId')).toBe('4');
    expect(params.get('orderId')).toBe('367');
    expect(params.get('currencyId')).toBe('1');
    expect(params.get('status')).toBe('paid');
    expect(params.get('provider')).toBe('paymob');

    request.flush(pageEnvelope([paymentRow()]));
    expect(result?.items[0]?.provider_transaction_id).toBe('SEED-TXN-1');
  });

  /**
   * The repository path applies `filter()` + `latest()` and never reads sort
   * params, so putting them on the wire would advertise control the endpoint
   * does not offer.
   */
  it('never sends sortBy or sortDirection', () => {
    service
      .listRecords({ sort: { field: 'amount', direction: 'asc' } })
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/payments'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('serializes ranges as real two-element query arrays, and omits malformed ones', () => {
    service
      .listRecords({
        amountRange: ['100.00', '500.00'],
        dateRange: undefined,
      })
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/payments'));
    expect(request.request.params.get('amountRange[0]')).toBe('100.00');
    expect(request.request.params.get('amountRange[1]')).toBe('500.00');
    expect(request.request.params.has('dateRange[0]')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never attaches X-Tenant-ID — cross-tenant scoping is ?tenantId= only', () => {
    service.listRecords({ tenantId: 4 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/payments'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope([]));

    service.show(9001).subscribe();
    const show = http.expectOne(apiUrl('/payments/9001'));
    expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
    show.flush({ success: true, statusCode: 200, data: paymentRow() });
  });

  it('normalizes the collection envelope from data.data, not items', () => {
    let result: Paginated<Payment> | undefined;
    service.listRecords().subscribe((value) => {
      result = value;
    });

    http.expectOne((candidate) => candidate.url === apiUrl('/payments')).flush({
      success: true,
      statusCode: 200,
      data: {
        data: [paymentRow()],
        pagination: {
          total: 530,
          per_page: 15,
          current_page: 1,
          last_page: 36,
          from: 1,
          to: 15,
        },
      },
    });

    expect(result?.items).toHaveLength(1);
    expect(result?.pagination.per_page).toBe(15);
  });

  it('shows on /payments/{id}', () => {
    let result: Payment | undefined;
    service.show(9001).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/payments/9001'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: paymentRow() });

    expect(result?.id).toBe(9001);
  });
});

function pageEnvelope(items: readonly Payment[]) {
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

function paymentRow(): Payment {
  return {
    id: 9001,
    tenant_id: 4,
    order_id: 367,
    payment_intent_id: null,
    provider: PaymentGatewayProvider.PAYMOB,
    provider_transaction_id: 'SEED-TXN-1',
    amount: '440.20',
    currency_id: 1,
    currency: { id: 1, name: 'Egyptian Pound', code: 'EGP', symbol: 'ج.م' },
    status: PaymentPaymentStatus.PAID,
    refunded_amount: '0.00',
    paid_at: '2026-08-01T12:04:11.000000Z',
    refunded_at: null,
    metadata: { channel: 'online' },
    has_proof: false,
    order: { id: 367, order_number: 'SEED-034-004', user_id: 37 },
    created_at: '2026-08-01T10:03:58.000000Z',
    updated_at: '2026-08-02T08:12:40.000000Z',
  };
}
