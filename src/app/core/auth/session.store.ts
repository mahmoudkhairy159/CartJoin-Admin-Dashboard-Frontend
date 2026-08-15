import { Injectable, computed, signal } from '@angular/core';

import { SessionCredential, TokenResponse } from './auth.models';
import { Administrator } from '@domain/models/admin.model';

@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly credentialSignal = signal<SessionCredential | null>(null);
  private readonly adminSignal = signal<Administrator | null>(null);
  private readonly restoringSignal = signal(false);

  readonly credential = this.credentialSignal.asReadonly();
  readonly admin = this.adminSignal.asReadonly();
  readonly isRestoring = this.restoringSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.credentialSignal() !== null);

  setCredential(credential: SessionCredential | null): void {
    this.credentialSignal.set(credential);
  }

  setCredentialFromToken(payload: TokenResponse): SessionCredential {
    const credential: SessionCredential = {
      token: payload.token,
      expiresAt: Date.now() + payload.expires_in_minutes * 60_000,
    };
    this.setCredential(credential);
    return credential;
  }

  setAdmin(admin: Administrator | null): void {
    this.adminSignal.set(admin);
  }

  setRestoring(restoring: boolean): void {
    this.restoringSignal.set(restoring);
  }

  clear(): void {
    this.credentialSignal.set(null);
    this.adminSignal.set(null);
    this.restoringSignal.set(false);
  }
}
