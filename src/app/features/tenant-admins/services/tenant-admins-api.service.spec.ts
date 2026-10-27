import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import {
  TenantAdmin,
  TenantAdminListItem,
  TenantAdminOption,
} from '@domain/models/tenant-admin.model';
import { TenantRoleListItem } from '@domain/models/tenant-role.model';
import { apiUrl } from '../../../../testing/api-url';
import { TenantAdminsApiService } from './tenant-admins-api.service';

describe('TenantAdminsApiService', () => {
  let service: TenantAdminsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(TenantAdminsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("lists a tenant's administrators at tenant-admins/tenant/{tenantId} (R-106)", () => {
    let result: Paginated<TenantAdminOption> | undefined;

    service.listByTenant(7, { page: 1, per_page: 100, search: 'ali' }).subscribe((value) => {
      result = value;
    });

    // Literal segment before the identifier — not tenant-admins/{id}/…
    const request = http.expectOne(
      apiUrl('/tenant-admins/tenant/7?page=1&per_page=100&search=ali'),
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('tenantId')).toBe(false);
    request.flush(pageEnvelope([adminOption]));

    expect(result?.items[0]).toEqual(adminOption);
  });

  it('lists with all six filters and the supported sort params', () => {
    let result: Paginated<TenantAdminListItem> | undefined;
    service
      .list({
        page: 2,
        per_page: 25,
        search: 'ali',
        tenantId: 7,
        roleId: 3,
        isActive: 1,
        blocked: 0,
        deletedByUser: 1,
        sort: { field: 'updated_at', direction: 'asc' },
      })
      .subscribe((value) => (result = value));

    const request = http.expectOne(
      apiUrl(
        '/tenant-admins?page=2&per_page=25&search=ali&tenantId=7&roleId=3&isActive=1&blocked=0&deletedByUser=1&sortBy=updated_at&sortDirection=asc',
      ),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([adminListItem]));
    expect(result?.items[0]).toEqual(adminListItem);
  });

  it('drops unsupported sort columns from untyped callers', () => {
    service.list({ sort: { field: 'name', direction: 'asc' } } as never).subscribe();
    const request = http.expectOne(apiUrl('/tenant-admins'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('shows a full tenant administrator detail', () => {
    let result: TenantAdmin | undefined;
    service.show(4).subscribe((value) => (result = value));
    http.expectOne(apiUrl('/tenant-admins/4')).flush({
      success: true,
      statusCode: 200,
      data: adminDetail,
    });
    expect(result?.username).toBe('ali');
  });

  it('creates with multipart form data when an avatar is present', () => {
    service
      .create({
        tenant_id: 7,
        role_id: 3,
        name: 'Ali Owner',
        email: 'ali@acme.com',
        phone: '+201234567890',
        password: 'Str0ng!Pass',
        password_confirmation: 'Str0ng!Pass',
        is_active: 1,
        blocked: 0,
        image: new File(['avatar'], 'avatar.png', { type: 'image/png' }),
        address: { address: '12 Main St', type: 1 },
      })
      .subscribe();

    const request = http.expectOne(apiUrl('/tenant-admins'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('tenant_id')).toBe('7');
    expect(request.request.body.get('is_active')).toBe('1');
    expect(request.request.body.get('blocked')).toBe('0');
    expect(request.request.body.get('address[address]')).toBe('12 Main St');
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('updates an image-bearing admin through method-spoofed multipart PUT', () => {
    service
      .update(4, {
        tenant_id: 7,
        role_id: 3,
        name: 'Ali Owner',
        email: 'ali@acme.com',
        phone: '+201234567890',
        image: new File(['avatar'], 'avatar.svg', { type: 'image/svg+xml' }),
        password: '',
        password_confirmation: '',
      })
      .subscribe();

    const request = http.expectOne(apiUrl('/tenant-admins/4'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('_method')).toBe('PUT');
    expect(request.request.body.has('password')).toBe(false);
    expect(request.request.body.has('password_confirmation')).toBe(false);
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('deactivates through POST tenant-admins/{id}/deactivate', () => {
    service.deactivate(4).subscribe();
    const request = http.expectOne(apiUrl('/tenant-admins/4/deactivate'));
    expect(request.request.method).toBe('POST');
    request.flush({ success: true, statusCode: 200, message: 'deactivated' });
  });

  it('restores through POST tenant-admins/{id}/restore-account', () => {
    service.restoreAccount(4).subscribe();
    const request = http.expectOne(apiUrl('/tenant-admins/4/restore-account'));
    expect(request.request.method).toBe('POST');
    request.flush({ success: true, statusCode: 200, message: 'restored' });
  });

  it('has no callable export or import surface (D-004)', () => {
    expect(service.startExport).toBeUndefined();
    expect(service.exportStatus).toBeUndefined();
    expect(service.downloadExport).toBeUndefined();
    expect(service.startImport).toBeUndefined();
    expect(service.startImportValidation).toBeUndefined();
    expect(service.importValidationStatus).toBeUndefined();
  });
});

const adminOption: TenantAdminOption = {
  id: 4,
  name: 'Ali Owner',
  email: 'ali@acme.com',
  image_url: null,
};

const role: TenantRoleListItem = {
  id: 3,
  name: 'Manager',
  description: null,
  permission_type: TenantRolePermissionType.CUSTOM,
  admins_count: 1,
};

const adminListItem: TenantAdminListItem = {
  id: 4,
  tenant_id: 7,
  role_id: 3,
  name: 'Ali Owner',
  email: 'ali@acme.com',
  image_url: null,
  is_active: 1,
  blocked: 0,
  is_owner: 1,
  deleted_by_user_at: null,
  created_at: '2026-08-20T10:00:00+00:00',
  updated_at: '2026-08-20T10:00:00+00:00',
  role,
  tenant: {
    id: 7,
    code: 'ACME',
    type: TenantTypeEnum.RETAILER,
    is_active: 1,
    email: 'ops@acme.test',
    phone: '+201000000000',
    image_url: null,
    name: 'Acme',
    slug: 'acme',
    created_at: '2026-01-01T00:00:00+00:00',
    updated_at: '2026-08-20T10:00:00+00:00',
  },
};

const adminDetail: TenantAdmin = {
  ...adminListItem,
  username: 'ali',
  phone: '+201234567890',
  birth_date: '1990-04-02',
  email_verified_at: null,
  phone_verified_at: null,
  deleted_by_user_at: null,
  last_login_at: null,
  last_failed_login_at: null,
  login_attempts: 0,
  created_at: '2026-08-20T10:00:00+00:00',
  updated_at: '2026-08-20T10:00:00+00:00',
  address: null,
  role,
  created_by: { id: 1, name: 'Platform Admin', type: 'admin' },
  updated_by: null,
};

function pageEnvelope(items: readonly TenantAdminOption[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 100,
        current_page: 1,
        last_page: 1,
        from: items.length > 0 ? 1 : null,
        to: items.length > 0 ? items.length : null,
      },
    },
  };
}
