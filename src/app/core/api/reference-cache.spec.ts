import {
  ReferenceCache,
  REFERENCE_CACHE_TTL_MS,
  type ReferenceCacheRequest,
} from '@cartjoin/dashboard-core/reference-cache';
import { Subject, of, throwError } from 'rxjs';

describe('ReferenceCache', () => {
  const request = {
    domain: 'geography',
    scope: 'tenant-1',
    locale: 'en',
    params: { level: 'state', countryId: 2 },
  } satisfies ReferenceCacheRequest;

  it('deduplicates in-flight requests with the same normalized parameters', () => {
    const cache = new ReferenceCache();
    const response = new Subject<string>();
    const load = vi.fn(() => response);
    const values: string[] = [];

    cache.read(request, load).subscribe((value) => values.push(value));
    cache
      .read({ ...request, params: { countryId: 2, level: 'state' } }, load)
      .subscribe((value) => values.push(value));
    response.next('ready');
    response.complete();

    expect(load).toHaveBeenCalledTimes(1);
    expect(values).toEqual(['ready', 'ready']);
  });

  it('refreshes expired values and isolates scopes and locales', () => {
    const cache = new ReferenceCache();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(100);
    const load = vi.fn(() => of('ready'));

    try {
      cache.read(request, load).subscribe();
      cache.read(request, load).subscribe();
      cache.read({ ...request, locale: 'ar' }, load).subscribe();
      cache.read({ ...request, scope: 'tenant-2' }, load).subscribe();
      clock.mockReturnValue(100 + REFERENCE_CACHE_TTL_MS.geography);
      cache.read(request, load).subscribe();

      expect(load).toHaveBeenCalledTimes(4);
    } finally {
      clock.mockRestore();
    }
  });

  it('discards an invalidated request even if its result arrives later', () => {
    const cache = new ReferenceCache();
    const old = new Subject<string>();
    const fresh = vi.fn(() => of('new'));
    const values: string[] = [];

    cache.read(request, () => old).subscribe((value) => values.push(value));
    cache.invalidate('geography', { params: { level: 'state' } });
    cache.read(request, fresh).subscribe((value) => values.push(value));
    old.next('old');
    old.complete();
    cache.read(request, fresh).subscribe((value) => values.push(value));

    expect(fresh).toHaveBeenCalledTimes(1);
    expect(values).toEqual(['new', 'old', 'new']);
  });

  it('retry failed reads and never retains an unscoped response', () => {
    const cache = new ReferenceCache();
    const load = vi.fn(() => of('ready'));

    cache
      .read(request, () => throwError(() => new Error('failed')))
      .subscribe({
        error: () => undefined,
      });
    cache.read(request, load).subscribe();
    cache.read({ ...request, scope: null }, load).subscribe();
    cache.read({ ...request, scope: null }, load).subscribe();

    expect(load).toHaveBeenCalledTimes(3);
  });
});
