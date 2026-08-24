import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { VendorAddressType } from '@domain/enums/vendor-address-type';
import { apiUrl } from '../../../../testing/api-url';
import { VendorAddressesApiService } from './vendor-addresses-api.service';

describe('VendorAddressesApiService', () => {
  let service: VendorAddressesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(VendorAddressesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists vendor addresses with live filters', () => {
    service
      .list({
        page: 2,
        per_page: 25,
        search: 'warehouse',
        vendorId: 7,
        tenantId: 3,
        type: VendorAddressType.WAREHOUSE,
        countryId: 65,
      })
      .subscribe();

    const request = http.expectOne(
      apiUrl(
        '/vendor-addresses?page=2&per_page=25&search=warehouse&vendorId=7&tenantId=3&type=2&countryId=65',
      ),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope());
  });

  it('has no callable export surface', () => {
    expect(service.startExport).toBeUndefined();
    expect(service.exportStatus).toBeUndefined();
    expect(service.downloadExport).toBeUndefined();
    expect(service.downloadSyncExport).toBeUndefined();
  });
});

function pageEnvelope() {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: [],
      pagination: { total: 0, per_page: 25, current_page: 1, last_page: 1, from: null, to: null },
    },
  };
}
