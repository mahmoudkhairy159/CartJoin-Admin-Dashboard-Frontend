import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { apiUrl } from '../../../../testing/api-url';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { FeatureFlag, FeatureFlagPage, FeatureFlagsApiService } from './feature-flags-api.service';

describe('FeatureFlagsApiService', () => {
  let service: FeatureFlagsApiService;
  let http: HttpTestingController;
  const toast = { error: vi.fn(), success: vi.fn(), info: vi.fn() };

  const flag = (overrides: Partial<FeatureFlag> = {}): FeatureFlag => ({
    id: 1,
    key: 'checkout.split_tender',
    display_name: 'Split tender checkout',
    tenant_id: null,
    scope: 'platform',
    is_enabled: false,
    updated_at: '2026-09-04T10:00:00+00:00',
    ...overrides,
  });

  beforeEach(() => {
    toast.error.mockClear();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
      ],
    });

    service = TestBed.inject(FeatureFlagsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests a bounded page and preserves the aggregate sidecar', () => {
    let result: FeatureFlagPage | undefined;
    service.all(2, 10).subscribe((value) => (result = value));

    const request = http.expectOne(apiUrl('/settings/feature-flags?page=2&per_page=10'));
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);

    const pagination = { mode: 'offset', total: 11, per_page: 10, current_page: 2, last_page: 2,
      from: 11, to: 11, next_cursor: null, prev_cursor: null };
    const counts = { enabled: 5, platform: 3, tenant: 8 };
    request.flush({ success: true, statusCode: 200, data: { data: [flag()], pagination, counts } });

    expect(result).toEqual({ items: [flag()], pagination, counts });
  });

  it('PUTs the flag key in the path and sends no tenant_id for a platform-wide flip', () => {
    let result: FeatureFlag | undefined;

    service.update('checkout.split_tender', { is_enabled: true }).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/settings/feature-flags/checkout.split_tender'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ is_enabled: true });
    expect(request.request.body).not.toHaveProperty('tenant_id');

    request.flush({
      success: true,
      statusCode: 200,
      data: flag({ is_enabled: true }),
    });

    expect(result?.is_enabled).toBe(true);
  });

  /** A tenant-scoped flip is the same route with `tenant_id` in the body. */
  it('sends tenant_id when the flip is scoped to one tenant', () => {
    service.update('checkout.split_tender', { is_enabled: false, tenant_id: 7 }).subscribe();

    const request = http.expectOne(apiUrl('/settings/feature-flags/checkout.split_tender'));
    expect(request.request.body).toEqual({ is_enabled: false, tenant_id: 7 });

    request.flush({
      success: true,
      statusCode: 200,
      data: flag({ tenant_id: 7, scope: 'tenant' }),
    });
  });

  it('surfaces an unknown key as a 422 with the field errors attached', () => {
    let error: ApiError | undefined;

    service.update('nope', { is_enabled: true }).subscribe({
      error: (received: ApiError) => {
        error = received;
      },
    });

    http.expectOne(apiUrl('/settings/feature-flags/nope')).flush(
      {
        success: false,
        statusCode: 422,
        message: 'The given data was invalid.',
        errors: { key: ['The selected key is invalid.'] },
      },
      { status: 422, statusText: 'Unprocessable Content' },
    );

    expect(error?.statusCode).toBe(422);
    expect(error?.errors?.['key']).toEqual(['The selected key is invalid.']);
  });

  it('surfaces 403 as a permission error rather than a session error', () => {
    let error: ApiError | undefined;

    service.update('checkout.split_tender', { is_enabled: true }).subscribe({
      error: (received: ApiError) => {
        error = received;
      },
    });

    http
      .expectOne(apiUrl('/settings/feature-flags/checkout.split_tender'))
      .flush(
        { success: false, statusCode: 403, message: 'Forbidden' },
        { status: 403, statusText: 'Forbidden' },
      );

    expect(error?.statusCode).toBe(403);
    expect(toast.error).toHaveBeenCalledWith('errors.forbidden.toast');
  });
});
