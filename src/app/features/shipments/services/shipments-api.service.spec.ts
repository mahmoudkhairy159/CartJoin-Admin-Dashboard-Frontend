import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { ShipmentStatus } from '@domain/enums/shipment-status';
import { Shipment } from '@domain/models/shipment.model';
import { apiUrl } from '../../../../testing/api-url';
import { ShipmentsApiService } from './shipments-api.service';

describe('ShipmentsApiService', () => {
  let service: ShipmentsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(ShipmentsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on /shipments defaulting to page 1 and per_page 10', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/shipments?page=1&per_page=10'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([]));
  });

  it('sends exactly the filters that survive the whitelist — search, status, tenantId', () => {
    let result: Paginated<Shipment> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'Aramex',
        tenantId: 4,
        status: ShipmentStatus.IN_TRANSIT,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/shipments'));
    const params = request.request.params;
    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('search')).toBe('Aramex');
    expect(params.get('tenantId')).toBe('4');
    expect(params.get('status')).toBe('5');

    request.flush(pageEnvelope([shipmentRow()]));
    expect(result?.items[0]?.carrier).toBe('Aramex');
  });

  /**
   * `orderId`/`vendorId` are whitelisted by `ShipmentController::indexFilters()`
   * since 2026-09-11 (SHIP-OPEN-4 closed); `dateRange` still has no control.
   */
  it('sends orderId and vendorId scopes, never dateRange', () => {
    service.listRecords({ tenantId: 4, orderId: 9, vendorId: 52 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/shipments'));
    expect(request.request.params.get('orderId')).toBe('9');
    expect(request.request.params.get('vendorId')).toBe('52');
    expect(request.request.params.has('dateRange[0]')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('forwards a sort on the default allowlist as sortBy/sortDirection', () => {
    service.listRecords({ sort: { field: 'created_at', direction: 'desc' } }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/shipments'));
    expect(request.request.params.get('sortBy')).toBe('created_at');
    expect(request.request.params.get('sortDirection')).toBe('desc');
    request.flush(pageEnvelope([]));
  });

  it('drops a sort field outside the allowlist', () => {
    service.listRecords({ sort: { field: 'carrier', direction: 'asc' } }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/shipments'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never attaches X-Tenant-ID — cross-tenant scoping is ?tenantId= only', () => {
    service.listRecords({ tenantId: 4 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/shipments'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope([]));

    service.show(301).subscribe();
    const show = http.expectOne(apiUrl('/shipments/301'));
    expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
    show.flush({ success: true, statusCode: 200, data: shipmentRow() });
  });

  it('shows on /shipments/{id}', () => {
    let result: Shipment | undefined;
    service.show(301).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/shipments/301'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: shipmentRow() });

    expect(result?.id).toBe(301);
  });

  /**
   * `CrudApiService` provides generic mutators for every feature, but no
   * create/update/destroy/export **endpoint** exists on this admin surface
   * (`Modules/Shipping/routes/admin-api.php` declares only the two `GET`
   * routes above) — the contract is enforced by never calling them from the
   * UI, not by the class shape.
   */
  it('never calls a mutator endpoint from listRecords or show', () => {
    service.listRecords().subscribe();
    http.expectOne((candidate) => candidate.url === apiUrl('/shipments')).flush(pageEnvelope([]));

    service.show(301).subscribe();
    http
      .expectOne(apiUrl('/shipments/301'))
      .flush({ success: true, statusCode: 200, data: shipmentRow() });
  });
});

function pageEnvelope(items: readonly Shipment[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 10,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}

function shipmentRow(): Shipment {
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
    events: [],
    created_at: '2026-08-04T18:40:11.000000Z',
    updated_at: '2026-08-05T09:12:00.000000Z',
  };
}
