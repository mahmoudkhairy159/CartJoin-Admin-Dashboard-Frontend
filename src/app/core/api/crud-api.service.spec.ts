import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { ApiClient } from './api-client.service';
import { CrudApiService } from './crud-api.service';
import { apiUrl } from '../../../testing/api-url';

interface TestResource {
  id: number;
  name: string;
}

class TestCrudApiService extends CrudApiService<TestResource> {
  constructor(api: ApiClient) {
    super(api, 'widgets');
  }
}

describe('CrudApiService', () => {
  let service: TestCrudApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = new TestCrudApiService(TestBed.inject(ApiClient));
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('updates records with PUT at the resource item path', () => {
    service.update(7, { name: 'Updated' }).subscribe();

    const request = http.expectOne(apiUrl('/widgets/7'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ name: 'Updated' });
    request.flush({ success: true, statusCode: 200, message: 'ok' });
  });

  it('method-spoofs multipart updates with POST and _method=PUT in the form body', () => {
    const body = new FormData();
    body.append('name', 'Updated');

    const serviceWithMultipart = service as TestCrudApiService & {
      updateMultipart(id: number, formData: FormData): Observable<TestResource | undefined>;
    };
    serviceWithMultipart.updateMultipart(7, body).subscribe();

    const request = http.expectOne(apiUrl('/widgets/7'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBe(body);
    expect(body.get('_method')).toBe('PUT');
    request.flush({ success: true, statusCode: 200, message: 'ok' });
  });
});
