import { inject } from '@angular/core';

import { SessionStore } from '@core/auth/session.store';
import { TokenStorage } from '@core/auth/token.storage';

/**
 * Whether a credential exists *and* has not already expired.
 *
 * The expiry check matters: without it a stale credential left in storage
 * admits the administrator to the dashboard, where every call then 401s. It
 * previously worked only because the app initializer happened to clear such a
 * credential first — an implicit ordering dependency rather than a guarantee.
 *
 * Must be called from an injection context.
 */
export function hasLiveCredential(now = Date.now()): boolean {
  const credential = inject(SessionStore).credential() ?? inject(TokenStorage).read();

  return credential !== null && credential.expiresAt > now;
}
