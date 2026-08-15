import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import { SessionStore } from '@core/auth/session.store';
import { TokenStorage } from '@core/auth/token.storage';

export const guestGuard: CanMatchFn = () => {
  const session = inject(SessionStore);
  const storage = inject(TokenStorage);
  const router = inject(Router);

  return (session.credential() ?? storage.read()) ? router.createUrlTree(['/dashboard']) : true;
};
