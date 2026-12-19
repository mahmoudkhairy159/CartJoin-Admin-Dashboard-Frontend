import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantRole, TenantRoleListItem } from '@domain/models/tenant-role.model';
import { apiUrl } from '../../../../testing/api-url';
import { TenantRolesApiService } from './tenant-roles-api.service';

describe('TenantRolesApiService', () => {
  let service: TenantRolesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TenantRolesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists roles with the verified filters and three-column sort contract', () => {
    let result: Paginated<TenantRoleListItem> | undefined;
    service
      .list({
        page: 2,
        per_page: 25,
        search: 'manager',
        tenantId: 7,
        sort: { field: 'created_at', direction: 'desc' },
      })
      .subscribe((value) => (result = value));

    const request = http.expectOne(
      apiUrl(
        '/tenant-roles?page=2&per_page=25&search=manager&tenantId=7&sortBy=created_at&sortDirection=desc',
      ),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([roleListItem]));
    expect(result?.items[0]?.permission_type).toBe(TenantRolePermissionType.CUSTOM);
  });

  it('drops a sort field outside id/created_at/updated_at even from an untyped caller', () => {
    service.list({ sort: { field: 'name', direction: 'asc' } } as never).subscribe();
    const request = http.expectOne(apiUrl('/tenant-roles'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('loads a tenant-scoped role page from GET tenant-roles/all', () => {
    let result: TenantRoleListItem[] | undefined;
    service.listAll(7, { search: 'support' }).subscribe((value) => (result = value?.items));

    const request = http.expectOne(
      apiUrl('/tenant-roles/all?tenantId=7&search=support&page=1&per_page=20'),
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        data: [roleListItem],
        pagination: { total: [roleListItem].length, per_page: 20, current_page: 1, last_page: 1 },
      },
    });

    expect(result).toEqual([roleListItem]);
    expect(result?.[0]).not.toHaveProperty('permissions');
  });

  it('creates a custom role with create-only tenant_id and a word grant type', () => {
    const payload = service.toCreatePayload({
      tenant_id: 7,
      en: { name: 'Manager', description: 'Manages a tenant' },
      ar: { name: 'مدير', description: null },
      permission_type: TenantRolePermissionType.CUSTOM,
      permissions: ['orders.show'],
    });

    service.create(payload).subscribe();
    const request = http.expectOne(apiUrl('/tenant-roles'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      tenant_id: 7,
      en: { name: 'Manager', description: 'Manages a tenant' },
      ar: { name: 'مدير', description: null },
      permission_type: 'custom',
      permissions: ['orders.show'],
    });
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('omits permissions for an all-permissions payload', () => {
    const payload = service.toCreatePayload({
      tenant_id: 7,
      en: { name: 'Owner', description: null },
      ar: { name: 'مالك', description: null },
      permission_type: TenantRolePermissionType.ALL,
      permissions: ['orders.show'],
    });

    expect(payload.permission_type).toBe('all');
    expect('permissions' in payload).toBe(false);
  });

  it('strips tenant_id on update and sends the grant type as a word', () => {
    const payload = service.toUpdatePayload({
      tenant_id: 99,
      en: { name: 'Manager', description: null },
      ar: { name: 'مدير', description: null },
      permission_type: TenantRolePermissionType.CUSTOM,
      permissions: ['orders.update'],
    });

    service.update(4, payload).subscribe();
    const request = http.expectOne(apiUrl('/tenant-roles/4'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.tenant_id).toBeUndefined();
    expect(request.request.body.permission_type).toBe('custom');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('reads the integer permission_type from the detail response', () => {
    let result: TenantRole | undefined;
    service.show(4).subscribe((value) => (result = value));
    http.expectOne(apiUrl('/tenant-roles/4')).flush({
      success: true,
      statusCode: 200,
      data: roleDetail,
    });
    expect(result?.permission_type).toBe(TenantRolePermissionType.CUSTOM);
  });

  it('has no callable export surface', () => {
    expect(service.startExport).toBeUndefined();
    expect(service.exportStatus).toBeUndefined();
    expect(service.downloadExport).toBeUndefined();
    expect(service.downloadSyncExport).toBeUndefined();
  });
});

const roleListItem: TenantRoleListItem = {
  id: 4,
  name: 'Manager',
  description: null,
  permission_type: TenantRolePermissionType.CUSTOM,
  admins_count: 2,
};

const roleDetail: TenantRole = {
  ...roleListItem,
  permissions: ['orders.show'],
  admins_count: 2,
  created_at: '2026-08-20T10:00:00+00:00',
  updated_at: '2026-08-20T10:00:00+00:00',
  translations: [
    { locale: 'en', name: 'Manager', description: null },
    { locale: 'ar', name: 'مدير', description: null },
  ],
};

function pageEnvelope(items: readonly TenantRoleListItem[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 25,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}
