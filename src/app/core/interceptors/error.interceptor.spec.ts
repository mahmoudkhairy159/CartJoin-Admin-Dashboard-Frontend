import {
  HttpClient,
  HttpErrorResponse,
  HttpHeaders,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { mapHttpError } from './error.interceptor';
import { errorInterceptor } from './error.interceptor';
import { AuthService } from '@core/auth/auth.service';
import { SessionStore } from '@core/auth/session.store';
import { provideTranslateStub } from '../../../testing/translate.stub';

describe('mapHttpError', () => {
  it('maps application errors', () => {
    const error = mapHttpError(
      new HttpErrorResponse({
        status: 400,
        error: { message: 'Blocked', success: false, statusCode: 400 },
      }),
    );

    expect(error).toEqual({ statusCode: 400, message: 'Blocked' });
  });

  it('maps validation bodies with no success key', () => {
    const error = mapHttpError(
      new HttpErrorResponse({
        status: 422,
        error: { message: 'Invalid', statusCode: 422, errors: { email: ['Taken'] } },
      }),
    );

    expect(error.errors?.['email']).toEqual(['Taken']);
  });

  it('maps throttle bodies with no envelope and Retry-After', () => {
    const error = mapHttpError(
      new HttpErrorResponse({
        status: 429,
        headers: new HttpHeaders({ 'Retry-After': '42' }),
        error: { message: 'Too Many Attempts.' },
      }),
    );

    expect(error.retryAfter).toBe(42);
  });

  it('maps network failures', () => {
    const error = mapHttpError(
      new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') }),
    );

    expect(error.statusCode).toBe(0);
    expect(error.message).toBe('You appear to be offline.');
  });
});

describe('errorInterceptor renewal', () => {
  let httpClient: HttpClient;
  let http: HttpTestingController;
  let refresh: Subject<unknown>;
  let auth: { refreshToken: ReturnType<typeof vi.fn>; clearSession: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.clear();
    refresh = new Subject<unknown>();
    auth = {
      refreshToken: vi.fn(() => refresh.asObservable()),
      clearSession: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        { provide: AuthService, useValue: auth },
      ],
    });
    httpClient = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    // Renewal is only attempted for a session that actually holds a credential.
    TestBed.inject(SessionStore).setCredential({ token: 'stale', expiresAt: Date.now() + 60_000 });
  });

  afterEach(() => http.verify());

  it('single-flights concurrent 401s and replays each request once', () => {
    httpClient.get('/a').subscribe();
    httpClient.get('/b').subscribe();
    httpClient.get('/c').subscribe();

    http.expectOne('/a').flush({ message: 'Expired' }, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('/b').flush({ message: 'Expired' }, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('/c').flush({ message: 'Expired' }, { status: 401, statusText: 'Unauthorized' });

    expect(auth.refreshToken).toHaveBeenCalledTimes(1);

    refresh.next({});
    refresh.complete();

    http.expectOne('/a').flush({});
    http.expectOne('/b').flush({});
    http.expectOne('/c').flush({});
  });

  it('does not renew login failures', () => {
    httpClient.post('/api/admin/v1/auth/login', {}).subscribe({ error: () => undefined });

    http
      .expectOne('/api/admin/v1/auth/login')
      .flush({ message: 'Invalid' }, { status: 401, statusText: 'Unauthorized' });

    expect(auth.refreshToken).not.toHaveBeenCalled();
  });

  it('does not re-trigger renewal for a failed replay', () => {
    httpClient.get('/protected').subscribe({ error: () => undefined });
    http
      .expectOne('/protected')
      .flush({ message: 'Expired' }, { status: 401, statusText: 'Unauthorized' });
    refresh.next({});
    refresh.complete();
    http
      .expectOne('/protected')
      .flush({ message: 'Still expired' }, { status: 401, statusText: 'Unauthorized' });

    expect(auth.refreshToken).toHaveBeenCalledTimes(1);
  });
});
