import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { VendorDocumentStatus } from '@domain/enums/vendor-document-status';
import { VendorDocumentType } from '@domain/enums/vendor-document-type';
import { apiUrl } from '../../../../testing/api-url';
import { VendorDocumentsApiService } from './vendor-documents-api.service';

describe('VendorDocumentsApiService', () => {
  let service: VendorDocumentsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(VendorDocumentsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists vendor documents with supported filters', () => {
    service
      .list({
        page: 2,
        per_page: 25,
        vendorId: 7,
        type: VendorDocumentType.TRADE_LICENSE,
        status: VendorDocumentStatus.PENDING,
      })
      .subscribe();

    const request = http.expectOne(
      apiUrl('/vendor-documents?page=2&per_page=25&vendorId=7&type=1&status=1'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope());
  });

  it('posts the validation body required by approve and reject', () => {
    service.approve(4).subscribe();
    let request = http.expectOne(apiUrl('/vendor-documents/4/approve'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ status: VendorDocumentStatus.APPROVED });
    request.flush({ success: true, statusCode: 200, message: 'approved' });

    service.reject(4).subscribe();
    request = http.expectOne(apiUrl('/vendor-documents/4/reject'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ status: VendorDocumentStatus.REJECTED });
    request.flush({ success: true, statusCode: 200, message: 'rejected' });
  });

  it('has no callable export surface', () => {
    expect(service.startExport).toBeUndefined();
    expect(service.exportStatus).toBeUndefined();
    expect(service.downloadExport).toBeUndefined();
    expect(service.downloadSyncExport).toBeUndefined();
  });

  it('has no callable import surface either', () => {
    expect(service.startImport).toBeUndefined();
    expect(service.startImportValidation).toBeUndefined();
    expect(service.importValidationStatus).toBeUndefined();
  });

  it('always creates as multipart, because the file is a required rule', () => {
    service
      .create({ vendor_id: 7, type: VendorDocumentType.TRADE_LICENSE, path: pdf() })
      .subscribe();

    const request = http.expectOne(apiUrl('/vendor-documents'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('vendor_id')).toBe('7');
    expect(request.request.body.get('type')).toBe(String(VendorDocumentType.TRADE_LICENSE));
    expect(request.request.body.get('path')).toBeInstanceOf(File);
    request.flush({ success: true, statusCode: 201, message: 'created' });
  });

  it('omits a field left undefined rather than sending the string "undefined"', () => {
    service
      .create({
        vendor_id: 7,
        type: VendorDocumentType.OTHER,
        path: pdf(),
        status: undefined,
      })
      .subscribe();

    const request = http.expectOne(apiUrl('/vendor-documents'));
    expect(request.request.body.has('status')).toBe(false);
    request.flush({ success: true, statusCode: 201, message: 'created' });
  });

  it('method-spoofs an update that carries a replacement file', () => {
    service.update(4, { vendor_id: 7, type: VendorDocumentType.OTHER, path: pdf() }).subscribe();

    const request = http.expectOne(apiUrl('/vendor-documents/4'));
    // PHP does not populate $_FILES on a real PUT, so the file needs POST + spoof.
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.get('_method')).toBe('PUT');
    expect(request.request.body.get('path')).toBeInstanceOf(File);
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });

  it('sends a plain JSON PUT when no replacement file is attached', () => {
    service.update(4, { vendor_id: 7, type: VendorDocumentType.OTHER }).subscribe();

    const request = http.expectOne(apiUrl('/vendor-documents/4'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).not.toBeInstanceOf(FormData);
    // Omitting `path` is what leaves the stored file in place — every update
    // rule is `sometimes`.
    expect(request.request.body).not.toHaveProperty('path');
    request.flush({ success: true, statusCode: 200, message: 'updated' });
  });
});

function pdf(): File {
  return new File(['x'], 'licence.pdf', { type: 'application/pdf' });
}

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
