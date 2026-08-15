import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';

import { AuthApiService } from './auth-api.service';
import { Administrator } from '@domain/models/admin.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';

describe('AuthApiService', () => {
  let service: AuthApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the contracted paths, verbs and 201 success responses', () => {
    service.login({ identity: 'admin', password: 'secret' }).subscribe();
    expectRequest('/api/admin/v1/auth/login', 'POST').flush(
      envelope({ admin: admin(), token: 't', expires_in_minutes: 1 }),
    );

    service.logout().subscribe();
    expectRequest('/api/admin/v1/auth/logout', 'POST').flush(message());

    service.refreshToken().subscribe();
    expectRequest('/api/admin/v1/auth/refresh-token', 'POST').flush(
      envelope({ token: 't2', expires_in_minutes: 1 }),
    );

    service.getInfo().subscribe();
    expectRequest('/api/admin/v1/auth/get-info', 'GET').flush(envelope(admin()));

    service
      .updateInfo({
        name: 'Admin User',
        username: 'admin01',
        email: 'admin@example.com',
        phone: '+201001001001',
      })
      .subscribe();
    expectRequest('/api/admin/v1/auth/update-info', 'POST').flush(envelope(admin()));

    service
      .changePassword({
        old_password: 'old',
        password: 'Strong1!',
        password_confirmation: 'Strong1!',
      })
      .subscribe();
    expectRequest('/api/admin/v1/me/change-password', 'POST').flush(message());

    service.updateFcmToken({ token: 'device' }).subscribe();
    expectRequest('/api/admin/v1/me/update-fcm-token', 'POST').flush(message(201), {
      status: 201,
      statusText: 'Created',
    });

    service.getFcmToken().subscribe();
    expectRequest('/api/admin/v1/me/get-fcm-token', 'GET').flush(envelope(['device']));

    service.closeAccount().subscribe();
    expectRequest('/api/admin/v1/me/account', 'DELETE').flush(message());

    service.forgotPassword({ email: 'admin@example.com' }).subscribe();
    expectRequest('/api/admin/v1/forgot-password', 'POST').flush(message());

    service.resendOtpCode({ email: 'admin@example.com' }).subscribe();
    expectRequest('/api/admin/v1/resend-otp-code', 'POST').flush(message(201), {
      status: 201,
      statusText: 'Created',
    });

    service.verifyOtpCode({ email: 'admin@example.com', code: '123456' }).subscribe();
    expectRequest('/api/admin/v1/verify-otp-code', 'POST').flush(message(201), {
      status: 201,
      statusText: 'Created',
    });

    service
      .resetPassword({
        email: 'admin@example.com',
        code: '123456',
        password: 'Strong1!',
        password_confirmation: 'Strong1!',
      })
      .subscribe();
    expectRequest('/api/admin/v1/reset-password', 'POST').flush(message());
  });

  function expectRequest(url: string, method: string) {
    const request = http.expectOne(url);
    expect(request.request.method).toBe(method);
    return request;
  }
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function message(statusCode = 200) {
  return { success: true, statusCode, message: 'ok' };
}

function admin(): Administrator {
  return {
    id: 1,
    email: 'admin@example.com',
    username: 'admin01',
    phone: '+201001001001',
    birth_date: null,
    name: 'Admin User',
    is_active: 1,
    blocked: 0,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    image_url: null,
    created_at: '2026-08-15',
    updated_at: '2026-08-15',
    role: {
      id: 1,
      name: 'All',
      description: null,
      permission_type: RolePermissionType.ALL,
      permissions: null,
    },
  };
}
