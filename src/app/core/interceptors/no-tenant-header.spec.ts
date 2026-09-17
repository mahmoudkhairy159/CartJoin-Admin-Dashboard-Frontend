import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '@core/auth/auth.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { RolesApiService } from '@features/roles/services/roles-api.service';
import { authTokenInterceptor } from './auth-token.interceptor';
import { errorInterceptor } from './error.interceptor';
import { loadingInterceptor } from './loading.interceptor';
import { localeInterceptor } from './locale.interceptor';
import { tenantScopeInterceptor } from './tenant-scope.interceptor';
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
            tenantScopeInterceptor,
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

  // The interceptor chain is only half the risk: a feature service could attach the header itself.
  // Roles and Admins are platform-scoped, so every one of their calls must go out without it.
  it('does not send X-Tenant-ID from any roles or admins endpoint', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(
          withInterceptors([
            authTokenInterceptor,
            localeInterceptor,
            tenantScopeInterceptor,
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

    const roles = TestBed.inject(RolesApiService);
    const admins = TestBed.inject(AdminsApiService);
    const http = TestBed.inject(HttpTestingController);

    roles.list({ search: 'ops' }).subscribe();
    roles.show(1).subscribe();
    roles.create(ROLE_PAYLOAD).subscribe();
    roles.update(1, ROLE_PAYLOAD).subscribe();
    roles.destroy(1).subscribe();
    roles.listDropdown().subscribe();
    admins.list({ isActive: 1 }).subscribe();
    admins.show(7).subscribe();
    admins.destroy(7).subscribe();
    admins.reactivate(7).subscribe();
    admins.toggleStatus(7).subscribe();
    admins.startExport({}).subscribe();
    admins.exportStatus('job-1').subscribe();

    const pending = http.match(() => true);
    expect(pending.length).toBe(13);
    pending.forEach((request) => {
      expect(request.request.headers.has('X-Tenant-ID')).toBe(false);

      // startExport and exportStatus parse a specific response shape and throw on a bare null —
      // give every request a body its own service can actually accept.
      if (request.request.url.endsWith('/admins/export')) {
        request.flush({
          success: true,
          statusCode: 202,
          data: { job_id: 'job-1', status: 'QUEUED', estimated_count: 1 },
        });
      } else if (request.request.url.includes('/admins/export/')) {
        request.flush({
          success: true,
          statusCode: 200,
          data: {
            job_id: 'job-1',
            status: 'QUEUED',
            requested_at: '2026-08-17T10:00:00+00:00',
            completed_at: null,
          },
        });
      } else {
        request.flush({ success: true, statusCode: 200, data: null });
      }
    });
  });
});

const ROLE_PAYLOAD = {
  en: { name: 'Ops', description: null },
  ar: { name: 'العمليات', description: null },
  permission_type: 'custom' as const,
  permissions: ['roles.show'],
};
