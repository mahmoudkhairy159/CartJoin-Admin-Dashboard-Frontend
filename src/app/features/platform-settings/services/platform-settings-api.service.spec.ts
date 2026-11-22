import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { apiUrl } from '../../../../testing/api-url';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import {
  PlatformSettingFormEntry,
  PlatformSettingsApiService,
} from './platform-settings-api.service';

describe('PlatformSettingsApiService', () => {
  let service: PlatformSettingsApiService;
  let http: HttpTestingController;
  const toast = { error: vi.fn(), success: vi.fn(), info: vi.fn() };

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

    service = TestBed.inject(PlatformSettingsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('round-trips the revision header without changing the settings body', () => {
    const captureRevision = vi.fn();
    service.all(captureRevision).subscribe();
    http
      .expectOne(apiUrl('/settings/platform'))
      .flush(
        { success: true, statusCode: 200, data: [] },
        { headers: { 'X-Settings-Revision': '7' } },
      );
    expect(captureRevision).toHaveBeenCalledWith('7');

    const patch = { default_return_window_days: 12 };
    service.update(patch, '7').subscribe();
    const request = http.expectOne(apiUrl('/settings/platform'));
    expect(request.request.headers.get('X-Settings-Revision')).toBe('7');
    expect(request.request.body).toEqual(patch);
    request.flush({ success: true, statusCode: 200 });
  });

  it('keeps encrypted values blank and derives status from old and new responses', () => {
    let result: readonly PlatformSettingFormEntry[] | undefined;
    service.all().subscribe((value) => {
      result = value;
    });

    const secret = {
      type: 'string',
      section: 'payments',
      display_name: 'Shared secret',
      is_encrypted: true,
      value: '********',
    };
    http.expectOne(apiUrl('/settings/platform')).flush({
      success: true,
      statusCode: 200,
      data: [
        { ...secret, key: 'legacy' },
        { ...secret, key: 'invalid', is_configured: false, secret_status: 'replacement_required' },
      ],
    });

    expect(result?.map(({ value, secretStatus }) => [value, secretStatus])).toEqual([
      [null, 'configured'],
      [null, 'replacement_required'],
    ]);
  });

  it('GETs settings/platform with no query parameters and no X-Tenant-ID', () => {
    let result: readonly PlatformSettingFormEntry[] | undefined;

    service.all().subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/settings/platform'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.keys()).toEqual([]);
    // Hard rule 2 — that header belongs to the vendor and storefront guards.
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);

    request.flush({
      success: true,
      statusCode: 200,
      data: [
        {
          key: 'platform.name',
          type: 'string',
          section: 'general',
          display_name: 'Platform name',
          is_encrypted: false,
          value: 'Acme',
        },
      ],
    });

    expect(result).toEqual([
      {
        key: 'platform.name',
        type: 'string',
        section: 'general',
        display_name: 'Platform name',
        is_encrypted: false,
        validation: [],
        value: 'Acme',
      },
    ]);
  });

  /**
   * The registry hands booleans back in whichever shape the underlying cast
   * produced. The form only ever binds `0 | 1`, so every truthy spelling has to
   * land on the same tinyint — otherwise a checkbox reads as unchecked purely
   * because the backend said `"1"` instead of `true`.
   */
  it.each([
    [true, 1],
    [1, 1],
    ['1', 1],
    [false, 0],
    [0, 0],
    ['0', 0],
    [null, 0],
  ])('normalizes the boolean value %p to the tinyint %p', (value, expected) => {
    let result: readonly PlatformSettingFormEntry[] | undefined;

    service.all().subscribe((entries) => {
      result = entries;
    });

    http.expectOne(apiUrl('/settings/platform')).flush({
      success: true,
      statusCode: 200,
      data: [
        {
          key: 'platform.maintenance',
          type: 'boolean',
          section: 'general',
          display_name: 'Maintenance',
          is_encrypted: false,
          value,
        },
      ],
    });

    expect(result?.[0]?.value).toBe(expected);
  });

  it('keeps an unparseable number as null rather than surfacing NaN to the form', () => {
    let result: readonly PlatformSettingFormEntry[] | undefined;

    service.all().subscribe((entries) => {
      result = entries;
    });

    http.expectOne(apiUrl('/settings/platform')).flush({
      success: true,
      statusCode: 200,
      data: [
        {
          key: 'platform.limit',
          type: 'number',
          section: 'general',
          display_name: 'Limit',
          is_encrypted: false,
          value: 'not-a-number',
        },
      ],
    });

    expect(result?.[0]?.value).toBeNull();
  });

  it('returns an empty list when the endpoint sends no data at all', () => {
    let result: readonly PlatformSettingFormEntry[] | undefined;

    service.all().subscribe((entries) => {
      result = entries;
    });

    http.expectOne(apiUrl('/settings/platform')).flush({
      success: true,
      statusCode: 200,
      data: null,
    });

    expect(result).toEqual([]);
  });

  it('PUTs the patch body verbatim — the backend validates keys from its registry', () => {
    service.update({ 'platform.name': 'Acme', 'platform.maintenance': 1 }).subscribe();

    const request = http.expectOne(apiUrl('/settings/platform'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      'platform.name': 'Acme',
      'platform.maintenance': 1,
    });

    request.flush({ success: true, statusCode: 200, data: null });
  });

  it('surfaces the per-key 422 so the form can map errors onto their fields', () => {
    let error: ApiError | undefined;

    service.update({ 'platform.unknown': 'x' }).subscribe({
      error: (received: ApiError) => {
        error = received;
      },
    });

    http.expectOne(apiUrl('/settings/platform')).flush(
      {
        success: false,
        statusCode: 422,
        message: 'The given data was invalid.',
        errors: { 'platform.unknown': ['The selected key is invalid.'] },
      },
      { status: 422, statusText: 'Unprocessable Content' },
    );

    expect(error?.statusCode).toBe(422);
    expect(error?.errors?.['platform.unknown']).toEqual(['The selected key is invalid.']);
  });

  it('surfaces 403 as a permission error, toasted rather than signed out', () => {
    let error: ApiError | undefined;

    service.update({ 'platform.name': 'Acme' }).subscribe({
      error: (received: ApiError) => {
        error = received;
      },
    });

    http
      .expectOne(apiUrl('/settings/platform'))
      .flush(
        { success: false, statusCode: 403, message: 'Forbidden' },
        { status: 403, statusText: 'Forbidden' },
      );

    expect(error?.statusCode).toBe(403);
    expect(toast.error).toHaveBeenCalledWith('errors.forbidden.toast');
  });
});
