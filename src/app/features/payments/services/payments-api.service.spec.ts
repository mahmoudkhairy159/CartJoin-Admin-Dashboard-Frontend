import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { PaymentIntentStatus } from '@domain/enums/payment-intent-status';
import { RefundStatus } from '@domain/enums/refund-status';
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
    service.listRecords({ sort: { field: 'amount', direction: 'asc' } }).subscribe();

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

    http
      .expectOne((candidate) => candidate.url === apiUrl('/payments'))
      .flush({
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

  /**
   * `show` returns `PaymentDetailResource`, which is strictly wider than the
   * list/embedded `PaymentResource`: the extra keys must survive the envelope
   * unwrapping untouched, and money must stay a string.
   */
  it('passes the show-only detail keys through the envelope', () => {
    let result: Payment | undefined;
    service.show(9001).subscribe((value) => {
      result = value;
    });

    http
      .expectOne(apiUrl('/payments/9001'))
      .flush({ success: true, statusCode: 200, data: paymentDetailRow() });

    expect(result?.tenant?.name).toBe('Acme Marketplace');
    expect(result?.payment_intent?.provider_intent_id).toBe('pi_abc123');
    expect(result?.confirmed_by?.name).toBe('Root Admin');
    expect(result?.refunds).toHaveLength(1);
    expect(result?.refunds_count).toBe(1);
    expect(result?.refunds_total).toBe('40.20');
    expect(result?.net_amount).toBe('400.00');
    expect(result?.affected_order_ids).toEqual([367]);
    expect(result?.affected_orders?.[0]?.grand_total).toBe('440.20');
    // Money never round-trips through a JS number (CLAUDE.md rule 6).
    expect(typeof result?.net_amount).toBe('string');
  });

  /** A secret must never appear in a fixture, let alone on the wire. */
  it('carries no gateway secret on the embedded intent', () => {
    const intent = paymentDetailRow().payment_intent as unknown as Record<string, unknown>;

    expect(intent['client_secret_reference']).toBeUndefined();
    expect(intent['metadata']).toBeUndefined();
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

/** `PaymentDetailResource` — the wider shape only `show()` returns. */
function paymentDetailRow(): Payment {
  return {
    ...paymentRow(),
    refunded_amount: '40.20',
    tenant: { id: 4, name: 'Acme Marketplace', code: 'ACME' },
    order: {
      id: 367,
      order_number: 'SEED-034-004',
      user_id: 37,
      status: OrderStatus.DELIVERED,
      payment_status: OrderPaymentStatus.PAID,
      grand_total: '440.20',
      vendor_id: null,
    },
    payment_intent: {
      id: 55,
      provider: PaymentGatewayProvider.PAYMOB,
      provider_intent_id: 'pi_abc123',
      status: PaymentIntentStatus.SUCCEEDED,
      amount: '440.20',
      currency_id: 1,
      expires_at: '2026-08-01T13:00:00.000000Z',
    },
    confirmed_by: { type: 'Modules\\Admin\\App\\Models\\Admin', id: 1, name: 'Root Admin' },
    refunds: [
      {
        id: 21,
        status: RefundStatus.SUCCEEDED,
        amount: '40.20',
        currency_id: 1,
        created_at: '2026-08-03T09:00:00.000000Z',
      },
    ],
    refunds_count: 1,
    refunds_total: '40.20',
    affected_orders: [
      {
        id: 367,
        order_number: 'SEED-034-004',
        status: OrderStatus.DELIVERED,
        payment_status: OrderPaymentStatus.PAID,
        grand_total: '440.20',
        vendor_id: null,
      },
    ],
    affected_order_ids: [367],
    net_amount: '400.00',
  };
}
