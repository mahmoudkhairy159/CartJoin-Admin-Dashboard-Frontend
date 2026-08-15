import { HttpRequest } from '@angular/common/http';

import { environment } from '../../../environments/environment';

const API_BASE = environment.apiBaseUrl.replace(/\/$/, '');

/**
 * True only for calls to this application's own admin API.
 *
 * Every interceptor is gated on this. Two things go wrong otherwise:
 *
 * 1. The translation catalogue is fetched over `HttpClient` from `/i18n/*.json`.
 *    Running the locale interceptor on that request makes it inject
 *    `I18nService` while `I18nService` is still constructing it — a circular
 *    dependency that kills the catalogue load and leaves the whole UI rendering
 *    raw translation keys.
 * 2. `Authorization` would be stamped onto any absolute URL the API client is
 *    handed, leaking the admin bearer token to third-party origins.
 */
export function isApiRequest(request: HttpRequest<unknown>): boolean {
  const url = request.url;

  if (/^https?:\/\//i.test(url)) {
    return sameOrigin(url) && pathOf(url).startsWith(API_BASE);
  }

  return url.startsWith(API_BASE);
}

function sameOrigin(url: string): boolean {
  if (typeof location === 'undefined') {
    return false;
  }

  try {
    return new URL(url).origin === location.origin;
  } catch {
    return false;
  }
}

function pathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}
