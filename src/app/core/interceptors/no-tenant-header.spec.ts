import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '@core/auth/auth.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { authTokenInterceptor } from './auth-token.interceptor';
import { errorInterceptor } from './error.interceptor';
import { loadingInterceptor } from './loading.interceptor';
import { localeInterceptor } from './locale.interceptor';
import { apiUrl } from '../../../testing/api-url';

describe('tenant header contract', () => {
  it('does not send X-Tenant-ID from the interceptor chain', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(
          withInterceptors([
            authTokenInterceptor,
            localeInterceptor,
            loadingInterceptor,
            errorInterceptor,
          ]),
        ),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: { language: () => 'en' } },
        { provide: AuthService, useValue: { refreshToken: vi.fn() } },
      ],
    });
    TestBed.inject(SessionStore).setCredential({
      token: 'token',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });

    TestBed.inject(HttpClient).get(apiUrl('/dashboard')).subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne(apiUrl('/dashboard'));

    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({});
  });
});
