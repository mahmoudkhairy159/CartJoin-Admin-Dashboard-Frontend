import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { apiUrl } from '../../../../testing/api-url';
import { ImportTemplate, ImportTemplatesApiService } from './import-templates-api.service';

describe('ImportTemplatesApiService', () => {
  let service: ImportTemplatesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(ImportTemplatesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('unwraps the plain array the controller returns — there is no pagination envelope', () => {
    let result: readonly ImportTemplate[] | undefined;

    service.all().subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/import-templates'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: [
        {
          key: 'users',
          name: 'Users',
          filename: 'import-users.xlsx',
          download_url: 'https://api.example.test/api/admin/v1/import-templates/users',
        },
      ],
    });

    expect(result).toEqual([
      {
        key: 'users',
        name: 'Users',
        filename: 'import-users.xlsx',
        download_url: 'https://api.example.test/api/admin/v1/import-templates/users',
      },
    ]);
  });

  it('downloads a template as a blob so the bearer token rides along', () => {
    let result: Blob | undefined;

    service.download('tenant-admins').subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/import-templates/tenant-admins'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');

    const workbook = new Blob(['xlsx'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    request.flush(workbook);

    expect(result).toBe(workbook);
  });

  it('encodes the key so a caller can never break out of the path segment', () => {
    service.download('a/b').subscribe();

    http.expectOne(apiUrl('/import-templates/a%2Fb')).flush(new Blob([]));
  });
});
