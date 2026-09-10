import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { OrderStatus } from '@domain/enums/order-status';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { Order } from '@domain/models/order.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { UsersApiService } from '@features/users/services/users-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { OrdersApiService } from '../../services/orders-api.service';
import { OrderListComponent } from './order-list.component';

describe('OrderListComponent', () => {
  let fixture: ComponentFixture<OrderListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };
  let router: Router;

  function configure(providers: unknown[] = []) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = { listRecords: vi.fn(() => of(page([orderRow()]))) };

    return TestBed.configureTestingModule({
      imports: [OrderListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: OrdersApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(page([{ id: 4, name: 'Acme' }])) },
        },
        { provide: UsersApiService, useValue: { listDropdown: () => of(page([])) } },
        { provide: VendorsApiService, useValue: { listDropdown: () => of(page([])) } },
        {
          provide: CurrenciesApiService,
          useValue: { listDropdown: () => of(page([{ id: 1, name: 'US Dollar' }])) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
        ...(providers as never[]),
      ],
    }).compileComponents();
  }

  beforeEach(async () => {
    await configure();
    fixture = TestBed.createComponent(OrderListComponent);
    router = TestBed.inject(Router);
    fixture.detectChanges();
  });

  it('round-trips the URL query through the list request', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  /** ORDER-OPEN-3 closed — the controller forwards per_page and sort. */
  it('offers the honoured page sizes and the rendered sortable columns', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);
    expect(fixture.componentInstance.sortableColumns).toContain('grand_total');
    expect(fixture.componentInstance.sortState()).toBeNull();
  });

  /** Read-only surface: no create route, no mutation, so no CTA anywhere. */
  it('renders no create control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-order"]')).toBeNull();
    expect(host.textContent).not.toContain('orders.actions.create');
  });

  it('resolves the owning tenant name from the cached lookup', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acme');
  });

  it('renders the embedded currency name with a compact, non-sticky view action', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Egyptian Pound');
    expect(fixture.componentInstance.columns().at(-1)).toEqual({
      key: 'actions',
      header: 'table.columns.actions',
      align: 'end',
    });
    expect(host.querySelector('.tagus-mat-table--compact')).not.toBeNull();
    expect(host.querySelector('.order-list__actions .dot-btn')).not.toBeNull();
    expect(host.querySelector('th.mat-mdc-table-sticky, td.mat-mdc-table-sticky')).toBeNull();
  });

  it('falls back to the raw tenant id when the lookup misses', () => {
    expect(fixture.componentInstance.tenantName({ tenant_id: 999 } as Order)).toBe('#999');
  });

  it('shows the all-tenants badge only when tenantId is absent', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="orders-all-tenants"]')).not.toBeNull();
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
  });

  it('round-trips a status filter through the URL', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.componentInstance.applyFilters({ status: OrderStatus.CONFIRMED });

    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: expect.objectContaining({ status: OrderStatus.CONFIRMED, page: 1 }),
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('sums item quantities for the units column', () => {
    expect(fixture.componentInstance.itemCount(orderRow())).toBe(4);
  });

  /** 079-multi-vendor-checkout — the umbrella invoice column. */
  describe('invoice column', () => {
    function invoiceColumn() {
      const columns = fixture.componentInstance.columns();
      const index = columns.findIndex((column) => column.key === 'invoice');
      return { columns, index, column: columns[index]! };
    }

    it('sits between the order number and the owning tenant', () => {
      const { columns, index } = invoiceColumn();
      expect(columns[index - 1]!.key).toBe('order_number');
      expect(columns[index + 1]!.key).toBe('tenant_name');
    });

    it('renders the invoice number and targets the invoice detail route', () => {
      const { column } = invoiceColumn();
      const row = orderRow();

      expect(column.header).toBe('orders.columns.invoice');
      expect(column.cell!(row)).toBe('INV-2026-000031');
      expect(column.reference!(row)).toEqual({ type: 'invoice', id: 5501 });
      expect(fixture.componentInstance.invoiceLabel(row)).toBe('INV-2026-000031');
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('INV-2026-000031');
    });

    it('falls back to #id when only the FK arrived', () => {
      const { column } = invoiceColumn();
      const row = { ...orderRow(), invoice_number: null };

      expect(column.cell!(row)).toBe('#5501');
      expect(column.reference!(row)).toEqual({ type: 'invoice', id: 5501 });
    });

    it('keeps readable text and no link target for a pre-invoice-module order', () => {
      const { column } = invoiceColumn();
      const row = { ...orderRow(), invoice_id: null, invoice_number: null };

      expect(column.cell!(row)).toBe('orders.emptyValue');
      expect(fixture.componentInstance.invoiceLabel(row)).toBe('orders.emptyValue');
      // `entityCommands` yields null for a null id, so nothing links to
      // /invoices/null.
      expect(column.reference!(row)).toEqual({ type: 'invoice', id: null });
    });
  });

  /** One vendor per order — the embedded `vendor` summary column. */
  describe('vendor column', () => {
    function vendorColumn() {
      const columns = fixture.componentInstance.columns();
      const index = columns.findIndex((column) => column.key === 'vendor');
      return { columns, index, column: columns[index]! };
    }

    it('sits between the owning tenant and the customer', () => {
      const { columns, index } = vendorColumn();
      expect(columns[index - 1]!.key).toBe('tenant_name');
      expect(columns[index + 1]!.key).toBe('customer');
    });

    it('renders the embedded vendor name and targets the vendor detail route', () => {
      const { column } = vendorColumn();
      const row = orderRow();

      expect(column.header).toBe('orders.columns.vendor');
      expect(column.cell!(row)).toBe('Nile Textiles');
      expect(column.reference!(row)).toEqual({ type: 'vendor', id: 12 });
      expect(fixture.componentInstance.vendorLabel(row)).toBe('Nile Textiles');
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Nile Textiles');
    });

    it('falls back to #id when only the FK arrived', () => {
      const { column } = vendorColumn();
      const row = { ...orderRow(), vendor: null };

      expect(column.cell!(row)).toBe('#12');
      expect(column.reference!(row)).toEqual({ type: 'vendor', id: 12 });
    });

    it('labels a tenant/platform-owned order instead of a dash, with no link target', () => {
      const { column } = vendorColumn();
      const row = { ...orderRow(), vendor_id: null, vendor: null };

      expect(column.cell!(row)).toBe('orders.detail.platformOwned');
      expect(fixture.componentInstance.vendorLabel(row)).toBe('orders.detail.platformOwned');
      // `entityCommands` yields null for a null id, so nothing links to
      // /vendors/null.
      expect(column.reference!(row)).toEqual({ type: 'vendor', id: null });
    });
  });

  /**
   * `DataTableComponent` wraps a referenced cell in `app-entity-link`, which
   * emits the anchor. The cell template used to add a second one, rendering
   * `<a><a>` — invalid HTML, and forbidden by CLAUDE.md.
   */
  describe('referenced cells emit a single anchor', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure();
      signInWith(['orders.show', 'invoices.show', 'vendors.show']);
      fixture = TestBed.createComponent(OrderListComponent);
      fixture.detectChanges();
    });

    it('links the order number once, to the order', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector(
        'td.mat-column-order_number',
      )!;
      const anchors = cell.querySelectorAll('a');

      expect(anchors.length).toBe(1);
      expect(anchors[0]!.getAttribute('href')).toBe('/orders/9001');
      expect(anchors[0]!.textContent).toContain('ORD-2026-000412');
    });

    it('links the invoice cell once, to the invoice', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-invoice')!;
      const anchors = cell.querySelectorAll('a');

      expect(anchors.length).toBe(1);
      expect(anchors[0]!.getAttribute('href')).toBe('/invoices/5501');
    });

    it('links the vendor cell once, to the vendor', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-vendor')!;
      const anchors = cell.querySelectorAll('a');

      expect(anchors.length).toBe(1);
      expect(anchors[0]!.getAttribute('href')).toBe('/vendors/12');
      expect(anchors[0]!.textContent).toContain('Nile Textiles');
    });

    it('keeps the actions eye pointing at the order detail', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-actions')!;
      expect(cell.querySelector('a')!.getAttribute('href')).toBe('/orders/9001');
    });
  });

  describe('embedded in a parent detail page', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure([{ provide: RELATED_LIST_SCOPE, useValue: { tenantId: 4 } }]);
      fixture = TestBed.createComponent(OrderListComponent);
      fixture.detectChanges();
    });

    it('forces the parent scope onto every request', async () => {
      await fixture.whenStable();
      expect(api.listRecords.mock.calls[0]![0].tenantId).toBe(4);
    });

    it('hides the filter control the parent scope pins', () => {
      const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
      expect(keys).not.toContain('tenantId');
      expect(keys).toContain('status');
    });
  });
});

function page<T>(items: readonly T[]) {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 15,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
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
    currency: { id: 1, name: 'Egyptian Pound', code: 'EGP', symbol: 'E£' },
    // 079-multi-vendor-checkout: index eager-loads `invoice`, so a row carries
    // both the FK and the human-readable number.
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
        image_url: null,
      },
      {
        id: 2,
        order_id: 9001,
        variant_id: null,
        product_id: null,
        product_name: 'Gift wrap',
        variant_name: null,
        sku: null,
        unit_price: '10.00',
        unit_discount: '0.00',
        tax_amount: '0.00',
        quantity: 1,
        line_total: '10.00',
        image_url: null,
      },
    ],
  };
}
