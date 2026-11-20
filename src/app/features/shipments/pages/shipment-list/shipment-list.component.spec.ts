import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ShipmentStatus } from '@domain/enums/shipment-status';
import { Shipment } from '@domain/models/shipment.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShipmentsApiService } from '../../services/shipments-api.service';
import { ShipmentListComponent } from './shipment-list.component';

describe('ShipmentListComponent', () => {
  let fixture: ComponentFixture<ShipmentListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };

  function configure(providers: unknown[] = []) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = { listRecords: vi.fn(() => of(page([shipmentRow()]))) };

    return TestBed.configureTestingModule({
      imports: [ShipmentListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ShipmentsApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(pageDropdown([{ id: 4, name: 'Acme' }])) },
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
    fixture = TestBed.createComponent(ShipmentListComponent);
    fixture.detectChanges();
  });

  it('round-trips the URL query through the list request', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  it('declares the server-honoured page size (10) and the default sortable allowlist', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([10, 25, 50]);
    expect(fixture.componentInstance.sortableColumns).toEqual(['id', 'created_at', 'updated_at']);
    expect(
      fixture.componentInstance.sortDefinition().options.map((option) => option.value),
    ).toEqual(['id', 'created_at', 'updated_at']);
  });

  it('exposes the attention, tenant, and status filters supported by the API', () => {
    expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
      'attentionOnly',
      'tenantId',
      'status',
    ]);
  });

  it('renders no create control — read-only surface', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-shipment"]')).toBeNull();
    expect(host.textContent).not.toContain('shipments.actions.create');
  });

  it('resolves the owning tenant name from the embedded relation, not TenantLookup', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acme');
  });

  it('renders the carrier, a tracking link and a view action', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Aramex');
    expect(host.textContent).toContain('ARX-12345');
    const trackingLink = host.querySelector('a[href="https://track.example.test/ARX-12345"]');
    expect(trackingLink).not.toBeNull();
    expect(trackingLink?.getAttribute('target')).toBe('_blank');
    expect(trackingLink?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(host.querySelector('.tagus-mat-table--compact')).not.toBeNull();
    expect(host.querySelector('.shipment-list__view-action')).not.toBeNull();
  });

  it('links the detail route for a row', () => {
    expect(fixture.componentInstance.detailLink(shipmentRow())).toEqual(['/shipments', 301]);
  });

  /** No money/amount column — Shipments carries no monetary field anywhere. */
  it('never renders an amount column', () => {
    expect(fixture.componentInstance.columns().some((column) => column.key === 'amount')).toBe(
      false,
    );
  });

  it('emits a sort change through applySort', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.applySort({ field: 'created_at', direction: 'desc' });
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { sortBy: 'created_at', sortDirection: 'desc', page: 1 },
      }),
    );
  });

  /**
   * The "Tenant", "Order" and "Vendor" columns reference distinct entities.
   * Each `app-data-table` cell wraps in exactly one `app-entity-link` — a
   * cell template must never add a second anchor (CLAUDE.md: no nested
   * anchors).
   */
  describe('referenced cells emit a single anchor', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure();
      signInWith(['shipments.show', 'orders.show', 'tenants.show', 'vendors.show']);
      fixture = TestBed.createComponent(ShipmentListComponent);
      fixture.detectChanges();
    });

    it('links the order cell once, to the order, with the order number alone', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-order_id')!;
      const anchors = cell.querySelectorAll('a');

      expect(anchors.length).toBe(1);
      expect(anchors[0]!.getAttribute('href')).toBe('/orders/9001');
      // The shared readable name treatment: readable number, muted `#id`.
      expect(anchors[0]!.textContent).toContain('ORD-9001');
      expect(anchors[0]!.textContent).not.toContain('#9001');
    });

    it('links the tenant cell once, to the tenant, with the embedded name', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector(
        'td.mat-column-tenant_name',
      )!;
      const anchors = cell.querySelectorAll('a');

      expect(anchors.length).toBe(1);
      expect(anchors[0]!.getAttribute('href')).toBe('/tenants/4');
      expect(anchors[0]!.textContent).toContain('Acme');
    });

    it('links the vendor cell once, to the vendor, with the embedded name alone', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-vendor_id')!;
      const anchors = cell.querySelectorAll('a');

      expect(anchors.length).toBe(1);
      expect(anchors[0]!.getAttribute('href')).toBe('/vendors/7');
      expect(anchors[0]!.textContent).toContain('Acme Vendor');
      expect(anchors[0]!.textContent).not.toContain('#7');
    });

    it('keeps the actions eye pointing at the shipment detail', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-actions')!;
      expect(cell.querySelector('a')!.getAttribute('href')).toBe('/shipments/301');
    });

    /** A stale payload without the `order` embed degrades to the muted `#id`. */
    it('falls back to the muted #id when the order embed is absent', async () => {
      TestBed.resetTestingModule();
      await configure();
      signInWith(['shipments.show', 'orders.show', 'tenants.show', 'vendors.show']);
      api.listRecords.mockReturnValue(of(page([shipmentRow({ order: undefined })])));
      fixture = TestBed.createComponent(ShipmentListComponent);
      fixture.detectChanges();

      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-order_id')!;
      expect(cell.querySelectorAll('a').length).toBe(1);
      expect(cell.textContent).toContain('#9001');
      expect(cell.textContent).not.toContain('ORD-');
    });
  });

  /** A null `vendor_id` (tenant-fulfilled shipment) renders no link. */
  it('renders a dash, not a link, when vendor_id is null', () => {
    TestBed.resetTestingModule();
    return configure().then(() => {
      api.listRecords.mockReturnValue(of(page([shipmentRow({ vendor_id: null, vendor: null })])));
      fixture = TestBed.createComponent(ShipmentListComponent);
      fixture.detectChanges();

      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-vendor_id')!;
      expect(cell.querySelectorAll('a').length).toBe(0);
      expect(cell.textContent).toContain('shipments.emptyValue');
    });
  });

  /** `RELATED_LIST_SCOPE` fixes the parent scope and hides its own filter control. */
  describe('embedded as a related tab', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure([{ provide: RELATED_LIST_SCOPE, useValue: { tenantId: 4 } }]);
      fixture = TestBed.createComponent(ShipmentListComponent);
      fixture.detectChanges();
    });

    it('sends the fixed scope on every fetch', async () => {
      await fixture.whenStable();
      expect(api.listRecords.mock.calls[0]![0].tenantId).toBe(4);
    });

    it('hides the tenant filter control since the scope is immutable', () => {
      expect(
        fixture.componentInstance.filterDefinitions().some((filter) => filter.key === 'tenantId'),
      ).toBe(false);
    });
  });
});

