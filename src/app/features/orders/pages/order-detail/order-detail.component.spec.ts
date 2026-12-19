import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { OrderStatus } from '@domain/enums/order-status';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { Order } from '@domain/models/order.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { OrdersApiService } from '../../services/orders-api.service';
import { OrderDetailComponent } from './order-detail.component';

describe('OrderDetailComponent', () => {
  let fixture: ComponentFixture<OrderDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn> };

  async function configure(show: ReturnType<typeof vi.fn>) {
    TestBed.resetTestingModule();
    api = { show };
    const paramMap = convertToParamMap({ id: '9001' });

    await TestBed.configureTestingModule({
      imports: [OrderDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: OrdersApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(emptyPage([{ id: 4, name: 'Acme' }])) },
        },
        {
          provide: CurrenciesApiService,
          useValue: { listDropdown: () => of(emptyPage([{ id: 1, name: 'US Dollar' }])) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(paramMap),
            queryParamMap: of(convertToParamMap({})),
            queryParams: of({}),
            snapshot: { paramMap, queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(OrderDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('loads the order and renders it ready', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    expect(api.show).toHaveBeenCalledWith(9001);
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.title()).toBe('ORD-2026-000412');
  });

  it('renders a not-found state on 404', async () => {
    await configure(vi.fn(() => throwError(() => ({ statusCode: 404 }) as ApiError)));
    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  /**
   * Constraint 8 — the backend currently answers an unknown id with 500, not
   * 404, because `Admin\OrderController::show` has no try/catch. Both mean
   * "no such order" to the operator.
   */
  it('also renders not-found on the backend 500 an unknown id produces today', async () => {
    await configure(vi.fn(() => throwError(() => ({ statusCode: 500 }) as ApiError)));
    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  it('still shows a retryable error state for other failures', async () => {
    await configure(
      vi.fn(() => throwError(() => ({ statusCode: 503, message: 'boom' }) as ApiError)),
    );
    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.componentInstance.errorMessage()).toBe('boom');
  });

  it('sorts the status timeline newest-first before rendering', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    expect(fixture.componentInstance.history().map((entry) => entry.id)).toEqual([42, 41]);
  });

  /**
   * The shared timeline's entries: the chip reads the from → to transition
   * (a null from-status is the origin), the reduced actor kind rides the
   * name slot so the FQCN never renders, and the comment becomes the note.
   */
  it('maps the status history onto the shared timeline entries', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    const entries = fixture.componentInstance.timelineEntries();

    expect(entries.map((entry) => entry.label)).toEqual([
      'orders.status.pending → orders.status.confirmed',
      'orders.status.pending',
    ]);
    expect(entries[0]?.actor).toEqual({
      id: 12,
      name: 'orders.actors.admin',
      type: 'Modules\\Admin\\App\\Models\\Admin',
    });
    expect(entries[0]?.note).toBe('Payment captured');
    expect(entries[1]?.actor).toBeNull();
  });

  /** The buyer is a user actor reference; an order with no buyer id gets the dash. */
  it('exposes the buyer as a user actor reference with a null fallback', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    expect(fixture.componentInstance.customerActor(orderDetail())).toEqual({
      id: 118,
      name: 'Sara N.',
      type: 'user',
    });
    expect(
      fixture.componentInstance.customerActor({ ...orderDetail(), user_id: null, user: null }),
    ).toBeNull();
  });

  /**
   * `changed_by_type` is a PHP FQCN — never render it. Only the four actor
   * kinds with an implemented detail route become links.
   */
  it('maps actor FQCNs to a friendly label and never renders the class name', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    const component = fixture.componentInstance;

    expect(component.actorType('Modules\\Admin\\App\\Models\\Admin')).toBe('admin');
    expect(component.actorType('Modules\\TenantAdmin\\App\\Models\\TenantAdmin')).toBe(
      'tenant-admin',
    );
    expect(component.actorType('Modules\\Shipping\\App\\Models\\Carrier')).toBeNull();
    expect(component.actorLabel('Modules\\Admin\\App\\Models\\Admin', 12)).toBe(
      'orders.actors.admin #12',
    );
    expect(component.actorLabel(null, null)).toBe('orders.detail.timeline.systemActor');

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Modules\\');
  });

  it('exposes the embedded collections whole, without simulated paging', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    const component = fixture.componentInstance;
    expect(component.items()).toHaveLength(1);
    expect(component.addresses()).toHaveLength(2);
    expect(component.notes()).toHaveLength(1);
    expect(component.unitCount()).toBe(3);
  });

  it('composes address lines, skipping blank parts', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    const [shipping] = fixture.componentInstance.addresses();
    // address_line_2, state and postal_code are null, so neither contributes a
    // line and the city/state/postcode line collapses to just the city.
    expect(fixture.componentInstance.addressLines(shipping!)).toEqual([
      '12 Marina Rd',
      'Dubai',
      'AE',
    ]);
    expect(fixture.componentInstance.addressName(shipping!)).toBe('Sara N.');
  });

  it('renders the embedded currency name, with an id fallback', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    expect(fixture.componentInstance.currencyName(orderDetail())).toBe('Egyptian Pound');
    expect(
      fixture.componentInstance.currencyName({ ...orderDetail(), currency_id: 77, currency: null }),
    ).toBe('#77');
  });

  /** 079-multi-vendor-checkout — the umbrella invoice fact on Overview. */
  it('renders the umbrella invoice number, with an id fallback and a dash', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    const component = fixture.componentInstance;

    expect(component.invoiceLabel(orderDetail())).toBe('INV-2026-000031');
    expect(component.invoiceLabel({ ...orderDetail(), invoice_number: null })).toBe('#5501');
    // Pre-invoice-module order: readable text, and `app-entity-link` emits no
    // anchor for a null id, so nothing points at /invoices/null.
    expect(
      component.invoiceLabel({ ...orderDetail(), invoice_id: null, invoice_number: null }),
    ).toBe('orders.emptyValue');

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('orders.columns.invoice');
    expect(host.textContent).toContain('INV-2026-000031');
    expect(host.querySelector('a[href="/invoices/null"]')).toBeNull();
  });

  /** One vendor per order — the vendor fact on Overview. */
  it('renders the vendor name, with an id fallback and a platform-owned label', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    const component = fixture.componentInstance;

    expect(component.vendorLabel(orderDetail())).toBe('Nile Textiles');
    expect(component.vendorLabel({ ...orderDetail(), vendor: null })).toBe('#12');
    // A null `vendor_id` is a statement (tenant/platform-owned products), not a
    // missing value, so it reads the explicit label rather than the dash — and
    // `app-entity-link` emits no anchor for it.
    expect(component.vendorLabel({ ...orderDetail(), vendor_id: null, vendor: null })).toBe(
      'orders.detail.platformOwned',
    );

    const host = fixture.nativeElement as HTMLElement;
    const fact = host.querySelector('[data-testid="order-vendor"]');
    expect(fact?.textContent).toContain('orders.columns.vendor');
    expect(fact?.textContent).toContain('Nile Textiles');
    expect(host.querySelector('a[href="/vendors/null"]')).toBeNull();
  });

  it('shows items and addresses expanded in overview while retaining their tabs', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    const host = fixture.nativeElement as HTMLElement;
    const itemsPanel = host.querySelector('[data-testid="order-overview-items"]');
    const addressesPanel = host.querySelector('[data-testid="order-overview-addresses"]');

    expect(itemsPanel?.classList).toContain('mat-expanded');
    expect(addressesPanel?.classList).toContain('mat-expanded');
    const thumbnail = itemsPanel?.querySelector(
      '.mat-column-image button[aria-haspopup="dialog"] img',
    );
    expect(thumbnail?.getAttribute('src')).toBe('/linen-shirt.webp');
    expect(itemsPanel?.querySelector('.mat-column-product img')).toBeNull();
    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual([
      'overview',
      'items',
      'addresses',
      'timeline',
      'payments',
      'notes',
    ]);
  });

  /**
   * The embedded payments tab renders full transaction data (provider,
   * amount, status). It must stay gated on the Payments feature's own show
   * permission, or an admin without `payments.transactions.show` could see
   * it via an order's detail page.
   */
  it('gates the embedded payments tab on payments.transactions.show', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    const paymentsTab = fixture.componentInstance.tabs().find((tab) => tab.id === 'payments');
    expect(paymentsTab?.permission).toBe('payments.transactions.show');
  });

  /** Read-only surface: the header carries navigation only. */
  it('renders no mutating action', async () => {
    await configure(vi.fn(() => of(orderDetail())));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('orders.actions.edit');
    expect(text).not.toContain('orders.actions.delete');
    expect(text).toContain('orders.actions.backToList');
  });
});

