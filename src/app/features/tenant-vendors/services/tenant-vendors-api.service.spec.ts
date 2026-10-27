import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { apiUrl } from '../../../../testing/api-url';
import { TenantVendorsApiService } from './tenant-vendors-api.service';

describe('TenantVendorsApiService', () => {
  let service: TenantVendorsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TenantVendorsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists associations with the verified filters and default sort columns', () => {
    service
      .list({
        page: 2,
        per_page: 25,
        search: 'acme',
        status: TenantVendorStatus.PENDING,
        tenantId: 3,
        vendorId: 7,
        sort: { field: 'created_at', direction: 'desc' },
      })
      .subscribe();

    const request = http.expectOne(
      apiUrl(
        '/tenant-vendors?page=2&per_page=25&search=acme&status=1&tenantId=3&vendorId=7&sortBy=created_at&sortDirection=desc',
      ),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope());
  });

  it('creates an onboarding association without status', () => {
    service
      .create({
        tenant_id: 3,
        vendor_id: 7,
        commission_percentage: '12.50',
        notes: 'Needs review',
      })
      .subscribe();

    const request = http.expectOne(apiUrl('/tenant-vendors'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      tenant_id: 3,
      vendor_id: 7,
      commission_percentage: '12.50',
      notes: 'Needs review',
    });
    expect(request.request.body.status).toBeUndefined();
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('posts notes-only status transition bodies to the dedicated routes', () => {
    service.approve(4, { notes: 'ok' }).subscribe();
    let request = http.expectOne(apiUrl('/tenant-vendors/4/approve'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ notes: 'ok' });
    request.flush({ success: true, statusCode: 200, message: 'approved' });

    service.suspend(4).subscribe();
    request = http.expectOne(apiUrl('/tenant-vendors/4/suspend'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ notes: null });
    request.flush({ success: true, statusCode: 200, message: 'suspended' });

    service.reject(4, { notes: 'bad docs' }).subscribe();
    request = http.expectOne(apiUrl('/tenant-vendors/4/reject'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ notes: 'bad docs' });
    request.flush({ success: true, statusCode: 200, message: 'rejected' });

    service.markPending(4).subscribe();
    request = http.expectOne(apiUrl('/tenant-vendors/4/pending'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ notes: null });
    request.flush({ success: true, statusCode: 200, message: 'pending' });
  });

  it('updates commission through the action route', () => {
    service.updateCommission(4, { commission_percentage: '9.25' }).subscribe();

    const request = http.expectOne(apiUrl('/tenant-vendors/4/commission'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ commission_percentage: '9.25' });
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('has no generic update/delete/export surface', () => {
    expect(service.update).toBeUndefined();
    expect(service.destroy).toBeUndefined();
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
