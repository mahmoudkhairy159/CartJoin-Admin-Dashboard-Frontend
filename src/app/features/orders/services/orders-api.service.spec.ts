import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { OrderStatus } from '@domain/enums/order-status';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { Order, OrderListItem } from '@domain/models/order.model';
import { apiUrl } from '../../../../testing/api-url';
import { OrdersApiService } from './orders-api.service';

describe('OrdersApiService', () => {
  let service: OrdersApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(OrdersApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('fetches the printable confirmation as a blob from the exact order', () => {
    const received = vi.fn();
    service.confirmation(4).subscribe(received);
    const request = http.expectOne(apiUrl('/orders/4/confirmation'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    const confirmation = new Blob(['Order confirmation'], { type: 'text/html' });
    request.flush(confirmation);
    expect(received).toHaveBeenCalledWith(confirmation);
  });

  describe('the dropdown feeds', () => {
    it('lists order options on the literal /orders/list-dropdown path', () => {
      service.orderDropdown({ tenantId: 4, vendorId: 12 }).subscribe();

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/orders/list-dropdown'),
      );
      expect(request.request.method).toBe('GET');
      expect(request.request.params.get('tenantId')).toBe('4');
      expect(request.request.params.get('vendorId')).toBe('12');
      // Never the platform default of ten arbitrary rows.
      expect(request.request.params.get('per_page')).toBe('100');
      request.flush(dropdownEnvelope([{ id: 1201, name: '001-202601-00042 — 250.00 EGP' }]));
    });

    /** Order lines are their own resource root, not a sub-path of `orders`. */
    it('lists order-item options on /order-items/list-dropdown, always with an orderId', () => {
      let page: Paginated<{ id: number; name: string }> | undefined;
      service.orderItemDropdown({ orderId: 1201 }).subscribe((value) => (page = value));

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/order-items/list-dropdown'),
      );
      expect(request.request.params.get('orderId')).toBe('1201');
      request.flush(dropdownEnvelope([{ id: 5570, name: 'Blue Mug · Large · SKU SKU-1 · ×3' }]));

      expect(page?.items[0]?.id).toBe(5570);
      expect(page?.pagination.total).toBe(1);
    });

    it('never attaches X-Tenant-ID on either feed', () => {
      service.orderDropdown().subscribe();
      const orders = http.expectOne(
        (candidate) => candidate.url === apiUrl('/orders/list-dropdown'),
      );
      expect(orders.request.headers.has('X-Tenant-ID')).toBe(false);
      orders.flush(dropdownEnvelope([]));

      service.orderItemDropdown({ orderId: 1201 }).subscribe();
      const items = http.expectOne(
        (candidate) => candidate.url === apiUrl('/order-items/list-dropdown'),
      );
      expect(items.request.headers.has('X-Tenant-ID')).toBe(false);
      items.flush(dropdownEnvelope([]));
    });
  });

  it('lists on /orders defaulting to page 1', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/orders?page=1&per_page=15'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends every filter OrderFilter implements', () => {
    let result: Paginated<OrderListItem> | undefined;

    service
      .listRecords({
        page: 3,
        search: 'ORD-2026',
        tenantId: 4,
        userId: 118,
        vendorId: 12,
        currencyId: 1,
        couponId: 7,
        status: OrderStatus.CONFIRMED,
        paymentStatus: OrderPaymentStatus.PAID,
        shippingStatus: ShippingStatus.PROCESSING,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/orders'));
    const params = request.request.params;
    expect(params.get('page')).toBe('3');
    expect(params.get('search')).toBe('ORD-2026');
    expect(params.get('tenantId')).toBe('4');
    expect(params.get('userId')).toBe('118');
    expect(params.get('vendorId')).toBe('12');
    expect(params.get('currencyId')).toBe('1');
    expect(params.get('couponId')).toBe('7');
    expect(params.get('status')).toBe('confirmed');
    expect(params.get('paymentStatus')).toBe('paid');
    expect(params.get('shippingStatus')).toBe('processing');

    request.flush(pageEnvelope([orderListRow()]));
    expect(result?.items[0]?.order_number).toBe('ORD-2026-000412');
  });

  /**
   * `OrderFilter::vendorId()` — eloquentfilter maps the camelCase query key
   * onto the method, exactly like `tenantId`/`userId`, so the wire key is
   * `vendorId` (not `vendor_id`). The vendor detail page's Orders tab relies on
   * this to pre-filter the list.
   */
  it('maps the vendorId filter onto the vendorId query key alone', () => {
    let result: Paginated<OrderListItem> | undefined;
    service.listRecords({ vendorId: 12 }).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/orders'));
    expect(request.request.params.get('vendorId')).toBe('12');
    expect(request.request.params.has('vendor_id')).toBe(false);

    request.flush(pageEnvelope([orderListRow()]));
    expect(result?.items[0]?.vendor_id).toBe(12);
    expect(result?.items[0]?.vendor?.name).toBe('Nile Textiles');
  });

  /** ORDER-OPEN-3 closed — the admin controller forwards paging and sorting. */
  it('sends per_page, sortBy and sortDirection', () => {
    service
      .listRecords({ per_page: 50, sort: { field: 'grand_total', direction: 'asc' } })
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/orders'));
    expect(request.request.params.get('per_page')).toBe('50');
    expect(request.request.params.get('sortBy')).toBe('grand_total');
    expect(request.request.params.get('sortDirection')).toBe('asc');
    request.flush(pageEnvelope([]));
  });

  it('serializes ranges as real two-element query arrays, and omits malformed ones', () => {
    service
      .listRecords({
        amountRange: ['100.00', '500.00'],
        dateRange: undefined,
      })
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/orders'));
    expect(request.request.params.get('amountRange[0]')).toBe('100.00');
    expect(request.request.params.get('amountRange[1]')).toBe('500.00');
    expect(request.request.params.has('dateRange[0]')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never attaches X-Tenant-ID — cross-tenant scoping is ?tenantId= only', () => {
    service.listRecords({ tenantId: 4 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/orders'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope([]));

    service.show(9001).subscribe();
    const show = http.expectOne(apiUrl('/orders/9001'));
    expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
    show.flush({ success: true, statusCode: 200, data: orderRow() });
  });

  it('normalizes the C1 collection envelope from data.data, not items', () => {
    let result: Paginated<OrderListItem> | undefined;
    service.listRecords().subscribe((value) => {
      result = value;
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/orders'))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          data: [orderListRow()],
          pagination: {
            total: 412,
            per_page: 15,
            current_page: 1,
            last_page: 28,
            from: 1,
            to: 15,
          },
        },
      });

    expect(result?.items).toHaveLength(1);
    expect(result?.pagination.per_page).toBe(15);
  });

  it('shows on /orders/{id}', () => {
    let result: Order | undefined;
    service.show(9001).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/orders/9001'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: orderRow() });

    expect(result?.id).toBe(9001);
  });
});

function pageEnvelope(items: readonly OrderListItem[]) {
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

function orderListRow(): OrderListItem {
  return {
    id: 9001,
    tenant_id: 4,
    user_id: 118,
    vendor_id: 12,
    vendor: { id: 12, name: 'Nile Textiles' },
    order_number: 'ORD-2026-000412',
    status: OrderStatus.CONFIRMED,
    payment_status: OrderPaymentStatus.PAID,
    shipping_status: ShippingStatus.PROCESSING,
    grand_total: '440.20',
    currency_id: 1,
    invoice_id: 5501,
    invoice_number: 'INV-2026-000031',
    placed_at: '2026-08-01T10:04:11.000000Z',
    created_at: '2026-08-01T10:03:58.000000Z',
    item_quantity: 4,
  };
}

function orderRow(): Order {
  return {
    id: 9001,
    tenant_id: 4,
    user_id: 118,
    // One vendor per order: the FK plus the embedded summary both surfaces load.
    vendor_id: 12,
    order_number: 'ORD-2026-000412',
    status: OrderStatus.CONFIRMED,
    payment_status: OrderPaymentStatus.PAID,
    shipping_status: ShippingStatus.PROCESSING,
    subtotal: '420.00',
    discount_total: '20.00',
    coupon_discount: '20.00',
    coupon_code: 'SUMMER20',
    tax_total: '25.20',
    shipping_total: '15.00',
    grand_total: '440.20',
    payable_total: '440.20',
    gift_card_total: '50.00',
    wallet_total: '30.00',
    external_payment_due: '360.20',
    currency_id: 1,
    // 079-multi-vendor-checkout: the umbrella invoice FK the resource now emits.
    invoice_id: 5501,
    invoice_number: 'INV-2026-000031',
    placed_at: '2026-08-01T10:04:11.000000Z',
    created_at: '2026-08-01T10:03:58.000000Z',
    updated_at: '2026-08-02T08:12:40.000000Z',
    vendor: { id: 12, name: 'Nile Textiles', slug: 'nile-textiles' },
  };
}

/** The `data.data[]` + `data.pagination{…}` shape every `list-dropdown` answers with. */
function dropdownEnvelope(items: readonly { id: number; name: string }[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 100,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}