function emptyPage<T>(items: readonly T[]) {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: 1,
      to: items.length,
    },
  };
}

function orderDetail(): Order {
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
    currency: { id: 1, name: 'Egyptian Pound', code: 'EGP', symbol: 'E£' },
    // 079-multi-vendor-checkout: `show` eager-loads `invoice` too.
    invoice_id: 5501,
    invoice_number: 'INV-2026-000031',
    placed_at: '2026-08-01T10:04:11.000000Z',
    created_at: '2026-08-01T10:03:58.000000Z',
    updated_at: '2026-08-02T08:12:40.000000Z',
    user: { id: 118, name: 'Sara N.', email: 's@example.com', phone: '+9715' },
    vendor: { id: 12, name: 'Nile Textiles', slug: 'nile-textiles' },
    items: [
      {
        id: 1,
        order_id: 9001,
        variant_id: 77,
        product_id: 310,
        product_name: 'Linen Shirt',
        variant_name: 'M / Sand',
        sku: 'LS-M-SAND',
        unit_price: '140.00',
        unit_discount: '0.00',
        tax_amount: '8.40',
        quantity: 3,
        line_total: '420.00',
        image_url: '/linen-shirt.webp',
      },
    ],
    addresses: [
      {
        id: 88,
        type: 'shipping',
        first_name: 'Sara',
        last_name: 'N.',
        phone: '+9715',
        address_line_1: '12 Marina Rd',
        address_line_2: null,
        city: 'Dubai',
        state: null,
        country: 'AE',
        postal_code: null,
      },
      {
        id: 89,
        type: 'billing',
        first_name: 'Sara',
        last_name: 'N.',
        phone: null,
        address_line_1: '12 Marina Rd',
        address_line_2: null,
        city: 'Dubai',
        state: null,
        country: 'AE',
        postal_code: null,
      },
    ],
    // Deliberately out of order: the component must sort before rendering.
    status_history: [
      {
        id: 41,
        order_id: 9001,
        tenant_id: 4,
        from_status: null,
        to_status: 'pending',
        comment: null,
        changed_by_id: null,
        changed_by_type: null,
        created_at: '2026-08-01T10:03:58.000000Z',
      },
      {
        id: 42,
        order_id: 9001,
        tenant_id: 4,
        from_status: 'pending',
        to_status: 'confirmed',
        comment: 'Payment captured',
        changed_by_id: 12,
        changed_by_type: 'Modules\\Admin\\App\\Models\\Admin',
        created_at: '2026-08-01T10:05:00.000000Z',
      },
    ],
    notes: [
      {
        id: 9,
        order_id: 9001,
        tenant_id: 4,
        body: 'Customer asked for evening delivery.',
        is_internal: 1,
        created_by_id: 3,
        created_by_type: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
        created_at: '2026-08-01T10:06:00.000000Z',
        updated_at: '2026-08-01T10:06:00.000000Z',
      },
    ],
  };
}
