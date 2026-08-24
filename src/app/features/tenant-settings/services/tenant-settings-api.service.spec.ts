import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { apiUrl } from '../../../../testing/api-url';
import { TenantSettingsApiService } from './tenant-settings-api.service';

describe('TenantSettingsApiService', () => {
  let service: TenantSettingsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(TenantSettingsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the flat tenant settings detail by tenant id', () => {
    let result: unknown;

    service.show(42).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/settings/tenants/42'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        id: 7,
        tenant_id: 42,
        timezone: 'Africa/Cairo',
        tax_rate: 14,
        currency_id: 3,
        shipping_origin_country_id: 65,
        shipping_origin_state_id: 4,
        shipping_origin_city_id: 210,
        allow_guest_checkout: true,
        vendor_marketplace_enabled: false,
        return_window_days: 14,
        vendor_product_auto_publish: false,
      },
    });

    expect(result).toMatchObject({
      tenant_id: 42,
      timezone: 'Africa/Cairo',
      tax_rate: 14,
      allow_guest_checkout: true,
    });
    expect((result as { settings?: unknown }).settings).toBeUndefined();
  });

  it('updates with PUT and strips tenant_id plus unregistered derived keys', () => {
    let result: unknown = 'pending';

    service
      .update(42, {
        tenant_id: 77,
        timezone: 'UTC',
        currency_id: 3,
        allow_guest_checkout: false,
      } as never)
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(apiUrl('/settings/tenants/42'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      currency_id: 3,
      allow_guest_checkout: false,
    });
    request.flush({ success: true, statusCode: 200, message: 'updated' });

    expect(result).toBeUndefined();
  });

  it('exports and imports JSON snapshots without job polling or file upload', () => {
    service.exportSnapshot(42).subscribe();
    const exportRequest = http.expectOne(apiUrl('/settings/tenants/42/export'));
    expect(exportRequest.request.method).toBe('GET');
    exportRequest.flush({
      success: true,
      statusCode: 200,
      data: { version: 1, source_tenant_id: 42, settings: { return_window_days: 30 } },
    });

    service
      .importSnapshot(42, {
        version: 1,
        settings: { return_window_days: 30, allow_guest_checkout: true },
      })
      .subscribe();
    const replayRequest = http.expectOne(apiUrl('/settings/tenants/42/import'));
    expect(replayRequest.request.method).toBe('POST');
    expect(replayRequest.request.body).toEqual({
      version: 1,
      settings: { return_window_days: 30, allow_guest_checkout: true },
    });
    replayRequest.flush({
      success: true,
      statusCode: 200,
      data: { imported_keys: ['return_window_days', 'allow_guest_checkout'] },
    });

    service.importSnapshot(42, { source_tenant_id: 7 }).subscribe();
    const cloneRequest = http.expectOne(apiUrl('/settings/tenants/42/import'));
    expect(cloneRequest.request.body).toEqual({ source_tenant_id: 7 });
    cloneRequest.flush({
      success: true,
      statusCode: 200,
      data: { imported_keys: ['currency_id'] },
    });
  });
});
