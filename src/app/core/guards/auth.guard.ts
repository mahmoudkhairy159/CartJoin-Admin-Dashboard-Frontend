import { inject } from '@angular/core';
import { CanMatchFn, Router, UrlSegment } from '@angular/router';

import { SessionStore } from '@core/auth/session.store';
import { TokenStorage } from '@core/auth/token.storage';

export const authGuard: CanMatchFn = (_route, segments) => {
  const session = inject(SessionStore);
  const storage = inject(TokenStorage);
  const router = inject(Router);

  if (session.credential() ?? storage.read()) {
    return true;
  }

  return router.createUrlTree(['/auth/login'], {
    queryParams: { returnUrl: attemptedUrl(segments) },
  });
};

function attemptedUrl(segments: UrlSegment[]): string {
  const path = segments.map((segment) => segment.path).join('/');
  return path ? `/${path}` : '/dashboard';
}