function page(items: readonly Shipment[]) {
  return {
    items,
    pagination: { total: items.length, per_page: 10, current_page: 1, last_page: 1 },
  };
}

function pageDropdown(options: readonly { id: number; name: string }[]) {
  return {
    items: options,
    pagination: { total: options.length, per_page: 100, current_page: 1, last_page: 1 },
  };
}

function shipmentRow(overrides: Partial<Shipment> = {}): Shipment {
  return {
    id: 301,
    tenant_id: 4,
    order_id: 9001,
    vendor_id: 7,
    status: ShipmentStatus.IN_TRANSIT,
    status_label: 'shipping::app.shipments.status.in-transit',
    carrier: 'Aramex',
    tracking_number: 'ARX-12345',
    tracking_url: 'https://track.example.test/ARX-12345',
    shipping_method_id: 2,
    shipped_at: '2026-08-04T18:40:11.000000Z',
    delivered_at: null,
    tenant: { id: 4, name: 'Acme' },
    shipping_method: { id: 2, name: 'Standard', type: 1, type_label: 'Flat Rate' },
    vendor: { id: 7, name: 'Acme Vendor' },
    // `indexWith('order')` enriches list rows with the readable number.
    order: {
      id: 9001,
      order_number: 'ORD-9001',
      status: null,
      payment_status: null,
      shipping_status: null,
      subtotal: '140.00',
      shipping_total: '10.00',
      grand_total: '150.00',
      placed_at: null,
    },
    events: [],
    created_at: '2026-08-04T18:40:11.000000Z',
    updated_at: '2026-08-05T09:12:00.000000Z',
    ...overrides,
  };
}
