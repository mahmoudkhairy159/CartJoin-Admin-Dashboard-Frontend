import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { apiUrl } from '../../../../testing/api-url';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { StorefrontSettingsApiService } from './storefront-settings-api.service';

describe('StorefrontSettingsApiService', () => {
  let service: StorefrontSettingsApiService;
  let http: HttpTestingController;
  const toast = { error: vi.fn(), success: vi.fn(), info: vi.fn() };

  beforeEach(() => {
    toast.error.mockClear();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        // The real error interceptor, so the 403/422/500 assertions below prove
        // the mapped `ApiError` contract end to end rather than a stub of it.
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
      ],
    });

    service = TestBed.inject(StorefrontSettingsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /**
   * The one thing this whole service exists to get right:
   * `StorefrontSettingsController.php:40` reads `request()->query('tenant_id')`.
   * The platform's usual camelCase filter convention does not apply here.
   */
  it('GETs storefront/settings with a snake_case tenant_id carrying the selected id', () => {
    let result: unknown;

    service.show(42).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/storefront/settings'));

    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('tenant_id')).toBe('42');
    expect(request.request.params.get('tenantId')).toBeNull();
    expect(request.request.params.keys()).toEqual(['tenant_id']);

    request.flush({
      success: true,
      statusCode: 200,
      data: {
        announcement_bar_enabled: true,
        announcement_bar_text: 'Free shipping',
        announcement_bar_url: 'https://tenant.example/sale',
        maintenance_mode: false,
        maintenance_message: null,
        cookie_consent_enabled: true,
        footer_copyright_text: '© Acme',
        social_links: [{ platform: 'x', url: 'https://x.example/acme' }],
        custom_css: '.a{color:red}',
        favicon_url: 'https://cdn.example/favicon.ico',
        logo_url: null,
        og_default_image_url: null,
        home_config: { sections: [] },
        updated_at: '2026-09-04T10:00:00+00:00',
      },
    });

    expect(result).toMatchObject({
      announcement_bar_enabled: true,
      maintenance_mode: false,
      cookie_consent_enabled: true,
    });
    // The three flags are real booleans on this resource (`(bool)` casts at
    // StorefrontSettingsResource.php:22,25,27), not 0|1 tinyints.
    expect(typeof (result as { maintenance_mode: unknown }).maintenance_mode).toBe('boolean');
    // `tenant_id` is deliberately omitted from the resource.
    expect((result as Record<string, unknown>)['tenant_id']).toBeUndefined();
  });

  it('never sends X-Tenant-ID — that header belongs to the vendor/storefront guards', () => {
    service.show(7).subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/storefront/settings'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({ success: true, statusCode: 200, data: {} });
  });

  /**
   * No tenant, no request. The endpoint can only 422 without `tenant_id`
   * (controller `:42-48`), and firing anyway would let a stray `0` reach a
   * service that upserts on any positive id.
   */
  it.each([[null], [undefined], [0], [-1], [1.5], [Number.NaN]])(
    'issues no request for tenant id %p and surfaces a 422 ApiError instead',
    (tenantId) => {
      let error: ApiError | undefined;

      service.show(tenantId as number | null | undefined).subscribe({
        error: (received: ApiError) => {
          error = received;
        },
      });

      http.expectNone(() => true);
      expect(error?.statusCode).toBe(422);
      expect(error?.errors?.['tenant_id']?.length).toBe(1);
    },
  );

  it('surfaces the backend 422 for an invalid tenant_id as an ApiError with field errors', () => {
    let error: ApiError | undefined;

    service.show(42).subscribe({
      error: (received: ApiError) => {
        error = received;
      },
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/storefront/settings'))
      .flush(
        {
          success: false,
          statusCode: 422,
          message: 'The tenant id is required.',
          errors: { tenant_id: ['The tenant id is required.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );

    expect(error?.statusCode).toBe(422);
    expect(error?.message).toBe('The tenant id is required.');
    expect(error?.errors?.['tenant_id']).toEqual(['The tenant id is required.']);
  });

  it('surfaces 403 as a permission error rather than a session error', () => {
    let error: ApiError | undefined;

    service.show(42).subscribe({
      error: (received: ApiError) => {
        error = received;
      },
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/storefront/settings'))
      .flush(
        { success: false, statusCode: 403, message: 'Forbidden' },
        { status: 403, statusText: 'Forbidden' },
      );

    expect(error?.statusCode).toBe(403);
    // Toasted, not signed out — hard rule 4.
    expect(toast.error).toHaveBeenCalledWith('errors.forbidden.toast');
  });

  it('surfaces the controller catch-all 500 envelope', () => {
    let error: ApiError | undefined;

    service.show(42).subscribe({
      error: (received: ApiError) => {
        error = received;
      },
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/storefront/settings'))
      .flush(
        { success: false, statusCode: 500, message: 'Something went wrong.' },
        { status: 500, statusText: 'Server Error' },
      );

    expect(error?.statusCode).toBe(500);
    expect(error?.message).toBe('Something went wrong.');
  });

  /** One endpoint, one verb — nothing writable exists on this guard. */
  it('exposes no write, list, export or delete member', () => {
    const surface = Object.getOwnPropertyNames(Object.getPrototypeOf(service) as object).filter(
      (name) => name !== 'constructor',
    );

    expect(surface).toEqual(['show']);
  });
});
