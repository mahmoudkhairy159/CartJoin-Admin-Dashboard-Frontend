import { beforeEach, expect } from 'vitest';

/**
 * Global test setup.
 *
 * Pins the suite to UTC. `datetime-local` round-trips (flash sales, banners,
 * coupons) convert between local wall-clock and the ISO-8601 UTC the backend
 * stores, so any assertion on the wire value is offset-dependent. Without this
 * the same spec passes in CI (UTC) and fails on a developer machine in, say,
 * GMT+3 — a false failure that says nothing about the code.
 */
process.env['TZ'] = 'UTC';

/**
 * Blocks real network access.
 *
 * `ApiClient` injects `HttpClient`, which Angular root-provides over a fetch
 * backend. A spec that renders a component reaching for reference data (the
 * country/state/city cascade, currency and tenant dropdowns) without stubbing
 * the feature API service therefore issues a **live request to the configured
 * backend** — in development, a production host. Those requests time out on a
 * slow or offline machine and fail specs that have nothing to do with the
 * change under test, so the suite stops being trustworthy.
 *
 * Rejecting here keeps that impossible. The message names the offending test,
 * because Vitest attributes an unhandled rejection to whichever worker was
 * active rather than to the test that made the call.
 *
 * Specs that exercise the HTTP layer itself use `provideHttpClientTesting`,
 * which never reaches the backend and so never reaches this guard.
 */
let currentTest = '<unknown test>';

beforeEach(() => {
  const state = expect.getState();
  currentTest = `${state.testPath ?? '<unknown file>'} > ${state.currentTestName ?? '<unknown test>'}`;
});

globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url =
    typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
  const method = init?.method ?? (input as Request)?.method ?? 'GET';

  return Promise.reject(
    new Error(
      `Blocked a real network request from a unit test.\n` +
        `  ${method} ${url}\n` +
        `  in: ${currentTest}\n` +
        `Provide a stub for the feature API service this component injects ` +
        `(for the geo cascade: CountriesApiService, StatesApiService, CitiesApiService), ` +
        `or use provideHttpClientTesting when asserting on the request itself.`,
    ),
  );
};

/**
 * Vitest's node environment has no `localStorage` unless a storage file is
 * provided. Every spec that touches persisted preferences (theme, language,
 * credential storage) calls `localStorage.clear()/setItem` in its setup, so a
 * missing store fails the whole file at `beforeEach` — 70+ specs for one
 * environment gap. The file lives in the OS temp dir and is wiped per run.
 */
if (typeof globalThis.localStorage === 'undefined') {
  // Node 22+ exposes localStorage backed by this flag; the polyfill below
  // covers workers where the flag does not reach.
  const store = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k) => (store.has(k) ? store.get(k)! : null),
    key: (i) => [...store.keys()][i] ?? null,
    removeItem: (k) => store.delete(k),
    setItem: (k, v) => store.set(k, String(v)),
  };
  globalThis.localStorage = storage;
}
