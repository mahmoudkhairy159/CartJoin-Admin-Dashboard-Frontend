import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ShipmentStatus } from '@domain/enums/shipment-status';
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

  it('renders the embedded tenant name, the only relation guaranteed on show', () => {
    configure('301', of(shipmentRow()));
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Acme');
  });

  /**
   * SHIP-OPEN-2: `showWith()` inherits the `BaseController` default
   * (`['tenant']` only) — `shipping_method`, `vendor`, `events` are typically
   * absent on show even though a list row for the same shipment carries all
   * three. The overview must render the bare id/vendor id fallback and
   * suppress the events tab entirely rather than crash or fake data.
   */
  it('renders conditionally when shipping_method/vendor/events are absent on show', () => {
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

    expect(host.textContent).toContain('#2');
    expect(fixture.componentInstance.tabs().some((tab) => tab.id === 'events')).toBe(false);
    expect(host.querySelector('[data-testid="shipment-detail-tabs"] .events')).toBeNull();
  });

  it('renders the events tab and sorts newest-first when events are present', () => {
    configure(
      '301',
      of(
        shipmentRow({
          events: [
            {
              id: 1,
              shipment_id: 301,
              tenant_id: 4,
              status: ShipmentStatus.PICKED,
              description: null,
              location: null,
              occurred_at: '2026-08-04T10:00:00.000000Z',
              created_at: '2026-08-04T10:00:00.000000Z',
            },
            {
              id: 2,
              shipment_id: 301,
              tenant_id: 4,
              status: ShipmentStatus.IN_TRANSIT,
              description: null,
              location: 'Cairo hub',
              occurred_at: '2026-08-05T10:00:00.000000Z',
              created_at: '2026-08-05T10:00:00.000000Z',
            },
          ],
        }),
      ),
    );

    const events = fixture.componentInstance.events();
    expect(events.length).toBe(2);
    expect(events[0]!.id).toBe(2);
    expect(fixture.componentInstance.tabs().some((tab) => tab.id === 'events')).toBe(true);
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

  /**
   * shipments.md: this surface does **not** share the Orders/Payments 500
   * quirk — `BaseController::handleNotFoundException` maps an unknown id to
   * a clean 404 — so only 404 renders not-found; never a logout.
   */
  it('renders a not-found state for a 404', async () => {
    const error = { statusCode: 404, message: 'Shipment not found.' } as ApiError;
    configure('999999', throwError(() => error));
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.componentInstance.record()).toBeNull();
  });

  it('renders an error state, not not-found, for a 500', async () => {
    const error = { statusCode: 500, message: 'Server error' } as ApiError;
    configure('301', throwError(() => error));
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

  it('renders no amount/money field anywhere', () => {
    configure('301', of(shipmentRow()));
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('shipments.columns.amount');
  });

  it('renders no edit or delete action — read-only surface', () => {
    configure('301', of(shipmentRow()));
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('shipments.actions.edit');
    expect(host.textContent).not.toContain('shipments.actions.delete');
  });
});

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
