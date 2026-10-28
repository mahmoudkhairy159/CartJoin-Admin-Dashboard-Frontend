import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { User } from '@domain/models/user.model';
import { apiUrl } from '../../../../testing/api-url';
import { USERS_PERMISSIONS } from '../users.permissions';
import { UsersApiService } from './users-api.service';

describe('UsersApiService', () => {
  let service: UsersApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(UsersApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists with the reachable filters and the supported sort params', () => {
    let result: Paginated<User> | undefined;
    service
      .list({
        page: 2,
        per_page: 25,
        search: 'jane',
        tenantId: 7,
        blocked: 0,
        verified: 1,
        sort: { field: 'created_at', direction: 'asc' },
      })
      .subscribe((value) => (result = value));

    const request = http.expectOne(
      apiUrl(
        '/users?page=2&per_page=25&search=jane&tenantId=7&blocked=0&verified=1&sortBy=created_at&sortDirection=asc',
      ),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([user()]));
    expect(result?.items[0]).toEqual(user());
  });

  it('never forwards an isActive param the endpoint cannot reach', () => {
    service.list({ search: 'x' } as never).subscribe();
    const request = http.expectOne(apiUrl('/users?search=x'));
    expect(request.request.params.has('isActive')).toBe(false);
    expect(request.request.params.has('status')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('drops unsupported sort columns from untyped callers', () => {
    service.list({ sort: { field: 'name', direction: 'asc' } } as never).subscribe();
    const request = http.expectOne(apiUrl('/users'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('lists a tenant slice at users/tenant/{tenantId} without tenantId or sort params', () => {
    service.listByTenant(7, { page: 1, per_page: 10, search: 'jane', blocked: 1 }).subscribe();

    // Literal segment before the identifier — not users/{id}/…
    const request = http.expectOne(
      apiUrl('/users/tenant/7?page=1&per_page=10&search=jane&blocked=1'),
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('shows a user detail', () => {
    let result: User | undefined;
    service.show(4).subscribe((value) => (result = value));
    http.expectOne(apiUrl('/users/4')).flush({ success: true, statusCode: 200, data: user() });
    expect(result?.username).toBe('jane_doe');
  });

  it('creates as JSON without an image, omitting a blank username and serializing 0/1 flags', () => {
    service
      .create({
        tenant_id: 7,
        name: 'Jane Shopper',
        phone: '+201234567890',
        password: 'Str0ng!Pass',
        password_confirmation: 'Str0ng!Pass',
        is_active: 1,
        blocked: 0,
        username: '   ',
        email: null,
      })
      .subscribe();

    const request = http.expectOne(apiUrl('/users'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body instanceof FormData).toBe(false);
    expect(request.request.body).toEqual({
      tenant_id: 7,
      name: 'Jane Shopper',
      phone: '+201234567890',
      password: 'Str0ng!Pass',
      password_confirmation: 'Str0ng!Pass',
      is_active: 1,
      blocked: 0,
      // A nullable field with no value rides as JSON null — the requests'
      // `nullable` rule accepts it and `prepareForValidation` only rescues blanks.
      email: null,
    });
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('creates with multipart form data when an image is present', () => {
    service
      .create({
        tenant_id: 7,
        name: 'Jane Shopper',
        phone: '+201234567890',
        password: 'Str0ng!Pass',
        password_confirmation: 'Str0ng!Pass',
        is_active: 1,
        blocked: 0,
        image: new File(['avatar'], 'avatar.png', { type: 'image/png' }),
      })
      .subscribe();

    const request = http.expectOne(apiUrl('/users'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('tenant_id')).toBe('7');
    expect(request.request.body.get('is_active')).toBe('1');
    expect(request.request.body.get('blocked')).toBe('0');
    expect(request.request.body.get('image')).toBeInstanceOf(File);
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('updates without an image as a JSON PUT, never sending username or blank passwords', () => {
    service
      .update(4, {
        tenant_id: 7,
        name: 'Jane Shopper',
        phone: '+201234567891',
        is_active: 0,
        blocked: 1,
        username: 'hacker',
        password: '',
        password_confirmation: '',
      })
      .subscribe();

    const request = http.expectOne(apiUrl('/users/4'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body instanceof FormData).toBe(false);
    expect(request.request.body).toEqual({
      tenant_id: 7,
      name: 'Jane Shopper',
      phone: '+201234567891',
      is_active: 0,
      blocked: 1,
    });
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('updates an image-bearing user through method-spoofed multipart PUT', () => {
    service
      .update(4, {
        tenant_id: 7,
        name: 'Jane Shopper',
        phone: '+201234567890',
        is_active: 1,
        blocked: 0,
        image: new File(['avatar'], 'avatar.png', { type: 'image/png' }),
        password: 'N3w!Passwor',
        password_confirmation: 'N3w!Passwor',
      })
      .subscribe();

    const request = http.expectOne(apiUrl('/users/4'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('_method')).toBe('PUT');
    expect(request.request.body.get('image')).toBeInstanceOf(File);
    expect(request.request.body.get('password')).toBe('N3w!Passwor');
    expect(request.request.body.has('username')).toBe(false);
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('toggles active state over POST (the module declares no PATCH toggle)', () => {
    service.toggleActive(4).subscribe();
    const request = http.expectOne(apiUrl('/users/4/toggle-is-active'));
    expect(request.request.method).toBe('POST');
    request.flush({ success: true, statusCode: 200, message: 'toggled' });
  });

  it('restores an account over POST /users/{id}/restore-account', () => {
    service.restoreAccount(4).subscribe();
    const request = http.expectOne(apiUrl('/users/4/restore-account'));
    expect(request.request.method).toBe('POST');
    request.flush({ success: true, statusCode: 200, message: 'restored' });
  });

  it('deletes over DELETE /users/{id}', () => {
    service.destroy(4).subscribe();
    const request = http.expectOne(apiUrl('/users/4'));
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true, statusCode: 200, message: 'deleted' });
  });

  it('starts an export carrying the filter-method params but no paging or sort', () => {
    let dispatch: unknown;
    service
      .startExport({ search: 'jane', tenantId: 7, blocked: 0, verified: 1, page: 3, per_page: 25 })
      .subscribe((value) => (dispatch = value));

    const request = http.expectOne(
      apiUrl('/users/export?search=jane&tenantId=7&blocked=0&verified=1'),
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.params.has('page')).toBe(false);
    expect(request.request.params.has('sortBy')).toBe(false);
    request.flush(
      {
        success: true,
        statusCode: 202,
        data: { job_id: 'job-1', status: 'QUEUED', estimated_count: 12 },
      },
      { status: 202, statusText: 'Accepted' },
    );
    expect(dispatch).toEqual({ job_id: 'job-1', status: 'QUEUED', estimated_count: 12 });
  });

  it('parses export status responses with enum NAME strings and row counts', () => {
    let status: unknown;
    service.exportStatus('job-1').subscribe((value) => (status = value));
    http.expectOne(apiUrl('/users/export/job-1/status')).flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'job-1',
        status: 'COMPLETED',
        requested_at: '2026-08-24T10:00:00Z',
        completed_at: '2026-08-24T10:00:03Z',
        expires_at: '2026-08-25T10:00:03Z',
        row_count: 12,
      },
    });
    expect(status).toMatchObject({ status: 'COMPLETED', row_count: 12 });
  });

  it('downloads the export workbook as a blob', () => {
    let blob: Blob | undefined;
    service.downloadExport('job-1').subscribe((value) => (blob = value));
    const request = http.expectOne(apiUrl('/users/export/job-1/download'));
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['xlsx']));
    expect(blob).toBeInstanceOf(Blob);
  });

  it('posts imports as multipart with the file field first', () => {
    let dispatch: unknown;
    service
      .startImport({
        file: new File(['rows'], 'users.csv', { type: 'text/csv' }),
        chunk_size: 500,
        override: 1,
      })
      .subscribe((value) => (dispatch = value));

    const request = http.expectOne(apiUrl('/users/import'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('file')).toBeInstanceOf(File);
    expect(request.request.body.get('chunk_size')).toBe('500');
    expect(request.request.body.get('override')).toBe('1');
    request.flush({
      success: true,
      statusCode: 200,
      data: { job_id: 'import-1', file_name: 'users.csv', file_size: '4.00 KB' },
    });
    expect(dispatch).toEqual({ job_id: 'import-1', file_name: 'users.csv', file_size: '4.00 KB' });
  });

  it('dispatches an import validation job and polls its dedicated status route', () => {
    let dispatch: unknown;
    service
      .startImportValidation({ file: new File(['rows'], 'users.csv', { type: 'text/csv' }) })
      .subscribe((value) => (dispatch = value));
    const request = http.expectOne(apiUrl('/users/import/validate'));
    expect(request.request.method).toBe('POST');
    request.flush({
      success: true,
      statusCode: 200,
      data: { job_id: 'preview-1', status: 'QUEUED', file_name: 'users.csv', file_size: '4.00 KB' },
    });
    expect(dispatch).toMatchObject({ job_id: 'preview-1', status: 'QUEUED' });

    let status: unknown;
    service.importValidationStatus('preview-1').subscribe((value) => (status = value));
    http.expectOne(apiUrl('/users/import/validate/preview-1/status')).flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'preview-1',
        status: 'COMPLETED',
        requested_at: '2026-08-24T10:00:00Z',
        completed_at: '2026-08-24T10:00:03Z',
        preview: { total_rows: 10, valid_rows: 8 },
      },
    });
    expect(status).toMatchObject({
      status: 'COMPLETED',
      preview: { total_rows: 10, valid_rows: 8 },
    });
  });

  it('rejects an import file client-side with the 422 shape before any request', () => {
    const rejected: string[] = [];
    service.startImport({ file: new File(['x'], 'users.txt', { type: 'text/plain' }) }).subscribe({
      error: (error: { statusCode: number; errors: Record<string, readonly string[]> }) =>
        rejected.push(error.errors['file']?.[0] ?? ''),
    });
    expect(rejected).toEqual(['invalidExtension']);
    http.expectNone(() => true);
  });

  it('exposes exactly the six permission keys the backend acl defines', () => {
    expect(Object.values(USERS_PERMISSIONS)).toEqual([
      'users.show',
      'users.create',
      'users.update',
      'users.destroy',
      'users.export',
      'users.import',
    ]);
  });
});

function user(): User {
  return {
    id: 4,
    name: 'Jane Shopper',
    username: 'jane_doe',
    phone: '+201234567890',
    email: 'jane@example.com',
    is_active: 1,
    blocked: 0,
    tenant_id: 7,
    deleted_by_user_at: null,
    login_attempts: 0,
    last_failed_login_at: null,
    verified_at: null,
    image_url: null,
    preferable_language: 'en',
    dark_mode: 0,
    registered_from: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-08-01T00:00:00Z',
    last_login_at: null,
    tenant: { id: 7, name: 'Acme', email: 'info@acme.test', image_url: null },
  };
}

function pageEnvelope(items: User[]) {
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
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}
