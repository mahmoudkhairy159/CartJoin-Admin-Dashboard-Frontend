import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import {
  ExportJobDispatch,
  ExportJobStatusResponse,
} from '@domain/models/export-job.model';
import { TenantBranch, TenantBranchListItem } from '@domain/models/tenant-branch.model';
import { apiUrl } from '../../../../testing/api-url';
import {
  TenantBranchCreatePayload,
  TenantBranchUpdatePayload,
} from '../models/tenant-branch-payload.model';
import { TenantBranchListQuery } from '../models/tenant-branch-filters.model';
import { ImportPayload } from '@core/api/crud-api.service';
import { validateTenantBranchImportFile } from '@shared/validators/tenant.validators';
import { TenantBranchesApiService } from './tenant-branches-api.service';

/**
 * Every path and verb below is asserted against
 * specs/004-tenancy-completion/contracts/tenant-branches-api.md, which was
 * read from Modules/Tenant/routes/admin-api.php. The four highest-risk rows
 * are the by-tenant listing (literal segment before the identifier, R-106)
 * and the never-sent discarded filters (B-004).
 */
describe('TenantBranchesApiService', () => {
  let service: TenantBranchesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(TenantBranchesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists branches with the route-file path, verb, and the two applied filters only', () => {
    let result: Paginated<TenantBranchListItem> | undefined;

    service
      .list({ page: 2, per_page: 10, search: 'downtown', tenantId: 7 })
      .subscribe((value) => {
        result = value;
      });

    // `search` and `tenantId` camelCase, `per_page` snake_case (B-004: the
    // other three keys the controller accepts are implemented in no filter).
    const request = http.expectOne(
      apiUrl('/tenant-branches?page=2&per_page=10&search=downtown&tenantId=7'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([branchListItem]));

    expect(result?.items[0]).toEqual(branchListItem);
  });

  it('omits empty branch filters', () => {
    service.list({ search: '', tenantId: undefined, page: 1, per_page: 10 }).subscribe();

    const request = http.expectOne(apiUrl('/tenant-branches?page=1&per_page=10'));
    expect(request.request.params.has('search')).toBe(false);
    expect(request.request.params.has('tenantId')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never sends the three discarded filters, even off a hostile query object', () => {
    // The keys are deliberately not on TenantBranchListQuery; a caller would
    // have to force them in. Even then they must not reach the wire — the
    // platform accepts and silently ignores them (B-004), so a request
    // carrying them returns the unfiltered collection.
    const hostile = {
      page: 1,
      createdBetween: '2026-01-01,2026-02-01',
      createdBy: 4,
      updatedBy: 9,
    } as unknown as TenantBranchListQuery;

    service.list(hostile).subscribe();

    const request = http.expectOne(apiUrl('/tenant-branches?page=1'));
    expect(request.request.params.has('createdBetween')).toBe(false);
    expect(request.request.params.has('createdBy')).toBe(false);
    expect(request.request.params.has('updatedBy')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('never sends sortBy or sortDirection on any branch list request', () => {
    // Even a query carrying sort state from the shared URL parser must not
    // reach the wire — the branch index has no sort parameter (A-001).
    const withSort = {
      page: 1,
      sort: { field: 'created_at', direction: 'desc' },
    } as TenantBranchListQuery;

    service.list(withSort).subscribe();

    const request = http.expectOne(apiUrl('/tenant-branches?page=1'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(pageEnvelope([]));
  });

  it('lists by tenant through the literal-first path, not an identifier-first one', () => {
    service.listByTenant(7, { page: 2, per_page: 10, search: 'downtown' }).subscribe();

    // R-106: `tenant-branches/tenant/{tenantId}` — a clone that guesses
    // `tenant-branches/{id}/...` 404s. The tenant id rides the path, so no
    // tenantId query param either.
    const request = http.expectOne(
      apiUrl('/tenant-branches/tenant/7?page=2&per_page=10&search=downtown'),
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('tenantId')).toBe(false);
    request.flush(pageEnvelope([branchListItem]));
  });

  it('loads the branch dropdown from the list-dropdown route with per_page=100', () => {
    service.listDropdown('downtown').subscribe();

    const request = http.expectOne(
      apiUrl('/tenant-branches/list-dropdown?search=downtown&per_page=100'),
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        data: [{ id: 4, name: 'Downtown Store', image_url: null }],
        pagination: pagination(1, 100),
      },
    });
  });

  it('shows a branch by id from the detail route', () => {
    service.show(4).subscribe();

    const request = http.expectOne(apiUrl('/tenant-branches/4'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: branchDetail });
  });

  it('creates a branch with the owning tenant in the payload', () => {
    service.create(createPayload).subscribe();

    const request = http.expectOne(apiUrl('/tenant-branches'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(createPayload);
    expect(request.request.body.tenant_id).toBe(7);
    request.flush(
      { success: true, statusCode: 201, message: 'created' },
      { status: 201, statusText: 'Created' },
    );
  });

  it('updates a branch by id and strips a stale tenant_id even when supplied', () => {
    const payloadWithStaleTenant: TenantBranchUpdatePayload & { tenant_id: number } = {
      ...updatePayload,
      tenant_id: 7,
    };

    service.update(4, payloadWithStaleTenant).subscribe();

    const request = http.expectOne(apiUrl('/tenant-branches/4'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(updatePayload);
    expect('tenant_id' in request.request.body).toBe(false);
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('deletes a branch by id', () => {
    service.destroy(4).subscribe();

    const request = http.expectOne(apiUrl('/tenant-branches/4'));
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true, statusCode: 200, message: 'deleted' });
  });

  it('refuses toggle-active outright — branches have no active state', () => {
    // R-105: the tenant-branches group declares no toggle-is-active route.
    // Inheriting CrudApiService's implementation would address a path that
    // does not exist and surface as a confusing 404, so the override throws
    // at the call site instead.
    expect(() => service.toggleActive()).toThrow(/no toggle-is-active route/);
    http.expectNone(apiUrl('/tenant-branches/4/toggle-is-active'));
    http.verify();
  });

  it('starts an async export carrying the current list filters', () => {
    let result: ExportJobDispatch | undefined;

    service.startExport({ search: 'downtown', tenantId: 7 }).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/tenant-branches/export?search=downtown&tenantId=7'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    request.flush({
      success: true,
      statusCode: 202,
      data: {
        job_id: 'branch-export-job-1',
        status: 'QUEUED',
        estimated_count: 12,
      },
    });

    expect(result).toEqual({
      job_id: 'branch-export-job-1',
      status: 'QUEUED',
      estimated_count: 12,
    });
  });

  it('loads export status and parses the enum name string', () => {
    let result: ExportJobStatusResponse | undefined;

    service.exportStatus('branch-export-job-1').subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/tenant-branches/export/branch-export-job-1/status'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'branch-export-job-1',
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

    service.downloadExport('branch-export-job-1').subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/tenant-branches/export/branch-export-job-1/download'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');

    const blob = new Blob(['xlsx']);
    request.flush(blob);

    expect(result).toBe(blob);
  });

  it('starts the real import as multipart FormData', () => {
    let result: { job_id?: string; file_name?: string } | undefined;

    service.startImport(importPayload).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/tenant-branches/import'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('file')).toBe(importPayload.file);
    expect(request.request.body.get('chunk_size')).toBe('250');
    expect(request.request.body.get('override')).toBe('0');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'branch-import-job-1',
        file_name: 'branches.csv',
        file_size: '18 KB',
      },
    });

    expect(result).toEqual({
      job_id: 'branch-import-job-1',
      file_name: 'branches.csv',
      file_size: '18 KB',
    });
  });

  it('starts import validation as multipart FormData', () => {
    let result: { status?: string } | undefined;

    service.startImportValidation(importPayload).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/tenant-branches/import/validate'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('file')).toBe(importPayload.file);
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'branch-preview-job-1',
        status: 'QUEUED',
        file_name: 'branches.csv',
        file_size: '18 KB',
      },
    });

    expect(result?.status).toBe('QUEUED');
  });

  it('loads import validation status from the validate-status route', () => {
    let result: { preview?: unknown } | undefined;

    service.importValidationStatus('branch-preview-job-1').subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(
      apiUrl('/tenant-branches/import/validate/branch-preview-job-1/status'),
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'branch-preview-job-1',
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

  it('surfaces the zero-match export 400 as an error so no polling can start', () => {
    let receivedError: { status?: number; error?: { message?: string } } | undefined;

    service.startExport({ search: 'missing' }).subscribe({
      error: (error) => {
        receivedError = error;
      },
    });

    const request = http.expectOne(apiUrl('/tenant-branches/export?search=missing'));
    request.flush(
      { success: false, statusCode: 400, message: 'tenant::app.export.no_branches_found' },
      { status: 400, statusText: 'Bad Request' },
    );

    expect(receivedError?.status).toBe(400);
    expect(receivedError?.error?.message).toBe('tenant::app.export.no_branches_found');
    http.verify();
  });

  it('flags an oversized import file through the shared validator', () => {
    // File rules are enforced by the import dialog, which maps these codes to
    // i18n keys. The service deliberately registers no `importFileValidator`:
    // CrudApiService would surface the raw code as the error message.
    const oversized = new File([new ArrayBuffer(10_485_761)], 'branches.csv', {
      type: 'text/csv',
    });

    expect(validateTenantBranchImportFile(oversized)).toBe('tooLarge');
  });

  it('flags a wrong-type import file through the shared validator', () => {
    const wrongType = new File(['plain'], 'branches.txt', { type: 'text/plain' });

    expect(validateTenantBranchImportFile(wrongType)).toBe('invalidExtension');
  });
});

const branchListItem: TenantBranchListItem = {
  id: 4,
  tenant_id: 7,
  name: 'Downtown Store',
  slug: 'downtown-store',
  address: {
    id: 11,
    tenant_id: 7,
    branch_id: 4,
    address: '12 Main St',
    translations: {
      en: { address: '12 Main St' },
      ar: { address: '12 Main St' },
    },
    // Decimal strings, exactly as Laravel's `decimal:7` cast emits them.
    latitude: '30.0444000',
    longitude: '31.2357000',
    type: null,
    type_label: null,
    phone: null,
    city_id: null,
    state_id: null,
    country_id: null,
    postal_code: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
  },
  tenant: {
    id: 7,
    name: 'Acme Storefront',
    slug: 'acme-storefront',
    email: 'ops@acme.com',
    phone: '+201234567890',
    image_url: null,
  },
  translations: {
    en: { name: 'Downtown Store', slug: 'downtown-store' },
    ar: { name: 'Downtown Store', slug: 'downtown-store' },
  },
  created_by: null,
  updated_by: null,
};

const branchDetail: TenantBranch = {
  ...branchListItem,
  translations: {
    en: { name: 'Downtown Store', slug: 'downtown-store' },
    ar: { name: 'متجر وسط المدينة', slug: 'متجر-وسط-المدينة' },
  },
};

const createPayload: TenantBranchCreatePayload = {
  tenant_id: 7,
  en: { name: 'Downtown Store' },
  ar: { name: 'متجر وسط المدينة' },
  address: {
    en: { address: '12 Main St' },
    ar: { address: '12 Main St' },
    type: null,
    phone: null,
    city_id: null,
    state_id: null,
    country_id: null,
    postal_code: null,
    latitude: 30.0444,
    longitude: 31.2357,
  },
  phone: '+201234567890',
  email: 'downtown@acme.com',
};

const updatePayload: TenantBranchUpdatePayload = {
  en: { name: 'Downtown Store' },
  ar: { name: 'متجر وسط المدينة' },
  address: {
    en: { address: '12 Main St' },
    ar: { address: '12 Main St' },
    type: null,
    phone: null,
    city_id: null,
    state_id: null,
    country_id: null,
    postal_code: null,
    latitude: 30.0444,
    longitude: 31.2357,
  },
  phone: '+201234567890',
  email: 'downtown@acme.com',
};

const importPayload: ImportPayload = {
  file: file('branches.csv', 'text/csv'),
  chunk_size: 250,
  override: 0,
};

function pageEnvelope(items: readonly TenantBranchListItem[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: pagination(items.length, 10),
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
