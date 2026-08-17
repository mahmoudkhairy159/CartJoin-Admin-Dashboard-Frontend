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
      providers: [provideHttpClient(), provideHttpClientTesting()],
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
});

const ADMINS_SHOW = 'admins.show' satisfies PermissionKey;
const ROLES_SHOW = 'roles.show' satisfies PermissionKey;
const ROLES_DESTROY = 'roles.destroy' satisfies PermissionKey;
