import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, ParamMap, convertToParamMap } from '@angular/router';
import { notifyDashboardLanguageChange } from '@cartjoin/dashboard-core';
import { Observable, Subject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { createDetailPage } from './detail-page';

interface Profile {
  id: number;
  name: string;
}

describe('createDetailPage', () => {
  let paramMap$: Subject<ParamMap>;
  let fetch: ReturnType<typeof makeFetch>;

  beforeEach(() => {
    paramMap$ = new Subject<ParamMap>();
    fetch = makeFetch();

    TestBed.configureTestingModule({
      providers: [{ provide: ActivatedRoute, useValue: { paramMap: paramMap$ } }],
    });
  });

  it('loads the record for the route id and lands on ready', () => {
    const page = makePage();

    navigate({ id: '5' });

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(5);
    expect(page.status()).toBe('ready');
    expect(page.record()).toEqual({ id: 5, name: 'Acme' });
    expect(page.refreshing()).toBe(false);
    expect(page.errorMessage()).toBe('errors.generic');
    expect(page.errorStatus()).toBeNull();
  });

  it('renders not-found for an invalid or missing route id without fetching', () => {
    const page = makePage();

    navigate({ id: 'abc' });

    expect(page.status()).toBe('not-found');
    expect(page.record()).toBeNull();
    expect(fetch).not.toHaveBeenCalled();

    navigate({});

    expect(page.status()).toBe('not-found');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('renders not-found when the API envelope unwraps to nothing', () => {
    const page = makePage();
    fetch.mockReturnValueOnce(of(undefined));

    navigate({ id: '5' });

    expect(page.status()).toBe('not-found');
    expect(page.record()).toBeNull();
  });

  it('maps a 404 to the not-found state instead of the error state', () => {
    const page = makePage();
    fetch.mockReturnValueOnce(throwError(() => notFound()));

    navigate({ id: '5' });

    expect(page.status()).toBe('not-found');
    expect(page.record()).toBeNull();
    expect(page.errorStatus()).toBe(404);
  });

  it('maps any other failure on a first load to the error state with the backend message', () => {
    const page = makePage();
    fetch.mockReturnValueOnce(throwError(() => boom()));

    navigate({ id: '5' });

    expect(page.status()).toBe('error');
    expect(page.errorMessage()).toBe('boom');
    expect(page.errorStatus()).toBe(500);

    fetch.mockReturnValueOnce(throwError(() => ({ statusCode: 500, message: '' })));
    navigate({ id: '5' });

    expect(page.status()).toBe('error');
    expect(page.errorMessage()).toBe('errors.generic');
  });

  it('routes extra status codes declared by notFoundOn to the not-found state', () => {
    const page = makePage({ notFoundOn: [404, 500] });
    fetch.mockReturnValueOnce(throwError(() => boom()));

    navigate({ id: '5' });

    expect(page.status()).toBe('not-found');
    expect(page.errorMessage()).toBe('errors.generic');
  });

  it('refreshes in place on reload and keeps stale content when the refresh fails', () => {
    const page = makePage();
    navigate({ id: '5' });
    expect(page.status()).toBe('ready');

    const slow = new Subject<Profile>();
    fetch.mockReturnValueOnce(slow);
    page.reload();

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenLastCalledWith(5);
    expect(page.refreshing()).toBe(true);
    expect(page.status()).toBe('ready');
    expect(page.record()).toEqual({ id: 5, name: 'Acme' });

    slow.error({ statusCode: 500, message: 'boom' });

    expect(page.refreshing()).toBe(false);
    expect(page.status()).toBe('ready');
    expect(page.record()).toEqual({ id: 5, name: 'Acme' });
    expect(page.errorMessage()).toBe('boom');
  });

  it('replaces the content with the error state on a failed refresh when asked to', () => {
    const page = makePage({ errorReplacesContent: true });
    navigate({ id: '5' });

    const slow = new Subject<Profile>();
    fetch.mockReturnValueOnce(slow);
    page.reload();
    slow.error({ statusCode: 500, message: 'boom' });

    expect(page.status()).toBe('error');
    expect(page.refreshing()).toBe(false);
    expect(page.errorMessage()).toBe('boom');
  });

  it('reload refetches the current id and swaps in the new payload', () => {
    const page = makePage();
    navigate({ id: '5' });

    fetch.mockReturnValueOnce(of({ id: 5, name: 'Reloaded' }));
    page.reload();

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenLastCalledWith(5);
    expect(page.record()).toEqual({ id: 5, name: 'Reloaded' });
    expect(page.status()).toBe('ready');
    expect(page.refreshing()).toBe(false);
  });

  it('cancels a pending response when a language change refetches the current id', () => {
    const page = makePage();
    const original = new Subject<Profile>();
    fetch.mockReturnValueOnce(original);
    navigate({ id: '5' });

    fetch.mockReturnValueOnce(of({ id: 5, name: 'اسم جديد' }));
    notifyDashboardLanguageChange();
    original.next({ id: 5, name: 'Stale language' });

    expect(fetch.mock.calls).toEqual([[5], [5]]);
    expect(page.record()).toEqual({ id: 5, name: 'اسم جديد' });
  });

  it('markNotFound forces the not-found state from outside the load pipeline', () => {
    const page = makePage();
    navigate({ id: '5' });
    expect(page.status()).toBe('ready');

    page.markNotFound();

    expect(page.status()).toBe('not-found');
    expect(page.record()).toBeNull();
    expect(page.refreshing()).toBe(false);
  });

  it('a load already in flight cannot overwrite markNotFound', () => {
    const page = makePage();
    navigate({ id: '5' });
    expect(page.status()).toBe('ready');

    const slow = new Subject<Profile>();
    fetch.mockReturnValueOnce(slow);
    page.reload();
    expect(page.refreshing()).toBe(true);

    // Delete 404s while the refresh is pending, then the refresh lands.
    page.markNotFound();
    slow.next({ id: 5, name: 'Should be ignored' });

    expect(page.status()).toBe('not-found');
    expect(page.record()).toBeNull();
    expect(page.refreshing()).toBe(false);

    // Loads started after the forced state apply normally again.
    page.reload();
    expect(page.status()).toBe('ready');
    expect(page.record()).toEqual({ id: 5, name: 'Acme' });
  });

  it('a successful load clears the message of the failure it recovers from', () => {
    const page = makePage();
    fetch.mockReturnValueOnce(throwError(() => boom()));
    navigate({ id: '5' });
    expect(page.errorMessage()).toBe('boom');

    navigate({ id: '7' });

    expect(page.status()).toBe('ready');
    expect(page.errorMessage()).toBe('errors.generic');
  });

  function makePage(
    options: { notFoundOn?: readonly number[]; errorReplacesContent?: boolean } = {},
  ) {
    return TestBed.runInInjectionContext(() =>
      createDetailPage<Profile>({
        route: TestBed.inject(ActivatedRoute),
        fetch: (id) => fetch(id),
        ...options,
      }),
    );
  }

  function navigate(params: Record<string, string>): void {
    paramMap$.next(convertToParamMap(params));
  }
});

function makeFetch() {
  return vi.fn((_id: number): Observable<Profile | undefined> => of({ id: 5, name: 'Acme' }));
}

function boom(): ApiError {
  return { statusCode: 500, message: 'boom' };
}

function notFound(): ApiError {
  return { statusCode: 404, message: 'nope' };
}
