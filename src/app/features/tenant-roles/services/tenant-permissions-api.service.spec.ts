import { I18nService } from '@core/i18n/i18n.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SessionStore } from '@core/auth/session.store';
import { apiUrl } from '../../../../testing/api-url';
import { TenantPermissionsApiService } from './tenant-permissions-api.service';

describe('TenantPermissionsApiService', () => {
  let service: TenantPermissionsApiService;
  let session: SessionStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: { language: () => "en" } },
      ],
    });
    service = TestBed.inject(TenantPermissionsApiService);
    session = TestBed.inject(SessionStore);
    http = TestBed.inject(HttpTestingController);
    setSession('session-a');
  });

  afterEach(() => http.verify());

  it('loads the auth-only catalogue without any tenant-roles.show grant, preserves opaque keys, and sorts groups', () => {
    const results: unknown[] = [];
    service.catalogue().subscribe((value) => results.push(value));

    const request = http.expectOne(apiUrl('/tenant-permissions'));
    expect(request.request.method).toBe('GET');
    request.flush(catalogueEnvelope());

    expect(results).toEqual([
      [
        {
          slug: 'orders',
          label: 'Orders',
          permissions: [{ key: 'orders.show', label: 'Show orders' }],
        },
        {
          slug: 'banners',
          label: 'Banners',
          permissions: [{ key: 'banners.show', label: 'Show banners' }],
        },
      ],
    ]);
  });

  it('caches the catalogue for the current bearer session', () => {
    service.catalogue().subscribe();
    http.expectOne(apiUrl('/tenant-permissions')).flush(catalogueEnvelope());

    service.catalogue().subscribe();
    http.expectNone(apiUrl('/tenant-permissions'));
  });

  it('does not share the catalogue cache across sessions', () => {
    service.catalogue().subscribe();
    http.expectOne(apiUrl('/tenant-permissions')).flush(catalogueEnvelope());

    setSession('session-b');
    service.catalogue().subscribe();
    http.expectOne(apiUrl('/tenant-permissions')).flush(catalogueEnvelope());
  });

  function setSession(token: string): void {
    session.setCredential({
      token,
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 120_000,
    });
  }
});

function catalogueEnvelope() {
  return {
    success: true,
    statusCode: 200,
    data: {
      banners: {
        name: 'Banners',
        sort: 20,
        permissions: [{ key: 'banners.show', label: 'Show banners' }],
      },
      orders: {
        name: 'Orders',
        sort: 10,
        permissions: [{ key: 'orders.show', name: 'Show orders' }],
      },
    },
  };
}
