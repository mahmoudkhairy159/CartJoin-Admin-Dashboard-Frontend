import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { apiUrl } from '../../../../testing/api-url';
import { VendorAdminsApiService } from './vendor-admins-api.service';

describe('VendorAdminsApiService', () => {
  let service: VendorAdminsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(VendorAdminsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists vendor admins with supported filters only', () => {
    service
      .list({
        page: 2,
        per_page: 25,
        search: 'ali',
        vendorId: 7,
        roleId: 3,
        isActive: 1,
        isOwner: 0,
      })
      .subscribe();

    const request = http.expectOne(
      apiUrl(
        '/vendor-admins?page=2&per_page=25&search=ali&vendorId=7&roleId=3&isActive=1&isOwner=0',
      ),
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.params.has('blocked')).toBe(false);
    request.flush(pageEnvelope());
  });

  it('lists admins for a fixed vendor through the literal vendor segment', () => {
    service.listByVendor(7, { roleId: 3, isOwner: 1 }).subscribe();

    const request = http.expectOne(apiUrl('/vendor-admins/vendor/7?roleId=3&isOwner=1'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('vendorId')).toBe(false);
    request.flush(pageEnvelope());
  });

  it('toggles active with PUT', () => {
    service.toggleActive(4).subscribe();

    const request = http.expectOne(apiUrl('/vendor-admins/4/toggle-is-active'));
    expect(request.request.method).toBe('PUT');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('starts a queued export with the current vendor and role filters', async () => {
    const result = firstValueFrom(service.startExport({ vendorId: 7, roleId: 3 }));
    const request = http.expectOne(apiUrl('/vendor-admins/export?vendorId=7&roleId=3'));
    expect(request.request.method).toBe('POST');
    const dispatch = { job_id: 'job-7', status: 'QUEUED', estimated_count: 12 };
    request.flush({ success: true, statusCode: 200, data: dispatch });
    await expect(result).resolves.toEqual(dispatch);
  });

  it('keeps unavailable import and synchronous export helpers out of the UI contract', () => {
    expect(service.startImport).toBeUndefined();
    expect(service.startImportValidation).toBeUndefined();
    expect(service.importValidationStatus).toBeUndefined();
    expect(service.downloadSyncExport).toBeUndefined();
  });

  it('creates with a JSON body — this model has no file field, so never multipart', () => {
    service.create(createPayload).subscribe();

    const request = http.expectOne(apiUrl('/vendor-admins'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).not.toBeInstanceOf(FormData);
    expect(request.request.body.vendor_id).toBe(7);
    expect(request.request.body).not.toHaveProperty('tenant_id');
    request.flush({ success: true, statusCode: 200, message: 'created' });
  });

  it('sends a null role_id, which the nullable column accepts', () => {
    service.create({ ...createPayload, role_id: null }).subscribe();

    const request = http.expectOne(apiUrl('/vendor-admins'));
    expect(request.request.body.role_id).toBeNull();
    request.flush({ success: true, statusCode: 200, message: 'created' });
  });

  it('updates with PUT and re-sends vendor_id, which the server re-correlates', () => {
    service.update(4, createPayload).subscribe();

    const request = http.expectOne(apiUrl('/vendor-admins/4'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.vendor_id).toBe(7);
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('omits both password fields on update when neither was filled in', () => {
    const {
      password: _password,
      password_confirmation: _confirmation,
      ...withoutPassword
    } = createPayload;
    service.update(4, withoutPassword).subscribe();

    const request = http.expectOne(apiUrl('/vendor-admins/4'));
    expect(request.request.body).not.toHaveProperty('password');
    expect(request.request.body).not.toHaveProperty('password_confirmation');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('sends both password fields together once one of them is filled in', () => {
    service
      .update(4, { ...createPayload, password: 'Str0ng!pass', password_confirmation: '' })
      .subscribe();

    const request = http.expectOne(apiUrl('/vendor-admins/4'));
    expect(request.request.body.password).toBe('Str0ng!pass');
    expect(request.request.body.password_confirmation).toBe('');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('sends nested profile and address blocks as JSON objects', () => {
    service
      .create({
        ...createPayload,
        profile: { bio: 'Runs the storefront' },
        address: { address: '1 Market St' },
      })
      .subscribe();

    const request = http.expectOne(apiUrl('/vendor-admins'));
    expect(request.request.body.profile).toEqual({ bio: 'Runs the storefront' });
    expect(request.request.body.address).toEqual({ address: '1 Market St' });
    request.flush({ success: true, statusCode: 200, message: 'created' });
  });

  it('restores a self-deleted account with POST, not the toggle', () => {
    service.restoreAccount(4).subscribe();

    const request = http.expectOne(apiUrl('/vendor-admins/4/restore-account'));
    expect(request.request.method).toBe('POST');
    request.flush({ success: true, statusCode: 200, message: 'restored' });
  });

  it('deletes with DELETE and resolves a message-only envelope', async () => {
    const result = firstValueFrom(service.destroy(4));

    const request = http.expectOne(apiUrl('/vendor-admins/4'));
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true, statusCode: 200, message: 'deleted' });

    await expect(result).resolves.toBeUndefined();
  });

  it('exposes no list-dropdown call, because the module declares no such route', () => {
    // `listDropdown` is inherited, but nothing in this feature may call it —
    // the middleware names it while no route or controller method exists.
    service.list().subscribe();
    http.expectOne(apiUrl('/vendor-admins')).flush(pageEnvelope());
    http.expectNone(apiUrl('/vendor-admins/list-dropdown?per_page=100'));
  });

  it('omits undefined filters instead of sending empty query params', () => {
    service.list({ page: 1 }).subscribe();

    const request = http.expectOne(apiUrl('/vendor-admins?page=1'));
    ['search', 'vendorId', 'roleId', 'isActive', 'isOwner'].forEach((key) =>
      expect(request.request.params.has(key)).toBe(false),
    );
    request.flush(pageEnvelope());
  });

  it('never sends a sort parameter, which this index does not support', () => {
    service.list({ page: 1, search: 'ali' }).subscribe();

    const request = http.expectOne(apiUrl('/vendor-admins?page=1&search=ali'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope());
  });

  it('never attaches a tenant header on any vendor-admin request', () => {
    service.list().subscribe();

    const request = http.expectOne(apiUrl('/vendor-admins'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope());
  });
});

const createPayload = {
  vendor_id: 7,
  role_id: 2,
  name: 'Sam Vendor',
  email: 'sam@acme.com',
  password: 'Str0ng!pass',
  password_confirmation: 'Str0ng!pass',
  is_active: 1 as const,
  is_owner: 0 as const,
};

function pageEnvelope() {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: [],
      pagination: { total: 0, per_page: 25, current_page: 1, last_page: 1, from: null, to: null },
    },
  };
}
