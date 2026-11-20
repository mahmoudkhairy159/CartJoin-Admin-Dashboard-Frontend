import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { apiUrl } from '../../../../testing/api-url';
import { VendorPayoutAccountsApiService } from './vendor-payout-accounts-api.service';

describe('VendorPayoutAccountsApiService', () => {
  let service: VendorPayoutAccountsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(VendorPayoutAccountsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists payout accounts with supported filters', () => {
    service
      .list({ page: 2, per_page: 25, vendorId: 7, tenantId: 3, provider: 'stripe', isVerified: 1 })
      .subscribe();

    const request = http.expectOne(
      apiUrl(
        '/vendor-payout-accounts?page=2&per_page=25&vendorId=7&tenantId=3&provider=stripe&isVerified=1',
      ),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope());
  });

  it('sends the reviewed destination revision and evidence only to the verify route', () => {
    const evidence = { destination_revision: 8, evidence_reference: 'BANK-CASE-42' };
    service.verify(4, evidence).subscribe();
    let request = http.expectOne(apiUrl('/vendor-payout-accounts/4/verify'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(evidence);
    request.flush({ success: true, statusCode: 200, message: 'verified' });

    service.unverify(4).subscribe();
    request = http.expectOne(apiUrl('/vendor-payout-accounts/4/unverify'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    request.flush({ success: true, statusCode: 200, message: 'unverified' });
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
