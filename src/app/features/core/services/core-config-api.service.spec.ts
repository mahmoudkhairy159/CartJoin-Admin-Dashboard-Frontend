import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { apiUrl } from '../../../../testing/api-url';
import { CoreConfigApiService } from './core-config-api.service';

describe('CoreConfigApiService', () => {
  let service: CoreConfigApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: { language: () => 'en' } },
      ],
    });
    TestBed.inject(SessionStore).setCredential({
      sessionId: 'reference-fixture',
      token: 'test-token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 120_000,
    });
    service = TestBed.inject(CoreConfigApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('normalizes registry values by type and caches the config map', () => {
    const values: unknown[] = [];

    service.getConfigs().subscribe((configs) => values.push(configs?.['maintenance_mode']?.value));
    service
      .getConfigs()
      .subscribe((configs) => values.push(configs?.['auth_user_otp_ttl_minutes']?.value));

    const request = http.expectOne(apiUrl('/configs'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        maintenance_mode: entry('maintenance_mode', 'boolean', '0'),
        auth_user_otp_ttl_minutes: entry('auth_user_otp_ttl_minutes', 'number', '5'),
      },
    });

    expect(values).toEqual([0, 5]);
  });

  it('saves a sparse patch and invalidates the config cache', () => {
    service.getConfigs().subscribe();
    http.expectOne(apiUrl('/configs')).flush({ success: true, statusCode: 200, data: {} });

    service.saveConfigs({ title_en: 'CartJoin' }).subscribe();
    const save = http.expectOne(apiUrl('/configs'));
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({ title_en: 'CartJoin' });
    save.flush({ success: true, statusCode: 200, message: 'updated' });

    service.getConfigs().subscribe();
    http.expectOne(apiUrl('/configs')).flush({ success: true, statusCode: 200, data: {} });
  });

  it('caches terms by locale and clears those caches after config save', () => {
    service.getTenantTerms('en').subscribe();
    service.getTenantTerms('en').subscribe();
    http.expectOne(apiUrl('/configs/tenant-terms')).flush({
      success: true,
      statusCode: 200,
      data: { privacy_policy: 'p', terms_of_services: 't', cancellation_policy: 'c' },
    });

    service.getTenantTerms('ar').subscribe();
    http.expectOne(apiUrl('/configs/tenant-terms')).flush({
      success: true,
      statusCode: 200,
      data: { privacy_policy: 'س', terms_of_services: 'ش', cancellation_policy: 'ل' },
    });

    service.saveConfigs({ privacy_policy_en: '<p>Updated</p>' }).subscribe();
    http
      .expectOne(apiUrl('/configs'))
      .flush({ success: true, statusCode: 200, message: 'updated' });

    service.getTenantTerms('en').subscribe();
    http.expectOne(apiUrl('/configs/tenant-terms')).flush({
      success: true,
      statusCode: 200,
      data: { privacy_policy: 'p2', terms_of_services: 't', cancellation_policy: 'c' },
    });
  });
});

function entry(key: string, type: 'boolean' | 'number' | 'string' | 'file', value: unknown) {
  return {
    key,
    type,
    value,
    validation: [],
    section: 'general',
    display_name: key,
  };
}
