import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { PermissionKey } from '@core/authorization/permission-keys';
import { Paginated } from '@core/models/paginated.model';
import { Role } from '@domain/models/role.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { apiUrl } from '../../../../testing/api-url';
import { RolesApiService } from './roles-api.service';

describe('RolesApiService', () => {
  let service: RolesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(RolesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists roles with the route-file path, verb, and supported query params only', () => {
    let result: Paginated<Role> | undefined;

    service.list({ page: 2, per_page: 25, search: 'manager' }).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/roles?page=2&per_page=25&search=manager'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        data: [
          {
            id: 4,
            name: 'Catalog Manager',
            description: null,
            permission_type: RolePermissionType.CUSTOM,
            permissions: [CATALOG_PRODUCTS_SHOW],
            admins_count: 1,
          },
        ],
        pagination: {
          total: 1,
          per_page: 25,
          current_page: 2,
          last_page: 2,
          from: 26,
          to: 26,
        },
      },
    });

    expect(result?.items[0]?.permission_type).toBe(RolePermissionType.CUSTOM);
  });

  it('omits an empty role search query', () => {
    service.list({ search: '' }).subscribe();

    const request = http.expectOne(apiUrl('/roles'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('search')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('loads the role dropdown from the auth-only dropdown route with per_page=100', () => {
    service.listDropdown('admin').subscribe();

    const request = http.expectOne(apiUrl('/roles/list-dropdown?search=admin&per_page=100'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        data: [{ id: 2, name: 'Catalog Manager' }],
        pagination: {
          total: 1,
          per_page: 100,
          current_page: 1,
          last_page: 1,
          from: 1,
          to: 1,
        },
      },
    });
  });

  it('loads the auth-only role list route', () => {
    service.listAll().subscribe();

    const request = http.expectOne(apiUrl('/roles/list?page=1&per_page=20'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: [
        {
          id: 2,
          name: 'Catalog Manager',
          description: null,
          permission_type: RolePermissionType.CUSTOM,
          permissions: [ROLES_SHOW],
          admins_count: 1,
        },
      ],
    });
  });

  it('shows a role by id', () => {
    service.show(2).subscribe();

    const request = http.expectOne(apiUrl('/roles/2'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        id: 2,
        name: 'Catalog Manager',
        description: null,
        permission_type: RolePermissionType.CUSTOM,
        permissions: [ROLES_SHOW],
        translations: [],
      },
    });
  });

  it('creates a custom role with string permission_type and treats message-only success as success', () => {
    let result: Role | undefined = 'pending' as unknown as Role;
    const payload = service.toRolePayload({
      en: { name: 'Catalog Manager', description: 'Manages catalog' },
      ar: { name: 'مدير الكتالوج', description: null },
      permission_type: RolePermissionType.CUSTOM,
      permissions: [ROLES_SHOW],
    });

    service.create(payload).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/roles'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      en: { name: 'Catalog Manager', description: 'Manages catalog' },
      ar: { name: 'مدير الكتالوج', description: null },
      permission_type: 'custom',
      permissions: [ROLES_SHOW],
    });
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );

    expect(result).toBeUndefined();
  });

  it('omits permissions entirely for an all-permissions role payload', () => {
    const payload = service.toRolePayload({
      en: { name: 'All Manager', description: null },
      ar: { name: 'مدير كامل', description: null },
      permission_type: RolePermissionType.ALL,
      permissions: [ROLES_SHOW],
    });

    expect(payload.permission_type).toBe('all');
    expect('permissions' in payload).toBe(false);
  });

  it('updates a role with PUT and treats message-only success as success', () => {
    let result: Role | undefined = 'pending' as unknown as Role;
    const payload = service.toRolePayload({
      en: { name: 'Catalog Manager', description: null },
      ar: { name: 'مدير الكتالوج', description: null },
      permission_type: RolePermissionType.CUSTOM,
      permissions: [ROLES_SHOW],
    });

    service.update(2, payload).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/roles/2'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.permission_type).toBe('custom');
    request.flush({ success: true, statusCode: 200, message: 'updated' });

    expect(result).toBeUndefined();
  });

  it('deletes a role by id', () => {
    service.destroy(2).subscribe();

    const request = http.expectOne(apiUrl('/roles/2'));
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true, statusCode: 200, message: 'deleted' });
  });
});

function pageEnvelope(items: readonly Role[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 10,
        current_page: 1,
        last_page: 1,
        from: null,
        to: null,
      },
    },
  };
}

const ROLES_SHOW = 'roles.show' satisfies PermissionKey;
const CATALOG_PRODUCTS_SHOW = 'catalog.products.show' satisfies PermissionKey;
