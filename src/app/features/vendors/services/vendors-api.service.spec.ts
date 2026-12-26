import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { apiUrl } from '../../../../testing/api-url';
import { VendorCreatePayload } from '../models/vendor-payload.model';
import { VendorsApiService } from './vendors-api.service';

describe('VendorsApiService', () => {
  let service: VendorsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(VendorsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the pending seller page and submits an explicit review', () => {
    service.sellerApplications(2).subscribe();
    const list = http.expectOne(apiUrl('/seller-applications?page=2'));
    expect(list.request.method).toBe('GET');
    list.flush({ success: true, statusCode: 200, data: { records: [], last_page: 2 } });
    service.reviewSeller('example', false).subscribe();
    const review = http.expectOne(apiUrl('/seller-applications/example/review'));
    expect(review.request.method).toBe('POST');
    expect(review.request.body).toEqual({ approve: false });
    review.flush({ success: true, statusCode: 200 });
  });

  it('lists vendors with only the supported filters', () => {
    service.list({ page: 2, per_page: 25, search: 'acme', isActive: 1 }).subscribe();

    const request = http.expectOne(apiUrl('/vendors?page=2&per_page=25&search=acme&isActive=1'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.params.has('sortBy')).toBe(false);
    request.flush(pageEnvelope());
  });

  it('method-spoofs logo updates with POST FormData and _method=PUT', () => {
    service.update(7, { ...payload, logo: file('logo.webp', 'image/webp') }).subscribe();

    const request = http.expectOne(apiUrl('/vendors/7'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('_method')).toBe('PUT');
    expect(request.request.body.get('logo')).toBeInstanceOf(File);
    expect(request.request.body.get('en[name]')).toBe(payload.en.name);
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('toggles active with PUT', () => {
    service.toggleActive(7).subscribe();

    const request = http.expectOne(apiUrl('/vendors/7/toggle-is-active'));
    expect(request.request.method).toBe('PUT');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('starts async export with screen filters', () => {
    service.startExport({ search: 'acme', isActive: 0 }).subscribe();

    const request = http.expectOne(apiUrl('/vendors/export?search=acme&isActive=0'));
    expect(request.request.method).toBe('POST');
    request.flush({
      success: true,
      statusCode: 202,
      data: { job_id: 'vendor-export-1', status: 'QUEUED', estimated_count: 4 },
    });
  });

  it('sends a JSON PUT when no logo is attached, matching the declared route verb', () => {
    service.update(7, payload).subscribe();

    const request = http.expectOne(apiUrl('/vendors/7'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).not.toBeInstanceOf(FormData);
    expect(request.request.body.slug).toBe('acme-vendor');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('creates with multipart only when a logo is present, and never spoofs the verb there', () => {
    service.create({ ...payload, logo: file('logo.png', 'image/png') }).subscribe();

    const request = http.expectOne(apiUrl('/vendors'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('logo')).toBeInstanceOf(File);
    // POST is the real verb on create, so there is nothing to override.
    expect(request.request.body.get('_method')).toBeNull();
    request.flush({ success: true, statusCode: 200, message: 'created' });
  });

  it('omits blank optionals on create rather than sending empty strings', () => {
    service.create({ ...payload, slug: '  ', phone: '', website: null }).subscribe();

    const request = http.expectOne(apiUrl('/vendors'));
    expect(request.request.body).not.toHaveProperty('slug');
    expect(request.request.body).not.toHaveProperty('phone');
    expect(request.request.body).not.toHaveProperty('website');
    // `email` is required, so it is always on the wire.
    expect(request.request.body.email).toBe('ops@example.com');
    request.flush({ success: true, statusCode: 200, message: 'created' });
  });

  it('sends an explicit null on update, which is how a stored value gets cleared', () => {
    service.update(7, { ...payload, phone: null }).subscribe();

    const request = http.expectOne(apiUrl('/vendors/7'));
    expect(request.request.body.phone).toBeNull();
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('drops an absent logo rather than serialising it into the JSON body', () => {
    service.update(7, { ...payload, logo: undefined }).subscribe();

    const request = http.expectOne(apiUrl('/vendors/7'));
    expect(request.request.body).not.toHaveProperty('logo');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('resolves a message-only envelope that carries no data block', async () => {
    const result = firstValueFrom(service.destroy(7));

    const request = http.expectOne(apiUrl('/vendors/7'));
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true, statusCode: 200, message: 'deleted' });

    await expect(result).resolves.toBeUndefined();
  });

  it('serialises the dropdown request with a search term and a wide page', () => {
    service.listDropdown('acme').subscribe();

    const request = http.expectOne(apiUrl('/vendors/list-dropdown?search=acme&per_page=100'));
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope());
  });

  it('omits undefined filters instead of sending empty query params', () => {
    service.list({ page: 1 }).subscribe();

    const request = http.expectOne(apiUrl('/vendors?page=1'));
    expect(request.request.params.has('search')).toBe(false);
    expect(request.request.params.has('isActive')).toBe(false);
    request.flush(pageEnvelope());
  });

  it('polls export status and downloads the finished file as a blob', () => {
    service.exportStatus('job-1').subscribe();
    const status = http.expectOne(apiUrl('/vendors/export/job-1/status'));
    expect(status.request.method).toBe('GET');
    status.flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'job-1',
        status: 'COMPLETED',
        requested_at: '2026-08-30T22:00:00Z',
        completed_at: '2026-08-30T22:01:00Z',
      },
    });

    service.downloadExport('job-1').subscribe();
    const download = http.expectOne(apiUrl('/vendors/export/job-1/download'));
    expect(download.request.method).toBe('GET');
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob(['x']));
  });

  it('rejects an unsupported import file locally, shaped as a 422 on the file field', async () => {
    const result = firstValueFrom(service.startImport({ file: file('vendors.txt', 'text/plain') }));

    await expect(result).rejects.toMatchObject({ statusCode: 422 });
    http.expectNone(apiUrl('/vendors/import'));
  });

  it('uploads an accepted import file as multipart with its options', () => {
    service
      .startImport({ file: file('vendors.xlsx', XLSX_MIME), chunk_size: 500, override: 1 })
      .subscribe();

    const request = http.expectOne(apiUrl('/vendors/import'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body.get('chunk_size')).toBe('500');
    expect(request.request.body.get('override')).toBe('1');
    request.flush({
      success: true,
      statusCode: 200,
      data: { job_id: 'import-1', file_name: 'vendors.xlsx', file_size: '1024' },
    });
  });

  // These two assert the transport only: normalising an HttpErrorResponse into
  // the ApiError shape is the error interceptor's job, and is covered there.
  it('propagates a 422 with the backend field errors intact', async () => {
    const result = firstValueFrom(service.create(payload));

    http
      .expectOne(apiUrl('/vendors'))
      .flush(
        { success: false, statusCode: 422, message: 'invalid', errors: { email: ['Taken.'] } },
        { status: 422, statusText: 'Unprocessable Content' },
      );

    await expect(result).rejects.toMatchObject({
      status: 422,
      error: { errors: { email: ['Taken.'] } },
    });
  });

  it('propagates a 404 rather than swallowing it into an empty result', async () => {
    const result = firstValueFrom(service.show(999));

    http
      .expectOne(apiUrl('/vendors/999'))
      .flush(
        { success: false, statusCode: 404, message: 'Vendor not found' },
        { status: 404, statusText: 'Not Found' },
      );

    await expect(result).rejects.toMatchObject({ status: 404 });
  });

  it('never attaches a tenant header on any vendor request', () => {
    service.list().subscribe();

    const request = http.expectOne(apiUrl('/vendors'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(pageEnvelope());
  });
});

const payload: VendorCreatePayload = {
  en: { name: 'Acme Vendor', description: 'Global seller' },
  ar: { name: 'أكمي', description: null },
  slug: 'acme-vendor',
  email: 'ops@example.com',
  phone: '+201234567890',
  website: 'https://example.com',
  is_active: 1,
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

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function file(name: string, type: string): File {
  return new File(['x'], name, { type });
}
