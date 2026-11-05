import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { SessionStore } from '@core/auth/session.store';
import { apiUrl } from '../../../testing/api-url';
import { TenantLookup } from './tenant-lookup';

describe('TenantLookup', () => {
  let lookup: TenantLookup;
  let session: SessionStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    lookup = TestBed.inject(TenantLookup);
    session = TestBed.inject(SessionStore);
    http = TestBed.inject(HttpTestingController);
    startSession('session-a');
  });

  afterEach(() => http.verify());

  it('issues exactly one tenant-dropdown request per session for any number of lookups', () => {
    expect(lookup.nameFor(7)).toBeUndefined();
    expect(lookup.imageFor(7)).toBeUndefined();
    expect(lookup.nameFor(9)).toBeUndefined();

    const request = http.expectOne(apiUrl('/tenants/list-dropdown?per_page=100'));
    expect(request.request.method).toBe('GET');
    request.flush(dropdownEnvelope());

    expect(lookup.nameFor(7)).toBe('Acme');
    expect(lookup.imageFor(7)).toBe('https://cdn.example.com/acme.png');
    expect(lookup.nameFor(9)).toBe('Beta');
    http.expectNone(apiUrl('/tenants/list-dropdown?per_page=100'));
  });

  it('returns undefined for an unknown tenant without throwing or refetching', () => {
    lookup.nameFor(404);
    http.expectOne(apiUrl('/tenants/list-dropdown?per_page=100')).flush(dropdownEnvelope());

    expect(lookup.nameFor(404)).toBeUndefined();
    expect(lookup.imageFor(404)).toBeUndefined();
    http.expectNone(apiUrl('/tenants/list-dropdown?per_page=100'));
  });

  it('does not share its lookup cache across authenticated sessions', () => {
    lookup.nameFor(7);
    http.expectOne(apiUrl('/tenants/list-dropdown?per_page=100')).flush(dropdownEnvelope());
    expect(lookup.nameFor(7)).toBe('Acme');

    startSession('session-b');
    expect(lookup.nameFor(7)).toBeUndefined();
    http
      .expectOne(apiUrl('/tenants/list-dropdown?per_page=100'))
      .flush(dropdownEnvelope('New Acme'));
    expect(lookup.nameFor(7)).toBe('New Acme');
  });

  /**
   * Regression: `nameFor`/`imageFor` are called from templates, so the first
   * call after a sign-in happens **inside** Angular's render pass. Invalidating
   * the cache used to bump `revisionSignal` there, which throws NG0600
   * ("Writing to signals is not allowed while Angular renders the template") —
   * and the rest of this suite could not catch it, because it calls the lookup
   * from plain test code rather than from a rendering component.
   *
   * `computed()` is the cheapest faithful stand-in: writing a signal while one
   * is evaluating throws the same way.
   */
  it('reads cleanly from a reactive computation after a session change', async () => {
    lookup.nameFor(7);
    http.expectOne(apiUrl('/tenants/list-dropdown?per_page=100')).flush(dropdownEnvelope());

    startSession('session-b');
    const rendered = computed(() => lookup.nameFor(7));

    expect(() => rendered()).not.toThrow();
    expect(rendered()).toBeUndefined();

    http
      .expectOne(apiUrl('/tenants/list-dropdown?per_page=100'))
      .flush(dropdownEnvelope('New Acme'));
    // The revision bump is deliberately deferred to a microtask so a source
    // that emits synchronously can never write the signal mid-render
    // (NG0600). Let the microtask run, then the computed sees the change.
    await Promise.resolve();
    expect(rendered()).toBe('New Acme');
  });

  function startSession(token: string): void {
    session.setCredential({
      token,
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 120_000,
    });
  }
});

function dropdownEnvelope(acmeName = 'Acme') {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: [
        { id: 7, name: acmeName, image_url: 'https://cdn.example.com/acme.png' },
        { id: 9, name: 'Beta', image_url: null },
      ],
      pagination: {
        total: 2,
        per_page: 100,
        current_page: 1,
        last_page: 1,
        from: 1,
        to: 2,
      },
    },
  };
}
