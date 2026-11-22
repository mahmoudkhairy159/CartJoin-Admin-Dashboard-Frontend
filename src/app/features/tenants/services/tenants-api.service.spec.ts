import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { Tenant, TenantListItem } from '@domain/models/tenant.model';
import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { WeekDayValues } from '@domain/enums/week-day';
import { ExportJobDispatch, ExportJobStatusResponse } from '@domain/models/export-job.model';
import { apiUrl } from '../../../../testing/api-url';
import {
  ImportTenantsPayload,
  TenantCreatePayload,
  TenantUpdatePayload,
} from '../models/tenant-payload.model';
import { TenantsApiService } from './tenants-api.service';

describe('TenantsApiService', () => {
  let service: TenantsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(TenantsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists tenants with the route-file path, verb, and supported query params only', () => {
    let result: Paginated<TenantListItem> | undefined;

    service
      .list({ page: 2, per_page: 25, search: 'acme', type: TenantTypeEnum.WHOLESALER, isActive: 1 })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(
      apiUrl('/tenants?page=2&per_page=25&search=acme&type=2&isActive=1'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([tenantListItem]));

    expect(result?.items[0]).toEqual(tenantListItem);
  });

  it('omits empty tenant filters and preserves numeric zero filters', () => {
    service.list({ search: '', isActive: 0, type: undefined, page: 1, per_page: 10 }).subscribe();

    const request = http.expectOne(apiUrl('/tenants?page=1&per_page=10&isActive=0'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('search')).toBe(false);
    expect(request.request.params.has('type')).toBe(false);
    expect(request.request.params.get('isActive')).toBe('0');
    request.flush(pageEnvelope([]));
  });

  it('never sends sortBy or sortDirection on the list request', () => {
    // Even a query carrying sort state from the shared URL parser must not
    // reach the wire — the tenants index has no sort parameter (A-001).
    service.list({ page: 1, sort: { field: 'created_at', direction: 'desc' } }).subscribe();

    const request = http.expectOne(apiUrl('/tenants?page=1'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('loads the tenant dropdown from the auth-only dropdown route with per_page=100', () => {
    service.listDropdown('acme').subscribe();

    const request = http.expectOne(apiUrl('/tenants/list-dropdown?search=acme&per_page=100'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        data: [{ id: 7, name: 'Acme Storefront', image_url: null }],
        pagination: pagination(1, 100),
      },
    });
  });

  it('loads the tenant dropdown scoped to approved tenant-vendors for a vendor', () => {
    service.listApprovedForVendorDropdown(7, 'acme').subscribe();

    const request = http.expectOne(
      apiUrl('/tenants/list-dropdown?search=acme&per_page=100&vendorId=7'),
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        data: [{ id: 7, name: 'Acme Storefront', image_url: null }],
        pagination: pagination(1, 100),
      },
    });
  });

  it('shows a tenant by id from the full detail route', () => {
    service.show(7).subscribe();

    const request = http.expectOne(apiUrl('/tenants/7'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: tenantDetail });
  });

  it('creates a tenant with JSON and treats message-only success as success', () => {
    let result: Tenant | undefined = 'pending' as unknown as Tenant;

    service.create(createPayload).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/tenants'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(createPayload);
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );

    expect(result).toBeUndefined();
  });

  it('omits a blank code and blank email on create', () => {
    service.create({ ...createPayload, code: '   ', email: '' }).subscribe();

    const request = http.expectOne(apiUrl('/tenants'));
    expect(request.request.method).toBe('POST');
    expect('code' in request.request.body).toBe(false);
    expect('email' in request.request.body).toBe(false);
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('creates a tenant with multipart FormData when a logo is attached', () => {
    service.create({ ...createPayload, image: file('logo.png', 'image/png') }).subscribe();

    const request = http.expectOne(apiUrl('/tenants'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('image')).toBeInstanceOf(File);
    expect(request.request.body.get('is_active')).toBe('1');
    expect(request.request.body.get('type')).toBe('1');
    expect(request.request.body.get('en[name]')).toBe(createPayload.en.name);
    expect(request.request.body.get('ar[name]')).toBe(createPayload.ar.name);
    expect(request.request.body.get('en')).toBeNull();
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('updates a tenant without a logo by PUT JSON and strips a stale code', () => {
    let result: Tenant | undefined = 'pending' as unknown as Tenant;
    const payloadWithStaleCode: TenantUpdatePayload & { code: string } = {
      ...updatePayload,
      code: 'stale-code',
    };

    service.update(7, payloadWithStaleCode).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/tenants/7'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(updatePayload);
    expect('code' in request.request.body).toBe(false);
    expect('is_active' in request.request.body).toBe(false);
    request.flush({ success: true, statusCode: 200, message: 'updated' });

    expect(result).toBeUndefined();
  });

  it('method-spoofs logo-carrying updates with POST FormData and _method=PUT', () => {
    const payloadWithStaleCode: TenantUpdatePayload & { code: string } = {
      ...updatePayload,
      code: 'stale-code',
      image: file('logo.svg', 'image/svg+xml'),
    };

    service.update(7, payloadWithStaleCode).subscribe();

    const request = http.expectOne(apiUrl('/tenants/7'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('_method')).toBe('PUT');
    expect(request.request.body.get('image')).toBeInstanceOf(File);
    expect(request.request.body.has('code')).toBe(false);
    expect(request.request.body.has('is_active')).toBe(false);
    expect(request.request.body.get('en[name]')).toBe(updatePayload.en.name);
    expect(request.request.body.get('ar[name]')).toBe(updatePayload.ar.name);
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('deletes a tenant by id', () => {
    service.destroy(7).subscribe();

    const request = http.expectOne(apiUrl('/tenants/7'));
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true, statusCode: 200, message: 'deleted' });
  });

  it('toggles active state through a bodyless PUT, not PATCH and not POST', () => {
    service.toggleActive(7).subscribe();

    const request = http.expectOne(apiUrl('/tenants/7/toggle-is-active'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toBeNull();
    request.flush({ success: true, statusCode: 200, message: 'toggled' });
  });

  it('starts an async export with the current list filters as query params', () => {
    let result: ExportJobDispatch | undefined;

    service
      .startExport({ search: 'acme', type: TenantTypeEnum.RETAILER, isActive: 0 })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(apiUrl('/tenants/export?search=acme&type=1&isActive=0'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    request.flush({
      success: true,
      statusCode: 202,
      data: {
        job_id: 'tenant-export-job-1',
        status: 'QUEUED',
        estimated_count: 12,
      },
    });

    expect(result).toEqual({
      job_id: 'tenant-export-job-1',
      status: 'QUEUED',
      estimated_count: 12,
    });
  });

  it('loads export status and accepts status enum name strings', () => {
    let result: ExportJobStatusResponse | undefined;

    service.exportStatus('tenant-export-job-1').subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/tenants/export/tenant-export-job-1/status'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'tenant-export-job-1',
        status: 'COMPLETED',
        requested_at: '2026-08-17T10:00:00+00:00',
        completed_at: '2026-08-17T10:00:05+00:00',
        expires_at: '2026-08-18T10:00:05+00:00',
        row_count: 12,
      },
    });

    expect(result?.status).toBe('COMPLETED');
    expect(result?.row_count).toBe(12);
  });

  it('downloads an export as a raw blob from the download route', () => {
    let result: Blob | undefined;

    service.downloadExport('tenant-export-job-1').subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/tenants/export/tenant-export-job-1/download'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');

    const blob = new Blob(['xlsx']);
    request.flush(blob);

    expect(result).toBe(blob);
  });

  it('rejects int-backed export job statuses from the wire', () => {
    let receivedError: Error | undefined;

    service.exportStatus('tenant-export-job-1').subscribe({
      error: (error: Error) => {
        receivedError = error;
      },
    });

    const request = http.expectOne(apiUrl('/tenants/export/tenant-export-job-1/status'));
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'tenant-export-job-1',
        status: 3,
        requested_at: '2026-08-17T10:00:00+00:00',
        completed_at: '2026-08-17T10:00:05+00:00',
      },
    });

    expect(receivedError?.message).toContain('Invalid export job status');
  });

  it('surfaces the zero-match export 400 as an error so no polling can start', () => {
    let receivedError: { status?: number; error?: { message?: string } } | undefined;

    service.startExport({ search: 'missing' }).subscribe({
      error: (error) => {
        receivedError = error;
      },
    });

    const request = http.expectOne(apiUrl('/tenants/export?search=missing'));
    request.flush(
      { success: false, statusCode: 400, message: 'tenant::app.export.no_tenants_found' },
      { status: 400, statusText: 'Bad Request' },
    );

    // No job was dispatched, so there is no job id to poll; the caller's
    // failure path renders the message instead. (The spec TestBed registers
    // no interceptors, so the raw HttpErrorResponse surfaces here with the
    // backend body intact — production maps it to an ApiError.)
    expect(receivedError?.status).toBe(400);
    expect(receivedError?.error?.message).toBe('tenant::app.export.no_tenants_found');
    http.verify();
  });

  it('starts the real import as multipart FormData and reports background acceptance', () => {
    let result: { job_id?: string; file_name?: string } | undefined;

    service.startImport(importPayload).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/tenants/import'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('file')).toBe(importPayload.file);
    expect(request.request.body.get('chunk_size')).toBe('250');
    expect(request.request.body.get('override')).toBe('0');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'tenant-import-job-1',
        file_name: 'tenants.csv',
        file_size: '18 KB',
      },
    });

    expect(result).toEqual({
      job_id: 'tenant-import-job-1',
      file_name: 'tenants.csv',
      file_size: '18 KB',
    });
  });

  it('starts import validation as multipart FormData', () => {
    let result: { status?: string } | undefined;

    service.startImportValidation(importPayload).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/tenants/import/validate'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('file')).toBe(importPayload.file);
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'tenant-preview-job-1',
        status: 'QUEUED',
        file_name: 'tenants.csv',
        file_size: '18 KB',
      },
    });

    expect(result?.status).toBe('QUEUED');
  });

  it('loads import validation status with a defensive preview', () => {
    let result: { preview?: unknown } | undefined;

    service.importValidationStatus('tenant-preview-job-1').subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/tenants/import/validate/tenant-preview-job-1/status'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'tenant-preview-job-1',
        status: 'COMPLETED',
        requested_at: '2026-08-17T10:00:00+00:00',
        completed_at: '2026-08-17T10:00:05+00:00',
        preview: {
          valid_rows: 11,
          invalid_rows: 1,
        },
      },
    });

    expect(result?.preview).toEqual({
      valid_rows: 11,
      invalid_rows: 1,
    });
  });

  it('rejects an oversized import file before any request is attempted', () => {
    const oversized = new File([new ArrayBuffer(10_485_761)], 'tenants.csv', {
      type: 'text/csv',
    });

    service.startImport({ file: oversized }).subscribe({ error: () => undefined });

    http.expectNone(apiUrl('/tenants/import'));
    http.verify();
  });

  it('rejects a wrong-type import file before any request is attempted', () => {
    const wrongType = new File(['plain'], 'tenants.txt', { type: 'text/plain' });

    service.startImportValidation({ file: wrongType }).subscribe({ error: () => undefined });

    http.expectNone(apiUrl('/tenants/import/validate'));
    http.verify();
  });

  it('updates working hours with PUT to tenants/update-working-hours/{id} (R-107)', () => {
    const payload = {
      working_days: WeekDayValues.map((day) => ({
        day,
        is_open: day === 1 ? (1 as const) : (0 as const),
        slots: day === 1 ? [{ from: '09:00', to: '17:00' }] : [],
      })),
    };

    service.updateWorkingHours(7, payload).subscribe();

    const request = http.expectOne(apiUrl('/tenants/update-working-hours/7'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.url).not.toContain('/tenants/7/update-working-hours');
    expect(request.request.body.working_days).toHaveLength(7);
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('updates owners with PUT to tenants/update-owners/{id} (R-107)', () => {
    service.updateOwners(7, { owner_ids: [4, 9] }).subscribe();

    const request = http.expectOne(apiUrl('/tenants/update-owners/7'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.url).not.toContain('/tenants/7/update-owners');
    expect(request.request.body).toEqual({ owner_ids: [4, 9] });
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('allows an empty owner_ids array to replace the tenant with a zero-owner set', () => {
    service.updateOwners(7, { owner_ids: [] }).subscribe();

    const request = http.expectOne(apiUrl('/tenants/update-owners/7'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ owner_ids: [] });
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });
});

const tenantListItem: TenantListItem = {
  id: 7,
  code: 'acme-01',
  type: TenantTypeEnum.RETAILER,
  is_active: 1,
  image_url: 'https://cdn.example.com/tenants/7.png',
  name: 'Acme Storefront',
  slug: 'acme-storefront',
  email: 'ops@acme.com',
  phone: '+201234567890',
  created_at: '2026-08-01T09:12:44+00:00',
  updated_at: '2026-08-01T09:12:44+00:00',
  users_count: 4,
};

const tenantDetail: Tenant = {
  ...tenantListItem,
  email: 'ops@acme.com',
  phone: '+201234567890',
  updated_at: '2026-08-02T09:12:44+00:00',
  translations: [
    { locale: 'en', name: 'Acme Storefront', slug: 'acme-storefront' },
    { locale: 'ar', name: 'أكمي', slug: 'اكمی' },
  ],
};

const createPayload: TenantCreatePayload = {
  en: { name: 'Acme Storefront' },
  ar: { name: 'أكمي' },
  code: 'acme-01',
  type: TenantTypeEnum.RETAILER,
  is_active: 1,
  email: 'ops@acme.com',
  phone: '+201234567890',
};

const updatePayload: TenantUpdatePayload = {
  en: { name: 'Acme Storefront' },
  ar: { name: 'أكمي' },
  type: TenantTypeEnum.RETAILER,
  email: 'ops@acme.com',
  phone: '+201234567890',
};

const importPayload: ImportTenantsPayload = {
  file: file('tenants.csv', 'text/csv'),
  chunk_size: 250,
  override: 0,
};

function pageEnvelope(items: readonly TenantListItem[]) {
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
