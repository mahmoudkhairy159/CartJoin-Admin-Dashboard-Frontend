import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { authTokenInterceptor } from './auth-token.interceptor';
import { SessionStore } from '@core/auth/session.store';

describe('authTokenInterceptor', () => {
  let httpClient: HttpClient;
  let http: HttpTestingController;
  let session: SessionStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authTokenInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    httpClient = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionStore);
    session.setCredential({ token: 'secret', expiresAt: Date.now() + 1000 });
  });

  afterEach(() => http.verify());

  it('attaches bearer credentials to authenticated requests', () => {
    httpClient.get('/api/admin/v1/dashboard').subscribe();
    const request = http.expectOne('/api/admin/v1/dashboard');

    expect(request.request.headers.get('Authorization')).toBe('Bearer secret');
    request.flush({});
  });

  it('skips unauthenticated auth paths', () => {
    httpClient.post('/api/admin/v1/auth/login', {}).subscribe();
    const request = http.expectOne('/api/admin/v1/auth/login');

    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });
});
