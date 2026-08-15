import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import {
  ChangePasswordRequest,
  DeviceRegistrationRequest,
  ForgotPasswordRequest,
  LoginRequest,
  LoginResponse,
  ProfileUpdateRequest,
  ResetPasswordRequest,
  TokenResponse,
  VerifyOtpCodeRequest,
} from '@core/auth/auth.models';
import { Administrator } from '@domain/models/admin.model';

@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly api = inject(ApiClient);

  login(payload: LoginRequest): Observable<LoginResponse | undefined> {
    return this.api.post<LoginResponse>('/auth/login', payload);
  }

  logout(): Observable<void | undefined> {
    return this.api.post<void>('/auth/logout');
  }

  refreshToken(): Observable<TokenResponse | undefined> {
    return this.api.post<TokenResponse>('/auth/refresh-token');
  }

  getInfo(): Observable<Administrator | undefined> {
    return this.api.get<Administrator>('/auth/get-info');
  }

  updateInfo(payload: ProfileUpdateRequest | FormData): Observable<Administrator | undefined> {
    return this.api.post<Administrator>('/auth/update-info', payload);
  }

  changePassword(payload: ChangePasswordRequest): Observable<void | undefined> {
    return this.api.post<void>('/me/change-password', payload);
  }

  updateFcmToken(payload: DeviceRegistrationRequest): Observable<void | undefined> {
    return this.api.post<void>('/me/update-fcm-token', payload);
  }

  getFcmToken(): Observable<string[] | undefined> {
    return this.api.get<string[]>('/me/get-fcm-token');
  }

  closeAccount(): Observable<void | undefined> {
    return this.api.delete<void>('/me/account');
  }

  forgotPassword(payload: ForgotPasswordRequest): Observable<void | undefined> {
    return this.api.post<void>('/forgot-password', payload);
  }

  resendOtpCode(payload: ForgotPasswordRequest): Observable<void | undefined> {
    return this.api.post<void>('/resend-otp-code', payload);
  }

  verifyOtpCode(payload: VerifyOtpCodeRequest): Observable<void | undefined> {
    return this.api.post<void>('/verify-otp-code', payload);
  }

  resetPassword(payload: ResetPasswordRequest): Observable<void | undefined> {
    return this.api.post<void>('/reset-password', payload);
  }
}
