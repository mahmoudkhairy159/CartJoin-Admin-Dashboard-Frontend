import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { PermissionKey } from '@core/authorization/permission-keys';
import { Paginated } from '@core/models/paginated.model';
import { Administrator, AdministratorListItem } from '@domain/models/admin.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { Role } from '@domain/models/role.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { apiUrl } from '../../../../testing/api-url';
import { AdminCreatePayload, AdminUpdatePayload } from '../models/admin-payload.model';
import { AdminsApiService } from './admins-api.service';

describe('AdminsApiService', () => {
  let service: AdminsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(AdminsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists admins with the route-file path, verb, and supported query params only', () => {
    let result: Paginated<AdministratorListItem> | undefined;

    service
      .list({ page: 2, per_page: 25, search: 'ops', isActive: 1, roleId: 3, blocked: 0 })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(
      apiUrl('/admins?page=2&per_page=25&search=ops&isActive=1&roleId=3&blocked=0'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([adminListItem]));

    expect(result?.items[0]).toEqual(adminListItem);
  });

  it('omits empty admin filters and preserves numeric zero filters', () => {
    service
      .list({ search: '', isActive: 0, blocked: 0, roleId: undefined, page: 1, per_page: 10 })
      .subscribe();

    const request = http.expectOne(apiUrl('/admins?page=1&per_page=10&isActive=0&blocked=0'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('search')).toBe(false);
    expect(request.request.params.has('roleId')).toBe(false);
    expect(request.request.params.get('isActive')).toBe('0');
    expect(request.request.params.get('blocked')).toBe('0');
    request.flush(pageEnvelope([]));
  });

  it('loads the admin dropdown from the auth-only dropdown route with per_page=100', () => {
    service.listDropdown('ops').subscribe();

    const request = http.expectOne(apiUrl('/admins/list-dropdown?search=ops&per_page=100'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        data: [{ id: 7, name: 'Operations Lead', image_url: 'https://cdn.example.com/a.png' }],
        pagination: pagination(1, 100),
      },
    });
  });

  it('shows an admin by id from the full detail route', () => {
    service.show(7).subscribe();

    const request = http.expectOne(apiUrl('/admins/7'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: adminDetail });
  });

  it('creates an admin with JSON, omits a blank username, and treats message-only success as success', () => {
    let result: Administrator | undefined = 'pending' as unknown as Administrator;

    service.create({ ...createPayload, username: '   ' }).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/admins'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(createPayloadWithoutUsername);
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );

    expect(result).toBeUndefined();
  });

  it('creates an admin with multipart FormData when an image is attached', () => {
    service.create({ ...createPayload, image: file('avatar.png', 'image/png') }).subscribe();

    const request = http.expectOne(apiUrl('/admins'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('image')).toBeInstanceOf(File);
    expect(request.request.body.get('is_active')).toBe('1');
    expect(request.request.body.get('blocked')).toBe('0');
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('updates an admin without an image by PUT JSON and never sends username', () => {
    let result: Administrator | undefined = 'pending' as unknown as Administrator;
    const payloadWithIgnoredUsername: AdminUpdatePayload & { username: string } = {
      ...updatePayload,
      username: 'ignored',
    };

    service.update(7, payloadWithIgnoredUsername).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/admins/7'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(updatePayload);
    expect('username' in request.request.body).toBe(false);
    request.flush({ success: true, statusCode: 200, message: 'updated' });

    expect(result).toBeUndefined();
  });

  it('omits both update password fields when no password change is requested', () => {
    service
      .update(7, { ...updatePayload, password: '', password_confirmation: undefined })
      .subscribe();

    const request = http.expectOne(apiUrl('/admins/7'));
    expect(request.request.method).toBe('PUT');
    expect('password' in request.request.body).toBe(false);
    expect('password_confirmation' in request.request.body).toBe(false);
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('method-spoofs image-carrying updates with POST FormData and _method=PUT', () => {
    const payloadWithIgnoredUsername: AdminUpdatePayload & { username: string } = {
      ...updatePayload,
      username: 'ignored',
      image: file('avatar.svg', 'image/svg+xml'),
    };

    service.update(7, payloadWithIgnoredUsername).subscribe();

    const request = http.expectOne(apiUrl('/admins/7'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('_method')).toBe('PUT');
    expect(request.request.body.get('image')).toBeInstanceOf(File);
    expect(request.request.body.has('username')).toBe(false);
    expect(request.request.body.get('is_active')).toBe('1');
    expect(request.request.body.get('blocked')).toBe('0');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('deletes an admin by id', () => {
    service.destroy(7).subscribe();

    const request = http.expectOne(apiUrl('/admins/7'));
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true, statusCode: 200, message: 'deleted' });
  });

  it('deactivates an admin through a bodyless POST to the idempotent endpoint', () => {
    service.deactivate(7).subscribe();

    const request = http.expectOne(apiUrl('/admins/7/deactivate'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    request.flush({ success: true, statusCode: 200, message: 'deactivated' });
  });

  it('reactivates an admin through a bodyless POST to the idempotent endpoint', () => {
    service.reactivate(7).subscribe();

    const request = http.expectOne(apiUrl('/admins/7/reactivate'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    request.flush({ success: true, statusCode: 200, message: 'reactivated' });
  });

  it('toggles active status through its distinct bodyless POST endpoint', () => {
    service.toggleStatus(7).subscribe();

    const request = http.expectOne(apiUrl('/admins/7/toggle-status'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    request.flush({ success: true, statusCode: 200, message: 'toggled' });
  });
});

const ADMINS_SHOW = 'admins.show' satisfies PermissionKey;

const role: Role = {
  id: 3,
  name: 'Operations',
  description: null,
  permission_type: RolePermissionType.CUSTOM,
  permissions: [ADMINS_SHOW],
  admins_count: 1,
};

const adminListItem: AdministratorListItem = {
  id: 7,
  email: 'ops@platform.com',
  username: 'ops_lead',
  phone: '+201234567890',
  name: 'Operations Lead',
  is_active: 1,
  blocked: 0,
  image_url: 'https://cdn.example.com/admins/7.png',
  created_at: '2026-08-01T09:12:44+00:00',
  updated_at: '2026-08-01T09:12:44+00:00',
  role,
};

const adminDetail: Administrator = {
  ...adminListItem,
  birth_date: '1990-04-02',
  login_attempts: 0,
  last_failed_login_at: null,
  last_login_at: '2026-08-10T09:12:44+00:00',
};

const createPayload: AdminCreatePayload = {
  name: 'Operations Lead',
  username: 'ops_lead',
  email: 'ops@platform.com',
  phone: '+201234567890',
  birth_date: '1990-04-02',
  is_active: 1,
  blocked: 0,
  role_id: 3,
  password: 'Str0ng!Pass',
  password_confirmation: 'Str0ng!Pass',
};

const createPayloadWithoutUsername: Omit<AdminCreatePayload, 'username'> = {
  name: 'Operations Lead',
  email: 'ops@platform.com',
  phone: '+201234567890',
  birth_date: '1990-04-02',
  is_active: 1,
  blocked: 0,
  role_id: 3,
  password: 'Str0ng!Pass',
  password_confirmation: 'Str0ng!Pass',
};

const updatePayload: AdminUpdatePayload = {
  name: 'Operations Lead',
  email: 'ops@platform.com',
  phone: '+201234567890',
  birth_date: '1990-04-02',
  is_active: 1,
  blocked: 0,
  role_id: 3,
};

function pageEnvelope(items: readonly AdministratorListItem[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: pagination(items.length, 25),
    },
  };
}

function pagination(total: number, perPage: number) {
  return {
    total,
    per_page: perPage,
    current_page: 1,
    last_page: 1,
    from: total > 0 ? 1 : null,
    to: total > 0 ? total : null,
  };
}

function file(name: string, type: string): File {
  return new File(['x'], name, { type });
}
