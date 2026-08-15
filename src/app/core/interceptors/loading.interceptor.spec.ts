import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { LoadingService } from '@core/loading/loading.service';
import { SKIP_GLOBAL_LOADING, loadingInterceptor } from './loading.interceptor';

describe('loadingInterceptor', () => {
  let httpClient: HttpClient;
  let http: HttpTestingController;
  let loading: LoadingService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([loadingInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    httpClient = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    loading = TestBed.inject(LoadingService);
  });

  afterEach(() => http.verify());

  it('tracks in-flight requests and supports opt-out', () => {
    httpClient.get('/api/admin/v1/tracked').subscribe();
    expect(loading.activeRequests()).toBe(1);
    http.expectOne('/api/admin/v1/tracked').flush({});
    expect(loading.activeRequests()).toBe(0);

    httpClient
      .get('/api/admin/v1/quiet', { context: new HttpContext().set(SKIP_GLOBAL_LOADING, true) })
      .subscribe();
    expect(loading.activeRequests()).toBe(0);
    http.expectOne('/api/admin/v1/quiet').flush({});
  });

  it('ignores static asset requests such as translation catalogues', () => {
    httpClient.get('/i18n/en.json').subscribe();
    expect(loading.activeRequests()).toBe(0);
    http.expectOne('/i18n/en.json').flush({});
  });
});
