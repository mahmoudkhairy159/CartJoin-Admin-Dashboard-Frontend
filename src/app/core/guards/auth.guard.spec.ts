import { TestBed } from '@angular/core/testing';
import { provideRouter, UrlSegment, UrlTree } from '@angular/router';

import { authGuard } from './auth.guard';
import { guestGuard } from './guest.guard';
import { SessionStore } from '@core/auth/session.store';

describe('auth and guest guards', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('redirects anonymous users with returnUrl', () => {
    const result = TestBed.runInInjectionContext(() =>
      authGuard({}, [new UrlSegment('dashboard', {})], {} as never),
    ) as UrlTree;

    expect(result.toString()).toContain('/auth/login');
    expect(result.toString()).toContain('returnUrl=%2Fdashboard');
  });

  it('allows authenticated users and redirects guests away from auth pages', () => {
    TestBed.inject(SessionStore).setCredential({ token: 'token', expiresAt: Date.now() + 1000 });

    expect(TestBed.runInInjectionContext(() => authGuard({}, [], {} as never))).toBe(true);
    expect(
      TestBed.runInInjectionContext(() => guestGuard({}, [], {} as never)) instanceof UrlTree,
    ).toBe(true);
  });
});
