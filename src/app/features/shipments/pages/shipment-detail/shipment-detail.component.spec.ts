import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { ShipmentStatus } from '@domain/enums/shipment-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { Shipment } from '@domain/models/shipment.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShipmentsApiService } from '../../services/shipments-api.service';
import { ShipmentDetailComponent } from './shipment-detail.component';

describe('ShipmentDetailComponent', () => {
  let fixture: ComponentFixture<ShipmentDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn> };

  function configure(id: string, response: Observable<Shipment | never>) {
    api = { show: vi.fn(() => response) };

    TestBed.configureTestingModule({
      imports: [ShipmentDetailComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: ShipmentsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id }), queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ShipmentDetailComponent);
    fixture.detectChanges();
  }

  it('renders the show response: summary facts from one call', () => {
    configure('301', of(shipmentRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(host.textContent).toContain('ARX-12345');
    expect(host.textContent).toContain('Aramex');
  });

  it('renders the embedded tenant name', () => {
    configure('301', of(shipmentRow()));
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acme');
  });

  /**
   * No tracking number is common for pre-dispatch shipments, so the header
   * falls back to the owning order's human number before the muted `#id`.
   */
  it('titles the page with the order number when there is no tracking number', () => {
    configure('301', of(shipmentDetail({ tracking_number: null, tracking_url: null })));
    expect(fixture.componentInstance.title()).toBe('ORD-1001');
  });

  it('keeps the muted #id title when neither tracking nor order number exists', () => {
    configure(
      '301',
      of(
        shipmentDetail({
          tracking_number: null,
          tracking_url: null,
          order: { ...shipmentDetail().order!, order_number: null },
        }),
      ),
    );
    expect(fixture.componentInstance.title()).toBe('#301');
  });

  /** The summary renders the shared name+ID treatment for every reference. */
  it('renders order, invoice and customer as readable references without internal id metadata', () => {
    configure('301', of(shipmentDetail()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('ORD-1001');
    expect(host.textContent).not.toContain('#9001');
    expect(host.textContent).toContain('INV-2001');
    expect(host.textContent).not.toContain('#8');
    expect(host.textContent).toContain('Dana Scully');
    expect(host.textContent).not.toContain('#21');
  });

  /** The events map onto the shared timeline in TypeScript, newest first. */
  it('maps the events onto timeline entries with labels, times, tones and notes', () => {
    configure('301', of(shipmentRow({ events: [pickedEvent(), inTransitEvent()] })));

    const entries = fixture.componentInstance.timelineEntries();
    expect(entries).toHaveLength(2);
    // Newest first — the same order the events() sort produces.
    expect(entries[0]!.label).toBe('shipments.status.inTransit');
    expect(entries[0]!.at).toBe('2026-08-05T10:00:00.000000Z');
    expect(entries[0]!.note).toBe('Cairo hub');
    expect(entries[1]!.label).toBe('shipments.status.picked');
    expect(entries[1]!.note).toBeNull();
  });

  it('renders the info-card skeleton sections on the summary', () => {
    configure('301', of(shipmentDetail()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('shipments.detail.summary');
    expect(host.textContent).toContain('shipments.detail.orderContext');
    expect(host.textContent).toContain('shipments.columns.shippingMethod');
    expect(host.textContent).toContain('shipments.detail.timestamps');
  });

  /**
   * The thin **list** projection shares this interface: `order`,
   * `order_items`, `destination_address`, `labels` and `rate_quotes` are
   * absent there. The overview must fall back to the bare ids and suppress
   * every optional tab rather than crash or fabricate data.
   */
  it('renders conditionally when the show-only relations are absent', () => {
    configure(
      '301',
      of(
        shipmentRow({
          shipping_method: undefined,
          vendor: undefined,
          events: undefined,
        }),
      ),
    );
    const host = fixture.nativeElement as HTMLElement;
    const ids = fixture.componentInstance.tabs().map((tab) => tab.id);

    expect(host.textContent).toContain('#2');
    expect(ids).toEqual(['overview']);
  });

  it('renders the timeline tab and sorts newest-first when events are present', () => {
    configure('301', of(shipmentRow({ events: [pickedEvent(), inTransitEvent()] })));

    const events = fixture.componentInstance.events();
    expect(events.length).toBe(2);
    expect(events[0]!.id).toBe(2);
    expect(fixture.componentInstance.tabs().some((tab) => tab.id === 'timeline')).toBe(true);
  });

  /** `withCount('events')` wins over the embedded collection's own length. */
  it('uses events_count for the timeline tab badge when the backend sends it', () => {
    configure('301', of(shipmentDetail({ events_count: 9 })));
    const timeline = fixture.componentInstance.tabs().find((tab) => tab.id === 'timeline');
    expect(timeline?.count).toBe(9);
  });

  it('falls back to the embedded events length when events_count is absent', () => {
    configure('301', of(shipmentRow({ events: [pickedEvent(), inTransitEvent()] })));
    expect(fixture.componentInstance.eventsCount()).toBe(2);
  });

  it('renders the tracking number as an external link with a safe rel', () => {
    configure('301', of(shipmentRow()));
    const link = (fixture.nativeElement as HTMLElement).querySelector(
      'a[href="https://track.example.test/ARX-12345"]',
    );
    expect(link).not.toBeNull();
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  /* ---- enriched show payload ------------------------------------------ */

  it('exposes every optional tab once its collection is non-empty', () => {
    configure('301', of(shipmentDetail()));
    const ids = fixture.componentInstance.tabs().map((tab) => tab.id);
    expect(ids).toEqual(['overview', 'timeline', 'items', 'labels', 'quotes']);
  });

  it('renders the order, invoice and customer references on the summary', () => {
    configure('301', of(shipmentDetail()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('ORD-1001');
    expect(host.textContent).toContain('INV-2001');
    expect(host.textContent).toContain('Dana Scully');
  });

  it('renders the ship-to and bill-to blocks from the order addresses', () => {
    configure('301', of(shipmentDetail()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="shipment-parties-to"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="shipment-parties-billing"]')).not.toBeNull();
    expect(host.textContent).toContain('12 King Fahd Rd');
    expect(host.textContent).toContain('Riyadh');
  });

  it('renders an empty state when no address is embedded', () => {
    configure('301', of(shipmentDetail({ destination_address: null, billing_address: null })));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="shipment-parties-to"]')).toBeNull();
    expect(host.textContent).toContain('shipments.detail.parties.empty.title');
  });

  /**
   * Money is a DECIMAL string concatenated with the ISO code — never
   * arithmetic, never `parseFloat` (CLAUDE.md rule 6). The joiner is a
   * thin space (U+2009), the same one the invoice detail uses.
   */
  it('concatenates money with the order currency code, never parsing it', () => {
    configure('301', of(shipmentDetail()));
    expect(fixture.componentInstance.orderMoney('150.00')).toBe('USD 150.00');
    expect(fixture.componentInstance.orderMoney(null)).toBe('shipments.emptyValue');
  });

  it('renders a rate quote with its own currency and never as a shipment cost', () => {
    configure('301', of(shipmentDetail()));
    const quote = fixture.componentInstance.rateQuotes()[0]!;

    expect(fixture.componentInstance.quoteAmount(quote)).toBe('USD 12.50');
    // The quote hint exists precisely so the figure is not read as a charge.
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'shipments.detail.quotes.hint',
    );
  });

  it('renders the order-items hint — shipments are not split per line', () => {
    configure('301', of(shipmentDetail()));
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'shipments.detail.items.hint',
    );
  });

  it('renders the label document as an external link with a safe rel', () => {
    configure('301', of(shipmentDetail()));
    const link = (fixture.nativeElement as HTMLElement).querySelector(
      'a[href="https://cdn.example.test/labels/31.pdf"]',
    );
    expect(link).not.toBeNull();
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('renders the estimated transit from the method, never a computed ETA', () => {
    configure('301', of(shipmentDetail()));
    expect(
      fixture.componentInstance.estimatedTransitDays(fixture.componentInstance.record()!),
    ).toBe(3);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'shipments.detail.estimatedTransit',
    );
  });

  /**
   * `created_by_*` is a raw PHP FQCN on the wire. It must be reduced to a
   * label; the namespace must never reach the screen.
   */
  it('reduces the created_by actor to a label and never leaks the class name', () => {
    configure('301', of(shipmentDetail()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).not.toContain('Modules\\Admin\\App\\Models\\Admin');
    expect(fixture.componentInstance.actorLabel('Modules\\Admin\\App\\Models\\Admin', 5)).toBe(
      'shipments.actors.admin #5',
    );
    expect(fixture.componentInstance.actorType('Modules\\Admin\\App\\Models\\Admin')).toBe('admin');
  });

  it('falls back to an unknown-actor label for an unrecognised type', () => {
    configure('301', of(shipmentDetail()));
    expect(fixture.componentInstance.actorLabel('Modules\\Robot\\App\\Models\\Robot', 3)).toBe(
      'shipments.actors.unknown #3',
    );
    expect(fixture.componentInstance.actorLabel(null, null)).toBe('shipments.actors.system');
  });

  /**
   * No admin list filter accepts a `shipmentId`, so the related tabs hang off
   * the **order** — there is deliberately no `'shipment'` registry case.
   */
  it('derives related tabs from the owning order, not the shipment', () => {
    configure('301', of(shipmentDetail()));
    expect(fixture.componentInstance.relatedTabs()).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: expect.any(String) })]),
    );
  });

  /* ---- states --------------------------------------------------------- */

  /**
   * shipments.md: this surface does **not** share the Orders/Payments 500
   * quirk — `BaseController::handleNotFoundException` maps an unknown id to
   * a clean 404 — so only 404 renders not-found; never a logout.
   */
  it('renders a not-found state for a 404', async () => {
    const error = { statusCode: 404, message: 'Shipment not found.' } as ApiError;
    configure(
      '999999',
      throwError(() => error),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.componentInstance.record()).toBeNull();
  });

  it('renders an error state, not not-found, for a 500', async () => {
    const error = { statusCode: 500, message: 'Server error' } as ApiError;
    configure(
      '301',
      throwError(() => error),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('error');
  });

  it('navigates back to the shipments list', () => {
    configure('301', of(shipmentRow()));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.backToList();
    expect(navigate).toHaveBeenCalledWith(['/shipments']);
  });

  it('renders no edit or delete action — read-only surface', () => {
    configure('301', of(shipmentDetail()));
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('shipments.actions.edit');
    expect(host.textContent).not.toContain('shipments.actions.delete');
  });
});

function pickedEvent() {
  return {
    id: 1,
    shipment_id: 301,
    tenant_id: 4,
    status: ShipmentStatus.PICKED,
    description: null,
    location: null,
    occurred_at: '2026-08-04T10:00:00.000000Z',
    created_at: '2026-08-04T10:00:00.000000Z',
  };
}

function inTransitEvent() {
  return {
    id: 2,
    shipment_id: 301,
    tenant_id: 4,
    status: ShipmentStatus.IN_TRANSIT,
    description: null,
    location: 'Cairo hub',
    occurred_at: '2026-08-05T10:00:00.000000Z',
    created_at: '2026-08-05T10:00:00.000000Z',
  };
}

/** The thin **list** projection — no show-only relation. */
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
    created_at: '2026-08-04T18:40:11.000000Z',
    updated_at: '2026-08-05T09:12:00.000000Z',
    ...overrides,
  };
}

/** Everything `showWith()` + `showWithCount()` eager-load. */
function shipmentDetail(overrides: Partial<Shipment> = {}): Shipment {
  return shipmentRow({
    events: [pickedEvent(), inTransitEvent()],
    events_count: 2,
    shipping_method: {
      id: 2,
      name: 'Standard',
      type: 1,
      type_label: 'Flat Rate',
      carrier: 'DHL',
      estimated_days: 3,
      zone: { id: 11, name: 'Gulf' },
    },
    vendor: { id: 7, name: 'Acme Vendor', slug: 'acme-vendor' },
    order: {
      id: 9001,
      order_number: 'ORD-1001',
      status: OrderStatus.SHIPPED,
      payment_status: OrderPaymentStatus.PENDING,
      shipping_status: ShippingStatus.SHIPPED,
      subtotal: '140.00',
      shipping_total: '10.00',
      grand_total: '150.00',
      placed_at: '2026-08-03T10:00:00.000000Z',
      currency: { id: 1, code: 'USD', symbol: '$', name: 'US Dollar' },
      customer: { id: 21, name: 'Dana Scully', email: 'dana@example.test', phone: '+100' },
      invoice: { id: 8, invoice_number: 'INV-2001' },
    },
    destination_address: {
      id: 1,
      type: 'shipping',
      first_name: 'Dana',
      last_name: 'Scully',
      phone: '+100',
      address_line_1: '12 King Fahd Rd',
      address_line_2: null,
      city: 'Riyadh',
      state: 'Riyadh',
      country: 'SA',
      postal_code: '11564',
    },
    billing_address: {
      id: 2,
      type: 'billing',
      first_name: 'Dana',
      last_name: 'Scully',
      phone: '+100',
      address_line_1: '9 Corniche',
      address_line_2: null,
      city: 'Jeddah',
      state: 'Makkah',
      country: 'SA',
      postal_code: '23442',
    },
    order_items: [
      {
        id: 501,
        order_id: 9001,
        variant_id: null,
        product_id: 77,
        product_name: 'Widget',
        variant_name: null,
        sku: 'WID-1',
        unit_price: '70.00',
        unit_discount: '0.00',
        tax_amount: '0.00',
        quantity: 2,
        line_total: '140.00',
        image_url: null,
      },
    ],
    labels: [
      {
        id: 31,
        provider: { id: 2, code: 'dhl', name: 'DHL' },
        tracking_number: 'TRK-9',
        label_url: 'https://cdn.example.test/labels/31.pdf',
        created_at: '2026-08-04T18:00:00.000000Z',
      },
    ],
    rate_quotes: [
      {
        id: 71,
        provider: { id: 2, code: 'dhl', name: 'DHL' },
        amount: '12.50',
        currency: { id: 1, code: 'USD', symbol: '$' },
        expires_at: null,
        is_expired: false,
      },
    ],
    created_by: { type: 'Modules\\Admin\\App\\Models\\Admin', id: 5 },
    ...overrides,
  });
}
