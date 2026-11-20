import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { PermissionKey } from '@core/authorization/permission-keys';
import { apiUrl } from '../../../../testing/api-url';
import { PermissionsApiService } from './permissions-api.service';

describe('PermissionsApiService', () => {
  let service: PermissionsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: { language: () => "en" } },
      ],
    });

    TestBed.inject(SessionStore).setCredential({
      sessionId: 'reference-fixture',
      token: 'test-token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 120_000,
    });
    service = TestBed.inject(PermissionsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads permissions from the keyed catalogue route sorted by group sort order', () => {
    const results: unknown[] = [];

    service.catalogue().subscribe((value) => results.push(value));

    const request = http.expectOne(apiUrl('/permissions'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        admins: {
          name: 'Admins',
          sort: 20,
          permissions: [{ key: ADMINS_SHOW, name: 'Show admins' }],
        },
        roles: {
          name: 'Roles',
          sort: 10,
          permissions: [{ key: ROLES_SHOW, name: 'Show roles' }, { key: ROLES_DESTROY }],
        },
      },
    });

    expect(results).toEqual([
      [
        {
          slug: 'roles',
          label: 'Roles',
          permissions: [
            { key: ROLES_SHOW, label: 'Show roles' },
            { key: ROLES_DESTROY, label: ROLES_DESTROY },
          ],
        },
        {
          slug: 'admins',
          label: 'Admins',
          permissions: [{ key: ADMINS_SHOW, label: 'Show admins' }],
        },
      ],
    ]);
  });

  it('caches the catalogue for the session', () => {
    const results: unknown[] = [];

    service.catalogue().subscribe((value) => results.push(value));
    http.expectOne(apiUrl('/permissions')).flush({
      success: true,
      statusCode: 200,
      data: {
        roles: {
          name: 'Roles',
          sort: 10,
          permissions: [{ key: ROLES_SHOW, name: 'Show roles' }],
        },
      },
    });

    service.catalogue().subscribe((value) => results.push(value));

    http.expectNone(apiUrl('/permissions'));
    expect(results.length).toBe(2);
  });

  it('clears the cached observable after an error so a later call can retry', () => {
    const errors: unknown[] = [];
    const results: unknown[] = [];

    service.catalogue().subscribe({
      next: (value) => results.push(value),
      error: (error: unknown) => errors.push(error),
    });

    http
      .expectOne(apiUrl('/permissions'))
      .flush(
        { success: false, statusCode: 500, message: 'Server failed' },
        { status: 500, statusText: 'Server Error' },
      );

    service.catalogue().subscribe((value) => results.push(value));

    http.expectOne(apiUrl('/permissions')).flush({
      success: true,
      statusCode: 200,
      data: {
        roles: {
          name: 'Roles',
          sort: 10,
          permissions: [{ key: ROLES_SHOW, name: 'Show roles' }],
        },
      },
    });

    expect(errors.length).toBe(1);
    expect(results).toEqual([
      [
        {
          slug: 'roles',
          label: 'Roles',
          permissions: [{ key: ROLES_SHOW, label: 'Show roles' }],
        },
      ],
    ]);
  });
});

const ADMINS_SHOW = 'admins.show' satisfies PermissionKey;
const ROLES_SHOW = 'roles.show' satisfies PermissionKey;
const ROLES_DESTROY = 'roles.destroy' satisfies PermissionKey;
