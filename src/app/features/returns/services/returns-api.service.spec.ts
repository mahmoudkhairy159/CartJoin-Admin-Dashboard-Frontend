import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { ReturnRefundMethod } from '@domain/enums/return-refund-method';
import {
  isReturnRefundProgress,
  ReturnRefundProgress,
  ReturnRefundProgressLabels,
} from '@domain/enums/return-refund-progress';
import { ReturnStatus } from '@domain/enums/return-status';
import { ReturnRequest } from '@domain/models/return.model';
import { apiUrl } from '../../../../testing/api-url';
import { ReturnsApiService } from './returns-api.service';

describe('ReturnsApiService', () => {
  let service: ReturnsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(ReturnsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the lowercase refund progress names serialized by ReturnRequestResource', () => {
    expect(ReturnRefundProgress).toEqual({
      PENDING: 'pending',
      PARTIAL: 'partial',
      ATTENTION: 'attention',
      SETTLED: 'settled',
    });
    expect(ReturnRefundProgressLabels.attention).toBe('Attention');
    expect(isReturnRefundProgress('partial')).toBe(true);
    expect(isReturnRefundProgress('PARTIAL')).toBe(false);
    expect(isReturnRefundProgress(2)).toBe(false);
  });

  it('lists on /returns defaulting to page 1 and per_page 15', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/returns?page=1&per_page=15'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends every filter ReturnRequestFilter implements — status/refundMethod as raw ints', () => {
    let result: Paginated<ReturnRequest> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'RTN-2026',
        tenantId: 4,
        orderId: 9001,
        userId: 118,
        refundMethod: ReturnRefundMethod.ORIGINAL_PAYMENT,
        status: ReturnStatus.APPROVED,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/returns'));
    const params = request.request.params;
    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('search')).toBe('RTN-2026');
    expect(params.get('tenantId')).toBe('4');
    expect(params.get('orderId')).toBe('9001');
    expect(params.get('userId')).toBe('118');
    expect(params.get('refundMethod')).toBe('1');
    expect(params.get('status')).toBe('2');

    request.flush(pageEnvelope([returnRow()]));
    expect(result?.items[0]?.return_number).toBe('T4-RTN-202608-0007');
  });

  it('sends dateRange only as a 2-element value', () => {
    service.listRecords({ dateRange: ['2026-08-01', '2026-08-31'] }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/returns'));
    expect(request.request.params.get('dateRange[0]')).toBe('2026-08-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-08-31');
    request.flush(pageEnvelope([]));
  });

  /** No `vendorId` filter exists on this admin surface — never send one. */
  it('never sends a vendorId filter', () => {
    service.listRecords().subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/returns'));
    expect(request.request.params.has('vendorId')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  /** The repository path applies `filter()` + `latest()` and never reads sort params. */
  it('never sends sortBy or sortDirection', () => {
    service.listRecords({ sort: { field: 'return_number', direction: 'asc' } }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/returns'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never attaches X-Tenant-ID — cross-tenant scoping is ?tenantId= only', () => {
    service.listRecords({ tenantId: 4 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/returns'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope([]));

    service.show(3312).subscribe();
    const show = http.expectOne(apiUrl('/returns/3312'));
    expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
    show.flush({ success: true, statusCode: 200, data: returnRow() });
  });

  it('shows on /returns/{id}', () => {
    let result: ReturnRequest | undefined;
    service.show(3312).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/returns/3312'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: returnRow() });

    expect(result?.id).toBe(3312);
  });

  /**
   * `show` resolves the whole commercial context the `return_requests` row
   * cannot supply: the tenant name, the order, the umbrella invoice reached
   * through `orders.invoice_id`, the customer, the vendor (null =
   * platform-owned), the currency, the payments and the refunds raised
   * through `refund_commands.source_type = 'return'`.
   */
  it('passes the resolved show embeds through untouched', () => {
    let result: ReturnRequest | undefined;
    service.show(3312).subscribe((value) => {
      result = value;
    });

    http.expectOne(apiUrl('/returns/3312')).flush({
      success: true,
      statusCode: 200,
      data: {
        ...returnRow(),
        tenant: { id: 4, name: 'Nile Retail', code: 'NILE' },
        order: {
          id: 9001,
          order_number: 'T4-ORD-202608-0031',
          status: 'delivered',
          payment_status: 'paid',
          shipping_status: 'delivered',
          grand_total: '480.00',
          refunded_total: '240.00',
          placed_at: '2026-08-01T10:00:00.000000Z',
          paid_at: '2026-08-01T10:05:00.000000Z',
        },
        invoice: {
          id: 615,
          invoice_number: 'INV-2026-0615',
          status: 3,
          grand_total: '480.00',
          issued_at: '2026-08-01T10:06:00.000000Z',
          paid_at: '2026-08-01T10:06:00.000000Z',
        },
        vendor: null,
        currency: { id: 1, code: 'EGP', name: 'Egyptian Pound', symbol: 'E£' },
        customer: { id: 118, name: 'Nadia Farouk', email: 'n@example.test', phone: null },
        exchange_order_id: null,
        exchange_order: null,
        approved_by: { type: 'tenant_admin', id: 3, name: 'Hala Saeed' },
        quantity_requested_total: 3,
        quantity_received_total: 2,
        items_count: 1,
        shipments_count: 0,
        status_history_count: 2,
        payments: [],
        refunds: [],
      },
    });

    expect(result?.tenant?.name).toBe('Nile Retail');
    expect(result?.order?.order_number).toBe('T4-ORD-202608-0031');
    // Money stays a verbatim string — never parsed, never recomputed.
    expect(result?.order?.refunded_total).toBe('240.00');
    expect(result?.invoice?.invoice_number).toBe('INV-2026-0615');
    // Null vendor is meaningful (platform-owned), not a missing key.
    expect(result?.vendor).toBeNull();
    expect(result?.customer?.name).toBe('Nadia Farouk');
    expect(result?.approved_by?.name).toBe('Hala Saeed');
    expect(result?.quantity_received_total).toBe(2);
    expect(result?.refunds).toEqual([]);
  });

  /** List rows carry none of the show-only embeds — absent, not null. */
  it('leaves the show-only embeds absent on a list row', () => {
    let result: Paginated<ReturnRequest> | undefined;
    service.listRecords().subscribe((value) => {
      result = value;
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/returns'))
      .flush(pageEnvelope([returnRow()]));

    const row = result?.items[0];
    expect(row?.order).toBeUndefined();
    expect(row?.invoice).toBeUndefined();
    expect(row?.refunds).toBeUndefined();
  });

  /**
   * `CrudApiService` provides generic mutators for every feature, but no
   * create/update/destroy/export **endpoint** exists on this admin surface
   * (`Modules/OrderReturn/routes/admin-api.php` declares only the two `GET`
   * routes above) — the contract is enforced by never calling them from the
   * UI, not by the class shape.
   */
  it('never calls a mutator endpoint from listRecords or show', () => {
    service.listRecords().subscribe();
    http.expectOne((candidate) => candidate.url === apiUrl('/returns')).flush(pageEnvelope([]));

    service.show(3312).subscribe();
    http
      .expectOne(apiUrl('/returns/3312'))
      .flush({ success: true, statusCode: 200, data: returnRow() });
  });
});

function pageEnvelope(items: readonly ReturnRequest[]) {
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

function returnRow(): ReturnRequest {
  return {
    id: 3312,
    tenant_id: 4,
    order_id: 9001,
    user_id: 118,
    return_number: 'T4-RTN-202608-0007',
    status: ReturnStatus.APPROVED,
    status_label: 'orderreturn::app.returns.status.approved',
    reason: 'Item did not fit',
    notes: null,
    refund_method: ReturnRefundMethod.ORIGINAL_PAYMENT,
    refund_method_label: 'orderreturn::app.returns.refund-method.original-payment',
    approved_by_type: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
    approved_by_id: 3,
    approved_at: '2026-08-05T09:12:00.000000Z',
    rejected_at: null,
    rejection_reason: null,
    received_at: null,
    restocked_at: null,
    refunded_at: null,
    created_at: '2026-08-04T18:40:11.000000Z',
    updated_at: '2026-08-05T09:12:00.000000Z',
  };
}
