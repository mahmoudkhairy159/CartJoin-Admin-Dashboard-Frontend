import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  defer,
  shareReplay,
  throwError,
  Observable,
  catchError,
  finalize,
  map,
  of,
  tap,
} from 'rxjs';

import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { AuthApiService } from '@features/auth/services/auth-api.service';
import { Administrator } from '@domain/models/admin.model';
import { LoginRequest, SessionCredential } from './auth.models';
import { RefreshScheduler } from './refresh.scheduler';
import { SessionStore } from './session.store';
import { TokenStorage } from './token.storage';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private refreshInFlight: Observable<SessionCredential> | null = null;
  private readonly api = inject(AuthApiService);
  private readonly session = inject(SessionStore);
  private readonly storage = inject(TokenStorage);
  private readonly scheduler = inject(RefreshScheduler);
  private readonly router = inject(Router);
  private readonly tenantScope = inject(TenantScopeService);

  login(payload: LoginRequest): Observable<Administrator> {
    return this.api.login(payload).pipe(
      map((response) => {
        if (!response) {
          throw new Error('Login response did not include session data.');
        }

        this.session.setCredential(null);
        const credential = this.session.setCredentialFromToken(response);
        this.storage.write(credential);
        this.session.setAdmin(response.admin);
        this.schedule(credential);
        return response.admin;
      }),
    );
  }

  logout(): Observable<void | undefined> {
    return this.api.logout().pipe(
      catchError(() => of(undefined)),
      finalize(() => this.clearSession()),
    );
  }

  refreshToken(): Observable<SessionCredential> {
    this.refreshInFlight ??= defer(() => {
      const initial = this.session.credential();
      return this.storage.withRefreshLock(() => {
        const latest = this.storage.read();
        if (!initial || !latest) return throwError(() => new Error('Session ended.'));
        if (latest.token !== initial.token) {
          if (!initial.sessionId || latest.sessionId !== initial.sessionId) {
            return throwError(() => new Error('Session changed in another tab.'));
          }
          // Another tab already rotated this same sign-in. Never refresh its
          // blacklisted predecessor or replay a request into a different login.
          this.session.setCredential(latest);
          this.schedule(latest);
          return of(latest);
        }
        return this.api.refreshToken().pipe(
          map((response) => {
            if (!response) throw new Error('Refresh response did not include a credential.');
            // Logout/account-switch while a response was in flight wins.
            if (this.storage.read()?.token !== initial.token) {
              throw new Error('Session changed during renewal.');
            }
            const credential = this.session.setCredentialFromToken(response);
            this.storage.write(credential);
            this.schedule(credential);
            return credential;
          }),
        );
      });
    }).pipe(
      finalize(() => {
        this.refreshInFlight = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.refreshInFlight;
  }

  getInfo(): Observable<Administrator> {
    return this.api.getInfo().pipe(
      map((admin) => {
        if (!admin) {
          throw new Error('Current administrator response was empty.');
        }

        this.session.setAdmin(admin);
        return admin;
      }),
    );
  }

  restore(): Observable<Administrator | null> {
    const credential = this.storage.read();
    if (!credential) {
      return of(null);
    }

    this.session.setRestoring(true);
    this.session.setCredential(credential);
    this.schedule(credential);

    return this.getInfo().pipe(
      tap((admin) => this.session.setAdmin(admin)),
      catchError(() => {
        this.clearSession();
        return of(null);
      }),
      finalize(() => this.session.setRestoring(false)),
    );
  }

  clearSession(): void {
    this.scheduler.cancel();
    this.storage.clear(this.session.credential());
    this.session.clear();
    // A UI preference, but one that narrows data: the next sign-in must start unscoped.
    this.tenantScope.clear();
  }

  closeSessionAndRedirect(): void {
    this.clearSession();
    void this.router.navigate(['/auth/login']);
  }

  private schedule(credential: SessionCredential): void {
    this.scheduler.schedule(credential.expiresAt, () => this.refreshToken());
  }
}
